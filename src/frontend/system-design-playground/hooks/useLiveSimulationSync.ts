import { useEffect } from 'react';
import { useDiagramStore } from '../stores/useDiagramStore';
import { useLiveSimStore } from '../stores/useLiveSimStore';

const SYNC_DELAY_MS = 150;

/**
 * Attach to the editor page:
 * - editing params / wiring / deleting nodes during simulation sends the new diagram to the worker,
 * - leaving the page stops the simulation and releases the worker.
 * Dragging nodes to new positions sends nothing because the comparison key ignores position.
 */
export function useLiveSimulationSync(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = useDiagramStore.subscribe((state, previous) => {
      if (state.nodes === previous.nodes && state.edges === previous.edges) return;
      if (useLiveSimStore.getState().status === 'stopped') return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => useLiveSimStore.getState().resync(), SYNC_DELAY_MS);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
      useLiveSimStore.getState().stop();
    };
  }, []);
}
