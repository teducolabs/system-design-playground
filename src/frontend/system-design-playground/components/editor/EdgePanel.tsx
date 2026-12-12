import React from 'react';
import { ArrowRight, Trash2, X } from 'lucide-react';
import { EDGE_PARAMS, resolveEdgeParams, sanitizeEdgeParam, type EdgeParamKey } from '../../catalog/edgeParams';
import { MESSAGING_KINDS } from '../../simulation/models';
import { formatRate } from '../../simulation/format';
import type { FlowEdge } from '../../diagram/model';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { NumberField } from './ParamField';
import { SectionTitle } from './ui';

const CIRCUIT_LABEL = { closed: 'Closed — calls go through', open: 'Open — failing fast', halfOpen: 'Half-open — testing with a few calls' } as const;

/** Right-hand inspector content when a connection is selected: routing weight, latency and the caller's resilience policy */
export const EdgePanel: React.FC<{ edge: FlowEdge }> = ({ edge }) => {
  const nodes = useDiagramStore((s) => s.nodes);
  const updateEdge = useDiagramStore((s) => s.updateEdge);
  const removeEdge = useDiagramStore((s) => s.removeEdge);
  const selectEdge = useDiagramStore((s) => s.selectEdge);
  const live = useLiveSimStore((s) => s.snapshot?.edges[edge.id] ?? null);

  const source = nodes.find((n) => n.id === edge.source);
  const target = nodes.find((n) => n.id === edge.target);
  const values = resolveEdgeParams(edge.data);
  const isAsync = source ? MESSAGING_KINDS.has(source.data.kind) : false;

  const commit = (key: EdgeParamKey, raw: number) => {
    const value = sanitizeEdgeParam(key, raw);
    if (value === undefined) return;
    const definition = EDGE_PARAMS.find((p) => p.key === key)!;
    updateEdge(edge.id, { [key]: value === definition.default ? undefined : value });
  };

  const field = (key: EdgeParamKey) => {
    const definition = EDGE_PARAMS.find((p) => p.key === key)!;
    return <NumberField key={key} definition={definition} value={values[key]} onCommit={(value) => commit(key, value)} />;
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-border">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-ink flex items-center gap-1.5 min-w-0">
              <span className="truncate">{source?.data.label ?? edge.source}</span>
              <ArrowRight className="w-4 h-4 shrink-0 text-muted" />
              <span className="truncate">{target?.data.label ?? edge.target}</span>
            </div>
            <div className="text-[12px] text-muted">{isAsync ? 'Asynchronous delivery (consumer pulls messages)' : 'Connection: the left side calls the right side'}</div>
          </div>
          <button type="button" className="p-1 text-gray-400 hover:text-red-600" title="Delete connection" onClick={() => removeEdge(edge.id)}>
            <Trash2 className="w-4 h-4" />
          </button>
          <button type="button" className="p-1 text-gray-400 hover:text-ink" title="Close" onClick={() => selectEdge(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {live && (
          <section>
            <SectionTitle>Live</SectionTitle>
            <dl className="grid grid-cols-2 gap-y-1 text-[13px]">
              <dt className="text-gray-700">{isAsync ? 'Messages' : 'Requests'}</dt>
              <dd className="text-right tabular-nums">{formatRate(live.rps)}/s</dd>
              {!isAsync && (
                <>
                  <dt className="text-gray-700">of which retries</dt>
                  <dd className={`text-right tabular-nums ${live.retryRps > 0.5 ? 'text-amber-700 font-medium' : ''}`}>{formatRate(live.retryRps)}/s</dd>
                </>
              )}
              {live.circuit && (
                <>
                  <dt className="text-gray-700">Circuit</dt>
                  <dd className={`text-right ${live.circuit === 'closed' ? '' : 'text-red-700 font-medium'}`}>{CIRCUIT_LABEL[live.circuit]}</dd>
                  <dt className="text-gray-700">Failed fast</dt>
                  <dd className="text-right tabular-nums">{formatRate(live.shortCircuitRps)}/s</dd>
                </>
              )}
            </dl>
          </section>
        )}

        <section>
          <SectionTitle>Routing</SectionTitle>
          {field('weight')}
          {field('latencyMs')}
        </section>

        {isAsync ? (
          <p className="text-[12px] text-muted leading-snug">
            Consumers pull messages at their own pace, so retries and circuit breakers do not apply here. Failed messages come back after the queue's
            visibility timeout; set <em>Max receives</em> on the queue to move them to a dead-letter queue.
          </p>
        ) : (
          <section>
            <SectionTitle>Resilience (set on the caller)</SectionTitle>
            {field('timeoutMs')}
            {field('retries')}
            {values.retries > 0 && field('backoffMs')}
            {field('breakerErrorPct')}
            {values.breakerErrorPct > 0 && field('breakerOpenSec')}
            <p className="text-[11px] text-muted leading-snug mt-2">
              Every retry is one more request for the target. Retries without a timeout and a circuit breaker can turn a short slowdown into an outage.
            </p>
          </section>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border flex justify-end">
        <button
          type="button"
          className="text-[12px] font-medium text-muted hover:text-ink"
          onClick={() => updateEdge(edge.id, Object.fromEntries(EDGE_PARAMS.map((p) => [p.key, undefined])))}
        >
          Reset connection
        </button>
      </div>
    </div>
  );
};
