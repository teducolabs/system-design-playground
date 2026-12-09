import { fetchAPI } from './api';
import { getLastOpened, LAST_OPENED_DRAFT, setLastOpened } from './localStore';
import type { DiagramDto, CreateDiagramDto, UpdateDiagramDto } from './types/diagram.types';

/**
 * Diagram API. The server scopes every call to this browser's guest id (X-Guest-Id).
 */
export const diagramApi = {
  /** This guest's diagrams, optionally filtered by name */
  getAll: async (search?: string): Promise<DiagramDto[]> => {
    const query = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return fetchAPI<DiagramDto[]>(`/api/diagrams${query}`);
  },

  getById: async (id: string): Promise<DiagramDto> => fetchAPI<DiagramDto>(`/api/diagrams/${encodeURIComponent(id)}`),

  create: async (data: CreateDiagramDto): Promise<DiagramDto> =>
    fetchAPI<DiagramDto>('/api/diagrams', { method: 'POST', body: JSON.stringify(data) }),

  update: async (id: string, data: UpdateDiagramDto): Promise<DiagramDto> =>
    fetchAPI<DiagramDto>(`/api/diagrams/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }),

  /** Delete a diagram (soft delete on the server) */
  delete: async (id: string): Promise<void> => {
    await fetchAPI<void>(`/api/diagrams/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (getLastOpened() === id) setLastOpened(LAST_OPENED_DRAFT);
  },
};
