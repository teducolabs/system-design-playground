import React from 'react';
import { AlertTriangle, Pause, Play, RotateCcw } from 'lucide-react';
import { SPEED_OPTIONS, useLiveSimStore } from '../stores/useLiveSimStore';
import { useDiagramStore } from '../stores/useDiagramStore';
import { buildSimGraph } from '../simulation/graph';
import { formatCount, formatMs, formatPercent, formatRate, formatSimTime } from '../simulation/format';

interface MetricProps {
  label: string;
  value: string;
  tone?: 'default' | 'warn' | 'bad';
}

const Metric: React.FC<MetricProps> = ({ label, value, tone = 'default' }) => (
  <div className="flex flex-col min-w-[64px]">
    <span className="text-[9px] uppercase tracking-wider text-secondary whitespace-nowrap">{label}</span>
    <span
      className={`text-sm font-mono font-semibold whitespace-nowrap ${
        tone === 'bad' ? 'text-red-400' : tone === 'warn' ? 'text-amber-400' : 'text-white'
      }`}
    >
      {value}
    </span>
  </div>
);

/** Thanh điều khiển mô phỏng trực tiếp: chạy / tạm dừng / dừng, tốc độ và số liệu toàn hệ thống */
export const LiveSimulationBar: React.FC = () => {
  const status = useLiveSimStore((s) => s.status);
  const speed = useLiveSimStore((s) => s.speed);
  const snapshot = useLiveSimStore((s) => s.snapshot);
  const error = useLiveSimStore((s) => s.error);
  const play = useLiveSimStore((s) => s.play);
  const pause = useLiveSimStore((s) => s.pause);
  const stop = useLiveSimStore((s) => s.stop);
  const setSpeed = useLiveSimStore((s) => s.setSpeed);

  const handlePlayPause = () => {
    if (status === 'running') {
      pause();
      return;
    }
    const { nodes, edges } = useDiagramStore.getState();
    play(buildSimGraph(nodes, edges));
  };

  const g = snapshot?.global;
  const active = status !== 'stopped';
  const noSource = active && snapshot !== null && snapshot.sourceCount === 0;
  const errorTone = !g ? 'default' : g.errorRate > 0.05 ? 'bad' : g.errorRate > 0.005 ? 'warn' : 'default';
  const p99Tone = !g?.p99LatencyMs ? 'default' : g.p99LatencyMs > 1000 ? 'bad' : g.p99LatencyMs > 300 ? 'warn' : 'default';

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 pointer-events-none">
      {(noSource || error) && (
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs">
          <AlertTriangle className="w-3.5 h-3.5" />
          {error ?? 'No traffic source — drag “Users” (or another client) onto the canvas and connect it.'}
        </div>
      )}
      <div className="pointer-events-auto flex items-center gap-4 bg-surface/95 backdrop-blur border border-border rounded-xl shadow-xl px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePlayPause}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              status === 'running' ? 'bg-primary text-white hover:bg-primary-hover' : 'bg-white text-black hover:bg-gray-200'
            }`}
            title={status === 'running' ? 'Pause simulation' : 'Run live simulation'}
          >
            {status === 'running' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {status === 'running' ? 'Pause' : status === 'paused' ? 'Resume' : 'Run'}
          </button>
          <button
            type="button"
            onClick={stop}
            disabled={!active}
            className="p-1.5 rounded-lg text-secondary hover:text-white hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent"
            title="Stop and reset"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <div className="flex items-center rounded-lg border border-border overflow-hidden ml-1">
            {SPEED_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSpeed(option)}
                className={`px-2 py-1 text-[11px] font-mono ${
                  speed === option ? 'bg-primary/25 text-white' : 'text-secondary hover:text-white hover:bg-surface-hover'
                }`}
              >
                {option}×
              </button>
            ))}
          </div>
        </div>

        <div className="w-px self-stretch bg-border" />

        <div className="flex items-center gap-4">
          <Metric label="Sim time" value={snapshot ? formatSimTime(snapshot.time) : '—'} />
          <Metric label="Throughput" value={g ? `${formatRate(g.throughput)}/s` : '—'} />
          <Metric label="Avg latency" value={formatMs(g?.avgLatencyMs)} />
          <Metric label="P95" value={formatMs(g?.p95LatencyMs)} />
          <Metric label="P99" value={formatMs(g?.p99LatencyMs)} tone={p99Tone} />
          <Metric label="Error rate" value={g ? formatPercent(g.errorRate) : '—'} tone={errorTone} />
          <Metric label="In flight" value={g ? formatCount(g.inFlight) : '—'} />
        </div>
      </div>
    </div>
  );
};
