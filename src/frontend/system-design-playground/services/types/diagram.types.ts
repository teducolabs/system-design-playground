// ============================================
// Diagram API DTOs. The diagram content (jsonData) is the Diagram schema v2 in diagram/model.ts,
// matching C# DiagramContent / DiagramNode / DiagramEdge.
// ============================================

export interface DiagramDto {
  id: string;
  name: string;
  description?: string;
  /** Diagram JSON (schema v2) */
  jsonData: string;
  version: number;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateDiagramDto {
  name: string;
  description?: string;
  jsonData: string;
  createdBy?: string;
}

export interface UpdateDiagramDto {
  name: string;
  description?: string;
  jsonData: string;
}
