// ============================================
// DTO của API sơ đồ. Nội dung sơ đồ (jsonData) là Diagram schema v2 trong diagram/model.ts,
// khớp với C# DiagramContent / DiagramNode / DiagramEdge.
// ============================================

export interface DiagramDto {
  id: string;
  name: string;
  description?: string;
  /** JSON của Diagram (schema v2) */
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
