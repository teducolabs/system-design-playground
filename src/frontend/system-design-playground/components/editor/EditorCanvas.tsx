import React, { useCallback, useEffect, useRef } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  getRectOfNodes,
  getTransformForBounds,
  useReactFlow,
  type Connection,
  type EdgeMouseHandler,
  type NodeMouseHandler,
} from 'reactflow';
import { LIBRARY_DRAG_MIME } from '../../catalog';
import { EDGE_TYPE, NODE_TYPE } from '../../diagram/model';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { ComponentNode } from './ComponentNode';
import { FlowEdge } from './FlowEdge';

const nodeTypes = { [NODE_TYPE]: ComponentNode };
const edgeTypes = { [EDGE_TYPE]: FlowEdge };

/** Padding when fitting the diagram to the canvas (panels are docked and no longer cover the canvas) */
const INSETS = { left: 32, right: 32, top: 32, bottom: 32 };

/** id of the canvas frame, used to add nodes at the center of the visible area */
export const CANVAS_ELEMENT_ID = 'editor-canvas';

/** Half the node card size, so the drop point lands at the card center */
const NODE_HALF = { x: 114, y: 34 };

/** Diagram canvas (center of the editor): dotted background, drag and drop from the library, wiring, zoom in/out */
export const EditorCanvas: React.FC = () => {
  const nodes = useDiagramStore((s) => s.nodes);
  const edges = useDiagramStore((s) => s.edges);
  const onNodesChange = useDiagramStore((s) => s.onNodesChange);
  const onEdgesChange = useDiagramStore((s) => s.onEdgesChange);
  const connect = useDiagramStore((s) => s.connect);
  const addComponent = useDiagramStore((s) => s.addComponent);
  const selectNode = useDiagramStore((s) => s.selectNode);
  const selectEdge = useDiagramStore((s) => s.selectEdge);
  const duplicateNode = useDiagramStore((s) => s.duplicateNode);
  const viewRequest = useLiveSimStore((s) => s.viewRequest);
  const { screenToFlowPosition, setViewport, getNodes } = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);

  // When opening a diagram or loading a template, fit the diagram to the canvas area not covered by panels
  useEffect(() => {
    const timer = setTimeout(() => {
      const nodes = getNodes();
      const box = wrapper.current?.getBoundingClientRect();
      if (!box || nodes.length === 0) return;
      const width = Math.max(200, box.width - INSETS.left - INSETS.right);
      const height = Math.max(200, box.height - INSETS.top - INSETS.bottom);
      const [x, y, zoom] = getTransformForBounds(getRectOfNodes(nodes), width, height, 0.15, 1, 0.12);
      setViewport({ x: x + INSETS.left, y: y + INSETS.top, zoom }, { duration: 300 });
    }, 60);
    return () => clearTimeout(timer);
  }, [viewRequest, getNodes, setViewport]);

  // Ctrl/Cmd+D: duplicate the selected node (ignored while typing in an input)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'd') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      const selected = useDiagramStore.getState().selectedNodeId;
      if (!selected) return;
      e.preventDefault();
      duplicateNode(selected);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duplicateNode]);

  const onConnect = useCallback((connection: Connection) => {
    if (connection.source && connection.target) connect(connection.source, connection.target);
  }, [connect]);

  const isValidConnection = useCallback((connection: Connection) => connection.source !== connection.target, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const componentId = event.dataTransfer.getData(LIBRARY_DRAG_MIME);
      if (!componentId) return;
      const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addComponent(componentId, { x: point.x - NODE_HALF.x, y: point.y - NODE_HALF.y });
    },
    [screenToFlowPosition, addComponent],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => selectNode(node.id), [selectNode]);
  const onEdgeClick: EdgeMouseHandler = useCallback((_event, edge) => selectEdge(edge.id), [selectEdge]);

  return (
    <div ref={wrapper} id={CANVAS_ELEMENT_ID} className="absolute inset-0" onDrop={onDrop} onDragOver={onDragOver}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onPaneClick={() => selectNode(null)}
        deleteKeyCode={['Delete', 'Backspace']}
        minZoom={0.15}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color="#d4d7dd" style={{ backgroundColor: '#f7f8fa' }} />
        <Controls position="bottom-right" showInteractive={false} className="!shadow-float !rounded-xl overflow-hidden !border !border-border" />
      </ReactFlow>
    </div>
  );
};
