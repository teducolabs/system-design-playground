import { describe, expect, it } from 'vitest';
import { COMPONENTS, COMPONENT_KIND_IDS, GROUPS, KINDS, getBasicComponent, getIconName, getKind, resolveParams, validateCatalog } from './index';
import { ICONS } from './iconRegistry';
import { SimulationEngine, TICK_SECONDS } from '../simulation/engine';
import type { SimGraph } from '../simulation/types';

describe('catalog', () => {
  it('nhất quán: id không trùng, kind/group/section hợp lệ, tham số ghi đè có trong schema', () => {
    expect(validateCatalog()).toEqual([]);
  });

  it('có ít nhất 200 thành phần và mỗi nhóm đều có mục', () => {
    expect(COMPONENTS.length).toBeGreaterThanOrEqual(200);
    for (const group of GROUPS) {
      expect(COMPONENTS.some((c) => c.group === group.id), group.id).toBe(true);
    }
  });

  it('mỗi kind có một mục basics và một icon tồn tại', () => {
    expect(KINDS.map((k) => k.id).sort()).toEqual([...COMPONENT_KIND_IDS].sort());
    for (const kind of COMPONENT_KIND_IDS) {
      expect(getBasicComponent(kind).kind).toBe(kind);
    }
    for (const component of COMPONENTS) {
      expect(ICONS[getIconName(component, component.kind)], component.id).toBeDefined();
    }
  });

  it('giá trị ghi đè nằm trong miền hợp lệ (không bị resolveParams ép lại)', () => {
    for (const component of COMPONENTS) {
      const resolved = resolveParams(component.kind, component);
      for (const [key, value] of Object.entries(component.params ?? {})) {
        expect(resolved[key], `${component.id}.${key}`).toBe(value);
      }
    }
  });

  it('mọi thành phần chạy được trong engine: không NaN, có lưu lượng đi qua (warehouse chậm vẫn chỉ cần > 0)', () => {
    for (const component of COMPONENTS) {
      if (component.kind === 'trafficSource') continue;
      const kind = getKind(component.kind);
      const graph: SimGraph = {
        nodes: [
          { id: 'users', kind: 'trafficSource', label: 'Users', params: resolveParams('trafficSource', getBasicComponent('trafficSource'), { requestsPerSecond: 20 }) },
          { id: 'target', kind: component.kind, label: component.label, params: resolveParams(component.kind, component) },
        ],
        edges: [{ id: 'e', source: 'users', target: 'target', weight: 1, latencyMs: 0 }],
      };
      // Router, cache và queue cần một node phía sau để có chỗ chuyển request
      if (kind.role === 'router' || kind.role === 'messaging' || component.kind === 'cache') {
        graph.nodes.push({ id: 'backend', kind: 'server', label: 'Backend', params: resolveParams('server', getBasicComponent('server')) });
        graph.edges.push({ id: 'e2', source: 'target', target: 'backend', weight: 1, latencyMs: 0 });
      }
      const engine = new SimulationEngine(graph, { seed: 1 });
      for (let i = 0; i < 10 / TICK_SECONDS; i++) engine.step();
      const snap = engine.snapshot();
      const target = snap.nodes.target;
      const values = [snap.global.throughput, snap.global.errorRate, snap.global.inFlight, target.inRps, target.utilization, target.latencyMs];
      for (const value of values) expect(Number.isFinite(value), component.id).toBe(true);
      expect(target.inRps, component.id).toBeGreaterThan(0.5);
      expect(snap.global.throughput, component.id).toBeGreaterThan(0.5);
    }
  });
});
