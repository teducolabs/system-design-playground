/**
 * API client. There are no accounts: every request carries the anonymous guest id of this browser
 * (X-Guest-Id, created and kept in localStorage), and the server returns only that guest's data.
 */
import { getConsent, getGuestId } from './localStore';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5209';

/** Fetch wrapper: JSON, guest id header, readable errors (including 429 "try again in …" from the rate limiter) */
export async function fetchAPI<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Guest-Id': getGuestId(),
        // Lets the server delete a "this session only" workspace soon after it is abandoned
        'X-Guest-Persistent': getConsent() === 'accepted' ? '1' : '0',
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Cannot reach the SysLab server. Check your connection and try again.');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = typeof body?.error === 'string' ? body.error : null;
    if (response.status === 429) throw new Error(message ?? 'Too many requests. Please slow down and try again shortly.');
    throw new Error(message ?? `Request failed (HTTP ${response.status})`);
  }

  if (response.status === 204) return {} as T;
  return (await response.json()) as T;
}

export type {
  DiagramDto,
  CreateDiagramDto,
  UpdateDiagramDto,
} from './types/diagram.types';

export type {
  ScenarioDto,
  CreateScenarioDto,
  UpdateScenarioDto,
} from './types/scenario.types';

export { diagramApi } from './diagram.service';
export { scenarioApi } from './scenario.service';
export { getGuestId, peekGuestId, ensureGuest } from './localStore';
