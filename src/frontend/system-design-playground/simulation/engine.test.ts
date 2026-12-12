import { describe, expect, it } from 'vitest';
import { getBasicComponent, resolveParams, type ComponentKindId } from '../catalog';
import { SimulationEngine, TICK_SECONDS } from './engine';
import type { NodeFaults, SimGraph, SimSnapshot, ZoneId } from './types';
import { loadMultiplier } from './loadProfiles';

// ---------- Diagram builders for tests ----------

interface NodeDef {
  id: string;
  kind: ComponentKindId;
  params?: Record<string, number>;
  faults?: NodeFaults;
  zone?: ZoneId;
}

function graph(nodes: NodeDef[], edges: Array<[string, string, number?]>): SimGraph {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      label: n.id,
      params: resolveParams(n.kind, getBasicComponent(n.kind), n.params),
      ...(n.faults ? { faults: n.faults } : {}),
      ...(n.zone ? { zone: n.zone } : {}),
    })),
    edges: edges.map(([source, target, weight], i) => ({ id: `e${i}`, source, target, weight: weight ?? 1, latencyMs: 0 })),
  };
}

/** Average a global metric over the last n seconds - avoids per-instant Poisson fluctuation */
function average(engine: SimulationEngine, seconds: number, pick: (s: SimSnapshot) => number): number {
  let sum = 0;
  const ticks = Math.round(seconds / TICK_SECONDS);
  for (let i = 0; i < ticks; i++) {
    engine.step();
    sum += pick(engine.snapshot());
  }
  return sum / ticks;
}

function run(engine: SimulationEngine, seconds: number): SimSnapshot {
  const ticks = Math.round(seconds / TICK_SECONDS);
  for (let i = 0; i < ticks; i++) engine.step();
  return engine.snapshot();
}

/** "Open" load source: many users so the closed loop doesn't cap the rate */
const users = (rate: number, extra: Record<string, number> = {}): NodeDef => ({
  id: 'users',
  kind: 'trafficSource',
  params: { users: 100_000, requestsPerSecond: rate, ...extra },
});

// ---------- Test ----------

describe('SimulationEngine', () => {
  it('handles load below capacity: no errors, CPU ~ λ/μ, latency ~ service time', () => {
    // Default server: 4 vCPU × 20 ms => μ = 200 req/s
    const engine = new SimulationEngine(graph([users(100), { id: 'api', kind: 'server' }], [['users', 'api']]), { seed: 1 });
    run(engine, 10);
    const throughput = average(engine, 20, (s) => s.global.throughput);
    const snap = engine.snapshot();
    const api = snap.nodes.api;

    expect(snap.global.errorRate).toBeLessThan(0.001);
    expect(throughput).toBeGreaterThan(95);
    expect(throughput).toBeLessThan(105);
    expect(api.utilization).toBeGreaterThan(0.4);
    expect(api.utilization).toBeLessThan(0.6);
    expect(api.status).toBe('healthy');
    expect(snap.global.p50LatencyMs!).toBeGreaterThan(10);
    expect(snap.global.p95LatencyMs!).toBeLessThan(100);
    expect(snap.global.p99LatencyMs!).toBeGreaterThanOrEqual(snap.global.p95LatencyMs!);
  });

  it('overload: queue fills, requests drop, warning and critical status', () => {
    const engine = new SimulationEngine(
      graph([users(300), { id: 'api', kind: 'server', params: { maxQueued: 500 } }], [['users', 'api']]),
      { seed: 2 }
    );
    const snap = run(engine, 30);
    const api = snap.nodes.api;

    expect(api.queue).toBeGreaterThan(450);
    expect(api.alert).toBe('Queue full — dropping requests');
    expect(api.status).toBe('critical');
    // Processes at most 200/300 => about 1/3 errors
    expect(snap.global.errorRate).toBeGreaterThan(0.25);
    expect(snap.global.errorRate).toBeLessThan(0.42);
    expect(snap.global.throughput).toBeGreaterThan(180);
    expect(snap.global.throughput).toBeLessThan(215);
  });

  it('throughput counts only completed requests, not requests still in the queue', () => {
    // 210 req/s into a 200 req/s server; the queue is deep enough that nothing is dropped yet
    const engine = new SimulationEngine(
      graph([users(210), { id: 'api', kind: 'server', params: { maxQueued: 100_000, ramGb: 64 } }], [['users', 'api']]),
      { seed: 18 }
    );
    run(engine, 20);
    const throughput = average(engine, 20, (s) => s.global.throughput);
    const snap = engine.snapshot();
    expect(snap.global.errorRate).toBeLessThan(0.001);
    expect(snap.nodes.api.queue).toBeGreaterThan(100);
    expect(throughput).toBeGreaterThan(190);
    expect(throughput).toBeLessThan(203);
  });

  it('closed loop: with few users, the actual rate is capped by users / latency', () => {
    // 10 users, latency ~ 20 ms => up to ~500 req/s, but the server only has μ = 200 => latency rises, rate drops on its own
    const engine = new SimulationEngine(
      graph(
        [{ id: 'users', kind: 'trafficSource', params: { users: 10, requestsPerSecond: 1000 } }, { id: 'api', kind: 'server' }],
        [['users', 'api']]
      ),
      { seed: 3 }
    );
    run(engine, 10);
    const inFlight = average(engine, 20, (s) => s.global.inFlight);
    const snap = engine.snapshot();
    expect(snap.global.offered).toBeLessThan(260);
    expect(snap.global.errorRate).toBeLessThan(0.01);
    // Little: outstanding requests never exceed the user count
    expect(inFlight).toBeGreaterThan(8);
    expect(inFlight).toBeLessThan(11);
  });

  it('load balancer splits evenly and skips killed servers', () => {
    const nodes: NodeDef[] = [
      users(300),
      { id: 'lb', kind: 'loadBalancer' },
      { id: 'a', kind: 'server' },
      { id: 'b', kind: 'server' },
      { id: 'c', kind: 'server' },
    ];
    const edges: Array<[string, string]> = [['users', 'lb'], ['lb', 'a'], ['lb', 'b'], ['lb', 'c']];
    const engine = new SimulationEngine(graph(nodes, edges), { seed: 4 });
    let snap = run(engine, 20);
    for (const id of ['a', 'b', 'c']) {
      expect(snap.nodes[id].inRps).toBeGreaterThan(85);
      expect(snap.nodes[id].inRps).toBeLessThan(115);
    }

    nodes[4] = { id: 'c', kind: 'server', faults: { killed: true } };
    engine.updateGraph(graph(nodes, edges));
    snap = run(engine, 20);
    expect(snap.nodes.c.status).toBe('down');
    expect(snap.nodes.c.alert).toBe('Killed (fault injection)');
    expect(snap.nodes.a.inRps).toBeGreaterThan(135);
    expect(snap.nodes.b.inRps).toBeGreaterThan(135);
    expect(snap.global.errorRate).toBeLessThan(0.01);
  });

  it('cache-aside: database only receives cache misses', () => {
    const engine = new SimulationEngine(
      graph(
        [users(150), { id: 'api', kind: 'server' }, { id: 'cache', kind: 'cache', params: { hitRatio: 0.9 } }, { id: 'db', kind: 'relationalDb' }],
        [['users', 'api'], ['api', 'cache'], ['api', 'db']]
      ),
      { seed: 5 }
    );
    const snap = run(engine, 20);
    expect(snap.nodes.cache.inRps).toBeGreaterThan(130);
    expect(snap.nodes.db.inRps).toBeGreaterThan(10);
    expect(snap.nodes.db.inRps).toBeLessThan(20);
  });

  it('cache-aside: when the cache dies, requests fall back to the database without errors', () => {
    const engine = new SimulationEngine(
      graph(
        [
          users(100),
          { id: 'api', kind: 'server' },
          { id: 'cache', kind: 'cache', faults: { killed: true } },
          { id: 'db', kind: 'relationalDb' },
        ],
        [['users', 'api'], ['api', 'cache'], ['api', 'db']]
      ),
      { seed: 6 }
    );
    run(engine, 10);
    const dbRate = average(engine, 10, (s) => s.nodes.db.inRps);
    expect(dbRate).toBeGreaterThan(95);
    expect(engine.snapshot().global.errorRate).toBeLessThan(0.01);
  });

  it('queue: backlog grows when producer outpaces consumer, producer does not slow down', () => {
    // Default worker: 2 vCPU × 100 ms => 20 jobs/s
    const engine = new SimulationEngine(
      graph([users(50), { id: 'api', kind: 'server' }, { id: 'q', kind: 'queue' }, { id: 'w', kind: 'worker' }], [['users', 'api'], ['api', 'q'], ['q', 'w']]),
      { seed: 7 }
    );
    const snap = run(engine, 30);
    expect(snap.nodes.w.inRps).toBeGreaterThan(17);
    expect(snap.nodes.w.inRps).toBeLessThan(21);
    // ~30 msg/s backlog × 30 s
    expect(snap.nodes.q.backlog!).toBeGreaterThan(700);
    expect(snap.nodes.q.alert).toBe('Backlog growing');
    expect(snap.global.errorRate).toBeLessThan(0.001);
    expect(snap.global.p95LatencyMs!).toBeLessThan(150);
  });

  it('out of memory: server crashes, then restarts automatically', () => {
    const engine = new SimulationEngine(
      graph(
        [users(400), { id: 'api', kind: 'server', params: { ramGb: 1, baseMemoryMb: 512, memoryMbPerRequest: 4, maxQueued: 5000, autoRestartSec: 5 } }],
        [['users', 'api']]
      ),
      { seed: 8 }
    );
    let crashed = false;
    let restarted = false;
    for (let i = 0; i < 300; i++) {
      engine.step();
      const api = engine.snapshot().nodes.api;
      if (api.status === 'down') {
        crashed = true;
        expect(api.alert).toBe('Out of memory — crashed');
      } else if (crashed) {
        restarted = true;
        break;
      }
    }
    expect(crashed).toBe(true);
    expect(restarted).toBe(true);
  });

  it('server group scales out automatically when CPU exceeds the threshold', () => {
    // 2 instances × 2 vCPU × 20 ms => 200 req/s; load 300 => needs more instances
    const engine = new SimulationEngine(
      graph(
        [users(300), { id: 'asg', kind: 'serverGroup', params: { instances: 2, minInstances: 2, maxInstances: 6, instanceStartSec: 20 } }],
        [['users', 'asg']]
      ),
      { seed: 9 }
    );
    const early = run(engine, 10);
    expect(early.nodes.asg.instances).toBe(2);
    expect(early.nodes.asg.pendingInstances!).toBeGreaterThan(0);
    const later = run(engine, 50);
    expect(later.nodes.asg.instances!).toBeGreaterThanOrEqual(3);
    expect(later.nodes.asg.utilization).toBeLessThan(0.9);
  });

  it('serverless: exceeding concurrency gets throttled', () => {
    // 10 concurrency × 50 ms => 200 req/s
    const engine = new SimulationEngine(
      graph([users(400), { id: 'fn', kind: 'serverlessFunction', params: { maxConcurrency: 10, durationMs: 50 } }], [['users', 'fn']]),
      { seed: 10 }
    );
    const snap = run(engine, 20);
    expect(snap.nodes.fn.alert).toBe('Concurrency limit — throttling');
    expect(snap.global.errorRate).toBeGreaterThan(0.4);
    expect(snap.global.errorRate).toBeLessThan(0.6);
  });

  it('serverless: cold starts make p99 higher at first', () => {
    const engine = new SimulationEngine(
      graph([users(50), { id: 'fn', kind: 'serverlessFunction', params: { coldStartMs: 1500, durationMs: 50 } }], [['users', 'fn']]),
      { seed: 11 }
    );
    const first = run(engine, 2);
    expect(first.global.p99LatencyMs!).toBeGreaterThan(1000);
    const later = run(engine, 30);
    expect(later.global.p99LatencyMs!).toBeLessThan(500);
  });

  it('pub/sub delivers a copy to every consumer', () => {
    const engine = new SimulationEngine(
      graph(
        [users(40), { id: 'api', kind: 'server' }, { id: 'topic', kind: 'pubSub' }, { id: 'f1', kind: 'serverlessFunction' }, { id: 'f2', kind: 'serverlessFunction' }],
        [['users', 'api'], ['api', 'topic'], ['topic', 'f1'], ['topic', 'f2']]
      ),
      { seed: 12 }
    );
    const snap = run(engine, 20);
    expect(snap.nodes.f1.inRps).toBeGreaterThan(35);
    expect(snap.nodes.f2.inRps).toBeGreaterThan(35);
  });

  it('API gateway returns 429 for traffic over the rate limit', () => {
    const engine = new SimulationEngine(
      graph([users(300), { id: 'gw', kind: 'apiGateway', params: { rateLimitPerSecond: 200 } }, { id: 'api', kind: 'serverGroup' }], [['users', 'gw'], ['gw', 'api']]),
      { seed: 13 }
    );
    const snap = run(engine, 20);
    expect(snap.nodes.gw.alert).toBe('Rate limit hit — returning 429');
    expect(snap.nodes.api.inRps).toBeLessThan(210);
  });

  it('a diagram with a cycle does not hang the engine', () => {
    const engine = new SimulationEngine(
      graph([users(50), { id: 'a', kind: 'server' }, { id: 'b', kind: 'server' }], [['users', 'a'], ['a', 'b'], ['b', 'a']]),
      { seed: 14 }
    );
    const started = Date.now();
    const snap = run(engine, 10);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(Number.isFinite(snap.global.throughput)).toBe(true);
  });

  it('no traffic source means no traffic', () => {
    const engine = new SimulationEngine(graph([{ id: 'api', kind: 'server' }], []), { seed: 15 });
    const snap = run(engine, 5);
    expect(snap.sourceCount).toBe(0);
    expect(snap.global.offered).toBe(0);
    expect(snap.global.p95LatencyMs).toBeNull();
    expect(snap.nodes.api.status).toBe('idle');
  });

  it('same seed gives the same result, different seeds give different results', () => {
    const g = graph([users(120), { id: 'lb', kind: 'loadBalancer' }, { id: 'a', kind: 'server' }, { id: 'b', kind: 'server' }], [['users', 'lb'], ['lb', 'a'], ['lb', 'b']]);
    const one = run(new SimulationEngine(g, { seed: 42 }), 15);
    const two = run(new SimulationEngine(g, { seed: 42 }), 15);
    const other = run(new SimulationEngine(g, { seed: 43 }), 15);
    expect(two).toEqual(one);
    expect(other.global.p95LatencyMs).not.toEqual(one.global.p95LatencyMs);
  });

  it('param changes while running apply immediately and keep node state', () => {
    const nodes: NodeDef[] = [users(300), { id: 'api', kind: 'server', params: { maxQueued: 500 } }];
    const engine = new SimulationEngine(graph(nodes, [['users', 'api']]), { seed: 16 });
    expect(run(engine, 15).nodes.api.status).toBe('critical');
    nodes[1] = { id: 'api', kind: 'server', params: { maxQueued: 500, vcpu: 16 } };
    engine.updateGraph(graph(nodes, [['users', 'api']]));
    const snap = run(engine, 20);
    expect(snap.nodes.api.queue).toBeLessThan(5);
    expect(snap.nodes.api.status).toBe('healthy');
    expect(snap.time).toBeCloseTo(35, 5);
  });

  it('time series has one point per simulated second', () => {
    const engine = new SimulationEngine(graph([users(50), { id: 'api', kind: 'server' }], [['users', 'api']]), { seed: 17 });
    run(engine, 10);
    const points = engine.drainSeries();
    expect(points.map((p) => p.t)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(Object.keys(points[9].nodes)).toEqual(['api']);
    expect(points[9].nodes.api.u).toBeGreaterThan(0.1);
    expect(points[9].nodes.api.m).toBeGreaterThan(0);
    expect(engine.drainSeries()).toEqual([]);
  });
});

describe('Step 4: load profiles, fault injection, zones, events', () => {
  it('flash crowd profile multiplies load 5× between 20–50 s', () => {
    expect(loadMultiplier('flashCrowd', 10)).toBe(1);
    expect(loadMultiplier('flashCrowd', 30)).toBe(5);
    expect(loadMultiplier('flashCrowd', 60)).toBe(1);
    expect(loadMultiplier('morningRamp', 0)).toBeCloseTo(0.2);
    expect(loadMultiplier('morningRamp', 300)).toBeCloseTo(1.5);
    expect(loadMultiplier('rampThenSpike', 70)).toBe(4);

    const engine = new SimulationEngine(graph([users(50), { id: 'api', kind: 'server' }], [['users', 'api']]), {
      seed: 20,
      loadProfile: 'flashCrowd',
    });
    run(engine, 15);
    const before = average(engine, 4, (s) => s.global.offered);
    run(engine, 16);
    const during = average(engine, 4, (s) => s.global.offered);
    expect(before).toBeGreaterThan(40);
    expect(before).toBeLessThan(60);
    expect(during).toBeGreaterThan(200);
    expect(engine.snapshot().loadMultiplier).toBe(5);
  });

  it('flushing a cache by hand sends every read to the database until the cache warms up again', () => {
    const engine = new SimulationEngine(
      graph(
        [users(200), { id: 'api', kind: 'server' }, { id: 'cache', kind: 'cache', params: { hitRatio: 0.9 } }, { id: 'db', kind: 'relationalDb' }],
        [['users', 'api'], ['api', 'cache'], ['api', 'db']],
      ),
      { seed: 23 },
    );
    run(engine, 20);
    const warm = average(engine, 4, (s) => s.nodes.db.inRps);
    expect(engine.flushCache('api')).toBe(false);
    expect(engine.flushCache('missing')).toBe(false);
    expect(engine.flushCache('cache')).toBe(true);
    let cold = 0;
    for (let i = 0; i < 5 / TICK_SECONDS; i++) {
      engine.step();
      cold = Math.max(cold, engine.snapshot().nodes.db.inRps);
    }
    run(engine, 120);
    const recovered = average(engine, 4, (s) => s.nodes.db.inRps);
    expect(warm).toBeLessThan(35);
    expect(cold).toBeGreaterThan(150);
    expect(recovered).toBeLessThan(35);
    expect(engine.drainEvents().some((e) => e.kind === 'fault' && e.nodeId === 'cache')).toBe(true);
  });

  it('switching profiles mid-run starts the profile from that moment', () => {
    const engine = new SimulationEngine(graph([users(50), { id: 'api', kind: 'server' }], [['users', 'api']]), { seed: 21 });
    run(engine, 100);
    engine.setLoadProfile('flashCrowd');
    run(engine, 10);
    expect(engine.snapshot().loadMultiplier).toBe(1);
    run(engine, 15);
    expect(engine.snapshot().loadMultiplier).toBe(5);
    expect(engine.drainEvents().some((e) => e.kind === 'scenario')).toBe(true);
  });

  it('zone outage takes down nodes in the zone, load balancer shifts load to the other zone', () => {
    const engine = new SimulationEngine(
      graph(
        [users(150), { id: 'lb', kind: 'loadBalancer' }, { id: 'a', kind: 'server', zone: 'a' }, { id: 'b', kind: 'server', zone: 'b' }],
        [['users', 'lb'], ['lb', 'a'], ['lb', 'b']]
      ),
      { seed: 22 }
    );
    run(engine, 10);
    engine.setFailedZones(['a']);
    const snap = run(engine, 15);
    expect(snap.nodes.a.status).toBe('down');
    expect(snap.nodes.a.alert).toBe('Zone A outage');
    expect(snap.nodes.b.inRps).toBeGreaterThan(130);
    expect(snap.failedZones).toEqual(['a']);
    const events = engine.drainEvents();
    expect(events.some((e) => e.kind === 'zone' && e.severity === 'critical')).toBe(true);
    expect(events.some((e) => e.kind === 'fault' && e.nodeId === 'a')).toBe(true);

    engine.setFailedZones([]);
    const after = run(engine, 10);
    expect(after.nodes.a.status).not.toBe('down');
    expect(engine.drainEvents().some((e) => e.kind === 'recovered' && e.nodeId === 'a')).toBe(true);
  });

  it('injecting +200 ms latency raises latency, injecting 10% errors raises the error rate', () => {
    const nodes: NodeDef[] = [users(50), { id: 'api', kind: 'server' }];
    const engine = new SimulationEngine(graph(nodes, [['users', 'api']]), { seed: 23 });
    run(engine, 10);
    const baseline = engine.snapshot().global.p50LatencyMs!;

    nodes[1] = { id: 'api', kind: 'server', faults: { addedLatencyMs: 200, failRate: 0.1 } };
    engine.updateGraph(graph(nodes, [['users', 'api']]));
    run(engine, 10);
    const errorRate = average(engine, 10, (s) => s.global.errorRate);
    const snap = engine.snapshot();
    expect(snap.global.p50LatencyMs! - baseline).toBeGreaterThan(180);
    expect(errorRate).toBeGreaterThan(0.08);
    expect(errorRate).toBeLessThan(0.12);
  });

  it('records crash and restart events and counts crashes', () => {
    const engine = new SimulationEngine(
      graph(
        [users(400), { id: 'api', kind: 'server', params: { ramGb: 1, baseMemoryMb: 512, memoryMbPerRequest: 4, maxQueued: 5000, autoRestartSec: 5 } }],
        [['users', 'api']]
      ),
      { seed: 24 }
    );
    run(engine, 40);
    const events = engine.drainEvents();
    expect(engine.crashCount).toBeGreaterThan(0);
    expect(events.find((e) => e.kind === 'crash')?.message).toContain('ran out of memory');
    expect(events.some((e) => e.kind === 'restart')).toBe(true);
    expect(events.map((e) => e.id)).toEqual([...events.map((e) => e.id)].sort((a, b) => a - b));
  });

  it('reports overload once when rejections start, and recovery when they stop', () => {
    const nodes: NodeDef[] = [users(300), { id: 'gw', kind: 'apiGateway', params: { rateLimitPerSecond: 200 } }];
    const engine = new SimulationEngine(graph(nodes, [['users', 'gw']]), { seed: 25 });
    run(engine, 20);
    let events = engine.drainEvents().filter((e) => e.nodeId === 'gw');
    expect(events.filter((e) => e.kind === 'overload')).toHaveLength(1);

    nodes[1] = { id: 'gw', kind: 'apiGateway', params: { rateLimitPerSecond: 1000 } };
    engine.updateGraph(graph(nodes, [['users', 'gw']]));
    run(engine, 30);
    events = engine.drainEvents().filter((e) => e.nodeId === 'gw');
    expect(events.map((e) => e.kind)).toEqual(['recovered']);
  });

  it('server group: records scale-out and instance-ready events', () => {
    const engine = new SimulationEngine(
      graph([users(300), { id: 'asg', kind: 'serverGroup', params: { instances: 2, minInstances: 2, maxInstances: 6, instanceStartSec: 10 } }], [['users', 'asg']]),
      { seed: 26 }
    );
    run(engine, 30);
    const kinds = engine.drainEvents().map((e) => e.kind);
    expect(kinds).toContain('scaleOut');
    expect(kinds).toContain('instancesReady');
  });
});
