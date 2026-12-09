import type { FlowEdge, FlowNode } from '../diagram/model';
import type { NodeFaults, SimGraph } from './types';

/**
 * Chuyển sơ đồ trong store sang đầu vào cho engine.
 * Chỉ giữ những gì ảnh hưởng tới mô phỏng (kind, params, zone, cạnh), bỏ vị trí và trạng thái hiển thị.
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

/** Khoá so sánh: đổi vị trí node hay chọn node không làm khoá đổi, nên không gửi lại cho worker */
export function graphKey(graph: SimGraph): string {
  return JSON.stringify(graph);
}
