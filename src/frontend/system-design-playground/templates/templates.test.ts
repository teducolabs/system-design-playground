import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { buildTemplateDiagram } from './buildTemplate';
import { findComponent } from '../catalog';
import { fromNodeModel } from '../diagram/nodeFactory';
import { buildSimGraph } from '../simulation/graph';
import { SimulationEngine, TICK_SECONDS } from '../simulation/engine';
import type { SimEvent, SimSnapshot } from '../simulation/types';
import type { SystemEdge } from '../diagram.schema';

interface Run {
  /** Snapshot ở mỗi giây mô phỏng, index = giây */
  at: SimSnapshot[];
  events: SimEvent[];
}

function runTemplate(id: string): Run {
  const template = TEMPLATES.find((t) => t.id === id)!;
  const diagram = buildTemplateDiagram(template);
  const graph = buildSimGraph(diagram.nodes.map(fromNodeModel), diagram.edges as unknown as SystemEdge[]);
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
  it('có 9 template, id không trùng, mọi node dùng thành phần có trong catalog', () => {
    expect(TEMPLATES).toHaveLength(9);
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

  it('tham số ghi đè giữ nguyên sau khi dựng sơ đồ', () => {
    const template = TEMPLATES.find((t) => t.id === 'cached-web-app')!;
    const diagram = buildTemplateDiagram(template);
    const db = diagram.nodes.find((n) => n.id === 'db')!;
    expect(db.metadata.kind).toBe('relationalDb');
    expect(db.metadata.params?.vcpu).toBe(1);
    expect(db.metadata.label).toBe('RDS PostgreSQL');
  });

  it('side project: CPU bão hoà rồi crash vì hết bộ nhớ, sau đó tự khởi động lại', () => {
    const run = runTemplate('side-project');
    expect(run.at[50].nodes.app.status).toBe('healthy');
    expect(run.at[100].nodes.app.alert).toBe('CPU saturated — queueing');
    expect(eventsOf(run, 'crash', 'app').length).toBeGreaterThan(0);
    expect(eventsOf(run, 'restart', 'app').length).toBeGreaterThan(0);
  });

  it('small startup: database là nút thắt, app server không quá tải', () => {
    const run = runTemplate('small-startup');
    expect(run.at[40].global.errorRate).toBeLessThan(0.001);
    expect(eventsOf(run, 'overload', 'db')).toHaveLength(1);
    expect(run.at[150].nodes.db.status).toBe('critical');
    expect(run.at[150].nodes.app1.status).not.toBe('critical');
  });

  it('cached web app: cache bị xoá thì database quá tải, cache ấm lại thì hồi phục', () => {
    const run = runTemplate('cached-web-app');
    expect(run.at[55].nodes.db.utilization).toBeLessThan(0.4);
    const overload = eventsOf(run, 'overload', 'db');
    expect(overload).toHaveLength(1);
    expect(overload[0].t).toBeGreaterThanOrEqual(60);
    expect(run.at[65].nodes.db.status).toBe('critical');
    expect(run.at[140].nodes.db.status).toBe('healthy');
    expect(run.at[140].global.errorRate).toBeLessThan(0.01);
  });

  it('read-heavy: zone A sập dồn tải sang zone B, scale out rồi hồi phục', () => {
    const run = runTemplate('read-heavy-multi-az');
    expect(run.at[30].global.errorRate).toBeLessThan(0.001);
    expect(run.at[50].nodes['asg-a'].status).toBe('down');
    expect(run.at[50].nodes['asg-b'].status).toBe('critical');
    expect(eventsOf(run, 'instancesReady', 'asg-b').length).toBeGreaterThan(0);
    expect(run.at[170].nodes['asg-a'].status).not.toBe('down');
    expect(run.at[170].global.p95LatencyMs!).toBeLessThan(300);
  });

  it('async pipeline: API không chậm khi tải gấp 5, backlog tăng rồi xả hết', () => {
    const run = runTemplate('async-pipeline');
    expect(run.at[45].global.p95LatencyMs!).toBeLessThan(run.at[15].global.p95LatencyMs! * 1.5);
    expect(Math.max(...run.at.map((s) => s.global.errorRate))).toBeLessThan(0.01);
    expect(run.at[50].nodes.queue.backlog!).toBeGreaterThan(5000);
    expect(run.at[115].nodes.queue.backlog!).toBeLessThan(50);
  });

  it('event-driven: indexer chết thì lag tăng, inventory và orders không ảnh hưởng', () => {
    const run = runTemplate('event-driven-microservices');
    expect(run.at[40].nodes.kafka.backlog!).toBeLessThan(100);
    expect(run.at[79].nodes.kafka.backlog!).toBeGreaterThan(5000);
    expect(run.at[79].nodes.inventory.status).not.toBe('critical');
    expect(run.at[79].global.errorRate).toBeLessThan(0.001);
    expect(run.at[148].nodes.kafka.backlog!).toBeLessThan(100);
  });

  it('serverless edge: function scale theo, database thì không', () => {
    const run = runTemplate('serverless-edge');
    expect(run.at[40].nodes.db.status).toBe('critical');
    expect(run.at[40].nodes.fn.status).not.toBe('critical');
    expect(run.at[80].nodes.db.status).toBe('healthy');
  });

  it('rate-limited API: gateway trả 429 khi spike, backend vẫn khoẻ', () => {
    const run = runTemplate('rate-limited-api');
    expect(eventsOf(run, 'overload', 'gw').length).toBeGreaterThan(0);
    expect(run.at[68].global.errorRate).toBeGreaterThan(0.1);
    for (const id of ['run', 'sql']) {
      expect(run.at[68].nodes[id].status, id).not.toBe('critical');
    }
  });

  it('slow dependency: Stripe chậm làm checkout lần lượt crash, hồi phục sau khi Stripe bình thường', () => {
    const run = runTemplate('slow-dependency');
    const crashes = eventsOf(run, 'crash');
    expect(crashes[0].nodeId).toBe('checkout1');
    expect(crashes.some((e) => e.nodeId === 'checkout2')).toBe(true);
    expect(crashes[0].t).toBeGreaterThanOrEqual(30);
    expect(run.at[140].global.throughput).toBeGreaterThan(45);
    expect(run.at[140].global.errorRate).toBeLessThan(0.01);
  });
});
