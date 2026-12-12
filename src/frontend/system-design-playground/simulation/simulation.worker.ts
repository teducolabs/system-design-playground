/// <reference lib="webworker" />
// Runs the engine off the main thread so the canvas stays smooth at high simulation speeds.

import { SimulationEngine, TICK_SECONDS } from './engine';
import type { WorkerRequest, WorkerResponse } from './types';

declare const self: DedicatedWorkerGlobalScope;

/** Real-time loop interval */
const LOOP_INTERVAL_MS = 50;
/** Send snapshots to the UI at most 10 times per second */
const POST_INTERVAL_MS = 100;
/** Cap on ticks per loop; on slow machines the simulation slows down instead of hanging */
const MAX_TICKS_PER_LOOP = 1000;

let engine: SimulationEngine | null = null;
let running = false;
let speed = 1;
let debtSeconds = 0;
let lastLoopAt = 0;
let lastPostAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let pauseOnCrash = false;

function post(message: WorkerResponse): void {
  self.postMessage(message);
}

function postSnapshot(pausedReason?: string): void {
  if (!engine) return;
  post({
    type: 'snapshot',
    snapshot: engine.snapshot(),
    series: engine.drainSeries(),
    events: engine.drainEvents(),
    ...(pausedReason ? { pausedReason } : {}),
  });
  lastPostAt = performance.now();
}

function loop(): void {
  const now = performance.now();
  const elapsed = now - lastLoopAt;
  lastLoopAt = now;
  if (!engine || !running) return;

  try {
    debtSeconds += (elapsed / 1000) * speed;
    let ticks = Math.floor(debtSeconds / TICK_SECONDS);
    if (ticks > MAX_TICKS_PER_LOOP) {
      ticks = MAX_TICKS_PER_LOOP;
      debtSeconds = 0;
    } else {
      debtSeconds -= ticks * TICK_SECONDS;
    }
    const crashesBefore = engine.crashCount;
    for (let i = 0; i < ticks; i++) {
      engine.step();
      if (pauseOnCrash && engine.crashCount > crashesBefore) {
        // Stop right at the crash tick so the user can inspect the state at that moment
        running = false;
        debtSeconds = 0;
        postSnapshot('Paused on first crash');
        return;
      }
    }
    if (now - lastPostAt >= POST_INTERVAL_MS) postSnapshot();
  } catch (error) {
    running = false;
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
}

function ensureTimer(): void {
  if (timer === null) {
    lastLoopAt = performance.now();
    timer = setInterval(loop, LOOP_INTERVAL_MS);
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  try {
    switch (message.type) {
      case 'load':
        engine = new SimulationEngine(message.graph, message.options);
        running = false;
        debtSeconds = 0;
        postSnapshot();
        break;
      case 'updateGraph':
        engine?.updateGraph(message.graph);
        if (!running) postSnapshot();
        break;
      case 'play':
        running = true;
        debtSeconds = 0;
        lastLoopAt = performance.now();
        ensureTimer();
        break;
      case 'pause':
        running = false;
        postSnapshot();
        break;
      case 'setSpeed':
        speed = message.speed > 0 ? message.speed : 1;
        break;
      case 'setLoadProfile':
        engine?.setLoadProfile(message.profile);
        if (!running) postSnapshot();
        break;
      case 'setFailedZones':
        engine?.setFailedZones(message.zones);
        if (!running) postSnapshot();
        break;
      case 'setPauseOnCrash':
        pauseOnCrash = message.enabled;
        break;
      case 'flushCache':
        engine?.flushCache(message.nodeId);
        if (!running) postSnapshot();
        break;
    }
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
