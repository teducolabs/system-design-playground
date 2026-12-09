import React, { useState } from 'react';
import { AlertTriangle, ChartLine, ChevronDown } from 'lucide-react';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { formatCount, formatMs, formatPercent, formatRate, formatSimTime } from '../../simulation/format';
import { FloatingPanel } from './ui';
import { LiveCharts } from './LiveCharts';

type Tone = 'default' | 'warn' | 'bad';

const TONE: Record<Tone, string> = {
  default: 'text-ink',
  warn: 'text-amber-700',
  bad: 'text-red-600',
};

const Stat: React.FC<{ label: string; value: string; tone?: Tone }> = ({ label, value, tone = 'default' }) => (
  <div className="flex flex-col px-2.5 min-w-[68px]">
    <span className="text-[10px] text-muted whitespace-nowrap">{label}</span>
    <span className={`text-[14px] font-semibold tabular-nums whitespace-nowrap ${TONE[tone]}`}>
      {tone !== 'default' && <span className="sr-only">{tone === 'bad' ? 'Critical: ' : 'Warning: '}</span>}
      {value}
    </span>
  </div>
);

/** Số liệu toàn hệ thống ở giữa đáy canvas; mở rộng để xem biểu đồ trực tiếp */
export const StatsBar: React.FC = () => {
  const status = useLiveSimStore((s) => s.status);
  const snapshot = useLiveSimStore((s) => s.snapshot);
  const error = useLiveSimStore((s) => s.error);
  const pausedReason = useLiveSimStore((s) => s.pausedReason);
  const [chartsOpen, setChartsOpen] = useState(false);

  if (status === 'stopped' && !error) return null;

  const g = snapshot?.global;
  const noSource = snapshot !== null && snapshot.sourceCount === 0;
  const errorTone: Tone = !g ? 'default' : g.errorRate > 0.05 ? 'bad' : g.errorRate > 0.005 ? 'warn' : 'default';
  const p99Tone: Tone = !g?.p99LatencyMs ? 'default' : g.p99LatencyMs > 1000 ? 'bad' : g.p99LatencyMs > 300 ? 'warn' : 'default';
  const notice = error ?? pausedReason ?? (noSource ? 'No traffic source — add “Users” (or another client) and connect it.' : null);

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 w-[min(1040px,calc(100%-640px))] min-w-[560px] pointer-events-none">
      {notice && (
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-medium shadow-sm">
          <AlertTriangle className="w-4 h-4" />
          {notice}
        </div>
      )}
      {chartsOpen && (
        <FloatingPanel className="pointer-events-auto w-full px-4 py-3">
          <LiveCharts />
        </FloatingPanel>
      )}
      <FloatingPanel className="pointer-events-auto flex items-center py-1.5 pl-1.5 pr-1.5 max-w-full overflow-x-auto">
        <Stat label="Sim time" value={snapshot ? formatSimTime(snapshot.time) : '—'} />
        <Stat label="Throughput" value={g ? `${formatRate(g.throughput)}/s` : '—'} />
        <Stat label="p50" value={formatMs(g?.p50LatencyMs)} />
        <Stat label="p95" value={formatMs(g?.p95LatencyMs)} />
        <Stat label="p99" value={formatMs(g?.p99LatencyMs)} tone={p99Tone} />
        <Stat label="Errors" value={g ? formatPercent(g.errorRate) : '—'} tone={errorTone} />
        <Stat label="In flight" value={g ? formatCount(g.inFlight) : '—'} />
        <button
          type="button"
          onClick={() => setChartsOpen((open) => !open)}
          aria-expanded={chartsOpen}
          className={`ml-1 h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-[13px] font-medium whitespace-nowrap transition-colors ${
            chartsOpen ? 'bg-gray-100 text-ink' : 'text-muted hover:text-ink hover:bg-gray-100'
          }`}
        >
          {chartsOpen ? <ChevronDown className="w-4 h-4" /> : <ChartLine className="w-4 h-4" />}
          Charts
        </button>
      </FloatingPanel>
    </div>
  );
};
