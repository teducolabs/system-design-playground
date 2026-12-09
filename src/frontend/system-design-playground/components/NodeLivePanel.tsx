import React from 'react';
import type { NodeLiveStats, NodeLiveStatus } from '../simulation/types';
import { formatCount, formatMs, formatRate } from '../simulation/format';

const BORDER_BY_STATUS: Record<NodeLiveStatus, string> = {
  idle: 'border-slate-700',
  healthy: 'border-emerald-500/70',
  warning: 'border-amber-500/80',
  critical: 'border-red-500/80',
  down: 'border-red-700',
};

export function liveBorderClass(status: NodeLiveStatus): string {
  return BORDER_BY_STATUS[status];
}

const DOT_BY_STATUS: Record<NodeLiveStatus, string> = {
  idle: 'bg-slate-600',
  healthy: 'bg-emerald-500',
  warning: 'bg-amber-500',
  critical: 'bg-red-500',
  down: 'bg-red-700',
};

export const LiveStatusDot: React.FC<{ status: NodeLiveStatus }> = ({ status }) => (
  <span className="relative flex h-4 w-4">
    {(status === 'critical' || status === 'warning') && (
      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${DOT_BY_STATUS[status]}`} />
    )}
    <span className={`relative inline-flex rounded-full h-4 w-4 border-2 border-slate-900 ${DOT_BY_STATUS[status]}`} />
  </span>
);

function barColor(ratio: number): string {
  if (ratio >= 0.9) return 'bg-red-500';
  if (ratio >= 0.75) return 'bg-amber-500';
  return 'bg-sky-500';
}

const Bar: React.FC<{ label: string; ratio: number; value: string }> = ({ label, ratio, value }) => (
  <div>
    <div className="flex justify-between items-center text-[10px] mb-1">
      <span className="text-slate-400">{label}</span>
      <span className="font-mono text-slate-300">{value}</span>
    </div>
    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-300 ${barColor(ratio)}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  </div>
);

const Cell: React.FC<{ label: string; value: string; tone?: 'bad' }> = ({ label, value, tone }) => (
  <div className="bg-slate-800/60 rounded-md px-2 py-1">
    <div className="text-[9px] uppercase tracking-wider text-slate-500">{label}</div>
    <div className={`text-sm font-mono font-semibold ${tone === 'bad' ? 'text-red-400' : 'text-white'}`}>{value}</div>
  </div>
);

/** Số liệu trực tiếp hiển thị trên thẻ node khi đang mô phỏng */
export const NodeLivePanel: React.FC<{ stats: NodeLiveStats }> = ({ stats }) => {
  const errorShare = stats.inRps > 0 ? stats.errRps / stats.inRps : 0;
  const secondLabel = stats.backlog !== undefined ? 'Backlog' : stats.instances !== undefined ? 'Instances' : 'Queue';
  const secondValue =
    stats.backlog !== undefined
      ? formatCount(stats.backlog)
      : stats.instances !== undefined
        ? `${stats.instances}${stats.pendingInstances ? ` +${stats.pendingInstances}` : ''}`
        : formatCount(stats.queue);

  return (
    <div className="space-y-2 pt-3 border-t border-slate-800">
      {stats.alert && (
        <div
          className={`text-[11px] font-medium px-2 py-1 rounded-md border ${
            stats.status === 'down' || stats.status === 'critical'
              ? 'bg-red-500/10 border-red-500/40 text-red-300'
              : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
          }`}
        >
          {stats.alert}
        </div>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <Cell label="Served" value={`${formatRate(stats.okRps)}/s`} />
        <Cell label={secondLabel} value={secondValue} />
      </div>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>
          Latency <span className="font-mono text-slate-200">{formatMs(stats.latencyMs)}</span>
        </span>
        {errorShare > 0.0005 && (
          <span className="text-red-400 font-mono">{(errorShare * 100).toFixed(1)}% err</span>
        )}
      </div>
      <Bar label={stats.utilizationLabel} ratio={stats.utilization} value={`${(stats.utilization * 100).toFixed(0)}%`} />
      {stats.memoryLimitMb !== undefined && stats.memoryMb !== undefined && (
        <Bar
          label="Memory"
          ratio={stats.memoryMb / stats.memoryLimitMb}
          value={`${(stats.memoryMb / 1024).toFixed(1)} / ${(stats.memoryLimitMb / 1024).toFixed(0)} GB`}
        />
      )}
    </div>
  );
};
