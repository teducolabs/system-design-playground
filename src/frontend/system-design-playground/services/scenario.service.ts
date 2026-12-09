import { fetchAPI } from './api';
import type { ScenarioDto, CreateScenarioDto, UpdateScenarioDto } from './types/scenario.types';

/**
 * Scenario API Service
 */
export const scenarioApi = {
  /**
   * Get all scenarios of a diagram
   */
  getByDiagram: async (diagramId: string): Promise<ScenarioDto[]> => {
    return fetchAPI<ScenarioDto[]>(`/api/diagrams/${diagramId}/scenarios`);
  },

  /**
   * Get a scenario by ID
   */
  getById: async (id: string): Promise<ScenarioDto> => {
    return fetchAPI<ScenarioDto>(`/api/scenarios/${id}`);
  },

  /**
   * Create a new scenario
   */
  create: async (diagramId: string, data: CreateScenarioDto): Promise<ScenarioDto> => {
    return fetchAPI<ScenarioDto>(`/api/diagrams/${diagramId}/scenarios`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * Update a scenario
   */
  update: async (id: string, data: UpdateScenarioDto): Promise<ScenarioDto> => {
    return fetchAPI<ScenarioDto>(`/api/scenarios/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};
