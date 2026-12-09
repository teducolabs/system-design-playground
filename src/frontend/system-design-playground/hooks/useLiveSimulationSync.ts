import { useEffect } from 'react';
import { useDiagramStore } from '../stores/useDiagramStore';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { buildSimGraph } from '../simulation/graph';

const SYNC_DELAY_MS = 150;

/**
 * Gắn vào trang editor:
 * - sửa params / nối dây / xoá node trong lúc mô phỏng thì worker nhận sơ đồ mới,
 * - rời trang thì dừng mô phỏng và giải phóng worker.
 * Kéo node đổi vị trí không gửi gì vì khoá so sánh bỏ qua vị trí.
 */
export function useLiveSimulationSync(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = useDiagramStore.subscribe((state, previous) => {
      if (state.nodes === previous.nodes && state.edges === previous.edges) return;
      if (useLiveSimStore.getState().status === 'stopped') return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const { nodes, edges } = useDiagramStore.getState();
        useLiveSimStore.getState().syncGraph(buildSimGraph(nodes, edges));
      }, SYNC_DELAY_MS);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
      useLiveSimStore.getState().stop();
    };
  }, []);
}
