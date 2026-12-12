// ============================================
// Data types for the time-based simulation engine.
// The engine runs in a Web Worker, so every type here must be serializable (structured clone).
// ============================================

import type { ComponentKindId, ParamValues } from '../catalog/types';
import type { LoadProfileId } from './loadProfiles';

export type { LoadProfileId } from './loadProfiles';

export const ZONES = ['a', 'b', 'c'] as const;
export type ZoneId = (typeof ZONES)[number];

/** Faults deliberately injected into a node by the user (UI in step 4) */
export interface NodeFaults {
  /** Node is down until the flag is cleared */
  killed?: boolean;
  /** Extra latency added to each request (ms) */
  addedLatencyMs?: number;
  /** Additional request failure rate (0..1) */
  failRate?: number;
}

export interface SimNodeInput {
  id: string;
  kind: ComponentKindId;
  label: string;
  /** All parameters per the kind's schema (already passed through resolveParams) */
  params: ParamValues;
  faults?: NodeFaults;
  /** Availability zone; a zone outage takes down every node in the zone */
  zone?: ZoneId;
}

export interface SimEdgeInput {
  id: string;
  source: string;
  target: string;
  /** Load-split weight when the source node is a router or traffic source */
  weight: number;
  /** Network latency of the connection (ms) */
  latencyMs: number;
}

export interface SimGraph {
  nodes: SimNodeInput[];
  edges: SimEdgeInput[];
}

/** An incident or change that happens at a simulated time (used by scripted templates) */
export type ScriptedAction = { at: number; label: string } & (
  | { type: 'kill' | 'restore'; nodeId: string }
  | { type: 'flushCache'; nodeId: string }
  | { type: 'addLatency'; nodeId: string; ms: number }
  | { type: 'clearLatency'; nodeId: string }
  | { type: 'failZone' | 'restoreZone'; zone: ZoneId }
  | { type: 'setLoadProfile'; profile: LoadProfileId }
);

export interface SimOptions {
  /** Same seed + same diagram => same result */
  seed: number;
  loadProfile?: LoadProfileId;
  failedZones?: ZoneId[];
  /** Incidents scheduled on simulated time, measured from the start */
  script?: ScriptedAction[];
}

export type SimEventKind =
  | 'crash'
  | 'restart'
  | 'fault'
  | 'recovered'
  | 'overload'
  | 'scaleOut'
  | 'scaleIn'
  | 'instancesReady'
  | 'zone'
  | 'scenario'
  | 'script';

export interface SimEvent {
  /** Increases monotonically within a run */
  id: number;
  /** Simulated time (seconds) */
  t: number;
  kind: SimEventKind;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  nodeId?: string;
}

export type NodeLiveStatus = 'idle' | 'healthy' | 'warning' | 'critical' | 'down';

export interface NodeLiveStats {
  status: NodeLiveStatus;
  /** Short warning shown on the node, e.g. "CPU saturated — queueing" */
  alert: string | null;
  /** Incoming requests per second */
  inRps: number;
  /** Successfully processed requests per second */
  okRps: number;
  /** Failed requests per second (rejected, dropped, errored) */
  errRps: number;
  /** Primary resource utilization, 0..1 */
  utilization: number;
  /** Primary resource name: CPU, Connections, Rate limit, Depth... */
  utilizationLabel: string;
  /** Number of requests waiting in the node's queue */
  queue: number;
  /** The node's own latency: wait + processing (ms), excluding downstream nodes */
  latencyMs: number;
  memoryMb?: number;
  memoryLimitMb?: number;
  instances?: number;
  pendingInstances?: number;
  /** For queues/streams: number of backlogged messages */
  backlog?: number;
}

export interface EdgeLiveStats {
  /** Requests (or messages) flowing through the connection per second */
  rps: number;
  /** Successful responses flowing back per second; 0 for async connections */
  responseRps: number;
  /** Connection from a queue/topic/stream to a consumer: no response */
  async: boolean;
}

export interface GlobalLiveStats {
  /** Successful requests per second on the client side */
  throughput: number;
  /** Requests sent by clients per second */
  offered: number;
  /** Client-side error rate, including timeouts (0..1) */
  errorRate: number;
  avgLatencyMs: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  p99LatencyMs: number | null;
  /** Number of requests in flight in the system */
  inFlight: number;
}

/** A node's time-series values, compact enough to send many points per second */
export interface NodeSeriesValue {
  /** Primary resource utilization, 0..1 */
  u: number;
  /** Memory used / limit, 0..1 (only nodes with a memory model) */
  m?: number;
}

export interface SeriesPoint extends GlobalLiveStats {
  /** Simulated time (seconds) */
  t: number;
  /** Keyed by node id; excludes traffic sources */
  nodes: Record<string, NodeSeriesValue>;
}

export interface SimSnapshot {
  /** Elapsed simulated time (seconds) */
  time: number;
  global: GlobalLiveStats;
  nodes: Record<string, NodeLiveStats>;
  edges: Record<string, EdgeLiveStats>;
  /** Number of traffic sources in the diagram; 0 means there is nothing to run */
  sourceCount: number;
  loadProfile: LoadProfileId;
  /** Current load multiplier of the load profile */
  loadMultiplier: number;
  failedZones: ZoneId[];
}

// ---------- Worker protocol ----------

export type WorkerRequest =
  | { type: 'load'; graph: SimGraph; options: SimOptions }
  | { type: 'updateGraph'; graph: SimGraph }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number }
  | { type: 'setLoadProfile'; profile: LoadProfileId }
  | { type: 'setFailedZones'; zones: ZoneId[] }
  | { type: 'setPauseOnCrash'; enabled: boolean }
  /** Empty a cache/CDN right now (a one-off action, not a lasting fault) */
  | { type: 'flushCache'; nodeId: string };

export type WorkerResponse =
  | { type: 'snapshot'; snapshot: SimSnapshot; series: SeriesPoint[]; events: SimEvent[]; pausedReason?: string }
  | { type: 'error'; message: string };
