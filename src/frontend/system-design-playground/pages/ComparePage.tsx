import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ReactFlow, { Background, BackgroundVariant, Handle, Position, ReactFlowProvider, type Edge, type Node, type NodeProps } from 'reactflow';
import { ArrowLeft, ArrowRight, Loader2, Play } from 'lucide-react';
import { scenarioApi, type ScenarioDto } from '../services/api';
import { componentOf, kindLabel, parseDiagram, type Diagram, type DiagramNode } from '../diagram/model';
import { diffDiagrams, isEmptyDiff, runHeadless, type DiagramDiff, type RunSummary } from '../diagram/compare';
import { LOAD_PROFILES, isLoadProfileId, type LoadProfileId } from '../simulation/loadProfiles';
import { formatCost, formatMs, formatPercent, formatRate } from '../simulation/format';
import { KindIcon } from '../components/editor/ui';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

type Mark = 'added' | 'removed' | 'changed' | null;

const MARK_STYLE: Record<Exclude<Mark, null>, string> = {
  added: 'border-emerald-400 ring-4 ring-emerald-100',
  removed: 'border-red-400 ring-4 ring-red-100',
  changed: 'border-amber-400 ring-4 ring-amber-100',
};
const MARK_LABEL: Record<Exclude<Mark, null>, string> = { added: 'Added', removed: 'Removed', changed: 'Changed' };

interface PreviewData {
  node: DiagramNode;
  mark: Mark;
}

/** Read-only node card for the compare view; colored border plus text label for added/removed/changed nodes */
const PreviewNode: React.FC<NodeProps<PreviewData>> = ({ data }) => {
  const { node, mark } = data;
  return (
    <div className={`w-[200px] rounded-2xl bg-white border p-3 shadow-float ${mark ? MARK_STYLE[mark] : 'border-border'}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} style={{ opacity: 0 }} />
      <div className="flex items-center gap-2.5">
        <KindIcon kind={node.kind} icon={componentOf(node).icon} />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-ink truncate">{node.label}</div>
          <div className="text-[11px] text-muted truncate">{kindLabel(node.kind)}</div>
        </div>
      </div>
      {mark && <div className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-gray-600">{MARK_LABEL[mark]}</div>}
      <Handle type="source" position={Position.Right} isConnectable={false} style={{ opacity: 0 }} />
    </div>
  );
};

const nodeTypes = { preview: PreviewNode };

const DiagramPreview: React.FC<{ title: string; tag: string; diagram: Diagram; marks: Map<string, Mark> }> = ({ title, tag, diagram, marks }) => {
  const nodes: Node<PreviewData>[] = diagram.nodes.map((node) => ({
    id: node.id,
    type: 'preview',
    position: node.position,
    data: { node, mark: marks.get(node.id) ?? null },
  }));
  const edges: Edge[] = diagram.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, style: { stroke: '#94a3b8', strokeWidth: 1.5 } }));
  return (
    <div className="flex flex-col min-w-0 bg-white border border-border rounded-2xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border">
        <span className="px-1.5 py-0.5 rounded-md bg-gray-100 text-[11px] font-medium text-gray-700">{tag}</span>
        <span className="text-[13px] font-semibold text-ink truncate">{title}</span>
        <span className="ml-auto text-[11px] text-muted">{diagram.nodes.length} components</span>
      </div>
      <div className="h-[340px]">
        <ReactFlowProvider>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            fitView
            fitViewOptions={{ padding: 0.15 }}
            minZoom={0.1}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#d4d7dd" style={{ backgroundColor: '#f7f8fa' }} />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
    </div>
  );
};

const formatParam = (value: number | undefined, unit?: string) => (value === undefined ? '—' : `${value}${unit ? ` ${unit}` : ''}`);

const DiffList: React.FC<{ diff: DiagramDiff }> = ({ diff }) => {
  if (isEmptyDiff(diff)) return <p className="text-[13px] text-muted">The two versions have the same components, parameters and connections.</p>;
  return (
    <div className="grid md:grid-cols-2 gap-x-8 gap-y-4 text-[13px]">
      {diff.added.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 mb-1.5">Added</h4>
          <ul className="space-y-1">{diff.added.map((n) => <li key={n.id}><span className="font-medium text-ink">{n.label}</span> <span className="text-muted">· {n.detail}</span></li>)}</ul>
        </div>
      )}
      {diff.removed.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-red-700 mb-1.5">Removed</h4>
          <ul className="space-y-1">{diff.removed.map((n) => <li key={n.id}><span className="font-medium text-ink">{n.label}</span> <span className="text-muted">· {n.detail}</span></li>)}</ul>
        </div>
      )}
      {diff.changed.length > 0 && (
        <div className="md:col-span-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 mb-1.5">Changed</h4>
          <ul className="space-y-2">
            {diff.changed.map((n) => (
              <li key={n.id}>
                <span className="font-medium text-ink">{n.label}</span>
                {n.notes.map((note) => <div key={note} className="text-muted pl-3">{note}</div>)}
                {n.params.map((p) => (
                  <div key={p.key} className="pl-3 text-gray-700 flex items-center gap-1.5 tabular-nums">
                    {p.label}: <span className="text-muted">{formatParam(p.before, p.unit)}</span>
                    <ArrowRight className="w-3 h-3 text-gray-400" />
                    <span className="font-medium text-ink">{formatParam(p.after, p.unit)}</span>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(diff.addedEdges.length > 0 || diff.removedEdges.length > 0) && (
        <div className="md:col-span-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-1.5">Connections</h4>
          <ul className="space-y-1">
            {diff.addedEdges.map((e) => <li key={`+${e}`} className="text-ink"><span className="text-emerald-700 font-semibold">+</span> {e}</li>)}
            {diff.removedEdges.map((e) => <li key={`-${e}`} className="text-ink"><span className="text-red-700 font-semibold">−</span> {e}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
};

interface MetricDef {
  label: string;
  value: (r: RunSummary) => number | null;
  format: (v: number | null) => string;
  /** true if a larger value is better */
  higherIsBetter: boolean;
}

const METRICS: MetricDef[] = [
  { label: 'Throughput', value: (r) => r.throughput, format: (v) => (v === null ? '—' : `${formatRate(v)}/s`), higherIsBetter: true },
  { label: 'p50 latency', value: (r) => r.p50LatencyMs, format: formatMs, higherIsBetter: false },
  { label: 'p95 latency', value: (r) => r.p95LatencyMs, format: formatMs, higherIsBetter: false },
  { label: 'p99 latency', value: (r) => r.p99LatencyMs, format: formatMs, higherIsBetter: false },
  { label: 'Error rate', value: (r) => r.errorRate, format: (v) => (v === null ? '—' : formatPercent(v)), higherIsBetter: false },
  { label: 'Peak utilization', value: (r) => r.peakUtilization, format: (v) => (v === null ? '—' : `${Math.round(v * 100)}%`), higherIsBetter: false },
  { label: 'Crashes', value: (r) => r.crashes, format: (v) => (v === null ? '—' : String(v)), higherIsBetter: false },
  { label: 'Cost / month', value: (r) => r.costPerMonth, format: (v) => (v === null ? '—' : formatCost(v)), higherIsBetter: false },
];

/** Relative differences under 3% count as equal (random simulation noise) */
function verdict(def: MetricDef, a: number | null, b: number | null): 'better' | 'worse' | 'same' {
  if (a === null || b === null) return 'same';
  const scale = Math.max(Math.abs(a), Math.abs(b), def.label === 'Error rate' ? 0.001 : 1e-9);
  if (Math.abs(b - a) / scale < 0.03) return 'same';
  return (b > a) === def.higherIsBetter ? 'better' : 'worse';
}

const VERDICT_STYLE = { better: 'text-emerald-700', worse: 'text-red-600', same: 'text-muted' };
const VERDICT_LABEL = { better: 'Better', worse: 'Worse', same: 'Same' };

const SIM_SECONDS = 60;

/** Compare two versions: side-by-side diagrams, list of differences, simulate both with the same scenario and seed */
export const ComparePage: React.FC = () => {
  useDocumentTitle('Compare versions');
  const [searchParams] = useSearchParams();
  const ids = [searchParams.get('scenario1'), searchParams.get('scenario2')];
  const [versions, setVersions] = useState<[ScenarioDto, ScenarioDto] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<LoadProfileId>('baseline');
  const [results, setResults] = useState<[RunSummary, RunSummary] | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const [a, b] = ids;
    if (!a || !b) {
      setError('Pick two versions in Version history to compare them.');
      return;
    }
    Promise.all([scenarioApi.getById(a), scenarioApi.getById(b)])
      .then(([x, y]) => setVersions([x, y]))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load versions'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids[0], ids[1]]);

  const diagrams = useMemo(() => (versions ? ([parseDiagram(versions[0].contentJson), parseDiagram(versions[1].contentJson)] as const) : null), [versions]);
  const diff = useMemo(() => (diagrams ? diffDiagrams(diagrams[0], diagrams[1]) : null), [diagrams]);
  const marks = useMemo(() => {
    const before = new Map<string, Mark>();
    const after = new Map<string, Mark>();
    if (diff) {
      diff.removed.forEach((n) => before.set(n.id, 'removed'));
      diff.added.forEach((n) => after.set(n.id, 'added'));
      diff.changed.forEach((n) => {
        before.set(n.id, 'changed');
        after.set(n.id, 'changed');
      });
    }
    return [before, after] as const;
  }, [diff]);

  const runBoth = () => {
    if (!diagrams) return;
    setRunning(true);
    setResults(null);
    // Yield one frame so the button shows its running state before the engine takes over the main thread
    setTimeout(() => {
      setResults([runHeadless(diagrams[0], SIM_SECONDS, profile), runHeadless(diagrams[1], SIM_SECONDS, profile)]);
      setRunning(false);
    }, 30);
  };

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center bg-canvas">
        <div className="bg-white border border-border rounded-2xl p-6 text-center max-w-sm">
          <p className="text-[15px] font-semibold text-ink">Cannot compare</p>
          <p className="text-[13px] text-muted mt-1">{error}</p>
          <Link to="/projects" className="inline-block mt-4 h-9 leading-9 px-4 rounded-lg bg-primary text-white text-[13px] font-semibold">
            Back to projects
          </Link>
        </div>
      </div>
    );
  }

  if (!versions || !diagrams || !diff) {
    return (
      <div className="flex-1 flex items-center justify-center bg-canvas text-[13px] text-muted gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading versions…
      </div>
    );
  }

  const [a, b] = versions;

  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-5">
        <div className="flex items-center gap-3">
          <Link to={`/editor?id=${a.diagramId}`} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-white" title="Back to editor">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-[20px] font-bold text-ink tracking-tight">Compare versions</h1>
            <p className="text-[12px] text-muted">
              {a.versionTag} → {b.versionTag}
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <DiagramPreview title={a.name} tag={a.versionTag} diagram={diagrams[0]} marks={marks[0]} />
          <DiagramPreview title={b.name} tag={b.versionTag} diagram={diagrams[1]} marks={marks[1]} />
        </div>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink mb-3">What changed</h2>
          <DiffList diff={diff} />
        </section>

        <section className="bg-white border border-border rounded-2xl p-5">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Simulated side by side</h2>
              <p className="text-[12px] text-muted">
                {SIM_SECONDS} s of simulated time, same seed and load scenario; figures average the second half of the run.
              </p>
            </div>
            <select
              value={profile}
              onChange={(e) => isLoadProfileId(e.target.value) && setProfile(e.target.value)}
              className="ml-auto h-9 rounded-lg border border-border bg-white px-2.5 text-[13px] text-ink outline-none focus:border-primary"
              aria-label="Load scenario"
            >
              {LOAD_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={runBoth}
              disabled={running}
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover disabled:opacity-60"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {running ? 'Simulating…' : results ? 'Run again' : 'Run both'}
            </button>
          </div>

          {results ? (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-2 font-semibold">Metric</th>
                  <th className="py-2 font-semibold text-right">{a.versionTag}</th>
                  <th className="py-2 font-semibold text-right">{b.versionTag}</th>
                  <th className="py-2 font-semibold text-right">{b.versionTag} vs {a.versionTag}</th>
                </tr>
              </thead>
              <tbody>
                {METRICS.map((def) => {
                  const va = def.value(results[0]);
                  const vb = def.value(results[1]);
                  const v = verdict(def, va, vb);
                  return (
                    <tr key={def.label} className="border-t border-border">
                      <td className="py-2 text-gray-700">{def.label}</td>
                      <td className="py-2 text-right tabular-nums text-ink">{def.format(va)}</td>
                      <td className="py-2 text-right tabular-nums text-ink font-medium">{def.format(vb)}</td>
                      <td className={`py-2 text-right font-semibold ${VERDICT_STYLE[v]}`}>{VERDICT_LABEL[v]}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-border">
                  <td className="py-2 text-gray-700">Hottest component</td>
                  <td className="py-2 text-right text-ink">{results[0].hottestNode ?? '—'}</td>
                  <td className="py-2 text-right text-ink font-medium">{results[1].hottestNode ?? '—'}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="text-[13px] text-muted">Run both versions under the same load to see which one holds up better.</p>
          )}
          {results && (results[0].sourceCount === 0 || results[1].sourceCount === 0) && (
            <p className="mt-3 text-[12px] text-amber-700">One version has no traffic source, so it receives no load.</p>
          )}
        </section>
      </div>
    </div>
  );
};
