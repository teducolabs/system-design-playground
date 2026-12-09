import { describe, expect, it } from 'vitest';
import { diffDiagrams, isEmptyDiff, runHeadless } from './compare';
import { starterDiagram, type Diagram } from './model';

function clone(diagram: Diagram): Diagram {
  return JSON.parse(JSON.stringify(diagram)) as Diagram;
}

describe('diffDiagrams', () => {
  it('reports no changes for identical diagrams', () => {
    const diagram = starterDiagram();
    expect(isEmptyDiff(diffDiagrams(diagram, clone(diagram)))).toBe(true);
  });

  it('detects added, removed and re-parameterised nodes and edges', () => {
    const before = starterDiagram();
    const after = clone(before);
    const server = after.nodes.find((n) => n.kind === 'server')!;
    server.params = { ...server.params, vcpu: (server.params.vcpu ?? 1) * 4 };
    server.label = 'Big server';
    const db = after.nodes.find((n) => n.id === 'database')!;
    after.nodes = after.nodes.filter((n) => n.id !== db.id);
    after.edges = after.edges.filter((e) => e.target !== db.id && e.source !== db.id);

    const diff = diffDiagrams(before, after);
    expect(diff.removed.map((n) => n.id)).toEqual([db.id]);
    expect(diff.removedEdges).toHaveLength(1);
    expect(diff.added).toHaveLength(0);
    const change = diff.changed.find((c) => c.id === server.id)!;
    expect(change.params.map((p) => p.key)).toContain('vcpu');
    expect(change.notes.some((n) => n.includes('Renamed'))).toBe(true);
  });
});

describe('runHeadless', () => {
  it('produces stable throughput for the starter diagram', () => {
    const result = runHeadless(starterDiagram(), 30);
    expect(result.sourceCount).toBe(1);
    expect(result.throughput).toBeGreaterThan(0);
    expect(result.errorRate).toBeLessThan(0.05);
  });

  it('is deterministic for the same seed', () => {
    const a = runHeadless(starterDiagram(), 20, 'baseline', 7);
    const b = runHeadless(starterDiagram(), 20, 'baseline', 7);
    expect(a).toEqual(b);
  });
});
