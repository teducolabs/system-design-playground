import { create } from 'zustand';
import { applyEdgeChanges, applyNodeChanges, type EdgeChange, type NodeChange } from 'reactflow';
import { findComponent, getBasicComponent } from '../catalog';
import {
  createNode,
  edgeId,
  fromFlow,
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
  connect: (source: string, target: string) => void;
  selectNode: (nodeId: string | null) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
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
