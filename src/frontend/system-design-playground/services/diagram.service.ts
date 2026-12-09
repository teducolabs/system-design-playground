import { getGuestId, newId, readCollection, writeCollection } from './localStore';
import type { DiagramDto, CreateDiagramDto, UpdateDiagramDto } from './types/diagram.types';
import type { ScenarioDto } from './types/scenario.types';

const DIAGRAMS = 'diagrams';
const SCENARIOS = 'scenarios';

const notFound = () => new Error('Diagram not found in this browser');

/**
 * Diagram storage: kept in this browser's localStorage under the guest id (see localStore.ts).
 * Async to keep the same call shape as a remote API.
 */
export const diagramApi = {
  /** All diagrams of this guest, optionally filtered by name/description */
  getAll: async (search?: string): Promise<DiagramDto[]> => {
    const term = search?.trim().toLowerCase();
    const all = readCollection<DiagramDto>(DIAGRAMS);
    return term ? all.filter((d) => d.name.toLowerCase().includes(term) || (d.description ?? '').toLowerCase().includes(term)) : all;
  },

  getById: async (id: string): Promise<DiagramDto> => {
    const found = readCollection<DiagramDto>(DIAGRAMS).find((d) => d.id === id);
    if (!found) throw notFound();
    return found;
  },

  create: async (data: CreateDiagramDto): Promise<DiagramDto> => {
    const dto: DiagramDto = {
      id: newId(),
      name: data.name,
      description: data.description,
      jsonData: data.jsonData,
      version: 1,
      createdBy: getGuestId(),
      createdAt: new Date().toISOString(),
    };
    writeCollection(DIAGRAMS, [...readCollection<DiagramDto>(DIAGRAMS), dto]);
    return dto;
  },

  update: async (id: string, data: UpdateDiagramDto): Promise<DiagramDto> => {
    const all = readCollection<DiagramDto>(DIAGRAMS);
    const index = all.findIndex((d) => d.id === id);
    if (index < 0) throw notFound();
    const updated: DiagramDto = { ...all[index]!, ...data, version: all[index]!.version + 1, updatedAt: new Date().toISOString() };
    all[index] = updated;
    writeCollection(DIAGRAMS, all);
    return updated;
  },

  /** Delete a diagram and its saved versions */
  delete: async (id: string): Promise<void> => {
    writeCollection(DIAGRAMS, readCollection<DiagramDto>(DIAGRAMS).filter((d) => d.id !== id));
    writeCollection(SCENARIOS, readCollection<ScenarioDto>(SCENARIOS).filter((s) => s.diagramId !== id));
  },
};
