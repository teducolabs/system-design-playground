// ============================================
// Parameters of a connection (edge): routing weight, network latency and the caller's resilience policy.
// Like node params they are all numbers, so they are stored flat on the edge (schema v2) and the backend
// can read them as doubles. Only values that differ from the default are saved.
// ============================================

import { clampParam } from './index';
import type { ParamDefinition } from './types';

export const EDGE_PARAMS = [
  {
    key: 'weight',
    label: 'Weight',
    group: 'Routing',
    default: 1,
    min: 0,
    step: 0.1,
    help: 'Share of traffic this connection gets when the source splits load (load balancer, gateway, client, DNS).',
  },
  { key: 'latencyMs', label: 'Network latency', group: 'Routing', default: 0, min: 0, unit: 'ms', step: 0.1 },
  {
    key: 'timeoutMs',
    label: 'Timeout',
    group: 'Resilience',
    default: 0,
    min: 0,
    unit: 'ms',
    integer: true,
    help: 'The caller gives up on a call that takes longer than this; the target keeps working on it anyway. 0 = wait as long as it takes.',
  },
  {
    key: 'retries',
    label: 'Retries',
    group: 'Resilience',
    default: 0,
    min: 0,
    max: 5,
    integer: true,
    help: 'Extra attempts after a failed or timed-out call. Each retry is another request to the target.',
  },
  {
    key: 'backoffMs',
    label: 'Retry backoff',
    group: 'Resilience',
    default: 100,
    min: 0,
    unit: 'ms',
    integer: true,
    help: 'Wait before the first retry; it doubles on every further retry (exponential backoff).',
  },
  {
    key: 'breakerErrorPct',
    label: 'Circuit breaker at',
    group: 'Resilience',
    default: 0,
    min: 0,
    max: 100,
    unit: '%',
    integer: true,
    help: 'Open the circuit when this share of calls fails: calls then fail fast without reaching the target. 0 = no circuit breaker.',
  },
  {
    key: 'breakerOpenSec',
    label: 'Circuit open for',
    group: 'Resilience',
    default: 10,
    min: 1,
    unit: 's',
    integer: true,
    help: 'How long the circuit stays open before a few test calls are let through (half-open).',
  },
] as const satisfies readonly ParamDefinition[];

export type EdgeParamKey = (typeof EDGE_PARAMS)[number]['key'];
export type EdgeParams = Record<EdgeParamKey, number>;

export const EDGE_PARAM_KEYS = EDGE_PARAMS.map((p) => p.key) as EdgeParamKey[];

/** Full set of edge parameters: saved values where valid, defaults otherwise */
export function resolveEdgeParams(saved?: object | null): EdgeParams {
  const result = {} as EdgeParams;
  for (const definition of EDGE_PARAMS) {
    const value = (saved as Record<string, unknown> | null | undefined)?.[definition.key];
    result[definition.key] = typeof value === 'number' && Number.isFinite(value) ? clampParam(definition, value) : definition.default;
  }
  return result;
}

/** Only the values that differ from the defaults - what gets stored on the edge */
export function compactEdgeParams(saved?: object | null): Partial<EdgeParams> {
  const full = resolveEdgeParams(saved);
  const result: Partial<EdgeParams> = {};
  for (const definition of EDGE_PARAMS) {
    if (full[definition.key] !== definition.default) result[definition.key] = full[definition.key];
  }
  return result;
}

export function sanitizeEdgeParam(key: string, value: number): number | undefined {
  const definition = EDGE_PARAMS.find((p) => p.key === key);
  if (!definition || !Number.isFinite(value)) return undefined;
  return clampParam(definition, value);
}
