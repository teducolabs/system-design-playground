import React, { useEffect } from 'react';
import { AlertOctagon, AlertTriangle, Info } from 'lucide-react';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { ZONES, type SimEvent } from '../../simulation/types';
import { formatSimTime } from '../../simulation/format';
import { SectionTitle } from './ui';

/** Simulation settings: seed, stop on first crash, zone outage */
export const SimulationSettings: React.FC = () => {
  const seed = useLiveSimStore((s) => s.seed);
  const setSeed = useLiveSimStore((s) => s.setSeed);
  const pauseOnCrash = useLiveSimStore((s) => s.pauseOnCrash);
  const setPauseOnCrash = useLiveSimStore((s) => s.setPauseOnCrash);
  const failedZones = useLiveSimStore((s) => s.failedZones);
  const toggleZone = useLiveSimStore((s) => s.toggleZone);
  const status = useLiveSimStore((s) => s.status);

  return (
    <div className="w-72 space-y-4 text-[13px]">
      <section>
        <SectionTitle>Run</SectionTitle>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="sim-seed" className="text-gray-700">
            Random seed
          </label>
          <input
            id="sim-seed"
            type="number"
            min={0}
            step={1}
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value))}
            className="w-24 h-8 rounded-lg border border-border bg-white px-2.5 text-right tabular-nums text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
        </div>
        {status !== 'stopped' && <p className="text-[11px] text-muted mt-1">A new seed applies on the next run (reset, then Run).</p>}
        <label className="flex items-center gap-2 mt-3 text-gray-700 cursor-pointer">
          <input type="checkbox" checked={pauseOnCrash} onChange={(e) => setPauseOnCrash(e.target.checked)} className="accent-primary w-4 h-4" />
          Pause on first crash
        </label>
      </section>

      <section>
        <SectionTitle>Zone outage</SectionTitle>
        <div className="flex gap-1.5">
          {ZONES.map((zone) => {
            const failed = failedZones.includes(zone);
            return (
              <button
                key={zone}
                type="button"
                onClick={() => toggleZone(zone)}
                aria-pressed={failed}
                className={`flex-1 h-8 rounded-lg border text-[12px] font-medium transition-colors ${
                  failed ? 'bg-red-50 border-red-300 text-red-700' : 'bg-white border-border text-gray-700 hover:border-gray-300'
                }`}
              >
                {failed ? `Restore ${zone.toUpperCase()}` : `Fail ${zone.toUpperCase()}`}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-muted mt-1.5">Takes down every component placed in that zone. Set a component's zone in its properties.</p>
      </section>
    </div>
  );
};

const SEVERITY_ICON: Record<SimEvent['severity'], React.ReactNode> = {
  info: <Info className="w-4 h-4 text-sky-600 shrink-0" aria-label="Info" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-label="Warning" />,
  critical: <AlertOctagon className="w-4 h-4 text-red-600 shrink-0" aria-label="Critical" />,
};

/** Event log for the run: crash, restart, scale, overload, zone. Click to select the related node */
export const EventLog: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const events = useLiveSimStore((s) => s.events);
  const markEventsRead = useLiveSimStore((s) => s.markEventsRead);
  const selectNode = useDiagramStore((s) => s.selectNode);

  // While the list is open, new events count as read
  useEffect(() => {
    markEventsRead();
  }, [events.length, markEventsRead]);
  const recent = [...events].reverse();

  return (
    <div className={embedded ? 'w-full' : 'w-[340px]'}>
      {!embedded && <SectionTitle right={<span className="text-[11px] text-muted">{events.length} total</span>}>Events</SectionTitle>}
      {recent.length === 0 ? (
        <p className="text-[12px] text-muted py-6 text-center">No events yet. Crashes, restarts and scaling show up here.</p>
      ) : (
        <ul className={embedded ? '-mx-1.5' : 'max-h-80 overflow-y-auto -mx-1.5'}>
          {recent.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                disabled={!event.nodeId}
                onClick={() => event.nodeId && selectNode(event.nodeId)}
                className="w-full flex items-start gap-2.5 px-1.5 py-1.5 rounded-lg text-left hover:bg-gray-50 disabled:hover:bg-transparent disabled:cursor-default"
              >
                {SEVERITY_ICON[event.severity]}
                <span className="flex-1 text-[12px] text-ink leading-snug">{event.message}</span>
                <span className="text-[11px] tabular-nums text-muted whitespace-nowrap">{formatSimTime(event.t)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
