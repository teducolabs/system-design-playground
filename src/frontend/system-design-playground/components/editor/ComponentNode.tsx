import React, { memo, useEffect, useRef, useState } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { componentOf, kindLabel, type NodeData } from '../../diagram/model';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useNodeLiveStats } from '../../stores/useLiveSimStore';
import type { NodeLiveStats, NodeLiveStatus } from '../../simulation/types';
import { formatCount, formatMs, formatRate } from '../../simulation/format';
import { KindIcon, handleColor } from './ui';

/** Card border by status (left color strip shows the type, border shows health) */
const STATUS_BORDER: Record<NodeLiveStatus, string> = {
  idle: 'border-gray-200',
  healthy: 'border-gray-200',
  warning: 'border-amber-400',
  critical: 'border-red-400',
  down: 'border-red-500 border-dashed',
};

/** Color by load: green < 75% ≤ yellow < 90% ≤ red */
function loadColor(ratio: number): string {
  return ratio >= 0.9 ? '#dc2626' : ratio >= 0.75 ? '#d97706' : '#059669';
}

const RING_SIZE = 46;
const RING_STROKE = 3;

/** Icon with a load ring around it; just the icon when the simulation is not running */
const LoadRing: React.FC<{ ratio: number | null; children: React.ReactNode }> = ({ ratio, children }) => {
  const r = (RING_SIZE - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = ratio === null ? 0 : Math.max(0, Math.min(1, ratio));
  return (
    <div className="relative shrink-0 flex items-center justify-center" style={{ width: RING_SIZE, height: RING_SIZE }}>
      {ratio !== null && (
        <svg className="absolute inset-0 -rotate-90" width={RING_SIZE} height={RING_SIZE} aria-hidden>
          <circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={r} fill="none" stroke="#eef0f3" strokeWidth={RING_STROKE} />
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={r}
            fill="none"
            stroke={loadColor(clamped)}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - clamped)}
            className="transition-[stroke-dashoffset] duration-300"
          />
        </svg>
      )}
      {children}
    </div>
  );
};

/** One item in the metrics row at the bottom of the card */
const Fact: React.FC<{ children: React.ReactNode; tone?: 'muted' | 'bad'; title?: string }> = ({ children, tone = 'muted', title }) => (
  <span className={`whitespace-nowrap ${tone === 'bad' ? 'text-red-600' : 'text-gray-600'}`} title={title}>
    {children}
  </span>
);

/** Second item of the metrics row: backlog, instance count, or queue */
function capacityFact(stats: NodeLiveStats): { text: string; title: string } {
  if (stats.backlog !== undefined) return { text: `${formatCount(stats.backlog)} waiting`, title: 'Messages waiting in the backlog' };
  if (stats.instances !== undefined) {
    const pending = stats.pendingInstances ? ` (+${stats.pendingInstances})` : '';
    return { text: `×${stats.instances}${pending}`, title: 'Running instances (starting)' };
  }
  return { text: `q ${formatCount(stats.queue)}`, title: 'Requests queued' };
}

/** Node name: double-click to rename */
const Title: React.FC<{ nodeId: string; label: string }> = ({ nodeId, label }) => {
  const updateNode = useDiagramStore((s) => s.updateNode);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  if (!editing) {
    return (
      <div className="text-[14px] font-semibold text-ink truncate leading-tight" onDoubleClick={() => { setDraft(label); setEditing(true); }} title="Double-click to rename">
        {label}
      </div>
    );
  }
  const commit = () => {
    const next = draft.trim();
    if (next && next !== label) updateNode(nodeId, { label: next });
    setEditing(false);
  };
  return (
    <input
      ref={inputRef}
      className="nodrag w-full text-[14px] font-semibold text-ink leading-tight bg-white border border-primary rounded px-1 -mx-1 outline-none"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setEditing(false);
        e.stopPropagation();
      }}
    />
  );
};

/** Node card on the canvas: color strip by type, load ring around the icon, a metrics row during simulation */
export const ComponentNode = memo(({ id, data, selected }: NodeProps<NodeData>) => {
  const live = useNodeLiveStats(id);
  const component = componentOf(data);
  const color = handleColor(data.kind);
  const isSource = data.kind === 'trafficSource';
  const status: NodeLiveStatus = live?.status ?? 'idle';
  const kind = kindLabel(data.kind);
  const subtitle = component.label !== kind && component.label !== data.label ? `${kind} · ${component.label}` : kind;
  const showLoad = Boolean(live) && !isSource;
  const border = selected ? 'border-primary ring-2 ring-primary/20' : STATUS_BORDER[status];
  const alertTone = status === 'down' || status === 'critical' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800';

  return (
    <div className={`relative w-[228px] rounded-lg bg-white border shadow-sm transition-colors ${border}`}>
      <span className="absolute left-0 top-0 bottom-0 w-1.5 rounded-l-[7px]" style={{ backgroundColor: color }} aria-hidden />
      {!isSource && <Handle type="target" position={Position.Left} style={{ borderColor: color, left: -6 }} />}

      <div className="flex items-center gap-2.5 pl-4 pr-3 py-2.5">
        <LoadRing ratio={showLoad ? live!.utilization : null}>
          <KindIcon kind={data.kind} icon={component.icon} size="md" />
        </LoadRing>
        <div className="min-w-0 flex-1">
          <Title nodeId={id} label={data.label} />
          <div className="text-[11px] text-muted truncate">{subtitle}</div>
        </div>
        {showLoad && (
          <div className="text-right shrink-0">
            <div className="text-[15px] font-bold tabular-nums leading-none" style={{ color: loadColor(live!.utilization) }}>
              {Math.round(live!.utilization * 100)}%
            </div>
            <div className="text-[9px] uppercase tracking-wide text-gray-400 mt-0.5">{live!.utilizationLabel}</div>
          </div>
        )}
      </div>

      {(isSource || live) && (
        <div
          className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-4 pr-3 py-1.5 border-t border-gray-100 bg-gray-50/70 font-mono text-[11px] tabular-nums ${
            live?.alert ? '' : 'rounded-b-lg'
          }`}
        >
          {isSource ? (
            <>
              <Fact title="Concurrent users">{formatCount(data.params.users)} users</Fact>
              <Fact title={live ? 'Requests sent per second' : 'Configured request rate'}>
                {formatRate(live ? live.inRps : data.params.requestsPerSecond)}/s
              </Fact>
              {live && live.errRps > 0.05 && <Fact tone="bad" title="Failed requests per second">✕ {formatRate(live.errRps)}/s</Fact>}
            </>
          ) : (
            live && (
              <>
                <Fact title="Requests in → served per second">
                  {formatRate(live.inRps)}→{formatRate(live.okRps)}/s
                </Fact>
                {(() => {
                  const fact = capacityFact(live);
                  return <Fact title={fact.title}>{fact.text}</Fact>;
                })()}
                {live.memoryLimitMb !== undefined && live.memoryMb !== undefined && (
                  <Fact title="Memory used">mem {Math.round((live.memoryMb / live.memoryLimitMb) * 100)}%</Fact>
                )}
                {live.replicaLagMs !== undefined && (
                  <Fact title="Replica lag behind the primary" tone={(live.staleReadRatio ?? 0) >= 0.01 ? 'bad' : 'muted'}>
                    lag {formatMs(live.replicaLagMs)}
                  </Fact>
                )}
                {(live.deadLetters ?? 0) >= 0.5 && <Fact tone="bad" title="Messages in the dead-letter queue">DLQ {formatCount(live.deadLetters)}</Fact>}
                {live.errRps > 0.05 && <Fact tone="bad" title="Failed requests per second">✕ {formatRate(live.errRps)}</Fact>}
              </>
            )
          )}
        </div>
      )}

      {live?.alert && <div className={`px-4 py-1 text-[11px] font-medium rounded-b-lg ${alertTone}`}>{live.alert}</div>}

      <Handle type="source" position={Position.Right} style={{ borderColor: color, right: -6 }} />
    </div>
  );
});

ComponentNode.displayName = 'ComponentNode';
