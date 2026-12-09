import type { FlowEdge, FlowNode } from '../diagram/model';
import type { NodeFaults, SimGraph } from './types';

/**
 * Convert the diagram in the store into engine input.
 * Keeps only what affects the simulation (kind, params, zone, edges); drops positions and display state.
 */
export function buildSimGraph(nodes: FlowNode[], edges: FlowEdge[], faults: Record<string, NodeFaults> = {}): SimGraph {
  const ids = new Set(nodes.map((node) => node.id));
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      kind: node.data.kind,
      label: node.data.label,
      params: node.data.params,
      ...(faults[node.id] ? { faults: faults[node.id] } : {}),
      ...(node.data.zone ? { zone: node.data.zone } : {}),
    })),
    edges: edges
      .filter((edge) => ids.has(edge.source) && ids.has(edge.target) && edge.source !== edge.target)
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        weight: edge.data?.weight && edge.data.weight > 0 ? edge.data.weight : 1,
        latencyMs: edge.data?.latencyMs && edge.data.latencyMs > 0 ? edge.data.latencyMs : 0,
      })),
  };
}

/** Comparison key: moving or selecting a node doesn't change it, so nothing is resent to the worker */
export function graphKey(graph: SimGraph): string {
  return JSON.stringify(graph);
}
