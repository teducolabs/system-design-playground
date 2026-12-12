// ============================================
// Behavior models for each kind.
// Each tick, the engine asks the model "how much can this node handle, and how" (NodeSpec),
// then applies queueing, limits and routing itself. The input is the node's params.
// ============================================

import type { ComponentKindId, ParamValues } from '../catalog/types';

/**
 * How a node handles load beyond its capacity:
 * - infinite: no limit (router, CDN)
 * - throttle: immediately reject the excess (rate limit, throttling)
 * - queue: queue up to queueCap, drop anything beyond
 */
export type CapacityMode = 'infinite' | 'throttle' | 'queue';

/**
 * How a node forwards requests to downstream nodes:
 * - split: pick one child by weight (load balancer, gateway, DNS, traffic source)
 * - callAll: call every child in turn (server calling DB, cache, queue)
 * - cache: only cache misses go to the child (read-through)
 * - cdn: like split but only for cache misses
 * - queue / fanout / stream: asynchronous, consumers pull messages
 * - none: leaf node
 */
export type Routing = 'split' | 'callAll' | 'cache' | 'cdn' | 'queue' | 'fanout' | 'stream' | 'none';

export interface NodeSpec {
  mode: CapacityMode;
  /** Requests/second it can process; Infinity if unlimited */
  mu: number;
  /** Number of parallel workers, used in the wait-time formula */
  servers: number;
  /** Mean processing time of the node itself (ms) */
  serviceMs: number;
  /** Maximum number of waiting requests (mode = queue) */
  queueCap: number;
  /** Maximum concurrent connections; excess is rejected */
  connectionLimit: number;
  /** Throttle mode: token bucket size above the rate (requests); 0 = strict limit per second */
  burst: number;
  /** Intrinsic error rate */
  failRate: number;
  routing: Routing;
  /** Cache hit ratio (routing cache/cdn) */
  hitRatio: number;
  /** Extra latency that occurs with probability extraProb (DNS lookup, cold start) */
  extraMs: number;
  extraProb: number;
  utilizationLabel: string;
  /** Warning when the primary resource is near saturation */
  saturatedAlert: string;
  /** Warning when requests must be rejected or dropped */
  rejectAlert: string;
}

/** Node state the model needs to read (values from the previous tick) */
export interface ModelContext {
  /** Downstream latency behind the node in the previous tick (ms) */
  downstreamMs: number;
  /** Number of running instances (server group) */
  instances: number;
  /** Total users across all traffic sources - used for DNS */
  totalUsers: number;
  /** Incoming load in the previous tick (req/s) */
  lastLambda: number;
  /** Fraction of requests hitting a cold start in this tick (serverless) */
  coldFraction: number;
}

/** Fixed assumption: 80% of queries are reads, 20% are writes */
export const READ_FRACTION = 0.8;

export const DATA_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>([
  'relationalDb',
  'documentDb',
  'keyValueDb',
  'wideColumnDb',
  'searchEngine',
]);

export const MESSAGING_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>(['queue', 'pubSub', 'eventStream']);

/** Kinds with a memory model that can crash from running out of RAM */
export const MEMORY_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>(['server', 'serverGroup', 'worker']);

/** Kinds whose content can be flushed (manually or by a template script); a flushed cache misses everything, then warms up */
export const FLUSHABLE_KINDS: ReadonlySet<ComponentKindId> = new Set<ComponentKindId>(['cache', 'cdn']);

function base(overrides: Partial<NodeSpec>): NodeSpec {
  return {
    mode: 'infinite',
    mu: Infinity,
    servers: 1,
    serviceMs: 0,
    queueCap: 0,
    connectionLimit: Infinity,
    burst: 0,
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

/** Equivalent worker count for nodes limited only by throughput (Little: c = mu × s) */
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
      // Each user re-resolves the domain once per TTL; the rest use the cached result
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
        burst: p.burst,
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
      // A job holds a concurrency slot until its downstream calls return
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
      // Read replicas take the reads; the primary still receives every write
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
      // Writes cost replicationFactor times, reads once (consistency ONE)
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
 * Mean wait time in an M/M/c queue, Sakasegawa approximation.
 * Produces a latency curve that rises sharply as utilization approaches 1 instead of jumping in steps.
 */
export function queueWaitMs(utilization: number, servers: number, serviceMs: number): number {
  if (!(utilization > 0) || !(serviceMs > 0) || !Number.isFinite(servers)) return 0;
  const rho = Math.min(utilization, 0.99);
  const c = Math.max(1, servers);
  return (serviceMs * Math.pow(rho, Math.sqrt(2 * (c + 1)) - 1)) / (c * (1 - rho));
}
