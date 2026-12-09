import type { Diagram } from '../../diagram/model';

/**
 * AI Service Types
 */

/** Diagram sent to the AI endpoints: same as the saved format (schema v2) */
export type BackendDiagramContent = Diagram;

/**
 * Request cho chat endpoint
 */
export interface ChatRequest {
  userPrompt: string;
  systemPrompt?: string;
}

/**
 * Response from the chat endpoint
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
 * Status of an AI analysis
 */
export type AIAnalysisStatus = 'idle' | 'loading' | 'success' | 'error';
