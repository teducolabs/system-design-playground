import { describe, expect, it } from 'vitest';
import { COMPONENTS, COMPONENT_KIND_IDS, GROUPS, KINDS, getBasicComponent, getIconName, getKind, resolveParams, validateCatalog } from './index';
import { ICONS } from './iconRegistry';
import { SimulationEngine, TICK_SECONDS } from '../simulation/engine';
import type { SimGraph } from '../simulation/types';

describe('catalog', () => {
  it('consistent: unique ids, valid kind/group/section, overridden params exist in the schema', () => {
    expect(validateCatalog()).toEqual([]);
  });

  it('has at least 200 components and every group has entries', () => {
    expect(COMPONENTS.length).toBeGreaterThanOrEqual(200);
    for (const group of GROUPS) {
      expect(COMPONENTS.some((c) => c.group === group.id), group.id).toBe(true);
    }
  });

  it('every kind has a basics entry and an existing icon', () => {
    expect(KINDS.map((k) => k.id).sort()).toEqual([...COMPONENT_KIND_IDS].sort());
    for (const kind of COMPONENT_KIND_IDS) {
      expect(getBasicComponent(kind).kind).toBe(kind);
    }
    for (const component of COMPONENTS) {
      expect(ICONS[getIconName(component, component.kind)], component.id).toBeDefined();
    }
  });

  it('override values are within the valid range (not clamped by resolveParams)', () => {
    for (const component of COMPONENTS) {
      const resolved = resolveParams(component.kind, component);
      for (const [key, value] of Object.entries(component.params ?? {})) {
        expect(resolved[key], `${component.id}.${key}`).toBe(value);
      }
    }
  });

  it('every component runs in the engine: no NaN, traffic flows through (slow warehouses only need > 0)', () => {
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
      // Routers, caches and queues need a downstream node to forward requests to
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
  }, 20_000); // runs all 224 components through the engine: slow when other test files run in parallel
});
