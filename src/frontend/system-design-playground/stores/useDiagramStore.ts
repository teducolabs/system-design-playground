import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { Edge, Node } from 'reactflow';
import { NodeSpecs, SimulationProps, SystemEdge, SystemNode } from '@/diagram.schema';
import type { DiagramContent, NodeModel, EdgeModel } from '@/services/types/diagram.types';
import { fromNodeModel, toNodeModel } from '@/diagram/nodeFactory';

/**
 * Diagram Store State Interface
 */
interface DiagramState {
  // State
  nodes: SystemNode[];
  edges: SystemEdge[];
  selectedNodeId: string | null;

  // Actions
  setNodes: (nodes: SystemNode[]) => void;
  setEdges: (edges: SystemEdge[]) => void;
  addNode: (node: SystemNode) => void;
  addEdge: (edge: SystemEdge) => void;
  removeNode: (nodeId: string) => void;
  removeEdge: (edgeId: string) => void;
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  updateNodeData: (nodeId: string, updates: Partial<SystemNode['data']>) => void;
  updateNodeSpecs: (nodeId: string, specs: Partial<NodeSpecs>) => void;
  updateNodeSimulation: (nodeId: string, simulation: Partial<SimulationProps>) => void;
  selectNode: (nodeId: string | null) => void;
  clearDiagram: () => void;

  // Serialization - Dùng DiagramContent thay vì SerializedDiagram
  serializeDiagram: () => DiagramContent;
  loadDiagram: (diagram: DiagramContent) => void;

  // React Flow Handlers
  onNodesChange: (changes: any) => void;
  onEdgesChange: (changes: any) => void;
}

/**
 * Zustand Store for Diagram Management
 */
export const useDiagramStore = create<DiagramState>()(
  devtools(
    (set, get) => ({
      // Initial State
      nodes: [],
      edges: [],
      selectedNodeId: null,

      // Set all nodes
      setNodes: (nodes) => set({ nodes }),

      // Set all edges
      setEdges: (edges) => set({ edges }),

      // Add single node
      addNode: (node) =>
        set((state) => ({
          nodes: [...state.nodes, node],
        })),

      // Add single edge
      addEdge: (edge) =>
        set((state) => ({
          edges: [...state.edges, edge],
        })),

      // Remove node by ID
      removeNode: (nodeId) =>
        set((state) => ({
          nodes: state.nodes.filter((n) => n.id !== nodeId),
          edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
          selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
        })),

      // Remove edge by ID
      removeEdge: (edgeId) =>
        set((state) => ({
          edges: state.edges.filter((e) => e.id !== edgeId),
        })),

      // Update node position
      updateNodePosition: (nodeId, position) =>
        set((state) => ({
          nodes: state.nodes.map((node) =>
            node.id === nodeId ? { ...node, position } : node
          ),
        })),

      // Update node data (props, simulation, etc.)
      updateNodeData: (nodeId, updates) =>
        set((state) => ({
          nodes: state.nodes.map((node) => {
            if (node.id === nodeId) {
              return {
                ...node,
                data: {
                  ...node.data,
                  ...updates,
                },
              };
            }
            return node;
          }),
        })),

      // Update node specs (latency, throughput, reliability)
      updateNodeSpecs: (nodeId, specs) =>
        set((state) => ({
          nodes: state.nodes.map((node) => {
            if (node.id === nodeId) {
              return {
                ...node,
                data: {
                  ...node.data,
                  props: {
                    ...(node.data.props || {}),
                    ...specs,
                  },
                },
              };
            }
            return node;
          }),
        })),

      // Update node simulation props (processingTimeMs, failureRate, etc.)
      updateNodeSimulation: (nodeId, simulation) =>
        set((state) => ({
          nodes: state.nodes.map((node) => {
            if (node.id === nodeId) {
              return {
                ...node,
                data: {
                  ...node.data,
                  simulation: {
                    ...node.data.simulation,
                    processingTimeMs: node.data.simulation?.processingTimeMs ?? 0,
                    failureRate: node.data.simulation?.failureRate ?? 0,
                    ...simulation,
                  },
                },
              };
            }
            return node;
          }),
        })),

      // Select node by ID
      selectNode: (nodeId) =>
        set((state) => {
          // Avoid update if same node is already selected
          if (state.selectedNodeId === nodeId) {
            return state;
          }
          console.log('[Store] Selecting node:', nodeId);
          return { selectedNodeId: nodeId };
        }),

      // Clear entire diagram
      clearDiagram: () =>
        set({
          nodes: [],
          edges: [],
          selectedNodeId: null,
        }),

      // Serialize diagram to DiagramContent format (khớp với C# backend)
      serializeDiagram: () => {
        const state = get();
        
        // Convert SystemNode[] to NodeModel[] - giữ nguyên label, specs, kind, params của từng node
        const nodes: NodeModel[] = state.nodes.map(toNodeModel);

        // Convert SystemEdge[] to EdgeModel[]
        const edges: EdgeModel[] = state.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: edge.type,
          data: edge.data,
        }));

        // Generate DiagramContent
        const diagram: DiagramContent = {
          metadata: {
            id: `diagram_${Date.now()}`,
            name: 'Untitled Diagram',
            description: 'System architecture diagram',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: 1,
            createdBy: 'User',
            tags: [],
          },
          nodes,
          edges,
        };

        return diagram;
      },

      // Load diagram from DiagramContent format
      loadDiagram: (diagram: DiagramContent) => {
        // Convert NodeModel[] to SystemNode[] - sơ đồ cũ chưa có kind sẽ được suy ra kind và tham số mặc định
        const nodes = diagram.nodes.map(fromNodeModel);

        // Convert EdgeModel[] to SystemEdge[]
        const edges = diagram.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: edge.type || 'smoothstep',
          data: edge.data,
        })) as SystemEdge[];

        set({
          nodes,
          edges,
          selectedNodeId: null,
        });
      },

      // React Flow onChange handlers
      onNodesChange: (changes) => {
        // Handle React Flow internal changes (selection, position, etc.)
        set((state) => {
          let nodes = [...state.nodes];
          let removedNodeIds: string[] = [];

          changes.forEach((change: any) => {
            if (change.type === 'position' && change.position) {
              nodes = nodes.map((node) =>
                node.id === change.id ? { ...node, position: change.position } : node
              );
            } else if (change.type === 'remove') {
              nodes = nodes.filter((node) => node.id !== change.id);
              removedNodeIds.push(change.id);
            }
          });

          // Clear selectedNodeId if it was removed
          const selectedNodeId = removedNodeIds.includes(state.selectedNodeId || '')
            ? null
            : state.selectedNodeId;

          return { nodes, selectedNodeId };
        });
      },

      onEdgesChange: (changes) => {
        set((state) => {
          let edges = [...state.edges];

          changes.forEach((change: any) => {
            if (change.type === 'remove') {
              edges = edges.filter((edge) => edge.id !== change.id);
            }
          });

          return { edges };
        });
      },
    }),
    { name: 'DiagramStore' }
  )
);

/**
 * Helper hook to get specific node by ID
 */
export const useNode = (nodeId: string | null) => {
  return useDiagramStore((state) =>
    nodeId ? state.nodes.find((n) => n.id === nodeId) || null : null
  );
};

/**
 * Helper hook to get edges connected to a specific node
 */
export const useNodeEdges = (nodeId: string) => {
  return useDiagramStore((state) =>
    state.edges.filter((e) => e.source === nodeId || e.target === nodeId)
  );
};
