import React from 'react';
import { Clock, MapPin, Skull, Zap } from 'lucide-react';
import { useLiveSimStore, useNodeFaults } from '../stores/useLiveSimStore';
import { useDiagramStore } from '../stores/useDiagramStore';
import { ZONES, type ZoneId } from '../simulation/types';

const ADDED_LATENCY_MS = 200;
const INJECTED_FAIL_RATE = 0.1;

interface ToggleProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
}

const Toggle: React.FC<ToggleProps> = ({ active, onClick, icon, label, danger }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors ${
      active
        ? danger
          ? 'bg-red-500/20 border-red-500/60 text-red-200'
          : 'bg-amber-500/20 border-amber-500/60 text-amber-200'
        : 'bg-background border-border text-gray-300 hover:border-gray-500 hover:text-white'
    }`}
  >
    {icon}
    {label}
  </button>
);

/**
 * Chèn lỗi vào node đang chọn và đặt availability zone.
 * Lỗi chỉ sống trong lần chạy mô phỏng (Stop sẽ xoá); zone là thuộc tính thiết kế nên lưu cùng sơ đồ.
 */
export const FaultInjectionPanel: React.FC<{ nodeId: string; zone?: ZoneId }> = ({ nodeId, zone }) => {
  const faults = useNodeFaults(nodeId);
  const setFault = useLiveSimStore((s) => s.setFault);
  const status = useLiveSimStore((s) => s.status);
  const updateNodeData = useDiagramStore((s) => s.updateNodeData);

  return (
    <div className="space-y-3">
      <h4 className="text-[10px] font-bold uppercase tracking-wider text-secondary flex items-center gap-2">
        <Zap className="w-3.5 h-3.5" />
        Fault injection
      </h4>
      <div className="flex flex-wrap gap-2">
        <Toggle
          danger
          active={Boolean(faults?.killed)}
          onClick={() => setFault(nodeId, { killed: !faults?.killed })}
          icon={<Skull className="w-3.5 h-3.5" />}
          label="Kill"
        />
        <Toggle
          active={(faults?.addedLatencyMs ?? 0) > 0}
          onClick={() => setFault(nodeId, { addedLatencyMs: faults?.addedLatencyMs ? undefined : ADDED_LATENCY_MS })}
          icon={<Clock className="w-3.5 h-3.5" />}
          label={`+${ADDED_LATENCY_MS} ms latency`}
        />
        <Toggle
          active={(faults?.failRate ?? 0) > 0}
          onClick={() => setFault(nodeId, { failRate: faults?.failRate ? undefined : INJECTED_FAIL_RATE })}
          icon={<Zap className="w-3.5 h-3.5" />}
          label={`Fail ${INJECTED_FAIL_RATE * 100}%`}
        />
      </div>
      <p className="text-[10px] text-gray-500">
        {status === 'stopped'
          ? 'Applies when the live simulation runs. Cleared on Stop, not saved with the diagram.'
          : 'Applied to the running simulation. Cleared on Stop, not saved with the diagram.'}
      </p>

      <div className="flex items-center justify-between gap-3 pt-1">
        <label className="text-xs text-gray-400 flex items-center gap-1.5" htmlFor={`zone-${nodeId}`}>
          <MapPin className="w-3.5 h-3.5" />
          Availability zone
        </label>
        <select
          id={`zone-${nodeId}`}
          className="w-28 bg-background border border-border rounded-md px-2 py-1.5 text-sm text-white focus:outline-none focus:border-primary"
          value={zone ?? ''}
          onChange={(e) => updateNodeData(nodeId, { zone: (e.target.value || undefined) as ZoneId | undefined })}
        >
          <option value="">Not set</option>
          {ZONES.map((z) => (
            <option key={z} value={z}>
              Zone {z.toUpperCase()}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
