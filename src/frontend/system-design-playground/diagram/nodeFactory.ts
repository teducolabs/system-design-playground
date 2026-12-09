import {
  findComponent,
  getBasicComponent,
  getIconName,
  getKind,
  isComponentKind,
  resolveParams,
  type CatalogComponent,
  type ComponentKindId,
  type LegacyCategory,
} from '@/catalog';
import { NodeCategory, type CustomNodeData, type NodeSpecs, type SystemNode } from '@/diagram.schema';
import type { NodeModel } from '@/services/types/diagram.types';

const LEGACY_CATEGORY: Record<LegacyCategory, NodeCategory> = {
  'Entry Point': NodeCategory.ENTRY_POINT,
  'Traffic Manager': NodeCategory.TRAFFIC_MANAGER,
  Compute: NodeCategory.COMPUTE,
  Storage: NodeCategory.STORAGE,
  Middleware: NodeCategory.MIDDLEWARE,
};

/** Category dạng không dấu cách mà backend cũng chấp nhận */
const CATEGORY_ALIASES: Record<string, NodeCategory> = {
  entrypoint: NodeCategory.ENTRY_POINT,
  trafficmanager: NodeCategory.TRAFFIC_MANAGER,
  compute: NodeCategory.COMPUTE,
  storage: NodeCategory.STORAGE,
  middleware: NodeCategory.MIDDLEWARE,
};

export function categoryForKind(kind: ComponentKindId): NodeCategory {
  return LEGACY_CATEGORY[getKind(kind).legacyCategory];
}

function parseCategory(value: unknown): NodeCategory | undefined {
  if (typeof value !== 'string') return undefined;
  return CATEGORY_ALIASES[value.replace(/\s+/g, '').toLowerCase()];
}

/** Từ khoá -> kind, xét theo thứ tự (cụ thể trước, chung chung sau) */
const KIND_KEYWORDS: Array<[RegExp, ComponentKindId]> = [
  [/\b(kafka|kinesis|event ?hubs?|event ?stream|pulsar|redpanda)\b/, 'eventStream'],
  [/\b(sns|pub\/?sub|eventbridge|event ?grid|nats|topic)\b/, 'pubSub'],
  [/\b(sqs|rabbit ?mq|service ?bus|activemq|queue|message ?broker|celery)\b/, 'queue'],
  [/\b(redis|memcache[d]?|elasticache|memorystore|valkey|dragonfly|cache)\b/, 'cache'],
  [/\b(cloudfront|front ?door|akamai|fastly|cdn)\b/, 'cdn'],
  [/\b(route ?53|dns)\b/, 'dns'],
  [/\b(api ?gateway|apigee|api ?management|kong)\b/, 'apiGateway'],
  [/\b(load ?balancer|nginx|haproxy|envoy|traefik|alb|elb|nlb|reverse ?proxy|ingress)\b/, 'loadBalancer'],
  [/\b(lambda|functions?|serverless)\b/, 'serverlessFunction'],
  [/\b(worker|batch|job)\b/, 'worker'],
  [/\b(kubernetes|k8s|eks|aks|gke|ecs|fargate|container ?service|auto ?scaling|scale ?set|server ?group)\b/, 'serverGroup'],
  [/\b(dynamo ?db|key[- ]?value|cosmos ?db|spanner|etcd)\b/, 'keyValueDb'],
  [/\b(cassandra|bigtable|hbase|scylla|keyspaces|wide[- ]?column)\b/, 'wideColumnDb'],
  [/\b(mongo ?db|documentdb|firestore|couchbase|nosql|document)\b/, 'documentDb'],
  [/\b(s3|blob|object ?storage|minio|bucket)\b/, 'objectStorage'],
  [/\b(elasticsearch|opensearch|solr|meilisearch|typesense|search)\b/, 'searchEngine'],
  [/\b(redshift|bigquery|snowflake|clickhouse|athena|synapse|warehouse|analytics)\b/, 'analytics'],
  [/\b(sql|postgres(ql)?|mysql|mariadb|aurora|rds|oracle|database|db)\b/, 'relationalDb'],
  [/\b(stripe|twilio|sendgrid|auth0|openai|external ?api|third[- ]?party)\b/, 'externalApi'],
  [/\b(users?|client|browser|mobile|ios|android|iot|device)\b/, 'trafficSource'],
];

const KIND_BY_CATEGORY: Record<NodeCategory, ComponentKindId> = {
  [NodeCategory.ENTRY_POINT]: 'trafficSource',
  [NodeCategory.TRAFFIC_MANAGER]: 'loadBalancer',
  [NodeCategory.COMPUTE]: 'server',
  [NodeCategory.STORAGE]: 'relationalDb',
  [NodeCategory.MIDDLEWARE]: 'cache',
};

function matchKind(text: string): ComponentKindId | undefined {
  const normalized = text.toLowerCase();
  return KIND_KEYWORDS.find(([pattern]) => pattern.test(normalized))?.[1];
}

/**
 * Đoán kind cho node tạo trước khi có catalog.
 * Ưu tiên label, rồi technologies, rồi category - label do người dùng đặt nên đáng tin nhất.
 */
export function inferKind(raw: Partial<CustomNodeData> & Record<string, any>): ComponentKindId {
  const candidates: unknown[] = [raw.label, ...(Array.isArray(raw.technologies) ? raw.technologies : []), raw.subLabel];
  for (const text of candidates) {
    if (typeof text === 'string' && text.trim()) {
      const kind = matchKind(text);
      if (kind) return kind;
    }
  }
  const category = parseCategory(raw.category);
  return category ? KIND_BY_CATEGORY[category] : 'server';
}

const DEFAULT_SPECS: NodeSpecs = { latencyBase: 10, maxThroughput: 1000, reliability: 0.99 };

/** Chuyển một số trường cũ sang tham số tài nguyên mới khi nâng cấp sơ đồ */
function legacyParamHints(kind: ComponentKindId, raw: Record<string, any>): Record<string, number> {
  const instanceCount = raw.props?.instanceCount;
  if (typeof instanceCount !== 'number' || instanceCount < 1) return {};
  switch (kind) {
    case 'serverGroup':
      return { instances: instanceCount };
    case 'wideColumnDb':
    case 'searchEngine':
      return { nodes: instanceCount };
    default:
      return {};
  }
}

/** Tạo data cho node mới kéo từ thư viện */
export function createNodeData(component: CatalogComponent): CustomNodeData {
  const kind = component.kind;
  return {
    label: component.label,
    kind,
    componentId: component.id,
    params: resolveParams(kind, component),
    category: categoryForKind(kind),
    technologies: [component.label],
    iconName: getIconName(component, kind),
    status: 'idle',
    // Các trường dưới đây phục vụ phân tích tĩnh / metrics hiện có ở backend
    specs: { ...DEFAULT_SPECS },
    props: { instanceCount: 1 },
    simulation: { processingTimeMs: 10, failureRate: 0.001, currentLoad: 0 },
  };
}

/**
 * Chuẩn hoá data của node khi nạp sơ đồ (API, localStorage, version cũ, file JSON).
 * Luôn trả về node có kind hợp lệ và đủ tham số theo schema của kind.
 */
export function normalizeNodeData(raw: Record<string, any> | null | undefined): CustomNodeData {
  const data = raw ?? {};
  const component = findComponent(data.componentId);
  const kind: ComponentKindId = isComponentKind(data.kind) ? data.kind : component?.kind ?? inferKind(data);
  // componentId chỉ giữ lại khi khớp kind, tránh hiển thị sai nhãn
  const matchedComponent = component && component.kind === kind ? component : undefined;
  const savedParams = { ...legacyParamHints(kind, data), ...(data.params ?? {}) };

  return {
    ...data,
    label: typeof data.label === 'string' && data.label.trim() ? data.label : matchedComponent?.label ?? getKind(kind).label,
    kind,
    componentId: matchedComponent?.id,
    params: resolveParams(kind, matchedComponent ?? getBasicComponent(kind), savedParams),
    category: parseCategory(data.category) ?? categoryForKind(kind),
    iconName: data.iconName || getIconName(matchedComponent, kind),
    status: data.status ?? 'idle',
  };
}

/** Node của React Flow -> NodeModel gửi lên backend. Dùng chung cho lưu, mô phỏng, metrics và AI. */
export function toNodeModel(node: SystemNode): NodeModel {
  const data = node.data;
  return {
    id: node.id,
    type: node.type || 'custom',
    position: { x: node.position.x, y: node.position.y },
    metadata: {
      label: data.label || node.id,
      category: data.category,
      specs: data.specs ?? {
        ...DEFAULT_SPECS,
        latencyBase: data.simulation?.processingTimeMs ?? DEFAULT_SPECS.latencyBase,
      },
      technologies: data.technologies ?? [],
      provider: data.provider,
      props: data.props,
      // Giữ mặc định cũ của metrics/mô phỏng cho node không có simulation
      simulation: data.simulation ?? { processingTimeMs: 10, failureRate: 0.001 },
      iconName: data.iconName,
      status: data.status,
      kind: data.kind,
      componentId: data.componentId,
      params: data.params,
      zone: data.zone,
    },
  };
}

/** NodeModel từ backend -> node của React Flow */
export function fromNodeModel(model: NodeModel): SystemNode {
  // File JSON xuất theo định dạng React Flow dùng "data" thay cho "metadata"
  const metadata = model.metadata ?? (model as unknown as { data?: NodeModel['metadata'] }).data ?? {};
  return {
    id: model.id,
    type: model.type || 'custom',
    position: model.position ?? { x: 0, y: 0 },
    data: normalizeNodeData({ ...metadata }),
  } as SystemNode;
}
