import { create } from 'zustand';
import type {
  LoadProfileId,
  NodeFaults,
  SeriesPoint,
  SimEvent,
  SimSnapshot,
  WorkerRequest,
  WorkerResponse,
  ZoneId,
} from '../simulation/types';
import { buildSimGraph, graphKey } from '../simulation/graph';
import { useDiagramStore } from './useDiagramStore';
import type { ArchitectureTemplate } from '../templates/templates';
import { buildTemplateDiagram } from '../templates/buildTemplate';

/**
 * Trạng thái mô phỏng trực tiếp. Tách khỏi useDiagramStore vì snapshot đổi 10 lần mỗi giây:
 * ghi vào sơ đồ sẽ kích hoạt tự lưu localStorage và gọi API metrics liên tục.
 * Lỗi chèn vào node (faults), zone outage và kịch bản tải cũng nằm ở đây: đó là thí nghiệm
 * trong lần chạy, không phải thiết kế, nên không lưu cùng sơ đồ.
 */

export type LiveSimStatus = 'stopped' | 'running' | 'paused';

export const SPEED_OPTIONS = [0.5, 1, 5, 20] as const;
export const MAX_SPEED = SPEED_OPTIONS[SPEED_OPTIONS.length - 1];

/** Giữ tối đa 10 phút chuỗi thời gian cho biểu đồ (một điểm mỗi giây mô phỏng) */
const MAX_SERIES = 600;
const MAX_EVENTS = 200;

interface LiveSimState {
  status: LiveSimStatus;
  speed: number;
  seed: number;
  /** Tăng mỗi lần bắt đầu chạy mới - để biểu đồ cấp lại màu cho node */
  runId: number;
  snapshot: SimSnapshot | null;
  series: SeriesPoint[];
  events: SimEvent[];
  unreadEvents: number;
  error: string | null;
  /** Lý do worker tự tạm dừng (ví dụ dừng ở lần crash đầu) */
  pausedReason: string | null;
  faults: Record<string, NodeFaults>;
  loadProfile: LoadProfileId;
  failedZones: ZoneId[];
  pauseOnCrash: boolean;
  /** Template đang mở: kịch bản sự cố của nó chạy mỗi lần Run */
  activeTemplate: ArchitectureTemplate | null;
  /** Tăng khi cần canvas fit lại khung nhìn (sau khi nạp template) */
  viewRequest: number;

  /** Bắt đầu mới từ sơ đồ hiện tại, hoặc chạy tiếp nếu đang tạm dừng */
  play: () => void;
  pause: () => void;
  /** Dừng hẳn, xoá kết quả, bỏ mọi lỗi đã chèn; node trở về hiển thị tĩnh */
  stop: () => void;
  setSpeed: (speed: number) => void;
  setSeed: (seed: number) => void;
  setLoadProfile: (profile: LoadProfileId) => void;
  toggleZone: (zone: ZoneId) => void;
  setPauseOnCrash: (enabled: boolean) => void;
  /** Bật/tắt từng loại lỗi trên một node; giá trị undefined là bỏ lỗi đó */
  setFault: (nodeId: string, patch: Partial<NodeFaults>) => void;
  markEventsRead: () => void;
  /** Gửi sơ đồ hiện tại cho worker nếu có thay đổi ảnh hưởng mô phỏng */
  resync: () => void;
  /** Dừng mô phỏng, thay sơ đồ bằng template và đặt kịch bản tải của nó */
  loadTemplate: (template: ArchitectureTemplate) => void;
  /** Bỏ template đang mở (sơ đồ giữ nguyên, kịch bản sự cố không chạy nữa) */
  dismissTemplate: () => void;
}

let worker: Worker | null = null;
let lastGraphKey = '';

function send(message: WorkerRequest): void {
  worker?.postMessage(message);
}

function createWorker(onMessage: (message: WorkerResponse) => void, onError: (message: string) => void): Worker {
  const instance = new Worker(new URL('../simulation/simulation.worker.ts', import.meta.url), { type: 'module' });
  instance.onmessage = (event: MessageEvent<WorkerResponse>) => onMessage(event.data);
  instance.onerror = (event) => onError(event.message || 'Simulation worker crashed');
  return instance;
}

function hasFault(faults: NodeFaults): boolean {
  return Boolean(faults.killed) || (faults.addedLatencyMs ?? 0) > 0 || (faults.failRate ?? 0) > 0;
}

export const useLiveSimStore = create<LiveSimState>()((set, get) => {
  const currentGraph = () => {
    const { nodes, edges } = useDiagramStore.getState();
    return buildSimGraph(nodes, edges, get().faults);
  };

  const handleMessage = (message: WorkerResponse) => {
    if (get().status === 'stopped') return;
    if (message.type === 'error') {
      set({ error: message.message, status: 'paused' });
      return;
    }
    const state = get();
    const series = message.series.length > 0 ? [...state.series, ...message.series].slice(-MAX_SERIES) : state.series;
    const events = message.events.length > 0 ? [...state.events, ...message.events].slice(-MAX_EVENTS) : state.events;
    set({
      snapshot: message.snapshot,
      series,
      events,
      unreadEvents: state.unreadEvents + message.events.length,
      ...(message.pausedReason ? { status: 'paused' as const, pausedReason: message.pausedReason } : {}),
    });
  };

  const handleError = (message: string) => {
    worker?.terminate();
    worker = null;
    set({ error: message, status: 'stopped', snapshot: null, series: [] });
  };

  return {
    status: 'stopped',
    speed: 1,
    seed: 1,
    runId: 0,
    snapshot: null,
    series: [],
    events: [],
    unreadEvents: 0,
    error: null,
    pausedReason: null,
    faults: {},
    loadProfile: 'baseline',
    failedZones: [],
    pauseOnCrash: false,
    activeTemplate: null,
    viewRequest: 0,

    play: () => {
      const { status, speed, seed, loadProfile, failedZones, pauseOnCrash, activeTemplate } = get();
      if (status === 'running') return;
      if (status === 'stopped' || !worker) {
        worker ??= createWorker(handleMessage, handleError);
        const graph = currentGraph();
        lastGraphKey = graphKey(graph);
        set({
          status: 'running',
          snapshot: null,
          series: [],
          events: [],
          unreadEvents: 0,
          error: null,
          pausedReason: null,
          runId: get().runId + 1,
        });
        send({ type: 'load', graph, options: { seed, loadProfile, failedZones, script: activeTemplate?.script } });
        send({ type: 'setSpeed', speed });
        send({ type: 'setPauseOnCrash', enabled: pauseOnCrash });
      } else {
        set({ status: 'running', error: null, pausedReason: null });
      }
      send({ type: 'play' });
    },

    pause: () => {
      if (get().status !== 'running') return;
      set({ status: 'paused' });
      send({ type: 'pause' });
    },

    stop: () => {
      send({ type: 'pause' });
      worker?.terminate();
      worker = null;
      lastGraphKey = '';
      set({
        status: 'stopped',
        snapshot: null,
        series: [],
        events: [],
        unreadEvents: 0,
        error: null,
        pausedReason: null,
        faults: {},
        failedZones: [],
      });
    },

    setSpeed: (speed) => {
      set({ speed });
      send({ type: 'setSpeed', speed });
    },

    setSeed: (seed) => {
      if (Number.isFinite(seed)) set({ seed: Math.max(0, Math.floor(seed)) });
    },

    setLoadProfile: (profile) => {
      set({ loadProfile: profile });
      send({ type: 'setLoadProfile', profile });
    },

    toggleZone: (zone) => {
      const current = get().failedZones;
      const failedZones = current.includes(zone) ? current.filter((z) => z !== zone) : [...current, zone].sort();
      set({ failedZones });
      send({ type: 'setFailedZones', zones: failedZones });
    },

    setPauseOnCrash: (enabled) => {
      set({ pauseOnCrash: enabled });
      send({ type: 'setPauseOnCrash', enabled });
    },

    setFault: (nodeId, patch) => {
      const merged: NodeFaults = { ...(get().faults[nodeId] ?? {}), ...patch };
      const faults = { ...get().faults };
      if (hasFault(merged)) faults[nodeId] = merged;
      else delete faults[nodeId];
      set({ faults });
      get().resync();
    },

    markEventsRead: () => set({ unreadEvents: 0 }),

    loadTemplate: (template) => {
      get().stop();
      useDiagramStore.getState().setDiagram(buildTemplateDiagram(template));
      set({ activeTemplate: template, loadProfile: template.loadProfile, seed: 1, viewRequest: get().viewRequest + 1 });
    },

    dismissTemplate: () => set({ activeTemplate: null }),

    resync: () => {
      if (get().status === 'stopped') return;
      const graph = currentGraph();
      const key = graphKey(graph);
      if (key === lastGraphKey) return;
      lastGraphKey = key;
      send({ type: 'updateGraph', graph });
    },
  };
});

/** Số liệu trực tiếp của một node, null khi chưa chạy mô phỏng */
export const useNodeLiveStats = (nodeId: string) => useLiveSimStore((state) => state.snapshot?.nodes[nodeId] ?? null);

/** Lỗi đang chèn vào một node */
export const useNodeFaults = (nodeId: string | null) =>
  useLiveSimStore((state) => (nodeId ? state.faults[nodeId] : undefined));
