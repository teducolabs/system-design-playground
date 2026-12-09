import { findComponent, getBasicComponent, resolveParams } from '../catalog';
import { createNodeData, toNodeModel } from '../diagram/nodeFactory';
import type { SystemNode } from '../diagram.schema';
import type { DiagramContent, EdgeModel } from '../services/types/diagram.types';
import type { ArchitectureTemplate } from './templates';

/** Dựng nội dung sơ đồ (định dạng lưu trữ chung) từ một template */
export function buildTemplateDiagram(template: ArchitectureTemplate): DiagramContent {
  const nodes = template.nodes.map((def) => {
    const component = findComponent(def.componentId);
    if (!component) throw new Error(`Template "${template.id}" references unknown component "${def.componentId}"`);
    const data = createNodeData(component);
    const node: SystemNode = {
      id: def.id,
      type: 'custom',
      position: { x: def.x, y: def.y },
      data: {
        ...data,
        label: def.label ?? component.label,
        params: resolveParams(component.kind, component ?? getBasicComponent(component.kind), def.params),
        ...(def.zone ? { zone: def.zone } : {}),
      },
    } as SystemNode;
    return toNodeModel(node);
  });

  const edges: EdgeModel[] = template.edges.map((edge) => ({
    id: `${template.id}__${edge.source}__${edge.target}`,
    source: edge.source,
    target: edge.target,
    type: 'smoothstep',
    data: { protocol: 'https', trafficWeight: edge.weight ?? 1, networkLatency: edge.latencyMs ?? 0 },
  }));

  const now = new Date().toISOString();
  return {
    metadata: {
      id: `template_${template.id}`,
      name: template.title,
      description: template.description,
      createdAt: now,
      updatedAt: now,
      version: 1,
      tags: ['template', template.tier],
    },
    nodes,
    edges,
  };
}
