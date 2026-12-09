import { normalizeNodeData } from '../diagram/nodeFactory';
import type { SystemEdge, SystemNode } from '../diagram.schema';
import { ZONES, type NodeFaults, type SimGraph, type ZoneId } from './types';

/**
 * Chuyển sơ đồ trong store sang đầu vào cho engine.
 * Chỉ giữ những gì ảnh hưởng tới mô phỏng (kind, params, cạnh), bỏ vị trí và trạng thái hiển thị.
 */
export function buildSimGraph(nodes: SystemNode[], edges: SystemEdge[], faults: Record<string, NodeFaults> = {}): SimGraph {
  const simNodes = nodes.map((node) => {
    const data = normalizeNodeData(node.data as Record<string, any>);
    const nodeFaults = faults[node.id];
    const zone = (ZONES as readonly string[]).includes(data.zone as string) ? (data.zone as ZoneId) : undefined;
    return {
      id: node.id,
      kind: data.kind!,
      label: data.label ?? node.id,
      params: data.params!,
      ...(nodeFaults ? { faults: nodeFaults } : {}),
      ...(zone ? { zone } : {}),
    };
  });
  const ids = new Set(simNodes.map((node) => node.id));
  const simEdges = edges
    .filter((edge) => ids.has(edge.source) && ids.has(edge.target) && edge.source !== edge.target)
    .map((edge) => {
      const weight = edge.data?.trafficWeight;
      const latency = edge.data?.networkLatency;
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        weight: typeof weight === 'number' && weight > 0 ? weight : 1,
        latencyMs: typeof latency === 'number' && latency > 0 ? latency : 0,
      };
    });
  return { nodes: simNodes, edges: simEdges };
}

/** Khoá so sánh: đổi vị trí node hay chọn node không làm khoá đổi, nên không gửi lại cho worker */
export function graphKey(graph: SimGraph): string {
  return JSON.stringify(graph);
}
