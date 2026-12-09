// ============================================
// Kiểu dữ liệu cho engine mô phỏng theo thời gian.
// Engine chạy trong Web Worker nên mọi kiểu ở đây phải serialize được (structured clone).
// ============================================

import type { ComponentKindId, ParamValues } from '../catalog/types';
import type { LoadProfileId } from './loadProfiles';

export type { LoadProfileId } from './loadProfiles';

export const ZONES = ['a', 'b', 'c'] as const;
export type ZoneId = (typeof ZONES)[number];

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
  /** Availability zone; zone outage làm mọi node trong zone ngừng hoạt động */
  zone?: ZoneId;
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

/** Sự cố hoặc thay đổi xảy ra tại một thời điểm mô phỏng (dùng cho template có kịch bản) */
export type ScriptedAction = { at: number; label: string } & (
  | { type: 'kill' | 'restore'; nodeId: string }
  | { type: 'flushCache'; nodeId: string }
  | { type: 'addLatency'; nodeId: string; ms: number }
  | { type: 'clearLatency'; nodeId: string }
  | { type: 'failZone' | 'restoreZone'; zone: ZoneId }
  | { type: 'setLoadProfile'; profile: LoadProfileId }
);

export interface SimOptions {
  /** Cùng seed + cùng sơ đồ => cùng kết quả */
  seed: number;
  loadProfile?: LoadProfileId;
  failedZones?: ZoneId[];
  /** Các sự cố chạy theo giờ mô phỏng, tính từ lúc bắt đầu */
  script?: ScriptedAction[];
}

export type SimEventKind =
  | 'crash'
  | 'restart'
  | 'fault'
  | 'recovered'
  | 'overload'
  | 'scaleOut'
  | 'scaleIn'
  | 'instancesReady'
  | 'zone'
  | 'scenario'
  | 'script';

export interface SimEvent {
  /** Tăng dần trong một lần chạy */
  id: number;
  /** Thời điểm mô phỏng (giây) */
  t: number;
  kind: SimEventKind;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  nodeId?: string;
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
  /** Response thành công trả về theo chiều ngược lại mỗi giây; 0 với kết nối bất đồng bộ */
  responseRps: number;
  /** Kết nối từ queue/topic/stream tới consumer: không có response */
  async: boolean;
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

/** Giá trị theo thời gian của một node, gọn để gửi nhiều điểm mỗi giây */
export interface NodeSeriesValue {
  /** Mức dùng tài nguyên chính, 0..1 */
  u: number;
  /** Bộ nhớ đã dùng / giới hạn, 0..1 (chỉ node có mô hình bộ nhớ) */
  m?: number;
}

export interface SeriesPoint extends GlobalLiveStats {
  /** Thời điểm mô phỏng (giây) */
  t: number;
  /** Theo id node; không gồm traffic source */
  nodes: Record<string, NodeSeriesValue>;
}

export interface SimSnapshot {
  /** Thời gian mô phỏng đã trôi (giây) */
  time: number;
  global: GlobalLiveStats;
  nodes: Record<string, NodeLiveStats>;
  edges: Record<string, EdgeLiveStats>;
  /** Số traffic source trong sơ đồ; 0 nghĩa là không có gì để chạy */
  sourceCount: number;
  loadProfile: LoadProfileId;
  /** Hệ số tải hiện tại của kịch bản */
  loadMultiplier: number;
  failedZones: ZoneId[];
}

// ---------- Giao thức với worker ----------

export type WorkerRequest =
  | { type: 'load'; graph: SimGraph; options: SimOptions }
  | { type: 'updateGraph'; graph: SimGraph }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'setSpeed'; speed: number }
  | { type: 'setLoadProfile'; profile: LoadProfileId }
  | { type: 'setFailedZones'; zones: ZoneId[] }
  | { type: 'setPauseOnCrash'; enabled: boolean };

export type WorkerResponse =
  | { type: 'snapshot'; snapshot: SimSnapshot; series: SeriesPoint[]; events: SimEvent[]; pausedReason?: string }
  | { type: 'error'; message: string };
