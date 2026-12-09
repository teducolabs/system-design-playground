import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  MiniMap,
  Node,
  Edge,
  Connection,
  addEdge,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  NodeTypes,
  MarkerType,
  useReactFlow,
  ReactFlowProvider
} from 'reactflow';
import { Toolbar } from './Toolbar';
import { CustomNode } from './CustomNode';
import { useDiagramStore } from '../stores/useDiagramStore';
import { NodeCategory } from '../diagram.schema';
import { LIBRARY_DRAG_MIME, findComponent, getBasicComponent } from '../catalog';
import { createNodeData } from '../diagram/nodeFactory';
import { LiveSimulationBar } from './LiveSimulationBar';
import { TemplateLessonCard } from './TemplateLessonCard';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { formatRate } from '../simulation/format';

interface CanvasProps {
  onNodeSelect: (nodeId: string | null) => void;
  nodes: Node[];
  edges: Edge[];
  onNodesChange: any;
  onEdgesChange: any;
  onConnect: (params: Connection) => void;
  isSimulating: boolean;
}

const CanvasInner: React.FC<CanvasProps> = ({ 
  onNodeSelect, 
  nodes, 
  edges, 
  onNodesChange, 
  onEdgesChange, 
  onConnect,
  isSimulating
}) => {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { project, fitView } = useReactFlow();
  const viewRequest = useLiveSimStore((state) => state.viewRequest);

  // Nạp template xong thì canh lại khung nhìn cho thấy toàn bộ sơ đồ
  useEffect(() => {
    if (viewRequest === 0) return;
    const timer = setTimeout(() => fitView({ padding: 0.3, duration: 300 }), 60);
    return () => clearTimeout(timer);
  }, [viewRequest, fitView]);
  const addNode = useDiagramStore((state) => state.addNode);
  const nodeTypes = useMemo(() => ({ custom: CustomNode }), []);
  const liveEdges = useLiveSimStore((state) => state.snapshot?.edges ?? null);
  const liveActive = useLiveSimStore((state) => state.status !== 'stopped');

  // Khi mô phỏng: ghi lưu lượng lên dây và cho dây có tải chạy hiệu ứng
  const displayEdges = useMemo(() => {
    if (!liveEdges) return edges;
    return edges.map((edge) => {
      const rps = liveEdges[edge.id]?.rps ?? 0;
      const flowing = rps >= 0.05;
      return {
        ...edge,
        animated: flowing,
        label: flowing ? `${formatRate(rps)} req/s` : undefined,
        labelStyle: { fill: '#e5e7eb', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
        labelBgStyle: { fill: '#111218', fillOpacity: 0.9 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        style: { ...(edge.style ?? {}), stroke: flowing ? '#60a5fa' : '#3b3f54', strokeWidth: 2 },
      };
    });
  }, [edges, liveEdges]);

  // Generate unique node ID
  const getNodeId = () => `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Validation function for connections
  const isValidConnection = useCallback(
    (connection: Connection) => {
      const { source, target } = connection;

      // Rule 1: Cannot connect to itself
      if (source === target) {
        return false;
      }

      // Find source and target nodes
      const sourceNode = nodes.find(n => n.id === source);
      const targetNode = nodes.find(n => n.id === target);

      if (!sourceNode || !targetNode) {
        return false;
      }

      const sourceCategory = sourceNode.data?.category as string;
      const targetCategory = targetNode.data?.category as string;

      // Rule 2: No backward connections (Storage/Middleware cannot connect to Traffic Manager/Entry Point)
      const isBackward = 
        (sourceCategory === NodeCategory.STORAGE || sourceCategory === NodeCategory.MIDDLEWARE) &&
        (targetCategory === NodeCategory.TRAFFIC_MANAGER || targetCategory === NodeCategory.ENTRY_POINT);

      if (isBackward) {
        return false;
      }

      // Rule 3: Client/Entry Point nodes should only connect to Traffic Manager or Compute
      if (sourceCategory === NodeCategory.ENTRY_POINT) {
        const validTargets = [NodeCategory.TRAFFIC_MANAGER, NodeCategory.COMPUTE];
        if (!validTargets.includes(targetCategory as NodeCategory)) {
          return false;
        }
      }

      // Rule 4: Traffic Manager should connect to Compute or other Traffic Managers
      if (sourceCategory === NodeCategory.TRAFFIC_MANAGER) {
        const validTargets = [NodeCategory.COMPUTE, NodeCategory.TRAFFIC_MANAGER];
        if (!validTargets.includes(targetCategory as NodeCategory)) {
          return false;
        }
      }

      // Rule 5: Compute can connect to Storage, Middleware, or other Compute
      if (sourceCategory === NodeCategory.COMPUTE) {
        const validTargets = [NodeCategory.STORAGE, NodeCategory.MIDDLEWARE, NodeCategory.COMPUTE];
        if (!validTargets.includes(targetCategory as NodeCategory)) {
          return false;
        }
      }

      // All validation passed
      return true;
    },
    [nodes]
  );

  // Handle drop event
  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      const componentId =
        event.dataTransfer.getData(LIBRARY_DRAG_MIME) || event.dataTransfer.getData('application/reactflow');

      if (!componentId || !reactFlowWrapper.current) return;

      // Mục lạ (ví dụ kéo từ phiên bản cũ của thư viện) rơi về Server cơ bản
      const component = findComponent(componentId) ?? getBasicComponent('server');

      // Get the bounds of the canvas
      const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();

      // Calculate position in React Flow coordinates
      const position = project({
        x: event.clientX - reactFlowBounds.left,
        y: event.clientY - reactFlowBounds.top,
      });

      const newNode = {
        id: getNodeId(),
        type: 'custom',
        position,
        data: createNodeData(component),
      };

      addNode(newNode);
    },
    [project, addNode]
  );

  // Allow drop by preventing default
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      onNodeSelect(node.id);
    },
    [onNodeSelect]
  );

  return (
    <main className="flex-1 bg-background relative overflow-hidden group/canvas h-full w-full">
      <Toolbar />
      
      {/* Simulation Overlay Badge */}
      {isSimulating && (
        <div className="absolute top-6 right-6 z-40 bg-surface/90 backdrop-blur border border-green-500/50 text-green-400 px-4 py-2 rounded-full shadow-[0_0_20px_rgba(34,197,94,0.2)] flex items-center gap-2 animate-pulse">
          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
          <span className="text-xs font-mono font-bold tracking-wider">LIVE SIMULATION ACTIVE</span>
        </div>
      )}

      <div ref={reactFlowWrapper} className="h-full w-full" onDrop={onDrop} onDragOver={onDragOver}>
        <ReactFlow
          nodes={nodes}
          edges={displayEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          onNodeClick={handleNodeClick}
          onPaneClick={() => onNodeSelect(null)}
          isValidConnection={isValidConnection}
          snapToGrid={true}
          snapGrid={[15, 15]}
          fitView
          proOptions={{ hideAttribution: true }}
          defaultEdgeOptions={{
            type: 'smoothstep',
            style: { strokeWidth: 2, stroke: '#565A75' },
            animated: isSimulating, // Animate edges when simulating
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 20,
              height: 20,
              color: '#565A75',
            }
          }}
        >
          <Background 
            variant={BackgroundVariant.Lines} 
            gap={15} 
            size={1} 
            color="#2a2d3a" 
            style={{ backgroundColor: '#0b0c10' }}
          />
          <Controls 
            className="!top-4 !left-4 !bottom-auto bg-surface border border-border rounded-lg shadow-lg overflow-hidden"
            showInteractive={false}
          />
          {!liveActive && <MiniMap 
            nodeColor="#2b4bee" 
            maskColor="rgba(11, 12, 16, 0.8)"
            className="!bottom-4 !right-4 !top-auto bg-surface border border-border rounded-lg overflow-hidden shadow-lg" 
            style={{ width: 200, height: 150 }}
          />}
        </ReactFlow>
      </div>

      <LiveSimulationBar />
      <TemplateLessonCard />
    </main>
  );
};

// Wrapper component with ReactFlowProvider
export const Canvas: React.FC<CanvasProps> = (props) => {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
};