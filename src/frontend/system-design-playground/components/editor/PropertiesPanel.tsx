import React, { useEffect, useState } from 'react';
import { Clock, Copy, Eraser, Skull, Trash2, X, Zap } from 'lucide-react';
import { getKind, resolveParams, sanitizeParam, type ParamDefinition } from '../../catalog';
import { componentOf, type FlowNode } from '../../diagram/model';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useLiveSimStore, useNodeFaults } from '../../stores/useLiveSimStore';
import { ZONES, type ZoneId } from '../../simulation/types';
import { FLUSHABLE_KINDS } from '../../simulation/models';
import { GROUPS } from '../../catalog';
import { KindIcon, SectionTitle } from './ui';

const ADDED_LATENCY_MS = 200;
const INJECTED_FAIL_RATE = 0.1;
const groupLabel = new Map(GROUPS.map((g) => [g.id, g.label]));

/** Number input: keeps a draft while typing and commits only on blur/Enter, so min/max clamping does not interrupt the user mid-edit */
const NumberField: React.FC<{ definition: ParamDefinition; value: number; onCommit: (value: number) => void }> = ({ definition, value, onCommit }) => {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) setDraft(String(value));
    else onCommit(parsed);
  };
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <label htmlFor={`param-${definition.key}`} className="text-[13px] text-gray-700" title={definition.help}>
        {definition.label}
      </label>
      <div className="relative w-[104px] shrink-0">
        <input
          id={`param-${definition.key}`}
          type="number"
          inputMode="decimal"
          min={definition.min}
          max={definition.max}
          step={definition.step ?? (definition.integer ? 1 : 'any')}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') setDraft(String(value));
          }}
          className={`w-full h-8 rounded-lg border border-border bg-white pl-2.5 ${definition.unit ? 'pr-9' : 'pr-2.5'} text-[13px] text-ink tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/10`}
        />
        {definition.unit && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 pointer-events-none">{definition.unit}</span>}
      </div>
    </div>
  );
};

const FaultChip: React.FC<{ active: boolean; danger?: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, danger, onClick, children }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[12px] font-medium transition-colors ${
      active
        ? danger
          ? 'bg-red-50 border-red-300 text-red-700'
          : 'bg-amber-50 border-amber-300 text-amber-800'
        : danger
          ? 'bg-white border-border text-red-600 hover:border-red-300'
          : 'bg-white border-border text-gray-700 hover:border-gray-300'
    }`}
  >
    {children}
  </button>
);

/** Right-hand inspector content when a node is selected */
export const PropertiesPanel: React.FC<{ node: FlowNode }> = ({ node }) => {
  const updateNode = useDiagramStore((s) => s.updateNode);
  const removeNode = useDiagramStore((s) => s.removeNode);
  const duplicateNode = useDiagramStore((s) => s.duplicateNode);
  const selectNode = useDiagramStore((s) => s.selectNode);
  const faults = useNodeFaults(node.id);
  const setFault = useLiveSimStore((s) => s.setFault);
  const flushCache = useLiveSimStore((s) => s.flushCache);
  const simStopped = useLiveSimStore((s) => s.status === 'stopped');
  const [labelDraft, setLabelDraft] = useState(node.data.label);
  useEffect(() => setLabelDraft(node.data.label), [node.id, node.data.label]);

  const { kind, params } = node.data;
  const definition = getKind(kind);
  const component = componentOf(node.data);
  const isSource = kind === 'trafficSource';

  const groups = definition.params.reduce<Record<string, ParamDefinition[]>>((acc, param) => {
    (acc[param.group] ??= []).push(param);
    return acc;
  }, {});

  const commitParam = (key: string, raw: number) => {
    const value = sanitizeParam(kind, key, raw);
    if (value !== undefined) updateNode(node.id, { params: { ...params, [key]: value } });
  };

  const commitLabel = () => {
    const next = labelDraft.trim();
    if (next && next !== node.data.label) updateNode(node.id, { label: next });
    else setLabelDraft(node.data.label);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-border">
        <div className="flex items-start gap-3">
          <KindIcon kind={kind} icon={component.icon} size="lg" />
          <div className="min-w-0 flex-1">
            <input
              value={labelDraft}
              onChange={(e) => setLabelDraft(e.target.value)}
              onBlur={commitLabel}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className="w-full text-[15px] font-semibold text-ink bg-transparent rounded px-1 -mx-1 outline-none hover:bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20"
              aria-label="Component name"
            />
            <div className="text-[12px] text-muted truncate">
              {component.label} · {groupLabel.get(component.group)}
            </div>
            <div className="text-[11px] text-gray-400">Simulated as {definition.label.toLowerCase()}</div>
          </div>
          <button
            type="button"
            className="p-1 text-gray-400 hover:text-ink"
            title="Duplicate with connections (Ctrl+D)"
            aria-label="Duplicate component"
            onClick={() => duplicateNode(node.id)}
          >
            <Copy className="w-4 h-4" />
          </button>
          <button type="button" className="p-1 text-gray-400 hover:text-red-600" title="Delete component" onClick={() => removeNode(node.id)}>
            <Trash2 className="w-4 h-4" />
          </button>
          <button type="button" className="p-1 text-gray-400 hover:text-ink" title="Close" onClick={() => selectNode(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {!isSource && (
          <section>
            <SectionTitle>Fault injection</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              <FaultChip danger active={Boolean(faults?.killed)} onClick={() => setFault(node.id, { killed: !faults?.killed })}>
                <Skull className="w-3.5 h-3.5" />
                Kill
              </FaultChip>
              <FaultChip
                active={(faults?.addedLatencyMs ?? 0) > 0}
                onClick={() => setFault(node.id, { addedLatencyMs: faults?.addedLatencyMs ? undefined : ADDED_LATENCY_MS })}
              >
                <Clock className="w-3.5 h-3.5" />+{ADDED_LATENCY_MS} ms latency
              </FaultChip>
              <FaultChip
                active={(faults?.failRate ?? 0) > 0}
                onClick={() => setFault(node.id, { failRate: faults?.failRate ? undefined : INJECTED_FAIL_RATE })}
              >
                <Zap className="w-3.5 h-3.5" />
                Fail {INJECTED_FAIL_RATE * 100}%
              </FaultChip>
              {FLUSHABLE_KINDS.has(kind) && (
                <button
                  type="button"
                  disabled={simStopped}
                  onClick={() => flushCache(node.id)}
                  title={simStopped ? 'Run the simulation first' : 'Empty the cache now: every lookup misses until it warms up again (about 30 s)'}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[12px] font-medium transition-colors bg-white border-border text-gray-700 hover:border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Flush cache
                </button>
              )}
            </div>
          </section>
        )}

        {Object.entries(groups).map(([group, defs]) => (
          <section key={group}>
            <SectionTitle>{group}</SectionTitle>
            {defs.map((def) => (
              <NumberField key={def.key} definition={def} value={params[def.key]} onCommit={(value) => commitParam(def.key, value)} />
            ))}
          </section>
        ))}

        {!isSource && (
          <section>
            <SectionTitle>Placement</SectionTitle>
            <div className="flex items-center justify-between gap-3 py-1">
              <label htmlFor={`zone-${node.id}`} className="text-[13px] text-gray-700">
                Availability zone
              </label>
              <select
                id={`zone-${node.id}`}
                value={node.data.zone ?? ''}
                onChange={(e) => updateNode(node.id, { zone: (e.target.value || undefined) as ZoneId | undefined })}
                className="w-[104px] h-8 rounded-lg border border-border bg-white px-2 text-[13px] text-ink outline-none focus:border-primary"
              >
                <option value="">Not set</option>
                {ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    Zone {zone.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </section>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border flex justify-end">
        <button
          type="button"
          className="text-[12px] font-medium text-muted hover:text-ink"
          onClick={() => updateNode(node.id, { params: resolveParams(kind, component) })}
        >
          Restore preset values
        </button>
      </div>
    </div>
  );
};
