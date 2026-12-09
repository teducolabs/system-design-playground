/**
 * Scenario DTOs - match the backend DTOs
 */

export interface ScenarioDto {
  id: string;
  diagramId: string;
  name: string;
  versionTag: string;
  contentJson: string;
  changeLog?: string;
  parentScenarioId?: string;
  isSnapshot: boolean;
  createdAt: string;
}

/**
 * DTO for creating a new Scenario
 * Note: diagramId comes from the URL route, not the body
 */
export interface CreateScenarioDto {
  name: string;
  versionTag: string;
  contentJson: string;
  changeLog?: string;
  parentScenarioId?: string;
  isSnapshot: boolean;
}

export interface UpdateScenarioDto {
  name: string;
  contentJson: string;
  changeLog?: string;
}
