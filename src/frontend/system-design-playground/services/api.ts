/**
 * API Client Service
 * Common utilities for all HTTP requests to the backend
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://localhost:7074';

/**
 * Get JWT token from localStorage
 */
const getAuthToken = (): string | null => {
  return localStorage.getItem('auth_token');
};

/**
 * Generic fetch wrapper with error handling and JWT authentication
 * Used by all service layers
 */
export async function fetchAPI<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
  };

  // Automatically attach JWT token if available
  const token = getAuthToken();
  if (token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  };

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    return await response.json();
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error);
    throw error;
  }
}

// Re-export types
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

// Re-export services
export { diagramApi } from './diagram.service';
export { scenarioApi } from './scenario.service';
export { authService } from './auth.service';
