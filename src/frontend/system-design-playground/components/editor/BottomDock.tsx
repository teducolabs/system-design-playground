import React from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { formatCost, formatCount, formatMs, formatPercent, formatRate, formatSimTime } from '../../simulation/format';
import { LiveCharts } from './LiveCharts';
import { EventLog } from './SimPopovers';

export type DockTab = 'metrics' | 'trends' | 'events';

type Tone = 'default' | 'warn' | 'bad';

const TONE: Record<Tone, string> = {
  default: 'text-ink',
  warn: 'text-amber-700',
  bad: 'text-red-600',
};

const TABS: { id: DockTab; label: string }[] = [
  { id: 'metrics', label: 'Metrics' },
  { id: 'trends', label: 'Trends' },
  { id: 'events', label: 'Events' },
];

/** Metric tile in the Metrics tab */
const MetricCard: React.FC<{ label: string; value: string; hint?: string; tone?: Tone }> = ({ label, value, hint, tone = 'default' }) => (
  <div className="rounded-lg border border-border bg-white px-3 py-2">
    <div className="text-[11px] text-muted">{label}</div>
    <div className={`text-[18px] font-semibold tabular-nums leading-tight ${TONE[tone]}`}>
      {tone !== 'default' && <span className="sr-only">{tone === 'bad' ? 'Critical: ' : 'Warning: '}</span>}
      {value}
    </div>
    {hint && <div className="text-[10px] text-gray-400">{hint}</div>}
  </div>
);

/** Quick readout on the tab bar, always visible even when the dock is collapsed */
const Readout: React.FC<{ label: string; value: string; tone?: Tone }> = ({ label, value, tone = 'default' }) => (
  <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
    <span className="text-[11px] text-muted">{label}</span>
    <span className={`text-[12px] font-semibold tabular-nums ${TONE[tone]}`}>{value}</span>
  </span>
);

/**
 * Dock below the canvas: Metrics tab (system-wide figures), Trends (live charts), Events (incident log).
 * The tab bar is always shown with quick readouts; the content area is collapsible.
 */
export const BottomDock: React.FC<{
  tab: DockTab;
  open: boolean;
  onTabChange: (tab: DockTab) => void;
  onToggle: () => void;
}> = ({ tab, open, onTabChange, onToggle }) => {
  const status = useLiveSimStore((s) => s.status);
  const snapshot = useLiveSimStore((s) => s.snapshot);
  const error = useLiveSimStore((s) => s.error);
  const pausedReason = useLiveSimStore((s) => s.pausedReason);
  const unreadEvents = useLiveSimStore((s) => s.unreadEvents);

  const g = snapshot?.global;
  const noSource = snapshot !== null && snapshot.sourceCount === 0;
  const errorTone: Tone = !g ? 'default' : g.errorRate > 0.05 ? 'bad' : g.errorRate > 0.005 ? 'warn' : 'default';
  const p99Tone: Tone = !g?.p99LatencyMs ? 'default' : g.p99LatencyMs > 1000 ? 'bad' : g.p99LatencyMs > 300 ? 'warn' : 'default';
  const notice = error ?? pausedReason ?? (noSource ? 'No traffic source — add “Users” (or another client) and connect it.' : null);
  const idle = status === 'stopped' && !snapshot;

  return (
    <section className="shrink-0 border-t border-border bg-surface flex flex-col" aria-label="Simulation dock">
      <div className="h-9 flex items-center gap-1 px-2" role="tablist">
        {TABS.map((item) => {
          const active = open && tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => (active ? onToggle() : onTabChange(item.id))}
              className={`relative h-9 px-3 text-[12px] font-medium transition-colors ${active ? 'text-ink' : 'text-muted hover:text-ink'}`}
            >
              {item.label}
              {item.id === 'events' && unreadEvents > 0 && !(active && open) && (
                <span className="ml-1.5 px-1.5 rounded-full bg-amber-500 text-[10px] font-bold text-white">{unreadEvents > 99 ? '99+' : unreadEvents}</span>
              )}
              {active && <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-primary" />}
            </button>
          );
        })}

        {notice && (
          <span className="ml-2 inline-flex items-center gap-1.5 min-w-0 text-[12px] text-amber-800" title={notice}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{notice}</span>
          </span>
        )}

        <div className="ml-auto flex items-center gap-4 pl-3 overflow-hidden">
          {g && (
            <>
              <Readout label="req/s" value={formatRate(g.throughput)} />
              <Readout label="p99" value={formatMs(g.p99LatencyMs)} tone={p99Tone} />
              <Readout label="failed" value={formatPercent(g.errorRate)} tone={errorTone} />
              <Readout label="cost/mo" value={formatCost(g.costPerMonth)} />
            </>
          )}
          <button type="button" onClick={onToggle} className="p-1 text-muted hover:text-ink" title={open ? 'Collapse dock' : 'Expand dock'}>
            {open ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="h-[220px] border-t border-border overflow-y-auto px-3 py-3">
          {tab === 'metrics' &&
            (idle ? (
              <p className="h-full flex items-center justify-center text-[12px] text-muted">Press Run (Space) to start the simulation — live numbers appear here.</p>
            ) : (
              <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(130px,1fr))]">
                <MetricCard label="Elapsed" value={snapshot ? formatSimTime(snapshot.time) : '—'} hint="simulated time" />
                <MetricCard label="Req/s" value={g ? formatRate(g.throughput) : '—'} hint="completed requests" />
                <MetricCard label="Median" value={formatMs(g?.p50LatencyMs)} hint="p50 latency" />
                <MetricCard label="p95" value={formatMs(g?.p95LatencyMs)} hint="latency" />
                <MetricCard label="p99" value={formatMs(g?.p99LatencyMs)} hint="latency" tone={p99Tone} />
                <MetricCard label="Failed" value={g ? formatPercent(g.errorRate) : '—'} hint="of requests" tone={errorTone} />
                <MetricCard label="Active" value={g ? formatCount(g.inFlight) : '—'} hint="requests in flight" />
                <MetricCard label="Cost" value={g ? `${formatCost(g.costPerMonth)}/mo` : '—'} hint="estimated at this load" />
              </div>
            ))}
          {tab === 'trends' && <LiveCharts />}
          {tab === 'events' && <EventLog embedded />}
        </div>
      )}
    </section>
  );
};
