import { create } from 'zustand';
import type { SeriesPoint, SimGraph, SimSnapshot, WorkerRequest, WorkerResponse } from '../simulation/types';
import { graphKey } from '../simulation/graph';

/**
 * Trạng thái mô phỏng trực tiếp. Tách khỏi useDiagramStore vì snapshot đổi 10 lần mỗi giây:
 * ghi vào sơ đồ sẽ kích hoạt tự lưu localStorage và gọi API metrics liên tục.
 */

export type LiveSimStatus = 'stopped' | 'running' | 'paused';

export const SPEED_OPTIONS = [0.1, 1, 10, 60] as const;

/** Giữ tối đa 10 phút chuỗi thời gian cho biểu đồ (một điểm mỗi giây mô phỏng) */
const MAX_SERIES = 600;

interface LiveSimState {
  status: LiveSimStatus;
  speed: number;
  seed: number;
  snapshot: SimSnapshot | null;
  series: SeriesPoint[];
  error: string | null;
  /** Bắt đầu mới từ sơ đồ hiện tại, hoặc chạy tiếp nếu đang tạm dừng */
  play: (graph: SimGraph) => void;
  pause: () => void;
  /** Dừng hẳn và xoá kết quả; node trở về hiển thị tĩnh */
  stop: () => void;
  setSpeed: (speed: number) => void;
  /** Gửi sơ đồ mới cho worker khi người dùng sửa trong lúc chạy */
  syncGraph: (graph: SimGraph) => void;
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

export const useLiveSimStore = create<LiveSimState>()((set, get) => {
  const handleMessage = (message: WorkerResponse) => {
    if (get().status === 'stopped') return;
    if (message.type === 'error') {
      set({ error: message.message, status: 'paused' });
      return;
    }
    const series = message.series.length > 0 ? [...get().series, ...message.series].slice(-MAX_SERIES) : get().series;
    set({ snapshot: message.snapshot, series });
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
    snapshot: null,
    series: [],
    error: null,

    play: (graph) => {
      const { status, speed, seed } = get();
      if (status === 'running') return;
      if (status === 'stopped' || !worker) {
        worker ??= createWorker(handleMessage, handleError);
        lastGraphKey = graphKey(graph);
        set({ status: 'running', snapshot: null, series: [], error: null });
        send({ type: 'load', graph, options: { seed } });
        send({ type: 'setSpeed', speed });
      } else {
        set({ status: 'running', error: null });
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
      set({ status: 'stopped', snapshot: null, series: [], error: null });
    },

    setSpeed: (speed) => {
      set({ speed });
      send({ type: 'setSpeed', speed });
    },

    syncGraph: (graph) => {
      if (get().status === 'stopped') return;
      const key = graphKey(graph);
      if (key === lastGraphKey) return;
      lastGraphKey = key;
      send({ type: 'updateGraph', graph });
    },
  };
});

/** Số liệu trực tiếp của một node, null khi chưa chạy mô phỏng */
export const useNodeLiveStats = (nodeId: string) => useLiveSimStore((state) => state.snapshot?.nodes[nodeId] ?? null);
