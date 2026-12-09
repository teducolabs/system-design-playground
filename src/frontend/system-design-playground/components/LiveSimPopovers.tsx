import React, { useEffect, useRef } from 'react';
import { AlertOctagon, AlertTriangle, Info } from 'lucide-react';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { useDiagramStore } from '../stores/useDiagramStore';
import { ZONES, type SimEvent } from '../simulation/types';
import { formatSimTime } from '../simulation/format';

/** Khung popover mở lên phía trên thanh điều khiển; click ra ngoài hoặc Esc để đóng */
export const Popover: React.FC<{ onClose: () => void; className?: string; children: React.ReactNode }> = ({
  onClose,
  className = '',
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // Trì hoãn để chính cú click mở popover không đóng nó ngay
    const timer = setTimeout(() => document.addEventListener('mousedown', onPointer));
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      className={`absolute bottom-full mb-2 z-40 bg-surface border border-border rounded-xl shadow-2xl p-3 ${className}`}
    >
      {children}
    </div>
  );
};

/** Cài đặt mô phỏng: seed, dừng ở lần crash đầu, zone outage */
export const SimulationSettings: React.FC = () => {
  const seed = useLiveSimStore((s) => s.seed);
  const setSeed = useLiveSimStore((s) => s.setSeed);
  const pauseOnCrash = useLiveSimStore((s) => s.pauseOnCrash);
  const setPauseOnCrash = useLiveSimStore((s) => s.setPauseOnCrash);
  const failedZones = useLiveSimStore((s) => s.failedZones);
  const toggleZone = useLiveSimStore((s) => s.toggleZone);
  const status = useLiveSimStore((s) => s.status);

  return (
    <div className="w-64 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="sim-seed" className="text-gray-300">
          Random seed
        </label>
        <input
          id="sim-seed"
          type="number"
          min={0}
          step={1}
          value={seed}
          onChange={(e) => setSeed(Number(e.target.value))}
          className="w-24 bg-background border border-border rounded-md px-2 py-1 text-right font-mono text-white focus:outline-none focus:border-primary"
        />
      </div>
      {status !== 'stopped' && <p className="text-[10px] text-gray-500 -mt-2">New seed applies on the next run (Stop, then Run).</p>}

      <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
        <input type="checkbox" checked={pauseOnCrash} onChange={(e) => setPauseOnCrash(e.target.checked)} className="accent-primary" />
        Pause on first crash
      </label>

      <div>
        <div className="text-gray-300 mb-1.5">Zone outage</div>
        <div className="flex gap-1.5">
          {ZONES.map((zone) => {
            const failed = failedZones.includes(zone);
            return (
              <button
                key={zone}
                type="button"
                onClick={() => toggleZone(zone)}
                aria-pressed={failed}
                className={`flex-1 px-2 py-1 rounded-md border font-medium ${
                  failed
                    ? 'bg-red-500/20 border-red-500/60 text-red-200'
                    : 'bg-background border-border text-gray-300 hover:border-gray-500 hover:text-white'
                }`}
              >
                {failed ? `Restore ${zone.toUpperCase()}` : `Fail ${zone.toUpperCase()}`}
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-gray-500 mt-1.5">Takes down every component placed in that zone. Set zones in the Properties panel.</p>
      </div>
    </div>
  );
};

const SEVERITY_ICON: Record<SimEvent['severity'], React.ReactNode> = {
  info: <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" aria-label="Info" />,
  warning: <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-label="Warning" />,
  critical: <AlertOctagon className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" aria-label="Critical" />,
};

/** Nhật ký sự kiện của lần chạy: crash, restart, scale, quá tải, zone... Bấm để chọn node liên quan */
export const EventLog: React.FC = () => {
  const events = useLiveSimStore((s) => s.events);
  const markEventsRead = useLiveSimStore((s) => s.markEventsRead);
  const selectNode = useDiagramStore((s) => s.selectNode);

  // Đang mở danh sách thì sự kiện mới coi như đã đọc
  useEffect(() => {
    markEventsRead();
  }, [events.length, markEventsRead]);
  const recent = [...events].reverse();

  return (
    <div className="w-80">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-white">Events</span>
        <span className="text-[10px] text-secondary">{events.length} total</span>
      </div>
      {recent.length === 0 ? (
        <p className="text-[11px] text-secondary py-4 text-center">No events yet.</p>
      ) : (
        <ul className="max-h-72 overflow-y-auto space-y-0.5 -mx-1">
          {recent.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                disabled={!event.nodeId}
                onClick={() => event.nodeId && selectNode(event.nodeId)}
                className="w-full flex items-start gap-2 px-1.5 py-1 rounded text-left hover:bg-surface-hover disabled:hover:bg-transparent disabled:cursor-default"
              >
                {SEVERITY_ICON[event.severity]}
                <span className="flex-1 text-[11px] text-gray-200 leading-snug">{event.message}</span>
                <span className="text-[10px] font-mono text-secondary whitespace-nowrap">{formatSimTime(event.t)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
