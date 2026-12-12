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
  type EdgeData,
  type FlowEdge,
  type FlowNode,
  type NodeData,
  type Position,
} from '../diagram/model';

/**
 * Diagram open in the editor (React Flow format).
 * Read/write via Diagram (schema v2) with setDiagram / getDiagram.
 */
interface DiagramState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeId: string | null;
  /** Selected connection; a node and a connection are never selected at the same time */
  selectedEdgeId: string | null;
  /** Incremented whenever the diagram content changes (excluding node selection) - used for autosave */
  revision: number;

  setDiagram: (diagram: Diagram) => void;
  getDiagram: () => Diagram;
  addComponent: (componentId: string, position: Position) => string;
  updateNode: (nodeId: string, patch: Partial<NodeData>) => void;
  removeNode: (nodeId: string) => void;
  /** Duplicate a node along with its incoming/outgoing edges (horizontal scale-out); returns the new node id */
  duplicateNode: (nodeId: string) => string | null;
  connect: (source: string, target: string) => void;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  /** Change a connection's routing or resilience values; undefined removes a value (back to its default) */
  updateEdge: (edgeId: string, patch: Partial<EdgeData>) => void;
  removeEdge: (edgeId: string) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
}

/** Vertical gap between the original node and its copy; roughly the node card height plus margin */
const CLONE_STEP_Y = 120;
const NODE_FOOTPRINT = { width: 228, height: 96 };

/** "App Server" -> "App Server 2"; "App Server 2" -> the next unused number */
function cloneLabel(label: string, taken: Set<string>): string {
  const match = label.match(/^(.*?)\s+(\d+)$/);
  const stem = match ? match[1] : label;
  let n = match ? Number(match[2]) + 1 : 2;
  while (taken.has(`${stem} ${n}`)) n++;
  return `${stem} ${n}`;
}

/** Position right below the original node, moving down to the first slot that doesn't overlap any node */
function clonePosition(origin: Position, nodes: FlowNode[]): Position {
  const overlaps = (p: Position) =>
    nodes.some((n) => Math.abs(n.position.x - p.x) < NODE_FOOTPRINT.width && Math.abs(n.position.y - p.y) < NODE_FOOTPRINT.height);
  let candidate = { x: origin.x, y: origin.y + CLONE_STEP_Y };
  for (let i = 0; i < 50 && overlaps(candidate); i++) candidate = { x: origin.x, y: candidate.y + CLONE_STEP_Y };
  return candidate;
}

/** Changes that are only selection/dimensions don't count as editing the diagram */
const isContentChange = (change: NodeChange | EdgeChange) => change.type !== 'select' && change.type !== 'dimensions';

export const useDiagramStore = create<DiagramState>()((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  selectedEdgeId: null,
  revision: 0,

  setDiagram: (diagram) =>
    set((state) => ({
      nodes: diagram.nodes.map(toFlowNode),
      edges: diagram.edges.map(toFlowEdge),
      selectedNodeId: null,
      selectedEdgeId: null,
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
    // Keep connections: whoever calls the original also calls the copy (LB splits load), and the copy calls the downstream nodes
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
      if (state.selectedNodeId === nodeId && (nodeId !== null || state.selectedEdgeId === null)) return state;
      return {
        selectedNodeId: nodeId,
        selectedEdgeId: null,
        nodes: state.nodes.map((node) => (node.selected === (node.id === nodeId) ? node : { ...node, selected: node.id === nodeId })),
        edges: state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
      };
    }),

  selectEdge: (edgeId) =>
    set((state) => {
      if (state.selectedEdgeId === edgeId && state.selectedNodeId === null) return state;
      return {
        selectedEdgeId: edgeId,
        selectedNodeId: null,
        nodes: state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
        edges: state.edges.map((edge) => (edge.selected === (edge.id === edgeId) ? edge : { ...edge, selected: edge.id === edgeId })),
      };
    }),

  updateEdge: (edgeId, patch) =>
    set((state) => ({
      edges: state.edges.map((edge) => {
        if (edge.id !== edgeId) return edge;
        const data: EdgeData = { ...edge.data, ...patch };
        for (const key of Object.keys(data) as Array<keyof EdgeData>) if (data[key] === undefined) delete data[key];
        return { ...edge, data };
      }),
      revision: state.revision + 1,
    })),

  removeEdge: (edgeId) =>
    set((state) => ({
      edges: state.edges.filter((edge) => edge.id !== edgeId),
      selectedEdgeId: state.selectedEdgeId === edgeId ? null : state.selectedEdgeId,
      revision: state.revision + 1,
    })),

  onNodesChange: (changes) =>
    set((state) => {
      const nodes = applyNodeChanges(changes, state.nodes) as FlowNode[];
      const removed = new Set(changes.filter((c) => c.type === 'remove').map((c) => (c as { id: string }).id));
      const selected = nodes.find((node) => node.selected)?.id ?? null;
      // Position while dragging changes constantly; only count it as an edit on mouse release
      const content = changes.some((c) => isContentChange(c) && !(c.type === 'position' && c.dragging));
      return {
        nodes,
        edges: removed.size > 0 ? state.edges.filter((e) => !removed.has(e.source) && !removed.has(e.target)) : state.edges,
        selectedNodeId: selected,
        revision: content ? state.revision + 1 : state.revision,
      };
    }),

  onEdgesChange: (changes) =>
    set((state) => {
      const edges = applyEdgeChanges(changes, state.edges) as FlowEdge[];
      const selectedEdgeId = state.selectedEdgeId && edges.some((edge) => edge.id === state.selectedEdgeId) ? state.selectedEdgeId : null;
      return { edges, selectedEdgeId, revision: changes.some(isContentChange) ? state.revision + 1 : state.revision };
    }),
}));

/** Currently selected connection (null if none) */
export const useSelectedEdge = () =>
  useDiagramStore((state) => (state.selectedEdgeId ? state.edges.find((e) => e.id === state.selectedEdgeId) ?? null : null));

/** Currently selected node (null if none) */
export const useSelectedNode = () =>
  useDiagramStore((state) => (state.selectedNodeId ? state.nodes.find((n) => n.id === state.selectedNodeId) ?? null : null));
