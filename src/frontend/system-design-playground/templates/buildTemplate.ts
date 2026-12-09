import { findComponent, resolveParams } from '../catalog';
import { DIAGRAM_SCHEMA_VERSION, type Diagram } from '../diagram/model';
import type { ArchitectureTemplate } from './templates';

/** Build a diagram (schema v2) from a template */
export function buildTemplateDiagram(template: ArchitectureTemplate): Diagram {
  return {
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    nodes: template.nodes.map((def) => {
      const component = findComponent(def.componentId);
      if (!component) throw new Error(`Template "${template.id}" references unknown component "${def.componentId}"`);
      return {
        id: def.id,
        kind: component.kind,
        componentId: component.id,
        label: def.label ?? component.label,
        params: resolveParams(component.kind, component, def.params),
        ...(def.zone ? { zone: def.zone } : {}),
        position: { x: def.x, y: def.y },
      };
    }),
    edges: template.edges.map((edge) => ({
      id: `edge_${edge.source}__${edge.target}`,
      source: edge.source,
      target: edge.target,
      ...(edge.weight !== undefined ? { weight: edge.weight } : {}),
      ...(edge.latencyMs !== undefined ? { latencyMs: edge.latencyMs } : {}),
    })),
  };
}
