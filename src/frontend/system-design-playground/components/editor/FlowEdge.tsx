import React, { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from 'reactflow';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { formatMs, formatRate } from '../../simulation/format';
import type { EdgeData } from '../../diagram/model';

const RETRY = '#f59e0b';
const OPEN = '#dc2626';

/** Short summary of a connection's resilience policy, e.g. "timeout 500 ms · 3 retries · breaker 50%" */
function policySummary(data: EdgeData | undefined): string | null {
  if (!data) return null;
  const parts: string[] = [];
  if (data.timeoutMs) parts.push(`timeout ${formatMs(data.timeoutMs)}`);
  if (data.retries) parts.push(`${data.retries} ${data.retries === 1 ? 'retry' : 'retries'}`);
  if (data.breakerErrorPct) parts.push(`breaker ${data.breakerErrorPct}%`);
  return parts.length ? parts.join(' · ') : null;
}

const REQUEST = '#818cf8';
const RESPONSE = '#34d399';
const IDLE = '#cbd5e1';
/** Curvature of the request/response arcs */
const ARC = 26;

interface Point {
  x: number;
  y: number;
}

/** Point on the cubic bezier curve at t */
function bezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function arc(from: Point, to: Point, lift: number) {
  const dx = Math.max(48, Math.abs(to.x - from.x) / 3);
  const direction = to.x >= from.x ? 1 : -1;
  const c1 = { x: from.x + dx * direction, y: from.y + lift };
  const c2 = { x: to.x - dx * direction, y: to.y + lift };
  return {
    path: `M ${from.x},${from.y} C ${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`,
    mid: bezierPoint(from, c1, c2, to, 0.5),
  };
}

/** Dots moving along the path; faster with higher traffic */
const Particles: React.FC<{ path: string; color: string; rps: number }> = ({ path, color, rps }) => {
  const duration = Math.min(2.6, Math.max(0.7, 2.6 - Math.log10(Math.max(rps, 1)) * 0.6));
  const count = rps >= 50 ? 4 : rps >= 5 ? 3 : 2;
  return (
    <g pointerEvents="none">
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} r={3} fill={color}>
          <animateMotion dur={`${duration}s`} repeatCount="indefinite" path={path} begin={`${(-duration * i) / count}s`} />
        </circle>
      ))}
    </g>
  );
};

const Pill: React.FC<{ at: Point; color: string; text: string }> = ({ at, color, text }) => (
  <div
    className="absolute pointer-events-none flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-border shadow-sm text-[10px] font-medium text-ink tabular-nums whitespace-nowrap"
    style={{ transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)` }}
  >
    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
    {text}
  </div>
);

/**
 * Connection between two nodes: the upper arc is the outgoing request, the lower arc is the returning response.
 * During simulation each arc has moving dots and a req/s label; async connections (from a queue/topic) are one-way and dashed.
 */
export const FlowEdge = memo(({ id, sourceX, sourceY, targetX, targetY, selected, markerEnd, data }: EdgeProps<EdgeData>) => {
  const live = useLiveSimStore((s) => s.snapshot?.edges[id] ?? null);
  const source = { x: sourceX, y: sourceY };
  const target = { x: targetX, y: targetY };
  const request = arc(source, target, -ARC);
  const response = arc(target, source, ARC);

  const requestRps = live?.rps ?? 0;
  const responseRps = live?.responseRps ?? 0;
  const flowing = requestRps >= 0.05;
  const isAsync = live?.async ?? false;
  const policy = policySummary(data);
  const circuitOpen = live?.circuit === 'open' || live?.circuit === 'halfOpen';
  const retrying = (live?.retryRps ?? 0) >= 0.5;
  const badgeAt = { x: request.mid.x, y: request.mid.y - 22 };

  return (
    <>
      <BaseEdge
        id={id}
        path={request.path}
        markerEnd={markerEnd}
        interactionWidth={22}
        style={{
          stroke: selected ? '#2563eb' : flowing ? REQUEST : IDLE,
          strokeWidth: selected ? 2.5 : 1.75,
          strokeDasharray: isAsync ? '6 4' : undefined,
        }}
      />
      {!isAsync && (
        <path
          d={response.path}
          fill="none"
          stroke={responseRps >= 0.05 ? RESPONSE : IDLE}
          strokeWidth={1.5}
          strokeOpacity={responseRps >= 0.05 ? 1 : 0.6}
          pointerEvents="none"
        />
      )}
      {flowing && <Particles path={request.path} color={REQUEST} rps={requestRps} />}
      {!isAsync && responseRps >= 0.05 && <Particles path={response.path} color={RESPONSE} rps={responseRps} />}
      {live && flowing && (
        <EdgeLabelRenderer>
          <Pill at={request.mid} color={REQUEST} text={`${formatRate(requestRps)} ${isAsync ? 'msg/s' : 'req/s'}`} />
          {!isAsync && <Pill at={response.mid} color={RESPONSE} text={`${formatRate(responseRps)} res/s`} />}
        </EdgeLabelRenderer>
      )}
      {(circuitOpen || retrying || (!live && policy)) && (
        <EdgeLabelRenderer>
          {circuitOpen ? (
            <Pill at={badgeAt} color={OPEN} text={live!.circuit === 'open' ? 'circuit open' : 'circuit half-open'} />
          ) : retrying ? (
            <Pill at={badgeAt} color={RETRY} text={`${formatRate(live!.retryRps)} retries/s`} />
          ) : (
            <Pill at={request.mid} color={RETRY} text={policy!} />
          )}
        </EdgeLabelRenderer>
      )}
    </>
  );
});

FlowEdge.displayName = 'FlowEdge';
