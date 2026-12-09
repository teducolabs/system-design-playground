// ============================================
// Diagram data model (schema v2) - the single source for the editor, storage, API and simulation.
// The backend has a matching C# version: SystemDesign.Domain.Models.DiagramContent
//
// A node only holds what determines behavior: kind + componentId + params (+ zone).
// Everything else (icon, group, description) is looked up from the catalog by componentId.
// ============================================

import { MarkerType, type Edge, type Node } from 'reactflow';
import {
  findComponent,
  getBasicComponent,
  getKind,
  isComponentKind,
  resolveParams,
  type CatalogComponent,
  type ComponentKindId,
  type ParamValues,
} from '../catalog';
import { ZONES, type ZoneId } from '../simulation/types';

export const DIAGRAM_SCHEMA_VERSION = 2;

export interface Position {
  x: number;
  y: number;
}

export interface DiagramNode {
  id: string;
  kind: ComponentKindId;
  /** Catalog entry, e.g. "aws-rds" */
  componentId: string;
  label: string;
  /** Every parameter defined by the kind's schema */
  params: ParamValues;
  zone?: ZoneId;
  position: Position;
}

export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  /** Load-split weight when the source node is a router / traffic source; defaults to 1 */
  weight?: number;
  /** Network latency of the connection (ms); defaults to 0 */
  latencyMs?: number;
}

export interface Diagram {
  schemaVersion: typeof DIAGRAM_SCHEMA_VERSION;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

/** Data attached to a React Flow node */
export interface NodeData {
  kind: ComponentKindId;
  componentId: string;
  label: string;
  params: ParamValues;
  zone?: ZoneId;
}

export interface EdgeData {
  weight?: number;
  latencyMs?: number;
}

export type FlowNode = Node<NodeData>;
export type FlowEdge = Edge<EdgeData>;

export const NODE_TYPE = 'component';
export const EDGE_TYPE = 'flow';
/** Arrow at the end of a request edge */
export const EDGE_MARKER = { type: MarkerType.ArrowClosed, width: 16, height: 16, color: '#94a3b8' };

export function emptyDiagram(): Diagram {
  return { schemaVersion: DIAGRAM_SCHEMA_VERSION, nodes: [], edges: [] };
}

export function newNodeId(): string {
  return `node_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function edgeId(source: string, target: string): string {
  return `edge_${source}__${target}`;
}

/** Create a new node from a catalog entry */
export function createNode(component: CatalogComponent, position: Position, id = newNodeId()): DiagramNode {
  return {
    id,
    kind: component.kind,
    componentId: component.id,
    label: component.label,
    params: resolveParams(component.kind, component),
    position,
  };
}

/** Catalog entry for a node; falls back to the basics entry if componentId is no longer in the catalog */
export function componentOf(node: Pick<NodeData, 'kind' | 'componentId'>): CatalogComponent {
  const component = findComponent(node.componentId);
  return component && component.kind === node.kind ? component : getBasicComponent(node.kind);
}

// ---------- React Flow <-> Diagram conversion ----------

export function toFlowNode(node: DiagramNode): FlowNode {
  return {
    id: node.id,
    type: NODE_TYPE,
    position: node.position,
    data: {
      kind: node.kind,
      componentId: node.componentId,
      label: node.label,
      params: node.params,
      ...(node.zone ? { zone: node.zone } : {}),
    },
  };
}

export function toFlowEdge(edge: DiagramEdge): FlowEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: EDGE_TYPE,
    markerEnd: EDGE_MARKER,
    data: {
      ...(edge.weight !== undefined ? { weight: edge.weight } : {}),
      ...(edge.latencyMs !== undefined ? { latencyMs: edge.latencyMs } : {}),
    },
  };
}

export function fromFlow(nodes: FlowNode[], edges: FlowEdge[]): Diagram {
  return {
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    nodes: nodes.map((node) => ({
      id: node.id,
      kind: node.data.kind,
      componentId: node.data.componentId,
      label: node.data.label,
      params: node.data.params,
      ...(node.data.zone ? { zone: node.data.zone } : {}),
      position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      ...(edge.data?.weight !== undefined ? { weight: edge.data.weight } : {}),
      ...(edge.data?.latencyMs !== undefined ? { latencyMs: edge.data.latencyMs } : {}),
    })),
  };
}

// ---------- Reading external data (API, localStorage, file, old versions) ----------

/** Keyword -> kind for legacy diagrams (no kind yet), checked in order, most specific first */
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
  [/\b(dynamo ?db|key[- ]?value|cosmos ?db|etcd)\b/, 'keyValueDb'],
  [/\b(cassandra|bigtable|hbase|scylla|keyspaces|wide[- ]?column)\b/, 'wideColumnDb'],
  [/\b(mongo ?db|documentdb|firestore|couchbase|nosql|document)\b/, 'documentDb'],
  [/\b(s3|blob|object ?storage|minio|bucket)\b/, 'objectStorage'],
  [/\b(elasticsearch|opensearch|solr|meilisearch|typesense|search)\b/, 'searchEngine'],
  [/\b(redshift|bigquery|snowflake|clickhouse|athena|synapse|warehouse|analytics)\b/, 'analytics'],
  [/\b(sql|postgres(ql)?|mysql|mariadb|aurora|rds|oracle|database|db)\b/, 'relationalDb'],
  [/\b(stripe|twilio|sendgrid|auth0|openai|external ?api|third[- ]?party)\b/, 'externalApi'],
  [/\b(users?|client|browser|mobile|ios|android|iot|device)\b/, 'trafficSource'],
];

const KIND_BY_LEGACY_CATEGORY: Record<string, ComponentKindId> = {
  entrypoint: 'trafficSource',
  trafficmanager: 'loadBalancer',
  compute: 'server',
  storage: 'relationalDb',
  middleware: 'cache',
};

/** Guess the kind from a legacy node's label, technology and group */
export function inferKind(label: unknown, technologies: unknown, category: unknown): ComponentKindId {
  const texts = [label, ...(Array.isArray(technologies) ? technologies : [])];
  for (const text of texts) {
    if (typeof text !== 'string' || !text.trim()) continue;
    const normalized = text.toLowerCase();
    const match = KIND_KEYWORDS.find(([pattern]) => pattern.test(normalized));
    if (match) return match[1];
  }
  const key = typeof category === 'string' ? category.replace(/\s+/g, '').toLowerCase() : '';
  return KIND_BY_LEGACY_CATEGORY[key] ?? 'server';
}

const asRecord = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};

const asNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

function parseNode(raw: unknown, index: number): DiagramNode | null {
  const node = asRecord(raw);
  if (typeof node.id !== 'string' || !node.id) return null;
  // The legacy format kept properties in "metadata" (API) or "data" (React Flow)
  const legacy = { ...asRecord(node.data), ...asRecord(node.metadata) };
  const source = { ...legacy, ...node };

  const byId = findComponent(source.componentId);
  const kind: ComponentKindId = isComponentKind(source.kind)
    ? source.kind
    : byId?.kind ?? inferKind(source.label, source.technologies, source.category);
  const component = byId && byId.kind === kind ? byId : getBasicComponent(kind);

  // Legacy instance counts map to the corresponding parameter
  const legacyHints: Record<string, number> = {};
  const instanceCount = asNumber(asRecord(source.props).instanceCount);
  if (instanceCount && instanceCount >= 1) {
    if (kind === 'serverGroup') legacyHints.instances = instanceCount;
    if (kind === 'wideColumnDb' || kind === 'searchEngine') legacyHints.nodes = instanceCount;
  }

  const position = asRecord(source.position);
  const zone = (ZONES as readonly string[]).includes(source.zone) ? (source.zone as ZoneId) : undefined;
  return {
    id: node.id,
    kind,
    componentId: component.id,
    label: typeof source.label === 'string' && source.label.trim() ? source.label : component.label,
    params: resolveParams(kind, component, { ...legacyHints, ...asRecord(source.params) }),
    ...(zone ? { zone } : {}),
    position: { x: asNumber(position.x) ?? index * 260, y: asNumber(position.y) ?? 0 },
  };
}

function parseEdge(raw: unknown, nodeIds: Set<string>): DiagramEdge | null {
  const edge = asRecord(raw);
  if (typeof edge.source !== 'string' || typeof edge.target !== 'string') return null;
  if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target) || edge.source === edge.target) return null;
  const legacy = asRecord(edge.data);
  const weight = asNumber(edge.weight) ?? asNumber(legacy.weight) ?? asNumber(legacy.trafficWeight);
  const latencyMs = asNumber(edge.latencyMs) ?? asNumber(legacy.latencyMs) ?? asNumber(legacy.networkLatency);
  return {
    id: typeof edge.id === 'string' && edge.id ? edge.id : edgeId(edge.source, edge.target),
    source: edge.source,
    target: edge.target,
    ...(weight !== undefined && weight > 0 && weight !== 1 ? { weight } : {}),
    ...(latencyMs !== undefined && latencyMs > 0 ? { latencyMs } : {}),
  };
}

/**
 * Read a diagram from JSON of any version (v2, legacy format with metadata, or a JSON string).
 * Does not throw on partially corrupt data: skips unreadable nodes/edges and keeps the rest.
 */
export function parseDiagram(input: unknown): Diagram {
  let raw = input;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return emptyDiagram();
    }
  }
  const data = asRecord(raw);
  const nodes = (Array.isArray(data.nodes) ? data.nodes : [])
    .map((node, index) => parseNode(node, index))
    .filter((node): node is DiagramNode => node !== null);
  const uniqueNodes = [...new Map(nodes.map((node) => [node.id, node])).values()];
  const ids = new Set(uniqueNodes.map((node) => node.id));
  const edges = (Array.isArray(data.edges) ? data.edges : [])
    .map((edge) => parseEdge(edge, ids))
    .filter((edge): edge is DiagramEdge => edge !== null);
  const uniqueEdges = [...new Map(edges.map((edge) => [`${edge.source}->${edge.target}`, edge])).values()];
  return { schemaVersion: DIAGRAM_SCHEMA_VERSION, nodes: uniqueNodes, edges: uniqueEdges };
}

/** Starter diagram when opening an empty editor: Users → Load balancer → Server → Database */
export function starterDiagram(): Diagram {
  const make = (id: string, componentId: string, x: number, y = 0) => {
    const component = findComponent(componentId) ?? getBasicComponent('server');
    return createNode(component, { x, y }, id);
  };
  const nodes = [make('users', 'users', 0), make('router', 'load-balancer', 380), make('server', 'server', 760), make('database', 'database', 1140)];
  const edges = [
    { id: edgeId('users', 'router'), source: 'users', target: 'router' },
    { id: edgeId('router', 'server'), source: 'router', target: 'server' },
    { id: edgeId('server', 'database'), source: 'server', target: 'database' },
  ];
  return { schemaVersion: DIAGRAM_SCHEMA_VERSION, nodes, edges };
}

/** Display name of the behavior kind, e.g. "Relational DB" */
export function kindLabel(kind: ComponentKindId): string {
  return getKind(kind).label;
}
