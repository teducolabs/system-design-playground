// ============================================
// Mô hình hành vi cho từng kind.
// Mỗi tick, engine hỏi model "node này xử lý được bao nhiêu và theo cách nào" (NodeSpec),
// rồi tự áp dụng hàng đợi, giới hạn và định tuyến. Tham số đầu vào là params của node.
// ============================================

import type { ComponentKindId, ParamValues } from '../catalog/types';

/**
 * Cách node xử lý phần tải vượt khả năng:
 * - infinite: không có giới hạn (router, CDN)
 * - throttle: từ chối ngay phần vượt (rate limit, throttling)
 * - queue: xếp hàng tới queueCap, vượt nữa thì rơi
 */
export type CapacityMode = 'infinite' | 'throttle' | 'queue';

/**
 * Cách node chuyển request xuống các node phía sau:
 * - split: chọn một node con theo trọng số (load balancer, gateway, DNS, traffic source)
 * - callAll: gọi lần lượt mọi node con (server gọi DB, cache, queue)
 * - cache: chỉ request trượt cache mới đi xuống node con (read-through)
 * - cdn: như split nhưng chỉ cho phần trượt cache
 * - queue / fanout / stream: bất đồng bộ, consumer kéo message
 * - none: node lá
 */
export type Routing = 'split' | 'callAll' | 'cache' | 'cdn' | 'queue' | 'fanout' | 'stream' | 'none';

export interface NodeSpec {
  mode: CapacityMode;
  /** Số request/giây xử lý được; Infinity nếu không giới hạn */
  mu: number;
  /** Số luồng xử lý song song, dùng cho công thức thời gian chờ */
  servers: number;
  /** Thời gian xử lý trung bình của bản thân node (ms) */
  serviceMs: number;
  /** Số request tối đa được chờ (mode = queue) */
  queueCap: number;
  /** Số kết nối đồng thời tối đa; vượt thì từ chối */
  connectionLimit: number;
  /** Tỉ lệ lỗi nội tại */
  failRate: number;
  routing: Routing;
  /** Tỉ lệ trúng cache (routing cache/cdn) */
  hitRatio: number;
  /** Độ trễ phụ xảy ra với xác suất extraProb (DNS lookup, cold start) */
  extraMs: number;
  extraProb: number;
  utilizationLabel: string;
  /** Cảnh báo khi tài nguyên chính gần bão hoà */
  saturatedAlert: string;
  /** Cảnh báo khi phải từ chối hoặc làm rơi request */
  rejectAlert: string;
}

/** Trạng thái node mà model cần đọc (giá trị của tick trước) */
export interface ModelContext {
  /** Độ trễ của phần phía sau node ở tick trước (ms) */
  downstreamMs: number;
  /** Số instance đang chạy (server group) */
  instances: number;
  /** Tổng số user của mọi traffic source - dùng cho DNS */
  totalUsers: number;
  /** Tải đến ở tick trước (req/s) */
  lastLambda: number;
  /** Tỉ lệ request gặp cold start ở tick này (serverless) */
  coldFraction: number;
}

/** Giả định cố định: 80% truy vấn là đọc, 20% là ghi */
export const READ_FRACTION = 0.8;

export const DATA_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>([
  'relationalDb',
  'documentDb',
  'keyValueDb',
  'wideColumnDb',
  'searchEngine',
]);

export const MESSAGING_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>(['queue', 'pubSub', 'eventStream']);

/** Kind có mô hình bộ nhớ có thể gây crash do hết RAM */
export const MEMORY_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>(['server', 'serverGroup', 'worker']);

function base(overrides: Partial<NodeSpec>): NodeSpec {
  return {
    mode: 'infinite',
    mu: Infinity,
    servers: 1,
    serviceMs: 0,
    queueCap: 0,
    connectionLimit: Infinity,
    failRate: 0,
    routing: 'callAll',
    hitRatio: 0,
    extraMs: 0,
    extraProb: 0,
    utilizationLabel: 'Load',
    saturatedAlert: 'Saturated',
    rejectAlert: 'Rejecting requests',
    ...overrides,
  };
}

/** Số luồng tương đương cho node chỉ có giới hạn thông lượng (Little: c = mu × s) */
function equivalentServers(mu: number, serviceMs: number): number {
  if (!Number.isFinite(mu)) return 1;
  return Math.max(1, (mu * serviceMs) / 1000);
}

function mixed(readMs: number, writeMs: number): number {
  return READ_FRACTION * readMs + (1 - READ_FRACTION) * writeMs;
}

export function specFor(kind: ComponentKindId, p: ParamValues, ctx: ModelContext): NodeSpec {
  switch (kind) {
    case 'trafficSource':
      return base({ routing: 'split', utilizationLabel: 'Users' });

    case 'dns': {
      // Mỗi user phân giải lại tên miền một lần mỗi TTL; phần còn lại dùng kết quả đã cache
      const lookupsPerSecond = ctx.totalUsers / Math.max(1, p.cacheTtlSec);
      const lookupProb = ctx.lastLambda > 0 ? Math.min(1, lookupsPerSecond / ctx.lastLambda) : 1;
      return base({ routing: 'split', extraMs: p.lookupMs, extraProb: lookupProb });
    }

    case 'cdn':
      return base({ routing: 'cdn', serviceMs: p.edgeLatencyMs, hitRatio: p.cacheHitRatio, utilizationLabel: 'Hit ratio' });

    case 'loadBalancer':
      return base({
        routing: 'split',
        serviceMs: p.overheadMs,
        connectionLimit: p.maxConnections,
        utilizationLabel: 'Connections',
        saturatedAlert: 'Near connection limit',
        rejectAlert: 'Connection limit reached',
      });

    case 'apiGateway':
      return base({
        mode: 'throttle',
        mu: p.rateLimitPerSecond,
        servers: Infinity,
        routing: 'split',
        serviceMs: p.overheadMs,
        utilizationLabel: 'Rate limit',
        saturatedAlert: 'Near rate limit',
        rejectAlert: 'Rate limit hit — returning 429',
      });

    case 'server':
      return base({
        mode: 'queue',
        mu: (p.vcpu * 1000) / p.cpuMsPerRequest,
        servers: p.vcpu,
        serviceMs: p.cpuMsPerRequest,
        queueCap: p.maxQueued,
        utilizationLabel: 'CPU',
        saturatedAlert: 'CPU saturated — queueing',
        rejectAlert: 'Queue full — dropping requests',
      });

    case 'serverGroup': {
      const instances = Math.max(0, ctx.instances);
      return base({
        mode: 'queue',
        mu: (instances * p.vcpu * 1000) / p.cpuMsPerRequest,
        servers: Math.max(1, instances * p.vcpu),
        serviceMs: p.cpuMsPerRequest,
        queueCap: p.maxQueued * Math.max(1, instances),
        utilizationLabel: 'CPU',
        saturatedAlert: 'CPU saturated — queueing',
        rejectAlert: 'Queue full — dropping requests',
      });
    }

    case 'worker': {
      // Một job giữ một slot concurrency cho tới khi các lời gọi phía sau trả về
      const slotMs = p.cpuMsPerRequest + ctx.downstreamMs;
      const cpuLimit = (p.vcpu * 1000) / p.cpuMsPerRequest;
      const concurrencyLimit = (p.concurrency * 1000) / Math.max(slotMs, 0.001);
      return base({
        mode: 'queue',
        mu: Math.min(cpuLimit, concurrencyLimit),
        servers: Math.min(p.vcpu, p.concurrency),
        serviceMs: p.cpuMsPerRequest,
        queueCap: p.concurrency * 10,
        utilizationLabel: cpuLimit <= concurrencyLimit ? 'CPU' : 'Concurrency',
        saturatedAlert: 'Workers saturated',
        rejectAlert: 'Worker queue full — dropping jobs',
      });
    }

    case 'serverlessFunction': {
      const slotMs = p.durationMs + ctx.downstreamMs + ctx.coldFraction * p.coldStartMs;
      return base({
        mode: 'throttle',
        mu: (p.maxConcurrency * 1000) / Math.max(slotMs, 0.001),
        servers: p.maxConcurrency,
        serviceMs: p.durationMs,
        extraMs: p.coldStartMs,
        extraProb: ctx.coldFraction,
        utilizationLabel: 'Concurrency',
        saturatedAlert: 'Near concurrency limit',
        rejectAlert: 'Concurrency limit — throttling',
      });
    }

    case 'relationalDb': {
      // Bản sao đọc gánh phần đọc; bản chính vẫn nhận mọi lệnh ghi
      const primaryShare = 1 - READ_FRACTION + READ_FRACTION / (1 + p.readReplicas);
      const servers = p.vcpu / primaryShare;
      return base({
        mode: 'queue',
        mu: (servers * 1000) / p.queryMs,
        servers,
        serviceMs: p.queryMs,
        queueCap: Math.max(0, p.maxConnections - p.vcpu),
        utilizationLabel: 'CPU',
        saturatedAlert: 'Database saturated — queries queueing',
        rejectAlert: 'Connection limit reached — rejecting',
      });
    }

    case 'documentDb': {
      const servers = p.vcpu * p.shards;
      return base({
        mode: 'queue',
        mu: (servers * 1000) / p.queryMs,
        servers,
        serviceMs: p.queryMs,
        queueCap: Math.max(0, p.maxConnections * p.shards - servers),
        utilizationLabel: 'CPU',
        saturatedAlert: 'Database saturated — queries queueing',
        rejectAlert: 'Connection limit reached — rejecting',
      });
    }

    case 'keyValueDb': {
      const serviceMs = mixed(p.readMs, p.writeMs);
      return base({
        mode: 'throttle',
        mu: p.maxOpsPerSecond,
        servers: equivalentServers(p.maxOpsPerSecond, serviceMs),
        serviceMs,
        utilizationLabel: 'Throughput',
        saturatedAlert: 'Near provisioned throughput',
        rejectAlert: 'Throughput exceeded — throttling',
      });
    }

    case 'wideColumnDb': {
      // Ghi tốn replicationFactor lần, đọc một lần (consistency ONE)
      const mu = (p.nodes * p.maxOpsPerSecondPerNode) / (READ_FRACTION + (1 - READ_FRACTION) * p.replicationFactor);
      const serviceMs = mixed(p.readMs, p.writeMs);
      return base({
        mode: 'queue',
        mu,
        servers: equivalentServers(mu, serviceMs),
        serviceMs,
        queueCap: mu * 0.5,
        utilizationLabel: 'Throughput',
        saturatedAlert: 'Cluster saturated — queueing',
        rejectAlert: 'Overloaded — rejecting',
      });
    }

    case 'cache':
      return base({
        mode: 'throttle',
        mu: p.maxOpsPerSecond,
        servers: equivalentServers(p.maxOpsPerSecond, p.opMs),
        serviceMs: p.opMs,
        routing: 'cache',
        hitRatio: p.hitRatio,
        utilizationLabel: 'Throughput',
        saturatedAlert: 'Near throughput limit',
        rejectAlert: 'Cache throughput exceeded',
      });

    case 'queue':
      return base({
        mode: 'infinite',
        serviceMs: p.deliveryMs,
        routing: 'queue',
        utilizationLabel: 'Depth',
        saturatedAlert: 'Backlog growing',
        rejectAlert: 'Queue full — rejecting messages',
      });

    case 'pubSub':
      return base({
        mode: 'throttle',
        mu: p.maxPublishPerSecond,
        servers: Infinity,
        serviceMs: p.publishMs,
        routing: 'fanout',
        utilizationLabel: 'Publish rate',
        saturatedAlert: 'Near publish limit',
        rejectAlert: 'Publish limit exceeded',
      });

    case 'eventStream':
      return base({
        mode: 'throttle',
        mu: p.partitions * p.maxWritePerSecondPerPartition,
        servers: Infinity,
        serviceMs: p.appendMs,
        routing: 'stream',
        utilizationLabel: 'Write rate',
        saturatedAlert: 'Consumer lag growing',
        rejectAlert: 'Partition write limit exceeded',
      });

    case 'objectStorage': {
      const serviceMs = mixed(p.readMs, p.writeMs);
      return base({
        mode: 'throttle',
        mu: p.maxRequestsPerSecond,
        servers: equivalentServers(p.maxRequestsPerSecond, serviceMs),
        serviceMs,
        routing: 'none',
        utilizationLabel: 'Request rate',
        saturatedAlert: 'Near request rate limit',
        rejectAlert: 'Request rate exceeded — 503',
      });
    }

    case 'searchEngine': {
      const mu = p.nodes * p.maxQueriesPerSecondPerNode;
      return base({
        mode: 'queue',
        mu,
        servers: equivalentServers(mu, p.queryMs),
        serviceMs: p.queryMs,
        queueCap: mu,
        utilizationLabel: 'Throughput',
        saturatedAlert: 'Search cluster saturated — queueing',
        rejectAlert: 'Search queue full — rejecting',
      });
    }

    case 'analytics':
      return base({
        mode: 'queue',
        mu: (p.maxConcurrentQueries * 1000) / p.queryMs,
        servers: p.maxConcurrentQueries,
        serviceMs: p.queryMs,
        queueCap: 100,
        utilizationLabel: 'Concurrency',
        saturatedAlert: 'Warehouse saturated — queueing',
        rejectAlert: 'Query queue full — rejecting',
      });

    case 'externalApi':
      return base({
        mode: 'throttle',
        mu: p.rateLimitPerSecond,
        servers: equivalentServers(p.rateLimitPerSecond, p.latencyMs),
        serviceMs: p.latencyMs,
        failRate: p.failureRate,
        routing: 'none',
        utilizationLabel: 'Rate limit',
        saturatedAlert: 'Near provider rate limit',
        rejectAlert: 'Rate limited by provider',
      });

    default: {
      const unknownKind: never = kind;
      throw new Error(`No simulation model for kind: ${unknownKind as string}`);
    }
  }
}

/**
 * Thời gian chờ trung bình trong hàng đợi M/M/c, xấp xỉ Sakasegawa.
 * Cho đường cong độ trễ tăng mạnh khi utilization tiến tới 1 thay vì nhảy bậc.
 */
export function queueWaitMs(utilization: number, servers: number, serviceMs: number): number {
  if (!(utilization > 0) || !(serviceMs > 0) || !Number.isFinite(servers)) return 0;
  const rho = Math.min(utilization, 0.99);
  const c = Math.max(1, servers);
  return (serviceMs * Math.pow(rho, Math.sqrt(2 * (c + 1)) - 1)) / (c * (1 - rho));
}
