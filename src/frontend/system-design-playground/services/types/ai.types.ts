import type { Diagram } from '../../diagram/model';

/**
 * AI Service Types
 */

/** Sơ đồ gửi lên các endpoint AI: đúng định dạng lưu (schema v2) */
export type BackendDiagramContent = Diagram;

/**
 * Request cho chat endpoint
 */
export interface ChatRequest {
  userPrompt: string;
  systemPrompt?: string;
}

/**
 * Response từ chat endpoint
 */
export interface ChatResponse {
  question: string;
  answer: string;
  timestamp: string;
}

/**
 * Request cho architecture documentation
 */
export interface ArchitectureDocumentationRequest {
  diagramData: BackendDiagramContent;
  projectName: string;
}

/**
 * Response cho architecture documentation
 */
export interface ArchitectureDocumentationResponse {
  documentation: string;
  projectName: string;
  timestamp: string;
}

/**
 * Request cho cost estimation
 */
export interface CostEstimationRequest {
  diagramData: BackendDiagramContent;
  expectedTrafficPerDay: number;
}

/**
 * Response cho cost estimation
 */
export interface CostEstimationResponse {
  costEstimate: string;
  expectedTrafficPerDay: number;
  timestamp: string;
}

/**
 * Generic AI Response
 */
export interface AIAnalysisResponse {
  analysis?: string;
  suggestions?: string;
  securityReport?: string;
  comparison?: string;
  timestamp: string;
}

/**
 * AI Analysis Type
 */
export type AIAnalysisType = 
  | 'architecture'
  | 'performance'
  | 'security'
  | 'patterns'
  | 'documentation'
  | 'cost';

/**
 * Status của AI analysis
 */
export type AIAnalysisStatus = 'idle' | 'loading' | 'success' | 'error';
