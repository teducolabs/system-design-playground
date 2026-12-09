/**
 * Data access entry point. Everything is stored in this browser (localStorage), keyed by a guest id:
 * there is no backend call and no sign-in.
 */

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
export { getGuestId } from './localStore';
