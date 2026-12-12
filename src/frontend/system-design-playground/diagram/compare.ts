import { getKind } from '../catalog';
import { SimulationEngine, TICK_SECONDS } from '../simulation/engine';
import type { LoadProfileId, SimGraph } from '../simulation/types';
import { componentOf, kindLabel, type Diagram, type DiagramNode } from './model';
import { resolveEdgeParams } from '../catalog/edgeParams';

// ============================================
// Compare two diagram versions directly in the browser:
// 1) structural differences (nodes added/removed/param changes, connections added/removed),
// 2) run the same load profile on the simulation engine for both and compare the metrics.
// ============================================

export interface ParamChange {
  key: string;
  label: string;
  unit?: string;
  before: number | undefined;
  after: number | undefined;
}

export interface NodeChange {
  id: string;
  label: string;
  /** Short description: "Server group · AWS EC2 Auto Scaling" */
  detail: string;
  params: ParamChange[];
  /** Kind/product, name or zone changed */
  notes: string[];
}

export interface DiagramDiff {
  added: NodeChange[];
  removed: NodeChange[];
  changed: NodeChange[];
  addedEdges: string[];
  removedEdges: string[];
}

const describe = (node: DiagramNode) => `${kindLabel(node.kind)} · ${componentOf(node).label}`;
const summary = (node: DiagramNode): NodeChange => ({ id: node.id, label: node.label, detail: describe(node), params: [], notes: [] });

function paramChanges(before: DiagramNode, after: DiagramNode): ParamChange[] {
  const definitions = getKind(after.kind).params;
  return definitions
    .filter((def) => before.params[def.key] !== after.params[def.key])
    .map((def) => ({ key: def.key, label: def.label, unit: def.unit, before: before.params[def.key], after: after.params[def.key] }));
}

/** Match nodes by id (versions saved from the same diagram keep their ids) */
export function diffDiagrams(before: Diagram, after: Diagram): DiagramDiff {
  const beforeNodes = new Map(before.nodes.map((n) => [n.id, n]));
  const afterNodes = new Map(after.nodes.map((n) => [n.id, n]));
  const label = (diagram: Map<string, DiagramNode>, id: string) => diagram.get(id)?.label ?? id;
  const edgeName = (nodes: Map<string, DiagramNode>, source: string, target: string) => `${label(nodes, source)} → ${label(nodes, target)}`;

  const changed: NodeChange[] = [];
  for (const node of after.nodes) {
    const previous = beforeNodes.get(node.id);
    if (!previous) continue;
    const notes: string[] = [];
    if (previous.kind !== node.kind || previous.componentId !== node.componentId) notes.push(`${describe(previous)} → ${describe(node)}`);
    if (previous.label !== node.label) notes.push(`Renamed from “${previous.label}”`);
    if ((previous.zone ?? '') !== (node.zone ?? '')) notes.push(`Zone ${previous.zone?.toUpperCase() ?? 'none'} → ${node.zone?.toUpperCase() ?? 'none'}`);
    const params = previous.kind === node.kind ? paramChanges(previous, node) : [];
    if (notes.length > 0 || params.length > 0) changed.push({ ...summary(node), notes, params });
  }

  const key = (source: string, target: string) => `${source}\u0000${target}`;
  const beforeEdges = new Set(before.edges.map((e) => key(e.source, e.target)));
  const afterEdges = new Set(after.edges.map((e) => key(e.source, e.target)));

  return {
    added: after.nodes.filter((n) => !beforeNodes.has(n.id)).map(summary),
    removed: before.nodes.filter((n) => !afterNodes.has(n.id)).map(summary),
    changed,
    addedEdges: after.edges.filter((e) => !beforeEdges.has(key(e.source, e.target))).map((e) => edgeName(afterNodes, e.source, e.target)),
    removedEdges: before.edges.filter((e) => !afterEdges.has(key(e.source, e.target))).map((e) => edgeName(beforeNodes, e.source, e.target)),
  };
}

export function isEmptyDiff(diff: DiagramDiff): boolean {
  return !diff.added.length && !diff.removed.length && !diff.changed.length && !diff.addedEdges.length && !diff.removedEdges.length;
}

// ---------- Headless simulation run ----------

export interface RunSummary {
  /** Average over the second half of the run, once the system has stabilized */
  throughput: number;
  offered: number;
  errorRate: number;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  p99LatencyMs: number | null;
  /** Peak resource usage of the hottest node */
  peakUtilization: number;
  hottestNode: string | null;
  crashes: number;
  sourceCount: number;
  /** Estimated monthly cost in USD at the load of the run */
  costPerMonth: number;
}

export function diagramToSimGraph(diagram: Diagram): SimGraph {
  const ids = new Set(diagram.nodes.map((n) => n.id));
  return {
    nodes: diagram.nodes.map((n) => ({ id: n.id, kind: n.kind, label: n.label, params: n.params, ...(n.zone ? { zone: n.zone } : {}) })),
    edges: diagram.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target)
      .map((e) => ({ id: e.id, source: e.source, target: e.target, ...resolveEdgeParams(e) })),
  };
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
function meanOrNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? mean(present) : null;
}

/** Run the engine for `seconds` simulated seconds with a fixed seed; with the same seed and load profile the two versions are comparable */
export function runHeadless(diagram: Diagram, seconds: number, loadProfile: LoadProfileId = 'baseline', seed = 1): RunSummary {
  const engine = new SimulationEngine(diagramToSimGraph(diagram), { seed, loadProfile });
  const ticks = Math.round(seconds / TICK_SECONDS);
  const settleFrom = Math.floor(ticks / 2);
  const window: ReturnType<SimulationEngine['snapshot']>[] = [];
  let peakUtilization = 0;
  let hottestNode: string | null = null;
  let sourceCount = 0;

  for (let i = 0; i < ticks; i++) {
    engine.step();
    // Snapshots dense enough to catch peaks, but not every tick to save work
    if (i % 5 !== 4) continue;
    const snapshot = engine.snapshot();
    sourceCount = snapshot.sourceCount;
    if (i >= settleFrom) window.push(snapshot);
    for (const [id, stats] of Object.entries(snapshot.nodes)) {
      if (stats.utilization > peakUtilization) {
        peakUtilization = stats.utilization;
        hottestNode = id;
      }
    }
  }
  const label = hottestNode ? diagram.nodes.find((n) => n.id === hottestNode)?.label ?? hottestNode : null;
  const g = window.map((s) => s.global);

  return {
    throughput: mean(g.map((x) => x.throughput)),
    offered: mean(g.map((x) => x.offered)),
    errorRate: mean(g.map((x) => x.errorRate)),
    p50LatencyMs: meanOrNull(g.map((x) => x.p50LatencyMs)),
    p95LatencyMs: meanOrNull(g.map((x) => x.p95LatencyMs)),
    p99LatencyMs: meanOrNull(g.map((x) => x.p99LatencyMs)),
    peakUtilization,
    hottestNode: label,
    crashes: engine.crashCount,
    sourceCount,
    costPerMonth: mean(g.map((x) => x.costPerMonth)),
  };
}
