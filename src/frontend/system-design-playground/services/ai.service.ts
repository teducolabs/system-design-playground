import { fetchAPI } from './api';
import type {
  ChatRequest,
  ChatResponse,
  ArchitectureDocumentationRequest,
  ArchitectureDocumentationResponse,
  CostEstimationRequest,
  CostEstimationResponse,
  AIAnalysisResponse,
  BackendDiagramContent,
} from './types/ai.types';

/**
 * AI Service
 * Integrates with the AI endpoints to analyze and advise on system architecture
 */
export const aiApi = {
  /**
   * Test the AI service with a simple question
   */
  test: async (question?: string): Promise<{ question: string; answer: string; timestamp: string }> => {
    const params = question ? `?question=${encodeURIComponent(question)}` : '';
    return fetchAPI<{ question: string; answer: string; timestamp: string }>(`/api/ai/test${params}`);
  },

  /**
   * Chat with the AI using custom prompts
   */
  chat: async (request: ChatRequest): Promise<ChatResponse> => {
    return fetchAPI<ChatResponse>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  },

  /**
   * Analyze the overall system architecture
   * Provides an assessment, strengths, potential issues and improvement suggestions
   */
  analyzeArchitecture: async (diagramData: BackendDiagramContent): Promise<AIAnalysisResponse> => {
    return fetchAPI<AIAnalysisResponse>('/api/ai/analyze-architecture', {
      method: 'POST',
      body: JSON.stringify(diagramData),
    });
  },

  /**
   * Suggest performance improvements
   * Focuses on latency, throughput, scalability, resource usage
   */
  suggestPerformance: async (diagramData: BackendDiagramContent): Promise<AIAnalysisResponse> => {
    return fetchAPI<AIAnalysisResponse>('/api/ai/suggest-performance', {
      method: 'POST',
      body: JSON.stringify(diagramData),
    });
  },

  /**
   * Detect potential security issues
   * Identifies vulnerabilities and weaknesses in auth/authz and data security
   */
  detectSecurityIssues: async (diagramData: BackendDiagramContent): Promise<AIAnalysisResponse> => {
    return fetchAPI<AIAnalysisResponse>('/api/ai/detect-security-issues', {
      method: 'POST',
      body: JSON.stringify(diagramData),
    });
  },

  /**
   * Generate detailed architecture documentation (Markdown format)
   * Includes executive summary, system overview, technical specs, etc.
   */
  generateDocumentation: async (
    diagramData: BackendDiagramContent,
    projectName: string
  ): Promise<ArchitectureDocumentationResponse> => {
    const request: ArchitectureDocumentationRequest = {
      diagramData,
      projectName,
    };
    
    return fetchAPI<ArchitectureDocumentationResponse>('/api/ai/generate-documentation', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  },

  /**
   * Compare the architecture against common design patterns
   * Identifies the patterns in use, compares them with best practices, and suggests better-fitting patterns
   */
  compareWithPatterns: async (diagramData: BackendDiagramContent): Promise<AIAnalysisResponse> => {
    return fetchAPI<AIAnalysisResponse>('/api/ai/compare-patterns', {
      method: 'POST',
      body: JSON.stringify(diagramData),
    });
  },

  /**
   * Estimate the system's operating cost
   * Based on the configuration and expected traffic
   */
  estimateCost: async (
    diagramData: BackendDiagramContent,
    expectedTrafficPerDay: number
  ): Promise<CostEstimationResponse> => {
    const request: CostEstimationRequest = {
      diagramData,
      expectedTrafficPerDay,
    };
    
    return fetchAPI<CostEstimationResponse>('/api/ai/estimate-cost', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  },
};
