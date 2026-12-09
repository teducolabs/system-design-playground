import type { SystemNode, SystemEdge } from '@/diagram.schema';
import type { BackendDiagramContent } from '@/services/types/ai.types';
import { toNodeModel } from '@/diagram/nodeFactory';

/**
 * Map frontend NodeCategory enum values to backend format (without spaces)
 */
function mapCategoryToBackendFormat(category: string): string {
  const categoryMap: Record<string, string> = {
    'Entry Point': 'EntryPoint',
    'Traffic Manager': 'TrafficManager',
    'Compute': 'Compute',
    'Storage': 'Storage',
    'Middleware': 'Middleware',
  };
  
  return categoryMap[category] || 'Compute';
}

/**
 * Convert React Flow diagram data to Backend API format
 */
export function convertToBackendFormat(
  nodes: SystemNode[],
  edges: SystemEdge[]
): BackendDiagramContent {
  return {
    nodes: nodes.map((node) => {
      const model = toNodeModel(node);
      return {
        ...model,
        metadata: {
          ...model.metadata,
          category: mapCategoryToBackendFormat(model.metadata.category || 'Compute'),
        },
      };
    }),
    edges: edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      data: edge.data,
    })),
  };
}
