import { create } from 'zustand';
import { applyEdgeChanges, applyNodeChanges, type EdgeChange, type NodeChange } from 'reactflow';
import { findComponent, getBasicComponent } from '../catalog';
import {
  createNode,
  edgeId,
  fromFlow,
  newNodeId,
  toFlowEdge,
  toFlowNode,
  type Diagram,
  type FlowEdge,
  type FlowNode,
  type NodeData,
  type Position,
} from '../diagram/model';

/**
 * Sơ đồ đang mở trong editor (định dạng React Flow).
 * Đọc/ghi qua Diagram (schema v2) bằng setDiagram / getDiagram.
 */
interface DiagramState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeId: string | null;
  /** Tăng mỗi khi sơ đồ thay đổi nội dung (không tính chọn node) - dùng cho tự lưu */
  revision: number;

  setDiagram: (diagram: Diagram) => void;
  getDiagram: () => Diagram;
  addComponent: (componentId: string, position: Position) => string;
  updateNode: (nodeId: string, patch: Partial<NodeData>) => void;
  removeNode: (nodeId: string) => void;
  /** Nhân bản node kèm các cạnh vào/ra (scale out ngang); trả về id node mới */
  duplicateNode: (nodeId: string) => string | null;
  connect: (source: string, target: string) => void;
  selectNode: (nodeId: string | null) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
}

/** Khoảng cách dọc giữa node gốc và bản sao; xấp xỉ chiều cao thẻ node cộng lề */
const CLONE_STEP_Y = 120;
const NODE_FOOTPRINT = { width: 228, height: 96 };

/** "App Server" -> "App Server 2"; "App Server 2" -> số tiếp theo chưa dùng */
function cloneLabel(label: string, taken: Set<string>): string {
  const match = label.match(/^(.*?)\s+(\d+)$/);
  const stem = match ? match[1] : label;
  let n = match ? Number(match[2]) + 1 : 2;
  while (taken.has(`${stem} ${n}`)) n++;
  return `${stem} ${n}`;
}

/** Vị trí ngay dưới node gốc, đi xuống tới ô đầu tiên không đè lên node nào */
function clonePosition(origin: Position, nodes: FlowNode[]): Position {
  const overlaps = (p: Position) =>
    nodes.some((n) => Math.abs(n.position.x - p.x) < NODE_FOOTPRINT.width && Math.abs(n.position.y - p.y) < NODE_FOOTPRINT.height);
  let candidate = { x: origin.x, y: origin.y + CLONE_STEP_Y };
  for (let i = 0; i < 50 && overlaps(candidate); i++) candidate = { x: origin.x, y: candidate.y + CLONE_STEP_Y };
  return candidate;
}

/** Thay đổi chỉ là chọn/kích thước thì không coi là sửa sơ đồ */
const isContentChange = (change: NodeChange | EdgeChange) => change.type !== 'select' && change.type !== 'dimensions';

export const useDiagramStore = create<DiagramState>()((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  revision: 0,

  setDiagram: (diagram) =>
    set((state) => ({
      nodes: diagram.nodes.map(toFlowNode),
      edges: diagram.edges.map(toFlowEdge),
      selectedNodeId: null,
      revision: state.revision + 1,
    })),

  getDiagram: () => fromFlow(get().nodes, get().edges),

  addComponent: (componentId, position) => {
    const component = findComponent(componentId) ?? getBasicComponent('server');
    const node = toFlowNode(createNode(component, position));
    set((state) => ({
      nodes: [...state.nodes.map((n) => ({ ...n, selected: false })), { ...node, selected: true }],
      selectedNodeId: node.id,
      revision: state.revision + 1,
    }));
    return node.id;
  },

  updateNode: (nodeId, patch) =>
    set((state) => ({
      nodes: state.nodes.map((node) => (node.id === nodeId ? { ...node, data: { ...node.data, ...patch } } : node)),
      revision: state.revision + 1,
    })),

  removeNode: (nodeId) =>
    set((state) => ({
      nodes: state.nodes.filter((node) => node.id !== nodeId),
      edges: state.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
      revision: state.revision + 1,
    })),

  duplicateNode: (nodeId) => {
    const state = get();
    const original = state.nodes.find((n) => n.id === nodeId);
    if (!original) return null;
    const id = newNodeId();
    const clone: FlowNode = {
      ...original,
      id,
      position: clonePosition(original.position, state.nodes),
      selected: true,
      data: {
        ...original.data,
        params: { ...original.data.params },
        label: cloneLabel(original.data.label, new Set(state.nodes.map((n) => n.data.label))),
      },
    };
    // Giữ nguyên kết nối: ai gọi node gốc thì cũng gọi bản sao (LB chia tải), bản sao gọi tiếp các node phía sau
    const clonedEdges = state.edges
      .filter((e) => e.source === nodeId || e.target === nodeId)
      .map((e) => {
        const source = e.source === nodeId ? id : e.source;
        const target = e.target === nodeId ? id : e.target;
        return { ...e, id: edgeId(source, target), source, target, selected: false, data: { ...e.data } };
      });
    set({
      nodes: [...state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), clone],
      edges: [...state.edges, ...clonedEdges],
      selectedNodeId: id,
      revision: state.revision + 1,
    });
    return id;
  },

  connect: (source, target) =>
    set((state) => {
      if (source === target || state.edges.some((edge) => edge.source === source && edge.target === target)) return state;
      const edge = toFlowEdge({ id: edgeId(source, target), source, target });
      return { edges: [...state.edges, edge], revision: state.revision + 1 };
    }),

  selectNode: (nodeId) =>
    set((state) => {
      if (state.selectedNodeId === nodeId) return state;
      return {
        selectedNodeId: nodeId,
        nodes: state.nodes.map((node) => (node.selected === (node.id === nodeId) ? node : { ...node, selected: node.id === nodeId })),
      };
    }),

  onNodesChange: (changes) =>
    set((state) => {
      const nodes = applyNodeChanges(changes, state.nodes) as FlowNode[];
      const removed = new Set(changes.filter((c) => c.type === 'remove').map((c) => (c as { id: string }).id));
      const selected = nodes.find((node) => node.selected)?.id ?? null;
      // Vị trí đang kéo (dragging) đổi liên tục; chỉ tính là sửa khi thả chuột
      const content = changes.some((c) => isContentChange(c) && !(c.type === 'position' && c.dragging));
      return {
        nodes,
        edges: removed.size > 0 ? state.edges.filter((e) => !removed.has(e.source) && !removed.has(e.target)) : state.edges,
        selectedNodeId: selected,
        revision: content ? state.revision + 1 : state.revision,
      };
    }),

  onEdgesChange: (changes) =>
    set((state) => ({
      edges: applyEdgeChanges(changes, state.edges) as FlowEdge[],
      revision: changes.some(isContentChange) ? state.revision + 1 : state.revision,
    })),
}));

/** Node đang chọn (null nếu không có) */
export const useSelectedNode = () =>
  useDiagramStore((state) => (state.selectedNodeId ? state.nodes.find((n) => n.id === state.selectedNodeId) ?? null : null));
