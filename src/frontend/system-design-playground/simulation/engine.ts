// ============================================
// Time-step simulation engine.
//
// A "flow" model: each tick (100 ms of simulated time) the engine
//   1. computes each node's capacity from its params (models.ts),
//   2. pushes traffic (req/s) through in topological order, applying queues / limits / routing,
//   3. accumulates end-to-end latency and error rate in reverse order,
//   4. samples some requests through the graph to estimate p50/p95/p99.
// Edges that form cycles use the previous tick's values, so the engine never hangs on a cycle.
// ============================================

import { MEMORY_KINDS, MESSAGING_KINDS, DATA_KINDS, FLUSHABLE_KINDS, queueWaitMs, specFor, type NodeSpec } from './models';
import { createRng, exponential, normal, type Rng } from './random';
import { loadMultiplier, type LoadProfileId } from './loadProfiles';
import { nodeCost, totalCost } from './cost';
import type {
  CircuitState,
  EdgeLiveStats,
  GlobalLiveStats,
  NodeLiveStats,
  NodeSeriesValue,
  NodeLiveStatus,
  SeriesPoint,
  SimEdgeInput,
  SimGraph,
  NodeFaults,
  ScriptedAction,
  SimEvent,
  SimEventKind,
  SimNodeInput,
  SimOptions,
  SimSnapshot,
  ZoneId,
} from './types';

/** Length of one simulation tick (seconds) */
export const TICK_SECONDS = 0.1;

const SAMPLES_PER_TICK = 40;
const SAMPLE_WINDOW_SECONDS = 5;
const SMOOTHING_SECONDS = 1;
const MAX_LATENCY_MS = 120_000;
const MAX_SAMPLE_DEPTH = 48;
const SCALE_OUT_COOLDOWN_SECONDS = 10;
const SCALE_IN_DELAY_SECONDS = 60;
const DEFAULT_RESTART_SECONDS = 30;
/** Requests still in the queue only hold a buffer, using less memory than requests being processed */
const QUEUED_REQUEST_MEMORY_SHARE = 0.25;
const MAX_SERIES_POINTS = 3600;
const MAX_EVENTS = 500;
/** How long without rejections before a node counts as recovered (avoids flapping notifications) */
const RECOVERY_SECONDS = 5;
/** Roughly how many seconds a flushed cache needs to warm up again (time constant) */
const CACHE_WARMUP_SECONDS = 30;
/** Share of calls a half-open circuit lets through to test the target */
const HALF_OPEN_SHARE = 0.1;
/** How long a half-open circuit tests before deciding to close or open again */
const HALF_OPEN_SECONDS = 3;
/** A circuit only opens once the connection carries at least this much traffic, so a few unlucky calls don't trip it */
const BREAKER_MIN_RPS = 1;
/** Value of the load balancer's "algorithm" parameter for least connections (0 = round robin) */
const LEAST_CONNECTIONS_ALGORITHM = 1;
/** Highest share of replica lag compared with the idle lag (the primary at 98% busy) */
const MAX_PRIMARY_BUSY = 0.98;
const FAIL = -1;

const SMOOTH_ALPHA = 1 - Math.exp(-TICK_SECONDS / SMOOTHING_SECONDS);

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

interface Smoothed {
  inRps: number;
  okRps: number;
  errRps: number;
  rejectRps: number;
  util: number;
  /** Messages in/out per second (queue, stream) */
  inflowRps: number;
  drainRps: number;
  /** Failed messages delivered again per second (queue) */
  redeliveryRps: number;
}

interface RuntimeEdge {
  input: SimEdgeInput;
  from: RuntimeNode;
  to: RuntimeNode;
  /** Target precedes source in topological order (cycle) => use the previous tick's traffic */
  lagged: boolean;
  flow: number;
  prevFlow: number;
  /** Probability that a request passing through the source node takes this edge */
  callProb: number;
  /** Whether an error at the target node fails the whole request (false for the cache in the cache-aside pattern) */
  hard: boolean;
  /** This consumer's message backlog (event stream) */
  lag: number;
  smoothRps: number;
  smoothResponseRps: number;
  /** Least connections: smoothed share of the router's traffic */
  lcShare: number;
  /** Retry attempts sent this tick (req/s, included in flow) */
  retryFlow: number;
  /** Calls failed fast by an open circuit this tick (req/s, not in flow) */
  shortCircuitFlow: number;
  smoothRetryRps: number;
  smoothShortCircuitRps: number;
  circuit: CircuitState;
  /** When the open circuit turns half-open, or when the half-open test ends */
  circuitUntil: number;
  /** Smoothed share of failed attempts while closed */
  circuitFailure: number;
  /** Half-open test: sum and count of failure shares */
  probeFailure: number;
  probeTicks: number;
}

/** What a caller sees when it calls through a connection, given the target's state and the connection's policy */
interface CallOutcome {
  /** Requests sent to the target per call, retries included (0 when the circuit is open) */
  attempts: number;
  /** Share of calls that end in an error after all retries */
  err: number;
  /** Mean time a call takes, retries and backoff included (ms) */
  latency: number;
  /** Share of calls not completed this tick */
  notDone: number;
  /** Share of single attempts that fail or time out - what a circuit breaker measures */
  attemptFailure: number;
  /** Share of calls let through by the circuit breaker */
  pass: number;
}

/** Messages that failed and will become visible again in the queue */
interface MessageBatch {
  readyAt: number;
  normal: number;
  /** Poison messages: fail on every delivery */
  poison: number;
  /** Deliveries so far */
  receives: number;
}

interface RuntimeNode {
  input: SimNodeInput;
  isSource: boolean;
  isMessaging: boolean;
  order: number;
  out: RuntimeEdge[];
  in: RuntimeEdge[];
  spec: NodeSpec;
  // State kept across ticks
  queue: number;
  down: boolean;
  downUntil: number;
  downReason: string | null;
  /** Reason the node is forced down (kill, zone outage); null if not */
  forcedReason: string | null;
  overloaded: boolean;
  calmSince: number | null;
  /** 0 = cache just flushed, 1 = fully warm; multiplied into the cache/CDN hit ratio */
  cacheWarmth: number;
  /** Number of requests in process (smoothed) - used by the memory model */
  activeEstimate: number;
  instances: number;
  pending: Array<{ readyAt: number; count: number }>;
  lastScaleAt: number;
  lowSince: number | null;
  crashAlertUntil: number;
  warm: number;
  idleSince: number | null;
  // Values computed within the tick
  lambda: number;
  okRate: number;
  errRate: number;
  rejectRate: number;
  errorFraction: number;
  utilization: number;
  waitMs: number;
  /** Smoothed load / capacity ratio - used in the wait-time formula so it doesn't jitter with per-tick noise */
  loadRatio: number;
  /** Smoothed end-to-end latency - used by traffic sources for the closed loop */
  latencyEstimateMs: number;
  ownMs: number;
  totalMs: number;
  totalErr: number;
  /**
   * Fraction of requests entering the node that complete successfully this tick (including downstream nodes).
   * Differs from 1 - totalErr: requests still queued have not failed but are not done either.
   */
  totalDone: number;
  downstreamMs: number;
  coldFraction: number;
  memoryMb: number;
  memoryLimitMb: number;
  inflowRate: number;
  drainRate: number;
  /** Rate limiter: tokens left in the bucket */
  tokens: number;
  /** Queue: failed messages waiting for their visibility timeout, then waiting for redelivery */
  invisible: MessageBatch[];
  ready: MessageBatch[];
  /** Queue: messages in `invisible` + `ready` */
  pendingRetry: number;
  redeliveryRate: number;
  deadLetters: number;
  /** Whether "messages keep coming back" has been reported (queue without a dead-letter queue) */
  loopReported: boolean;
  /** Relational DB with replicas */
  replicaLagMs: number;
  staleReadRatio: number;
  smooth: Smoothed;
}

interface Sample {
  t: number;
  latencyMs: number;
  /** 0 = success, 1 = client-side timeout, 2 = error */
  outcome: 0 | 1 | 2;
}

function emptySmooth(): Smoothed {
  return { inRps: 0, okRps: 0, errRps: 0, rejectRps: 0, util: 0, inflowRps: 0, drainRps: 0, redeliveryRps: 0 };
}

function percentile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[index];
}

export class SimulationEngine {
  private readonly rng: Rng;
  private nodes = new Map<string, RuntimeNode>();
  private order: RuntimeNode[] = [];
  private edges: RuntimeEdge[] = [];
  private sources: RuntimeNode[] = [];
  private tick = 0;
  private samples: Sample[] = [];
  private sampleHead = 0;
  private globalSmooth = { offered: 0, failed: 0, completed: 0, inFlight: 0 };
  private series: SeriesPoint[] = [];
  private seriesCursor = 0;
  private events: SimEvent[] = [];
  private eventCursor = 0;
  private nextEventId = 1;
  private crashes = 0;
  private loadProfile: LoadProfileId = 'baseline';
  private loadProfileStart = 0;
  private failedZones = new Set<ZoneId>();
  private script: ScriptedAction[] = [];
  private scriptCursor = 0;
  /** Faults injected by the script, layered on top of user-injected faults */
  private scriptFaults = new Map<string, NodeFaults>();

  constructor(graph: SimGraph, options: SimOptions) {
    this.rng = createRng(options.seed);
    this.loadProfile = options.loadProfile ?? 'baseline';
    this.failedZones = new Set(options.failedZones ?? []);
    this.script = [...(options.script ?? [])].sort((a, b) => a.at - b.at);
    this.updateGraph(graph);
  }

  /** Number of node crashes since the run started - used by the worker for the "stop on first crash" option */
  get crashCount(): number {
    return this.crashes;
  }

  /** Change the load profile; the profile starts from the current time */
  setLoadProfile(profile: LoadProfileId): void {
    if (profile === this.loadProfile) return;
    this.loadProfile = profile;
    this.loadProfileStart = this.time;
    this.emit('scenario', 'info', `Scenario changed: ${profile}`);
  }

  /**
   * Empty a cache or CDN now: every lookup misses, then it warms up again as requests write data back.
   * Returns false when the node does not exist or is not a cache/CDN.
   */
  flushCache(nodeId: string): boolean {
    const node = this.nodes.get(nodeId);
    if (!node || !FLUSHABLE_KINDS.has(node.input.kind)) return false;
    node.cacheWarmth = 0;
    this.emit('fault', 'warning', `${node.input.label} flushed — cache is cold`, nodeId);
    return true;
  }

  setFailedZones(zones: ZoneId[]): void {
    const next = new Set(zones);
    for (const zone of next) {
      if (!this.failedZones.has(zone)) this.emit('zone', 'critical', `Zone ${zone.toUpperCase()} outage started`);
    }
    for (const zone of this.failedZones) {
      if (!next.has(zone)) this.emit('zone', 'info', `Zone ${zone.toUpperCase()} restored`);
    }
    this.failedZones = next;
  }

  /** New events since the previous call */
  drainEvents(): SimEvent[] {
    const events = this.events.slice(this.eventCursor);
    this.eventCursor = this.events.length;
    return events;
  }

  private emit(kind: SimEventKind, severity: SimEvent['severity'], message: string, nodeId?: string): void {
    this.events.push({ id: this.nextEventId++, t: Math.round(this.time * 10) / 10, kind, severity, message, ...(nodeId ? { nodeId } : {}) });
    if (this.events.length > MAX_EVENTS) {
      const drop = this.events.length - MAX_EVENTS;
      this.events.splice(0, drop);
      this.eventCursor = Math.max(0, this.eventCursor - drop);
    }
  }

  private faultsOf(node: RuntimeNode): NodeFaults | undefined {
    const scripted = this.scriptFaults.get(node.input.id);
    const own = node.input.faults;
    if (!scripted) return own;
    if (!own) return scripted;
    return {
      killed: Boolean(own.killed || scripted.killed),
      addedLatencyMs: (own.addedLatencyMs ?? 0) + (scripted.addedLatencyMs ?? 0),
      failRate: Math.max(own.failRate ?? 0, scripted.failRate ?? 0),
    };
  }

  /** Run scripted actions that are due */
  private runScript(t: number): void {
    while (this.scriptCursor < this.script.length && this.script[this.scriptCursor].at <= t + 1e-9) {
      const action = this.script[this.scriptCursor++];
      this.emit('script', 'warning', action.label, 'nodeId' in action ? action.nodeId : undefined);
      switch (action.type) {
        case 'kill':
          this.scriptFaults.set(action.nodeId, { ...this.scriptFaults.get(action.nodeId), killed: true });
          break;
        case 'restore': {
          const current = this.scriptFaults.get(action.nodeId);
          if (current) this.scriptFaults.set(action.nodeId, { ...current, killed: false });
          break;
        }
        case 'addLatency':
          this.scriptFaults.set(action.nodeId, { ...this.scriptFaults.get(action.nodeId), addedLatencyMs: action.ms });
          break;
        case 'clearLatency': {
          const current = this.scriptFaults.get(action.nodeId);
          if (current) this.scriptFaults.set(action.nodeId, { ...current, addedLatencyMs: 0 });
          break;
        }
        case 'flushCache': {
          const node = this.nodes.get(action.nodeId);
          if (node) node.cacheWarmth = 0;
          break;
        }
        case 'failZone':
          this.setFailedZones([...this.failedZones, action.zone]);
          break;
        case 'restoreZone':
          this.setFailedZones([...this.failedZones].filter((zone) => zone !== action.zone));
          break;
        case 'setLoadProfile':
          this.setLoadProfile(action.profile);
          break;
      }
    }
  }

  private currentLoadMultiplier(): number {
    return loadMultiplier(this.loadProfile, this.time - this.loadProfileStart);
  }

  /** Elapsed simulated time (seconds) */
  get time(): number {
    return this.tick * TICK_SECONDS;
  }

  /**
   * Update the diagram while running. Nodes that keep the same id and kind keep their state
   * (queue, instances, crashes...); new nodes start from an empty state.
   */
  updateGraph(graph: SimGraph): void {
    const previous = this.nodes;
    const next = new Map<string, RuntimeNode>();

    for (const input of graph.nodes) {
      const existing = previous.get(input.id);
      if (existing && existing.input.kind === input.kind) {
        const previousInstances = existing.input.params.instances;
        existing.input = input;
        existing.out = [];
        existing.in = [];
        if (input.kind === 'serverGroup' && input.params.instances !== previousInstances) {
          existing.instances = this.initialInstances(input);
          existing.pending = [];
        }
        next.set(input.id, existing);
      } else {
        next.set(input.id, this.createNode(input));
      }
    }

    const previousEdges = new Map(this.edges.map((edge) => [edge.input.id, edge]));
    const edges: RuntimeEdge[] = [];
    for (const input of graph.edges) {
      const from = next.get(input.source);
      const to = next.get(input.target);
      if (!from || !to || from === to) continue;
      const old = previousEdges.get(input.id);
      const keepState = old && old.input.source === input.source && old.input.target === input.target;
      const edge: RuntimeEdge = {
        input,
        from,
        to,
        lagged: false,
        flow: keepState ? old.flow : 0,
        prevFlow: keepState ? old.prevFlow : 0,
        callProb: 0,
        hard: true,
        lag: keepState ? old.lag : 0,
        smoothRps: keepState ? old.smoothRps : 0,
        smoothResponseRps: keepState ? old.smoothResponseRps : 0,
        lcShare: keepState ? old.lcShare : 0,
        retryFlow: 0,
        shortCircuitFlow: 0,
        smoothRetryRps: keepState ? old.smoothRetryRps : 0,
        smoothShortCircuitRps: keepState ? old.smoothShortCircuitRps : 0,
        // A circuit breaker that was removed or added starts closed
        circuit: keepState && (input.breakerErrorPct ?? 0) > 0 ? old.circuit : 'closed',
        circuitUntil: keepState ? old.circuitUntil : 0,
        circuitFailure: keepState ? old.circuitFailure : 0,
        probeFailure: keepState ? old.probeFailure : 0,
        probeTicks: keepState ? old.probeTicks : 0,
      };
      from.out.push(edge);
      to.in.push(edge);
      edges.push(edge);
    }

    this.nodes = next;
    this.edges = edges;
    this.sources = [...next.values()].filter((node) => node.isSource);
    this.buildOrder();
  }

  /** Run one simulation tick */
  step(): void {
    const t = this.time;
    this.runScript(t);
    this.lifecycle(t);

    for (const edge of this.edges) {
      edge.prevFlow = edge.flow;
      edge.flow = 0;
      edge.retryFlow = 0;
      edge.shortCircuitFlow = 0;
    }

    const totalUsers = this.sources.reduce((sum, node) => sum + node.input.params.users, 0);
    for (const node of this.order) {
      node.spec = specFor(node.input.kind, node.input.params, {
        downstreamMs: node.downstreamMs,
        instances: node.instances,
        totalUsers,
        lastLambda: node.lambda,
        coldFraction: node.coldFraction,
      });
      if (node.spec.routing === 'cache' || node.spec.routing === 'cdn') {
        // A flushed cache misses everything, then warms up as requests write data back
        node.spec.hitRatio *= node.cacheWarmth;
        if (node.cacheWarmth < 1) {
          node.cacheWarmth = Math.min(1, node.cacheWarmth + (1 - node.cacheWarmth) * (TICK_SECONDS / CACHE_WARMUP_SECONDS) + 1e-4);
        }
      }
    }

    for (const node of this.order) {
      const lambda = node.isSource ? this.sourceRate(node) : this.incomingRate(node);
      this.process(node, lambda, t);
    }

    for (let i = this.order.length - 1; i >= 0; i--) {
      this.computeTotals(this.order[i]);
    }
    this.updateCircuits(t);

    this.collectSamples(t);
    this.smoothAll();
    this.detectOverload(t);

    this.tick += 1;
    if (Math.floor(this.time + 1e-9) > Math.floor(t + 1e-9)) {
      this.pushSeriesPoint();
    }
  }

  snapshot(): SimSnapshot {
    const nodes: Record<string, NodeLiveStats> = {};
    for (const node of this.order) {
      nodes[node.input.id] = this.nodeStats(node);
    }
    const edges: Record<string, EdgeLiveStats> = {};
    for (const edge of this.edges) {
      edges[edge.input.id] = {
        rps: edge.smoothRps,
        responseRps: edge.smoothResponseRps,
        async: edge.from.isMessaging,
        retryRps: edge.smoothRetryRps,
        shortCircuitRps: edge.smoothShortCircuitRps,
        ...((edge.input.breakerErrorPct ?? 0) > 0 && !edge.from.isMessaging ? { circuit: edge.circuit } : {}),
      };
    }
    return {
      time: this.time,
      global: this.globalStats(),
      nodes,
      edges,
      sourceCount: this.sources.length,
      loadProfile: this.loadProfile,
      loadMultiplier: this.currentLoadMultiplier(),
      failedZones: [...this.failedZones].sort(),
    };
  }

  /** Time-series points (one per simulated second) not yet drained */
  drainSeries(): SeriesPoint[] {
    const points = this.series.slice(this.seriesCursor);
    this.seriesCursor = this.series.length;
    return points;
  }

  // ---------- Graph construction ----------

  private initialInstances(input: SimNodeInput): number {
    const p = input.params;
    return Math.min(p.maxInstances, Math.max(p.minInstances, p.instances));
  }

  private createNode(input: SimNodeInput): RuntimeNode {
    return {
      input,
      isSource: input.kind === 'trafficSource',
      isMessaging: MESSAGING_KINDS.has(input.kind),
      order: 0,
      out: [],
      in: [],
      spec: specFor(input.kind, input.params, {
        downstreamMs: 0,
        instances: input.kind === 'serverGroup' ? this.initialInstances(input) : 1,
        totalUsers: 0,
        lastLambda: 0,
        coldFraction: 0,
      }),
      queue: 0,
      down: false,
      downUntil: 0,
      downReason: null,
      forcedReason: null,
      overloaded: false,
      calmSince: null,
      cacheWarmth: 1,
      activeEstimate: 0,
      instances: input.kind === 'serverGroup' ? this.initialInstances(input) : 1,
      pending: [],
      lastScaleAt: -Infinity,
      lowSince: null,
      crashAlertUntil: -Infinity,
      warm: 0,
      idleSince: null,
      lambda: 0,
      okRate: 0,
      errRate: 0,
      rejectRate: 0,
      errorFraction: 0,
      utilization: 0,
      waitMs: 0,
      loadRatio: 0,
      latencyEstimateMs: 0,
      ownMs: 0,
      totalMs: 0,
      totalErr: 0,
      totalDone: 0,
      downstreamMs: 0,
      coldFraction: 0,
      memoryMb: 0,
      memoryLimitMb: 0,
      inflowRate: 0,
      drainRate: 0,
      tokens: input.params.burst ?? 0,
      invisible: [],
      ready: [],
      pendingRetry: 0,
      redeliveryRate: 0,
      deadLetters: 0,
      loopReported: false,
      replicaLagMs: 0,
      staleReadRatio: 0,
      smooth: emptySmooth(),
    };
  }

  /** Topological order via DFS (starting from traffic sources); back edges are marked lagged */
  private buildOrder(): void {
    const visited = new Set<RuntimeNode>();
    const postOrder: RuntimeNode[] = [];
    const visit = (root: RuntimeNode) => {
      // Iterative DFS so long diagrams don't overflow the stack
      const stack: Array<{ node: RuntimeNode; next: number }> = [{ node: root, next: 0 }];
      visited.add(root);
      while (stack.length > 0) {
        const frame = stack[stack.length - 1];
        if (frame.next < frame.node.out.length) {
          const child = frame.node.out[frame.next++].to;
          if (!visited.has(child)) {
            visited.add(child);
            stack.push({ node: child, next: 0 });
          }
        } else {
          postOrder.push(frame.node);
          stack.pop();
        }
      }
    };

    const all = [...this.nodes.values()];
    for (const node of all) if (node.isSource && !visited.has(node)) visit(node);
    for (const node of all) if (!visited.has(node)) visit(node);

    this.order = postOrder.reverse();
    this.order.forEach((node, index) => {
      node.order = index;
    });
    for (const edge of this.edges) {
      edge.lagged = edge.to.order <= edge.from.order;
    }
  }

  // ---------- Lifecycle: restart, autoscale ----------

  private lifecycle(t: number): void {
    for (const node of this.order) {
      if (node.down && node.forcedReason === null && t >= node.downUntil) {
        node.down = false;
        node.downReason = null;
        node.queue = 0;
        // A fresh process knows nothing about downstream latency; reusing the old value would make it "crash again" immediately from a wrong memory estimate
        node.downstreamMs = 0;
        node.activeEstimate = 0;
        this.emit('restart', 'info', `${node.input.label} restarted`, node.input.id);
      }
      if (node.input.kind === 'serverGroup') {
        this.autoscale(node, t);
      }
    }
  }

  private autoscale(node: RuntimeNode, t: number): void {
    const p = node.input.params;
    const ready = node.pending.filter((batch) => batch.readyAt <= t);
    if (ready.length > 0) {
      const count = ready.reduce((sum, batch) => sum + batch.count, 0);
      node.instances += count;
      node.pending = node.pending.filter((batch) => batch.readyAt > t);
      this.emit('instancesReady', 'info', `${node.input.label}: ${count} instance${count > 1 ? 's' : ''} ready (${node.instances} running)`, node.input.id);
    }
    if (node.down) return;

    const target = p.scaleOutCpuPct / 100;
    const pendingCount = node.pending.reduce((sum, batch) => sum + batch.count, 0);
    const util = node.smooth.util;
    const starved = node.instances === 0 && node.lambda > 0;

    if ((util > target || starved) && node.instances + pendingCount < p.maxInstances && t - node.lastScaleAt >= SCALE_OUT_COOLDOWN_SECONDS) {
      // Instances still starting count toward capacity to avoid over-scaling while waiting
      const desired = Math.max(Math.ceil((Math.max(node.instances, 1) * Math.max(util, target)) / target), node.instances + 1);
      const add = Math.min(p.maxInstances - node.instances - pendingCount, desired - node.instances - pendingCount);
      if (add > 0) {
        node.pending.push({ readyAt: t + p.instanceStartSec, count: add });
        node.lastScaleAt = t;
        this.emit('scaleOut', 'info', `${node.input.label} scaling out: +${add} (ready in ${p.instanceStartSec}s)`, node.input.id);
      }
      node.lowSince = null;
      return;
    }

    const floor = node.lambda > 0 ? Math.max(1, p.minInstances) : p.minInstances;
    if (util < target / 2 && pendingCount === 0 && node.instances > floor) {
      if (node.lowSince === null) node.lowSince = t;
      if (t - node.lowSince >= SCALE_IN_DELAY_SECONDS) {
        node.instances -= 1;
        node.lowSince = t;
        this.emit('scaleIn', 'info', `${node.input.label} scaled in to ${node.instances}`, node.input.id);
      }
    } else {
      node.lowSince = null;
    }
  }

  private setDown(node: RuntimeNode, reason: string, until: number): void {
    node.down = true;
    node.downReason = reason;
    node.downUntil = until;
    node.queue = 0;
  }

  // ---------- Traffic ----------

  private incomingRate(node: RuntimeNode): number {
    let rate = 0;
    for (const edge of node.in) rate += edge.lagged ? edge.prevFlow : edge.flow;
    return rate;
  }

  /** Closed-loop traffic source: each user has only one outstanding request */
  private sourceRate(node: RuntimeNode): number {
    const p = node.input.params;
    const multiplier = this.currentLoadMultiplier();
    const latencyMs = Math.min(Math.max(node.latencyEstimateMs, 1), p.timeoutMs);
    // The load profile scales both user count and target rate: a crowd means more people, not just more requests
    const closedLoopLimit = (p.users * multiplier) / (latencyMs / 1000);
    const rate = Math.min(p.requestsPerSecond * multiplier, closedLoopLimit);
    // Poisson-style fluctuation: requests per tick vary around the expected value
    const expected = rate * TICK_SECONDS;
    const sd = Math.min(0.5, 1 / Math.sqrt(Math.max(expected, 1)));
    return Math.max(0, rate * (1 + sd * normal(this.rng)));
  }

  private process(node: RuntimeNode, lambda: number, t: number): void {
    node.lambda = lambda;
    const faults = this.faultsOf(node);

    const zone = node.input.zone;
    const forced = faults?.killed
      ? 'Killed (fault injection)'
      : zone && this.failedZones.has(zone)
        ? `Zone ${zone.toUpperCase()} outage`
        : null;
    if (forced !== node.forcedReason) {
      if (forced) {
        this.setDown(node, forced, Infinity);
        this.emit('fault', 'critical', `${node.input.label}: ${forced.toLowerCase()}`, node.input.id);
      } else {
        node.down = false;
        node.downReason = null;
        node.queue = 0;
        this.emit('recovered', 'info', `${node.input.label} is back`, node.input.id);
      }
      node.forcedReason = forced;
    }

    if (node.down) {
      node.okRate = 0;
      node.errRate = lambda;
      node.rejectRate = lambda;
      node.errorFraction = 1;
      node.utilization = 0;
      node.waitMs = 0;
      node.ownMs = 0;
      node.memoryMb = 0;
      return;
    }

    if (node.isSource) {
      node.okRate = lambda;
      node.errRate = 0;
      node.rejectRate = 0;
      node.errorFraction = 0;
      node.waitMs = 0;
      node.ownMs = 0;
      const p = node.input.params;
      node.utilization = clamp01((lambda * Math.min(node.totalMs, p.timeoutMs)) / 1000 / Math.max(p.users, 1));
      this.route(node, lambda);
      return;
    }

    if (node.isMessaging) {
      this.processMessaging(node, lambda);
      return;
    }

    const spec = node.spec;
    const arrivals = lambda * TICK_SECONDS;
    let accepted = arrivals;
    let rejected = 0;
    let connectionUtil = 0;

    if (Number.isFinite(spec.connectionLimit)) {
      const concurrency = (lambda * (spec.serviceMs + node.downstreamMs)) / 1000;
      connectionUtil = concurrency / spec.connectionLimit;
      if (concurrency > spec.connectionLimit) {
        accepted = arrivals * (spec.connectionLimit / concurrency);
        rejected += arrivals - accepted;
      }
    }

    if (node.input.kind === 'serverlessFunction') {
      this.updateWarmPool(node, lambda, arrivals, t);
      spec.extraProb = node.coldFraction;
    }

    let served: number;
    if (spec.mode === 'infinite') {
      served = accepted;
    } else if (spec.mode === 'throttle') {
      if (spec.burst > 0) {
        // Token bucket: refills at the rate limit, holds up to `burst` spare requests for short spikes
        const refill = spec.mu * TICK_SECONDS;
        node.tokens = Math.min(spec.burst + refill, node.tokens + refill);
        served = Math.min(accepted, node.tokens);
        node.tokens -= served;
      } else {
        served = Math.min(accepted, spec.mu * TICK_SECONDS);
      }
      rejected += accepted - served;
    } else {
      const total = node.queue + accepted;
      served = Math.min(total, spec.mu * TICK_SECONDS);
      let waiting = total - served;
      if (waiting > spec.queueCap) {
        rejected += waiting - spec.queueCap;
        waiting = spec.queueCap;
      }
      node.queue = waiting;
    }

    const failRate = clamp01(spec.failRate + (faults?.failRate ?? 0));
    let failed = served * failRate;
    let ok = served - failed;

    let util: number;
    if (spec.mode === 'infinite') {
      util = 0;
    } else if (!(spec.mu > 0)) {
      util = arrivals > 0 || node.queue > 0 ? 1 : 0;
    } else if (spec.mode === 'queue' && node.queue > 0.5) {
      util = 1;
    } else {
      util = served / (spec.mu * TICK_SECONDS);
    }
    node.utilization = clamp01(Math.max(util, connectionUtil));

    const unroutable = this.route(node, ok / TICK_SECONDS) * TICK_SECONDS;
    ok -= unroutable;
    failed += unroutable;

    const instantLoad = spec.mu > 0 ? clamp01(served / (spec.mu * TICK_SECONDS)) : 1;
    node.loadRatio += SMOOTH_ALPHA * (instantLoad - node.loadRatio);
    const queueDelayMs = spec.mode === 'queue' ? (node.queue / Math.max(spec.mu, 1e-9)) * 1000 : 0;
    const contentionMs = spec.mode === 'infinite' ? 0 : queueWaitMs(node.loadRatio, spec.servers, spec.serviceMs);
    node.waitMs = Math.min(MAX_LATENCY_MS, contentionMs + queueDelayMs);
    node.ownMs = node.waitMs + spec.serviceMs + spec.extraProb * spec.extraMs + (faults?.addedLatencyMs ?? 0);

    let lost = 0;
    if (MEMORY_KINDS.has(node.input.kind)) {
      lost = this.updateMemory(node, ok / TICK_SECONDS, t);
      if (lost > 0) {
        // Crash: every request inside the node is lost, nothing continues downstream
        this.clearOutflows(node);
        ok = 0;
      }
    }

    node.okRate = ok / TICK_SECONDS;
    node.rejectRate = rejected / TICK_SECONDS;
    node.errRate = (rejected + failed + lost) / TICK_SECONDS;
    node.errorFraction = arrivals > 0 ? clamp01((rejected + failed + lost) / arrivals) : failRate;
    if (lost > 0) node.errorFraction = 1;
    if (node.input.kind === 'relationalDb') this.updateReplicaLag(node);
  }

  /**
   * Replicas apply the primary's changes a little later. The busier the primary, the further behind they fall.
   * A read that arrives readAfterWriteMs after the user's own write sees stale data if a replica serves it while
   * the lag is longer than that (lag treated as exponentially distributed around its mean).
   */
  private updateReplicaLag(node: RuntimeNode): void {
    const p = node.input.params;
    if (!(p.readReplicas > 0)) {
      node.replicaLagMs = 0;
      node.staleReadRatio = 0;
      return;
    }
    const busy = Math.min(node.loadRatio, MAX_PRIMARY_BUSY);
    node.replicaLagMs = p.replicaLagMs / (1 - busy);
    const replicaShare = p.readReplicas / (1 + p.readReplicas);
    node.staleReadRatio = node.replicaLagMs > 0 ? replicaShare * Math.exp(-p.readAfterWriteMs / node.replicaLagMs) : 0;
  }

  /** Serverless: new instances must cold start; instances idle too long are reclaimed */
  private updateWarmPool(node: RuntimeNode, lambda: number, arrivals: number, t: number): void {
    const p = node.input.params;
    const needed = Math.min(p.maxConcurrency, (lambda * (p.durationMs + node.downstreamMs)) / 1000);
    if (needed > node.warm) {
      const newInstances = needed - node.warm;
      node.coldFraction = arrivals > 0 ? clamp01(newInstances / arrivals) : 0;
      node.warm = needed;
      node.idleSince = null;
      return;
    }
    node.coldFraction = 0;
    if (needed < node.warm) {
      if (node.idleSince === null) node.idleSince = t;
      if (t - node.idleSince >= p.idleTimeoutSec) {
        node.warm = needed;
        node.idleSince = null;
      }
    } else {
      node.idleSince = null;
    }
  }

  /** Memory = base + memory/request × requests inside the node. Exceeding RAM crashes it. Returns the number of requests lost to the crash. */
  private updateMemory(node: RuntimeNode, okRate: number, t: number): number {
    const p = node.input.params;
    // In-process requests don't jump instantly when downstream latency rises: they build up gradually (~1 s smoothing)
    const targetActive = (okRate * (node.spec.serviceMs + node.downstreamMs)) / 1000;
    node.activeEstimate += SMOOTH_ALPHA * (targetActive - node.activeEstimate);
    const active = node.activeEstimate;
    const inFlight = node.queue + active;
    const instances = node.input.kind === 'serverGroup' ? Math.max(1, node.instances) : 1;
    const weighted = active + node.queue * QUEUED_REQUEST_MEMORY_SHARE;
    node.memoryMb = p.baseMemoryMb + (p.memoryMbPerRequest * weighted) / instances;
    node.memoryLimitMb = p.ramGb * 1024;
    if (node.memoryMb <= node.memoryLimitMb) return 0;

    const lost = inFlight;
    if (node.input.kind === 'serverGroup') {
      if (node.instances > 0) node.pending.push({ readyAt: t + p.instanceStartSec, count: node.instances });
      this.crashes += 1;
      this.emit('crash', 'critical', `${node.input.label}: ${node.instances} instance${node.instances === 1 ? '' : 's'} ran out of memory and crashed`, node.input.id);
      node.instances = 0;
      node.queue = 0;
      node.activeEstimate = 0;
      node.crashAlertUntil = t + Math.max(p.instanceStartSec, 5);
    } else {
      const restart = node.input.kind === 'server' ? p.autoRestartSec : DEFAULT_RESTART_SECONDS;
      this.setDown(node, 'Out of memory — crashed', restart > 0 ? t + restart : Infinity);
      this.crashes += 1;
      this.emit(
        'crash',
        'critical',
        `${node.input.label} ran out of memory and crashed${restart > 0 ? ` (restarting in ${restart}s)` : ' (no auto-restart)'}`,
        node.input.id
      );
    }
    node.memoryMb = node.memoryLimitMb;
    return Math.max(lost, 1e-9);
  }

  private clearOutflows(node: RuntimeNode): void {
    for (const edge of node.out) edge.flow = 0;
  }

  /**
   * Split the node's successful traffic across its outgoing edges.
   * Returns the traffic with no receiving target (req/s) - this counts as errors.
   */
  private route(node: RuntimeNode, okRate: number): number {
    const spec = node.spec;
    switch (spec.routing) {
      case 'split':
      case 'cdn': {
        const share = spec.routing === 'cdn' ? 1 - spec.hitRatio : 1;
        // Routers skip dead targets (health check); clients don't know which targets are dead
        const targets = node.out.filter((edge) => node.isSource || !edge.to.down);
        const totalWeight = targets.reduce((sum, edge) => sum + Math.max(edge.input.weight, 0), 0);
        for (const edge of node.out) edge.callProb = 0;
        if (targets.length === 0 || totalWeight <= 0) {
          if (node.isSource || spec.routing === 'cdn') return 0;
          return node.out.length > 0 || okRate > 0 ? okRate : 0;
        }
        const leastConnections =
          node.input.kind === 'loadBalancer' && node.input.params.algorithm === LEAST_CONNECTIONS_ALGORITHM;
        if (leastConnections) this.leastConnectionShares(targets);
        for (const edge of targets) {
          edge.callProb = leastConnections ? edge.lcShare : Math.max(edge.input.weight, 0) / totalWeight;
          this.send(edge, okRate * share * edge.callProb);
        }
        return 0;
      }
      case 'callAll':
      case 'cache': {
        this.assignCallProbabilities(node);
        for (const edge of node.out) this.send(edge, okRate * edge.callProb);
        return 0;
      }
      default:
        return 0;
    }
  }

  /** Put `calls` per second on the connection; retries add attempts, an open circuit holds calls back */
  private send(edge: RuntimeEdge, calls: number): void {
    if (!(calls > 0)) return;
    const outcome = this.callOutcome(edge);
    edge.flow += calls * outcome.attempts;
    edge.retryFlow += calls * Math.max(0, outcome.attempts - outcome.pass);
    edge.shortCircuitFlow += calls * (1 - outcome.pass);
  }

  /**
   * Least connections: each new request goes to the target with the fewest open requests. In steady state that
   * keeps open requests equal across targets, so each target's share is proportional to weight / latency:
   * a target that slows down (busy, small, injected latency) gets less. Smoothed to avoid flapping.
   */
  private leastConnectionShares(targets: RuntimeEdge[]): void {
    const desired = targets.map((edge) => Math.max(edge.input.weight, 0) / Math.max(1, edge.input.latencyMs + edge.to.totalMs));
    const total = desired.reduce((sum, value) => sum + value, 0);
    let sum = 0;
    targets.forEach((edge, i) => {
      const target = total > 0 ? desired[i] / total : 1 / targets.length;
      edge.lcShare = edge.lcShare > 0 ? edge.lcShare + SMOOTH_ALPHA * (target - edge.lcShare) : target;
      sum += edge.lcShare;
    });
    for (const edge of targets) edge.lcShare = sum > 0 ? edge.lcShare / sum : 1 / targets.length;
  }

  private circuitPass(edge: RuntimeEdge): number {
    if (edge.circuit === 'open') return 0;
    if (edge.circuit === 'halfOpen') return HALF_OPEN_SHARE;
    return 1;
  }

  /**
   * Expected result of one call through the connection.
   * A single attempt fails when the target errors or answers later than the timeout (latency treated as
   * exponential around the target's mean). Failed attempts are retried with exponential backoff; every retry is
   * one more request for the target. Without a policy this is exactly the target's own error and latency.
   */
  private callOutcome(edge: RuntimeEdge): CallOutcome {
    const policy = edge.input;
    const target = edge.to;
    const latencyMs = policy.latencyMs + target.totalMs;
    const timeoutMs = policy.timeoutMs && policy.timeoutMs > 0 ? policy.timeoutMs : Infinity;
    const timedOut = Number.isFinite(timeoutMs) && latencyMs > 0 ? Math.exp(-timeoutMs / latencyMs) : 0;
    const attemptFailure = 1 - (1 - target.totalErr) * (1 - timedOut);
    const retries = edge.from.isMessaging ? 0 : Math.max(0, Math.floor(policy.retries ?? 0));
    const backoffMs = Math.max(0, policy.backoffMs ?? 0);
    const attemptMs = Math.min(latencyMs, timeoutMs);

    let reach = 1;
    let attempts = 0;
    let latency = 0;
    for (let k = 0; k <= retries; k++) {
      if (k > 0) {
        reach *= attemptFailure;
        latency += reach * backoffMs * 2 ** (k - 1);
      }
      attempts += reach;
      latency += reach * attemptMs;
    }
    const err = reach * attemptFailure;
    const withPolicy = retries > 0 || Number.isFinite(timeoutMs);
    const notDone = withPolicy ? Math.max(err, (1 - target.totalDone) * reach) : 1 - target.totalDone;

    const pass = this.circuitPass(edge);
    return {
      attempts: pass * attempts,
      err: 1 - pass * (1 - err),
      latency: pass * latency,
      notDone: 1 - pass * (1 - notDone),
      attemptFailure,
      pass,
    };
  }

  /**
   * Circuit breaker per connection: closed while the failure share stays under the threshold; open = fail fast
   * for breakerOpenSec; then half-open lets a few calls through and closes again only if they succeed.
   */
  private updateCircuits(t: number): void {
    for (const edge of this.edges) {
      const threshold = (edge.input.breakerErrorPct ?? 0) / 100;
      if (!(threshold > 0) || edge.from.isMessaging) {
        edge.circuit = 'closed';
        continue;
      }
      const failure = this.callOutcome(edge).attemptFailure;
      const name = `${edge.from.input.label} → ${edge.to.input.label}`;
      const openFor = Math.max(1, edge.input.breakerOpenSec ?? 10);
      switch (edge.circuit) {
        case 'closed':
          if (edge.flow > 0) edge.circuitFailure += SMOOTH_ALPHA * (failure - edge.circuitFailure);
          if (edge.smoothRps >= BREAKER_MIN_RPS && edge.circuitFailure >= threshold) {
            edge.circuit = 'open';
            edge.circuitUntil = t + openFor;
            this.emit('circuit', 'warning', `${name}: circuit opened (${Math.round(edge.circuitFailure * 100)}% of calls failing) — failing fast for ${openFor}s`, edge.to.input.id);
          }
          break;
        case 'open':
          if (t >= edge.circuitUntil) {
            edge.circuit = 'halfOpen';
            edge.circuitUntil = t + HALF_OPEN_SECONDS;
            edge.probeFailure = 0;
            edge.probeTicks = 0;
          }
          break;
        case 'halfOpen': {
          edge.probeFailure += failure;
          edge.probeTicks += 1;
          if (t < edge.circuitUntil) break;
          const measured = edge.probeTicks > 0 ? edge.probeFailure / edge.probeTicks : 0;
          if (measured < threshold) {
            edge.circuit = 'closed';
            edge.circuitFailure = measured;
            this.emit('circuit', 'info', `${name}: test calls succeeded — circuit closed`, edge.to.input.id);
          } else {
            edge.circuit = 'open';
            edge.circuitUntil = t + openFor;
            this.emit('circuit', 'warning', `${name}: test calls still failing — circuit open again`, edge.to.input.id);
          }
          break;
        }
      }
    }
  }

  /**
   * callAll: call every child node. If the node connects to both a cache and a database, it's cache-aside:
   * the database only receives cache misses, and cache errors fall back to the database instead of failing the request.
   */
  private assignCallProbabilities(node: RuntimeNode): void {
    if (node.spec.routing === 'cache') {
      for (const edge of node.out) {
        edge.callProb = 1 - node.spec.hitRatio;
        edge.hard = true;
      }
      return;
    }
    const caches = node.out.filter((edge) => edge.to.input.kind === 'cache');
    const hasData = node.out.some((edge) => DATA_KINDS.has(edge.to.input.kind));
    const cacheAside = caches.length > 0 && hasData;
    const effectiveHit = cacheAside
      ? Math.max(...caches.map((edge) => (edge.to.down ? 0 : edge.to.spec.hitRatio * (1 - edge.to.errorFraction))))
      : 0;
    for (const edge of node.out) {
      const kind = edge.to.input.kind;
      if (cacheAside && kind === 'cache') {
        edge.callProb = 1;
        edge.hard = false;
      } else if (cacheAside && DATA_KINDS.has(kind)) {
        edge.callProb = 1 - effectiveHit;
        edge.hard = true;
      } else {
        edge.callProb = 1;
        edge.hard = true;
      }
    }
  }

  /** Queue, pub/sub, event stream: producers only wait until publish completes; consumers pull messages at their own pace */
  private processMessaging(node: RuntimeNode, lambda: number): void {
    const spec = node.spec;
    const p = node.input.params;
    const faults = this.faultsOf(node);
    const arrivals = lambda * TICK_SECONDS;
    let accepted: number;
    let util: number;
    const consumers = node.out.filter((edge) => !edge.to.down);
    const consumerCapacity = (edge: RuntimeEdge) => {
      const mu = edge.to.spec.mu;
      return Number.isFinite(mu) ? Math.max(mu, 0) : 1e9;
    };

    for (const edge of node.out) edge.callProb = 0;

    if (spec.routing === 'queue') {
      this.releaseInvisible(node);
      const free = Math.max(0, p.maxDepth - node.queue - node.pendingRetry);
      accepted = Math.min(arrivals, free);
      node.queue += accepted;
      const capacity = consumers.reduce((sum, edge) => sum + consumerCapacity(edge), 0);
      const readyCount = node.ready.reduce((sum, batch) => sum + batch.normal + batch.poison, 0);
      const drainRate = Math.min((node.queue + readyCount) / TICK_SECONDS, capacity, p.maxReceivesPerSecond);
      for (const edge of consumers) {
        edge.callProb = capacity > 0 ? consumerCapacity(edge) / capacity : 0;
        edge.flow += drainRate * edge.callProb;
      }
      // Share of deliveries the consumers fail (their own errors and their downstream's)
      const consumerFailure = consumers.reduce((sum, edge) => sum + edge.callProb * edge.to.totalErr, 0);
      this.deliver(node, drainRate * TICK_SECONDS, consumerFailure, clamp01(faults?.poisonRate ?? 0));
      if (node.queue < 1e-9) node.queue = 0;
      node.drainRate = drainRate;
      util = (node.queue + node.pendingRetry) / p.maxDepth;
    } else {
      accepted = Math.min(arrivals, spec.mu * TICK_SECONDS);
      util = spec.mu > 0 ? accepted / (spec.mu * TICK_SECONDS) : 1;
      let drained = 0;
      let maxLag = 0;
      for (const edge of node.out) {
        if (spec.routing === 'fanout') {
          if (!edge.to.down) {
            edge.flow += accepted / TICK_SECONDS;
            edge.callProb = 1;
          }
          continue;
        }
        // Each event stream consumer reads the whole stream at its own rate
        edge.lag += accepted;
        const rate = edge.to.down ? 0 : Math.min(edge.lag / TICK_SECONDS, consumerCapacity(edge));
        edge.lag -= rate * TICK_SECONDS;
        if (edge.lag < 1e-9) edge.lag = 0;
        edge.flow += rate;
        edge.callProb = 1;
        drained += rate;
        maxLag = Math.max(maxLag, edge.lag);
      }
      if (spec.routing === 'stream') {
        node.queue = maxLag;
        node.drainRate = node.out.length > 0 ? drained / node.out.length : 0;
      } else {
        node.queue = 0;
        node.drainRate = accepted / TICK_SECONDS;
      }
    }

    const rejected = arrivals - accepted;
    const failRate = clamp01(faults?.failRate ?? 0);
    const failed = accepted * failRate;
    node.inflowRate = accepted / TICK_SECONDS;
    node.okRate = (accepted - failed) / TICK_SECONDS;
    node.rejectRate = rejected / TICK_SECONDS;
    node.errRate = (rejected + failed) / TICK_SECONDS;
    node.errorFraction = arrivals > 0 ? clamp01((rejected + failed) / arrivals) : failRate;
    node.utilization = clamp01(util);
    node.waitMs = 0;
    node.ownMs = spec.serviceMs + (faults?.addedLatencyMs ?? 0);
  }

  /** Failed messages whose visibility timeout has expired can be received again */
  private releaseInvisible(node: RuntimeNode): void {
    const t = this.time;
    while (node.invisible.length > 0 && node.invisible[0].readyAt <= t + 1e-9) {
      node.ready.push(node.invisible.shift()!);
    }
  }

  /**
   * Hand `count` messages to the consumers: messages coming back after a failure first, then new ones.
   * A delivery fails with the consumers' failure share; poison messages always fail. A failed message becomes
   * visible again after the visibility timeout, until it has been received maxReceiveCount times: then it moves
   * to the dead-letter queue. Without a dead-letter queue (maxReceiveCount = 0) it comes back forever.
   */
  private deliver(node: RuntimeNode, count: number, consumerFailure: number, poisonRate: number): void {
    const p = node.input.params;
    const t = this.time;
    let left = count;
    let redelivered = 0;
    const deadBefore = node.deadLetters;
    const failedBatches = new Map<number, { normal: number; poison: number }>();
    const fail = (normal: number, poison: number, receives: number) => {
      const failedNormal = normal * consumerFailure;
      if (failedNormal + poison <= 0) return;
      if (p.maxReceiveCount > 0 && receives >= p.maxReceiveCount) {
        node.deadLetters += failedNormal + poison;
        return;
      }
      const batch = failedBatches.get(receives) ?? { normal: 0, poison: 0 };
      batch.normal += failedNormal;
      batch.poison += poison;
      failedBatches.set(receives, batch);
    };

    while (left > 1e-9 && node.ready.length > 0) {
      const batch = node.ready[0];
      const size = batch.normal + batch.poison;
      const take = Math.min(left, size);
      const share = size > 0 ? take / size : 0;
      const normal = batch.normal * share;
      const poison = batch.poison * share;
      batch.normal -= normal;
      batch.poison -= poison;
      if (batch.normal + batch.poison <= 1e-9) node.ready.shift();
      left -= take;
      redelivered += take;
      fail(normal, poison, batch.receives + 1);
    }
    const fresh = Math.min(left, node.queue);
    node.queue -= fresh;
    fail(fresh * (1 - poisonRate), fresh * poisonRate, 1);

    const readyAt = t + Math.max(0, p.visibilityTimeoutSec);
    for (const [receives, batch] of failedBatches) {
      node.invisible.push({ readyAt, normal: batch.normal, poison: batch.poison, receives });
    }
    node.pendingRetry = [...node.invisible, ...node.ready].reduce((sum, batch) => sum + batch.normal + batch.poison, 0);
    node.redeliveryRate = redelivered / TICK_SECONDS;

    if (deadBefore < 0.5 && node.deadLetters >= 0.5) {
      this.emit('deadLetter', 'warning', `${node.input.label}: messages failed ${p.maxReceiveCount} times and moved to the dead-letter queue`, node.input.id);
    }
    if (!node.loopReported && p.maxReceiveCount <= 0 && node.pendingRetry >= 10 && poisonRate > 0) {
      node.loopReported = true;
      this.emit('deadLetter', 'warning', `${node.input.label}: messages that always fail keep coming back — no dead-letter queue`, node.input.id);
    }
  }

  // ---------- End-to-end latency and errors ----------

  private computeTotals(node: RuntimeNode): void {
    if (node.down) {
      node.totalMs = 0;
      node.totalErr = 1;
      node.totalDone = 0;
      return;
    }
    const own = node.ownMs;
    const e = node.errorFraction;
    const routing = node.spec.routing;
    // The node's own out/in ratio; < 1 while the queue grows, > 1 while draining the backlog
    const ownDone = node.lambda > 1e-9 ? Math.min(5, node.okRate / node.lambda) : 1 - e;
    let latency = own;
    let error = e;
    let done = ownDone;

    if (routing === 'split' || routing === 'cdn') {
      const share = routing === 'cdn' ? 1 - node.spec.hitRatio : 1;
      let childLatency = 0;
      let childError = 0;
      let childDone = 0;
      for (const edge of node.out) {
        if (edge.callProb <= 0) continue;
        const call = this.callOutcome(edge);
        childLatency += edge.callProb * call.latency;
        childError += edge.callProb * call.err;
        childDone += edge.callProb * (1 - call.notDone);
      }
      latency = own + share * childLatency;
      error = 1 - (1 - e) * (1 - share * childError);
      const targets = node.out.some((edge) => edge.callProb > 0);
      done = targets ? ownDone * (1 - share + share * childDone) : ownDone;
    } else if (routing === 'callAll' || routing === 'cache') {
      let okProbability = 1;
      for (const edge of node.out) {
        if (edge.callProb <= 0) continue;
        const call = this.callOutcome(edge);
        latency += edge.callProb * call.latency;
        if (edge.hard) {
          okProbability *= 1 - edge.callProb * call.err;
          done *= 1 - edge.callProb * call.notDone;
        }
      }
      error = 1 - (1 - e) * okProbability;
    }

    node.totalMs = Math.min(latency, MAX_LATENCY_MS);
    node.totalErr = clamp01(error);
    node.totalDone = Math.max(0, done);
    node.downstreamMs = Math.max(0, node.totalMs - own);
  }

  // ---------- Sampling for percentiles ----------

  private collectSamples(t: number): void {
    let totalRate = 0;
    for (const source of this.sources) totalRate += source.lambda;
    if (totalRate > 0) {
      for (let i = 0; i < SAMPLES_PER_TICK; i++) {
        let pick = this.rng() * totalRate;
        let source = this.sources[0];
        for (const candidate of this.sources) {
          pick -= candidate.lambda;
          if (pick <= 0) {
            source = candidate;
            break;
          }
        }
        const latency = this.sampleNode(source, 0);
        if (latency === FAIL) {
          this.samples.push({ t, latencyMs: 0, outcome: 2 });
        } else {
          const timedOut = latency > source.input.params.timeoutMs;
          this.samples.push({ t, latencyMs: latency, outcome: timedOut ? 1 : 0 });
        }
      }
    }

    const cutoff = t - SAMPLE_WINDOW_SECONDS;
    while (this.sampleHead < this.samples.length && this.samples[this.sampleHead].t < cutoff) {
      this.sampleHead++;
    }
    if (this.sampleHead > 4096) {
      this.samples = this.samples.slice(this.sampleHead);
      this.sampleHead = 0;
    }
  }

  private sampleService(serviceMs: number): number {
    // Mean equals serviceMs exactly, with a realistic long tail
    return serviceMs > 0 ? serviceMs * (0.5 + exponential(this.rng, 0.5)) : 0;
  }

  /** One sampled call through a connection, with its circuit breaker, timeout and retries; returns the time it took or FAIL */
  private sampleCall(edge: RuntimeEdge, depth: number): number {
    const pass = this.circuitPass(edge);
    if (pass < 1 && this.rng() >= pass) return FAIL;
    const policy = edge.input;
    const timeoutMs = policy.timeoutMs && policy.timeoutMs > 0 ? policy.timeoutMs : Infinity;
    const retries = Math.max(0, Math.floor(policy.retries ?? 0));
    const backoffMs = Math.max(0, policy.backoffMs ?? 0);
    let elapsed = 0;
    for (let k = 0; k <= retries; k++) {
      if (k > 0) elapsed += backoffMs * 2 ** (k - 1);
      const child = this.sampleNode(edge.to, depth);
      if (child !== FAIL) {
        const took = child + policy.latencyMs;
        if (took <= timeoutMs) return elapsed + took;
        elapsed += timeoutMs;
      }
    }
    return FAIL;
  }

  private sampleNode(node: RuntimeNode, depth: number): number {
    if (depth > MAX_SAMPLE_DEPTH) return 0;
    if (node.down) return FAIL;
    if (this.rng() < node.errorFraction) return FAIL;

    const spec = node.spec;
    let latency = exponential(this.rng, node.waitMs) + this.sampleService(spec.serviceMs);
    if (spec.extraProb > 0 && this.rng() < spec.extraProb) latency += spec.extraMs;
    latency += this.faultsOf(node)?.addedLatencyMs ?? 0;

    switch (spec.routing) {
      case 'split':
      case 'cdn': {
        if (spec.routing === 'cdn' && this.rng() < spec.hitRatio) break;
        let pick = this.rng();
        for (const edge of node.out) {
          if (edge.callProb <= 0) continue;
          pick -= edge.callProb;
          if (pick <= 0) {
            const child = this.sampleCall(edge, depth + 1);
            if (child === FAIL) return FAIL;
            latency += child;
            break;
          }
        }
        break;
      }
      case 'callAll':
      case 'cache': {
        for (const edge of node.out) {
          if (edge.callProb <= 0 || this.rng() >= edge.callProb) continue;
          const child = this.sampleCall(edge, depth + 1);
          if (child === FAIL) {
            if (edge.hard) return FAIL;
            continue;
          }
          latency += child;
        }
        break;
      }
      default:
        break;
    }
    return latency;
  }

  // ---------- Smoothing and statistics ----------

  private smoothAll(): void {
    const a = SMOOTH_ALPHA;
    for (const node of this.order) {
      const s = node.smooth;
      s.inRps += a * (node.lambda - s.inRps);
      s.okRps += a * (node.okRate - s.okRps);
      s.errRps += a * (node.errRate - s.errRps);
      s.rejectRps += a * (node.rejectRate - s.rejectRps);
      s.util += a * (node.utilization - s.util);
      s.inflowRps += a * (node.inflowRate - s.inflowRps);
      s.drainRps += a * (node.drainRate - s.drainRps);
      s.redeliveryRps += a * (node.redeliveryRate - s.redeliveryRps);
    }
    for (const edge of this.edges) {
      edge.smoothRps += a * (edge.flow - edge.smoothRps);
      // Returning responses = downstream requests × fraction completed successfully downstream
      const response = edge.from.isMessaging ? 0 : edge.flow * Math.min(1, Math.max(0, 1 - edge.to.totalErr));
      edge.smoothResponseRps += a * (response - edge.smoothResponseRps);
      edge.smoothRetryRps += a * (edge.retryFlow - edge.smoothRetryRps);
      edge.smoothShortCircuitRps += a * (edge.shortCircuitFlow - edge.smoothShortCircuitRps);
    }
    for (const source of this.sources) {
      source.latencyEstimateMs += a * (source.totalMs - source.latencyEstimateMs);
    }

    let offered = 0;
    let failed = 0;
    let completed = 0;
    let inFlight = 0;
    for (const source of this.sources) {
      offered += source.lambda;
      failed += source.lambda * source.totalErr;
      completed += source.lambda * source.totalDone;
      inFlight += (source.lambda * Math.min(source.totalMs, source.input.params.timeoutMs)) / 1000;
    }
    const g = this.globalSmooth;
    g.offered += a * (offered - g.offered);
    g.failed += a * (failed - g.failed);
    g.completed += a * (completed - g.completed);
    g.inFlight += a * (inFlight - g.inFlight);
  }

  /** Report when a node starts rejecting requests and when it fully stops (with a delay to avoid repeated reports) */
  private detectOverload(t: number): void {
    for (const node of this.order) {
      if (node.isSource || node.down) continue;
      const s = node.smooth;
      const share = s.inRps > 1e-6 ? s.rejectRps / s.inRps : 0;
      if (!node.overloaded) {
        if (share > 0.01 && s.rejectRps > 0.1) {
          node.overloaded = true;
          node.calmSince = null;
          this.emit('overload', 'warning', `${node.input.label}: ${node.spec.rejectAlert}`, node.input.id);
        }
      } else if (share < 0.001) {
        if (node.calmSince === null) node.calmSince = t;
        if (t - node.calmSince >= RECOVERY_SECONDS) {
          node.overloaded = false;
          node.calmSince = null;
          this.emit('recovered', 'info', `${node.input.label} stopped rejecting requests`, node.input.id);
        }
      } else {
        node.calmSince = null;
      }
    }
  }

  private globalStats(): GlobalLiveStats {
    const latencies: number[] = [];
    let timeouts = 0;
    let completed = 0;
    for (let i = this.sampleHead; i < this.samples.length; i++) {
      const sample = this.samples[i];
      if (sample.outcome === 2) continue;
      completed++;
      if (sample.outcome === 1) timeouts++;
      else latencies.push(sample.latencyMs);
    }
    latencies.sort((a, b) => a - b);

    const g = this.globalSmooth;
    const analyticError = g.offered > 1e-9 ? clamp01(g.failed / g.offered) : 0;
    const timeoutFraction = completed > 0 ? timeouts / completed : 0;
    const errorRate = 1 - (1 - analyticError) * (1 - timeoutFraction);
    const average = latencies.length > 0 ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : null;

    return {
      // Requests completed within the timeout; excludes requests still waiting in queues
      throughput: Math.max(0, g.completed) * (1 - timeoutFraction),
      offered: g.offered,
      errorRate,
      avgLatencyMs: average,
      p50LatencyMs: percentile(latencies, 0.5),
      p95LatencyMs: percentile(latencies, 0.95),
      p99LatencyMs: percentile(latencies, 0.99),
      inFlight: g.inFlight,
      costPerMonth: this.order.reduce((sum, node) => sum + this.costOf(node), 0),
    };
  }

  private costOf(node: RuntimeNode): number {
    return totalCost(nodeCost(node.input.kind, node.input.params, { inRps: node.smooth.inRps, instances: node.instances }));
  }

  private pushSeriesPoint(): void {
    const nodes: Record<string, NodeSeriesValue> = {};
    for (const node of this.order) {
      if (node.isSource) continue;
      const value: NodeSeriesValue = { u: clamp01(node.smooth.util) };
      if (node.memoryLimitMb > 0) value.m = clamp01(node.memoryMb / node.memoryLimitMb);
      nodes[node.input.id] = value;
    }
    this.series.push({ t: Math.round(this.time), ...this.globalStats(), nodes });
    if (this.series.length > MAX_SERIES_POINTS) {
      const drop = this.series.length - MAX_SERIES_POINTS;
      this.series.splice(0, drop);
      this.seriesCursor = Math.max(0, this.seriesCursor - drop);
    }
  }

  private nodeStats(node: RuntimeNode): NodeLiveStats {
    const s = node.smooth;
    const spec = node.spec;
    const t = this.time;
    const errShare = s.inRps > 1e-6 ? s.errRps / s.inRps : 0;
    const rejectShare = s.inRps > 1e-6 ? s.rejectRps / s.inRps : 0;
    const memoryRatio = node.memoryLimitMb > 0 ? node.memoryMb / node.memoryLimitMb : 0;
    const backlogGrowing =
      (spec.routing === 'queue' || spec.routing === 'stream') && node.queue > 1 && s.inflowRps > s.drainRps * 1.02;

    let alert: string | null = null;
    if (node.down) alert = node.downReason;
    else if (node.crashAlertUntil > t) alert = 'Out of memory — instances restarting';
    else if (rejectShare > 0.001 && s.rejectRps > 0.05) alert = spec.rejectAlert;
    else if (backlogGrowing) alert = spec.saturatedAlert;
    else if (spec.mode !== 'infinite' && spec.routing !== 'queue' && s.util >= 0.9) alert = spec.saturatedAlert;
    else if (Number.isFinite(spec.connectionLimit) && s.util >= 0.9) alert = spec.saturatedAlert;
    else if (memoryRatio >= 0.85) alert = 'Memory pressure';
    else if (node.deadLetters >= 0.5) alert = `Dead-letter queue: ${Math.round(node.deadLetters)} messages`;
    else if (s.redeliveryRps > 0.5) alert = 'Failed messages coming back';
    else if (node.staleReadRatio >= 0.01) alert = 'Replicas lagging — stale reads';
    else if (node.isSource && node.out.length === 0) alert = 'Not connected';
    else if (spec.routing === 'split' && !node.isSource && node.out.length === 0 && s.inRps > 0.01) alert = 'No targets connected';

    let status: NodeLiveStatus;
    if (node.down) status = 'down';
    else if (s.inRps < 0.01 && node.queue < 0.5) status = 'idle';
    else if (errShare > 0.05 || s.util >= 0.95 || node.crashAlertUntil > t) status = 'critical';
    else if (errShare > 0.005 || s.util >= 0.8 || alert !== null) status = 'warning';
    else status = 'healthy';

    const stats: NodeLiveStats = {
      status,
      alert,
      inRps: s.inRps,
      okRps: s.okRps,
      errRps: s.errRps,
      utilization: clamp01(s.util),
      utilizationLabel: node.isSource ? 'Users busy' : spec.utilizationLabel,
      queue: node.queue,
      latencyMs: node.ownMs,
      costPerMonth: this.costOf(node),
    };
    if (node.memoryLimitMb > 0) {
      stats.memoryMb = node.memoryMb;
      stats.memoryLimitMb = node.memoryLimitMb;
    }
    if (node.input.kind === 'serverGroup') {
      stats.instances = node.instances;
      stats.pendingInstances = node.pending.reduce((sum, batch) => sum + batch.count, 0);
    }
    if (node.isMessaging) stats.backlog = node.queue + node.pendingRetry;
    if (spec.routing === 'queue') {
      stats.redeliveryRps = s.redeliveryRps;
      stats.deadLetters = node.deadLetters;
    }
    if (node.input.kind === 'relationalDb' && node.input.params.readReplicas > 0) {
      stats.replicaLagMs = node.replicaLagMs;
      stats.staleReadRatio = node.staleReadRatio;
    }
    return stats;
  }
}
