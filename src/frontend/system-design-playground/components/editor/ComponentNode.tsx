import React, { memo, useEffect, useRef, useState } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { Info } from 'lucide-react';
import { componentOf, kindLabel, type NodeData } from '../../diagram/model';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useNodeLiveStats } from '../../stores/useLiveSimStore';
import type { NodeLiveStats, NodeLiveStatus } from '../../simulation/types';
import { formatCount, formatRate } from '../../simulation/format';
import { KindIcon, handleColor } from './ui';

const STATUS_DOT: Record<NodeLiveStatus, string> = {
  idle: 'bg-gray-300',
  healthy: 'bg-emerald-500',
  warning: 'bg-amber-500',
  critical: 'bg-red-500',
  down: 'bg-red-600',
};

const STATUS_RING: Record<NodeLiveStatus, string> = {
  idle: 'border-border',
  healthy: 'border-border',
  warning: 'border-amber-300',
  critical: 'border-red-300',
  down: 'border-red-400',
};

const Cell: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex-1 min-w-0 rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-1.5">
    <div className="text-[10px] text-muted">{label}</div>
    <div className="text-[15px] font-semibold text-ink tabular-nums truncate">{value}</div>
  </div>
);

const Meter: React.FC<{ label: string; ratio: number; value: string }> = ({ label, ratio, value }) => {
  const color = ratio >= 0.9 ? 'bg-red-500' : ratio >= 0.75 ? 'bg-amber-500' : 'bg-sky-500';
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-muted">{label}</span>
        <span className="font-medium text-ink tabular-nums">{value}</span>
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full rounded-full transition-[width] duration-300 ${color}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
    </div>
  );
};

function secondCell(stats: NodeLiveStats): [string, string] {
  if (stats.backlog !== undefined) return ['Backlog', formatCount(stats.backlog)];
  if (stats.instances !== undefined) return ['Instances', `${stats.instances}${stats.pendingInstances ? ` +${stats.pendingInstances}` : ''}`];
  return ['Queue', formatCount(stats.queue)];
}

/** Tên node: bấm đúp để đổi */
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
      <div className="text-[15px] font-semibold text-ink truncate leading-tight" onDoubleClick={() => { setDraft(label); setEditing(true); }} title="Double-click to rename">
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
      className="nodrag w-full text-[15px] font-semibold text-ink leading-tight bg-white border border-primary rounded px-1 -mx-1 outline-none"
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

/** Thẻ node trên canvas: icon, tên, kiểu; khi mô phỏng thì hiện cảnh báo, số request và mức dùng tài nguyên */
export const ComponentNode = memo(({ id, data, selected }: NodeProps<NodeData>) => {
  const live = useNodeLiveStats(id);
  const selectNode = useDiagramStore((s) => s.selectNode);
  const component = componentOf(data);
  const color = handleColor(data.kind);
  const isSource = data.kind === 'trafficSource';
  const status: NodeLiveStatus = live?.status ?? 'idle';

  const border = selected ? 'border-primary ring-4 ring-primary/10' : STATUS_RING[status];
  const [secondLabel, secondValue] = live ? secondCell(live) : ['', ''];

  return (
    <div className={`w-[228px] rounded-2xl bg-white border shadow-float transition-colors ${border}`}>
      {!isSource && (
        <Handle type="target" position={Position.Left} style={{ borderColor: color, left: -6 }} />
      )}

      <div className="p-3.5">
        <div className="flex items-center gap-3">
          <KindIcon kind={data.kind} icon={component.icon} size="lg" />
          <div className="min-w-0 flex-1">
            <Title nodeId={id} label={data.label} />
            <div className="text-[12px] text-muted truncate">{kindLabel(data.kind)}</div>
          </div>
          <div className="flex items-center gap-1.5 self-start">
            <button
              type="button"
              className="nodrag text-gray-300 hover:text-muted"
              title="Properties"
              onClick={(e) => {
                e.stopPropagation();
                selectNode(id);
              }}
            >
              <Info className="w-4 h-4" />
            </button>
            <span className={`w-2 h-2 rounded-full ${STATUS_DOT[status]}`} title={status} />
          </div>
        </div>

        {isSource && !live && (
          <div className="flex gap-2 mt-3">
            <Cell label="Users" value={formatCount(data.params.users)} />
            <Cell label="Rate" value={`${formatRate(data.params.requestsPerSecond)}/s`} />
          </div>
        )}

        {live && (
          <div className="mt-3 space-y-2.5">
            {live.alert && (
              <div
                className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border ${
                  status === 'down' || status === 'critical'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                ⚠ {live.alert}
              </div>
            )}
            <div className="flex gap-2">
              {isSource ? (
                <>
                  <Cell label="Users" value={formatCount(data.params.users)} />
                  <Cell label="Rate" value={`${formatRate(live.inRps)}/s`} />
                </>
              ) : (
                <>
                  <Cell label="Served" value={`${formatRate(live.okRps)}/s`} />
                  <Cell label={secondLabel} value={secondValue} />
                </>
              )}
            </div>
            {!isSource && <Meter label={live.utilizationLabel} ratio={live.utilization} value={`${Math.round(live.utilization * 100)}%`} />}
            {live.memoryLimitMb !== undefined && live.memoryMb !== undefined && (
              <Meter
                label="Memory"
                ratio={live.memoryMb / live.memoryLimitMb}
                value={`${(live.memoryMb / 1024).toFixed(1)} / ${(live.memoryLimitMb / 1024).toFixed(0)} GB`}
              />
            )}
          </div>
        )}
      </div>

      <Handle type="source" position={Position.Right} style={{ borderColor: color, right: -6 }} />
    </div>
  );
});

ComponentNode.displayName = 'ComponentNode';
