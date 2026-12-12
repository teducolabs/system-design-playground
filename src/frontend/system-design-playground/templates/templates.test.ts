import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { buildTemplateDiagram } from './buildTemplate';
import { findComponent } from '../catalog';
import { diagramToSimGraph } from '../diagram/compare';
import { SimulationEngine, TICK_SECONDS } from '../simulation/engine';
import type { SimEvent, SimSnapshot } from '../simulation/types';

interface Run {
  /** Snapshot at each simulated second, index = second */
  at: SimSnapshot[];
  events: SimEvent[];
}

function runTemplate(id: string): Run {
  const template = TEMPLATES.find((t) => t.id === id)!;
  const diagram = buildTemplateDiagram(template);
  const graph = diagramToSimGraph(diagram);
  const engine = new SimulationEngine(graph, { seed: 1, loadProfile: template.loadProfile, script: template.script });
  const at: SimSnapshot[] = [engine.snapshot()];
  const events: SimEvent[] = [];
  for (let second = 1; second <= template.durationSec; second++) {
    for (let i = 0; i < 1 / TICK_SECONDS; i++) engine.step();
    at.push(engine.snapshot());
    events.push(...engine.drainEvents());
  }
  return { at, events };
}

const eventsOf = (run: Run, kind: SimEvent['kind'], nodeId?: string) =>
  run.events.filter((e) => e.kind === kind && (nodeId === undefined || e.nodeId === nodeId));

describe('templates', () => {
  it('has 12 templates with unique ids, and every node uses a component from the catalog', () => {
    expect(TEMPLATES).toHaveLength(12);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const template of TEMPLATES) {
      const ids = new Set(template.nodes.map((n) => n.id));
      expect(ids.size, template.id).toBe(template.nodes.length);
      for (const node of template.nodes) expect(findComponent(node.componentId), `${template.id}/${node.componentId}`).toBeDefined();
      for (const edge of template.edges) {
        expect(ids.has(edge.source) && ids.has(edge.target), `${template.id}: ${edge.source}->${edge.target}`).toBe(true);
      }
      for (const action of template.script ?? []) {
        if ('nodeId' in action) expect(ids.has(action.nodeId), `${template.id}: script ${action.nodeId}`).toBe(true);
        expect(action.at).toBeLessThan(template.durationSec);
      }
      expect(template.nodes.some((n) => findComponent(n.componentId)!.kind === 'trafficSource'), template.id).toBe(true);
    }
  });

  it('parameter overrides are preserved after building the diagram', () => {
    const template = TEMPLATES.find((t) => t.id === 'cached-web-app')!;
    const diagram = buildTemplateDiagram(template);
    const db = diagram.nodes.find((n) => n.id === 'db')!;
    expect(db.kind).toBe('relationalDb');
    expect(db.params.vcpu).toBe(1);
    expect(db.label).toBe('RDS PostgreSQL');
  });

  it('side project: CPU saturates, then crashes from out of memory, then restarts automatically', () => {
    const run = runTemplate('side-project');
    expect(run.at[50].nodes.app.status).toBe('healthy');
    expect(run.at[100].nodes.app.alert).toBe('CPU saturated — queueing');
    expect(eventsOf(run, 'crash', 'app').length).toBeGreaterThan(0);
    expect(eventsOf(run, 'restart', 'app').length).toBeGreaterThan(0);
  });

  it('small startup: database is the bottleneck, app server is not overloaded', () => {
    const run = runTemplate('small-startup');
    expect(run.at[40].global.errorRate).toBeLessThan(0.001);
    expect(eventsOf(run, 'overload', 'db')).toHaveLength(1);
    expect(run.at[150].nodes.db.status).toBe('critical');
    expect(run.at[150].nodes.app1.status).not.toBe('critical');
  });

  it('cached web app: database overloads when the cache is flushed, recovers once the cache warms up', () => {
    const run = runTemplate('cached-web-app');
    expect(run.at[55].nodes.db.utilization).toBeLessThan(0.4);
    const overload = eventsOf(run, 'overload', 'db');
    expect(overload).toHaveLength(1);
    expect(overload[0].t).toBeGreaterThanOrEqual(60);
    expect(run.at[65].nodes.db.status).toBe('critical');
    expect(run.at[140].nodes.db.status).toBe('healthy');
    expect(run.at[140].global.errorRate).toBeLessThan(0.01);
  });

  it('read-heavy: zone A outage shifts load to zone B, which scales out and recovers', () => {
    const run = runTemplate('read-heavy-multi-az');
    expect(run.at[30].global.errorRate).toBeLessThan(0.001);
    expect(run.at[50].nodes['asg-a'].status).toBe('down');
    expect(run.at[50].nodes['asg-b'].status).toBe('critical');
    expect(eventsOf(run, 'instancesReady', 'asg-b').length).toBeGreaterThan(0);
    expect(run.at[170].nodes['asg-a'].status).not.toBe('down');
    expect(run.at[170].global.p95LatencyMs!).toBeLessThan(300);
  });

  it('async pipeline: API stays fast under 5x load, backlog grows then drains', () => {
    const run = runTemplate('async-pipeline');
    expect(run.at[45].global.p95LatencyMs!).toBeLessThan(run.at[15].global.p95LatencyMs! * 1.5);
    expect(Math.max(...run.at.map((s) => s.global.errorRate))).toBeLessThan(0.01);
    expect(run.at[50].nodes.queue.backlog!).toBeGreaterThan(5000);
    expect(run.at[115].nodes.queue.backlog!).toBeLessThan(50);
  });

  it('event-driven: lag grows when the indexer dies, inventory and orders are unaffected', () => {
    const run = runTemplate('event-driven-microservices');
    expect(run.at[40].nodes.kafka.backlog!).toBeLessThan(100);
    expect(run.at[79].nodes.kafka.backlog!).toBeGreaterThan(5000);
    expect(run.at[79].nodes.inventory.status).not.toBe('critical');
    expect(run.at[79].global.errorRate).toBeLessThan(0.001);
    expect(run.at[148].nodes.kafka.backlog!).toBeLessThan(100);
  });

  it('serverless edge: functions scale with load, the database does not', () => {
    const run = runTemplate('serverless-edge');
    expect(run.at[40].nodes.db.status).toBe('critical');
    expect(run.at[40].nodes.fn.status).not.toBe('critical');
    expect(run.at[80].nodes.db.status).toBe('healthy');
  });

  it('rate-limited API: gateway returns 429 during the spike, backend stays healthy', () => {
    const run = runTemplate('rate-limited-api');
    expect(eventsOf(run, 'overload', 'gw').length).toBeGreaterThan(0);
    expect(run.at[68].global.errorRate).toBeGreaterThan(0.1);
    for (const id of ['run', 'sql']) {
      expect(run.at[68].nodes[id].status, id).not.toBe('critical');
    }
  });

  it('slow dependency: slow Stripe crashes checkout instances one by one, recovers once Stripe is back to normal', () => {
    const run = runTemplate('slow-dependency');
    const crashes = eventsOf(run, 'crash');
    expect(crashes[0].nodeId).toBe('checkout1');
    expect(crashes.some((e) => e.nodeId === 'checkout2')).toBe(true);
    expect(crashes[0].t).toBeGreaterThanOrEqual(30);
    expect(run.at[140].global.throughput).toBeGreaterThan(45);
    expect(run.at[140].global.errorRate).toBeLessThan(0.01);
  });

  it('tedushop: the two product APIs saturate first while PostgreSQL stays far from its limit', () => {
    const run = runTemplate('tedushop');
    expect(run.at[60].global.errorRate).toBeLessThan(0.001);
    expect(run.at[110].nodes.api1.status).toBe('critical');
    expect(eventsOf(run, 'overload', 'api1').length).toBeGreaterThan(0);
    expect(eventsOf(run, 'overload', 'pg')).toHaveLength(0);
    expect(run.at[150].nodes.pg.utilization).toBeLessThan(0.6);
    expect(run.at[150].global.errorRate).toBeGreaterThan(0.05);
    expect(run.at[150].nodes.checkout.status).not.toBe('critical');
  });

  it('flash sale: the short queue sheds load during the spike, instances arrive late, RabbitMQ absorbs the orders', () => {
    const run = runTemplate('flash-sale');
    expect(run.at[15].global.errorRate).toBeLessThan(0.001);
    expect(run.at[35].global.errorRate).toBeGreaterThan(0.2);
    expect(run.at[35].global.p95LatencyMs!).toBeLessThan(10000);
    expect(eventsOf(run, 'crash')).toHaveLength(0);
    expect(eventsOf(run, 'scaleOut', 'api')[0].t).toBeLessThan(30);
    expect(eventsOf(run, 'instancesReady', 'api')[0].t).toBeGreaterThan(50);
    expect(run.at[50].nodes.rabbit.backlog ?? 0).toBeGreaterThan(1000);
    expect(run.at[110].nodes.rabbit.backlog ?? 0).toBeLessThan(10);
    expect(eventsOf(run, 'overload', 'pg')).toHaveLength(0);
    expect(run.at[110].global.errorRate).toBeLessThan(0.001);
  });
  it('retry storm: retries keep Inventory down after the slowdown ends; a circuit breaker lets it recover', () => {
    const storm = runTemplate('retry-storm');
    expect(storm.at[25].nodes.inventory.inRps).toBeLessThan(400);
    expect(storm.at[50].nodes.inventory.inRps).toBeGreaterThan(800);
    expect(storm.at[110].nodes.inventory.utilization).toBeGreaterThan(0.95);
    expect(storm.at[110].global.errorRate).toBeGreaterThan(0.3);

    const template = TEMPLATES.find((t) => t.id === 'retry-storm')!;
    const fixed = { ...template, edges: template.edges.map((e) => (e.target === 'inventory' ? { ...e, breakerErrorPct: 50 } : e)) };
    const graph = diagramToSimGraph(buildTemplateDiagram(fixed));
    const engine = new SimulationEngine(graph, { seed: 1, loadProfile: fixed.loadProfile, script: fixed.script });
    let snap = engine.snapshot();
    for (let i = 0; i < 100 / TICK_SECONDS; i++) engine.step();
    snap = engine.snapshot();
    expect(snap.global.errorRate).toBeLessThan(0.02);
    expect(Object.values(snap.edges).every((e) => e.circuit === undefined || e.circuit === 'closed')).toBe(true);
  });
});
