// ============================================
// Kiểu dữ liệu cho engine mô phỏng theo thời gian.
// Engine chạy trong Web Worker nên mọi kiểu ở đây phải serialize được (structured clone).
// ============================================

import type { ComponentKindId, ParamValues } from '../catalog/types';

/** Lỗi do người dùng chủ động chèn vào node (UI ở bước 4) */
export interface NodeFaults {
  /** Node ngừng hoạt động cho tới khi bỏ cờ */
  killed?: boolean;
  /** Cộng thêm độ trễ cho mỗi request (ms) */
  addedLatencyMs?: number;
  /** Tỉ lệ request thất bại thêm (0..1) */
  failRate?: number;
}

export interface SimNodeInput {
  id: string;
  kind: ComponentKindId;
  label: string;
  /** Đủ mọi tham số theo schema của kind (đã qua resolveParams) */
  params: ParamValues;
  faults?: NodeFaults;
}

export interface SimEdgeInput {
  id: string;
  source: string;
  target: string;
  /** Trọng số chia tải khi node nguồn là router hoặc traffic source */
  weight: number;
  /** Độ trễ mạng của kết nối (ms) */
  latencyMs: number;
}

export interface SimGraph {
  nodes: SimNodeInput[];
  edges: SimEdgeInput[];
}

export interface SimOptions {
  /** Cùng seed + cùng sơ đồ => cùng kết quả */
  seed: number;
}

export type NodeLiveStatus = 'idle' | 'healthy' | 'warning' | 'critical' | 'down';

export interface NodeLiveStats {
  status: NodeLiveStatus;
  /** Cảnh báo ngắn hiển thị trên node, ví dụ "CPU saturated — queueing" */
  alert: string | null;
  /** Request đến mỗi giây */
  inRps: number;
  /** Request xử lý thành công mỗi giây */
  okRps: number;
  /** Request lỗi mỗi giây (từ chối, rơi, thất bại) */
  errRps: number;
  /** Mức dùng tài nguyên chính, 0..1 */
  utilization: number;
  /** Tên tài nguyên chính: CPU, Connections, Rate limit, Depth... */
  utilizationLabel: string;
  /** Số request đang chờ trong hàng đợi của node */
  queue: number;
  /** Độ trễ riêng của node: chờ + xử lý (ms), chưa gồm node phía sau */
  latencyMs: number;
  memoryMb?: number;
  memoryLimitMb?: number;
  instances?: number;
  pendingInstances?: number;
  /** Với queue/stream: số message tồn đọng */
  backlog?: number;
}

export interface EdgeLiveStats {
  /** Request (hoặc message) đi qua kết nối mỗi giây */
  rps: number;
}

export interface GlobalLiveStats {
  /** Request thành công mỗi giây ở phía client */
  throughput: number;
  /** Request client gửi mỗi giây */
  offered: number;
  /** Tỉ lệ lỗi phía client, gồm cả timeout (0..1) */
  errorRate: number;
  avgLatencyMs: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  p99LatencyMs: number | null;
  /** Số request đang được xử lý trong hệ thống */
  inFlight: number;
}

export interface SeriesPoint extends GlobalLiveStats {
  /** Thời điểm mô phỏng (giây) */
  t: number;
}

export interface SimSnapshot {
  /** Thời gian mô phỏng đã trôi (giây) */
  time: number;
  global: GlobalLiveStats;
  nodes: Record<string, NodeLiveStats>;
  edges: Record<string, EdgeLiveStats>;
  /** Số traffic source trong sơ đồ; 0 nghĩa là không có gì để chạy */
  sourceCount: number;
}

// ---------- Giao thức với worker ----------

export type WorkerRequest =
  | { type: 'load'; graph: SimGraph; options: SimOptions }
  | { type: 'updateGraph'; graph: SimGraph }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number };

export type WorkerResponse =
  | { type: 'snapshot'; snapshot: SimSnapshot; series: SeriesPoint[] }
  | { type: 'error'; message: string };
