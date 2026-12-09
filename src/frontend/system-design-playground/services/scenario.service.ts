import { newId, readCollection, writeCollection } from './localStore';
import type { ScenarioDto, CreateScenarioDto, UpdateScenarioDto } from './types/scenario.types';

const SCENARIOS = 'scenarios';

const notFound = () => new Error('Version not found in this browser');

/**
 * Saved versions (scenarios) of a diagram: kept in this browser's localStorage under the guest id.
 */
export const scenarioApi = {
  getByDiagram: async (diagramId: string): Promise<ScenarioDto[]> =>
    readCollection<ScenarioDto>(SCENARIOS).filter((s) => s.diagramId === diagramId),

  getById: async (id: string): Promise<ScenarioDto> => {
    const found = readCollection<ScenarioDto>(SCENARIOS).find((s) => s.id === id);
    if (!found) throw notFound();
    return found;
  },

  create: async (diagramId: string, data: CreateScenarioDto): Promise<ScenarioDto> => {
    const dto: ScenarioDto = { ...data, id: newId(), diagramId, createdAt: new Date().toISOString() };
    writeCollection(SCENARIOS, [...readCollection<ScenarioDto>(SCENARIOS), dto]);
    return dto;
  },

  update: async (id: string, data: UpdateScenarioDto): Promise<ScenarioDto> => {
    const all = readCollection<ScenarioDto>(SCENARIOS);
    const index = all.findIndex((s) => s.id === id);
    if (index < 0) throw notFound();
    const updated: ScenarioDto = { ...all[index]!, ...data };
    all[index] = updated;
    writeCollection(SCENARIOS, all);
    return updated;
  },
};
