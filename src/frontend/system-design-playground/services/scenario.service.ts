import { fetchAPI } from './api';
import type { ScenarioDto, CreateScenarioDto, UpdateScenarioDto } from './types/scenario.types';

/**
 * Saved versions (scenarios) of a diagram. The server only returns versions of this guest's diagrams.
 */
export const scenarioApi = {
  getByDiagram: async (diagramId: string): Promise<ScenarioDto[]> =>
    fetchAPI<ScenarioDto[]>(`/api/diagrams/${encodeURIComponent(diagramId)}/scenarios`),

  getById: async (id: string): Promise<ScenarioDto> => fetchAPI<ScenarioDto>(`/api/scenarios/${encodeURIComponent(id)}`),

  create: async (diagramId: string, data: CreateScenarioDto): Promise<ScenarioDto> =>
    fetchAPI<ScenarioDto>(`/api/diagrams/${encodeURIComponent(diagramId)}/scenarios`, { method: 'POST', body: JSON.stringify(data) }),

  update: async (id: string, data: UpdateScenarioDto): Promise<ScenarioDto> =>
    fetchAPI<ScenarioDto>(`/api/scenarios/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }),
};
