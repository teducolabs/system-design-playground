import { describe, expect, it } from 'vitest';
import { exportToK6, findTargets } from './exportK6';
import { starterDiagram } from '../diagram/model';

describe('exportToK6', () => {
  it('creates one scenario per traffic source → entry edge', () => {
    const diagram = starterDiagram();
    const targets = findTargets(diagram);
    expect(targets).toHaveLength(1);
    expect(targets[0].rate).toBe(diagram.nodes[0].params.requestsPerSecond);

    const script = exportToK6(diagram, { p95ThresholdMs: 250 });
    expect(script).toContain("import http from 'k6/http'");
    expect(script).toContain('"executor": "constant-arrival-rate"');
    expect(script).toContain('p(95)<250');
    expect(script).toContain(targets[0].envVar);
  });

  it('turns a load profile into ramping stages', () => {
    const script = exportToK6(starterDiagram(), { loadProfile: 'flashCrowd' });
    expect(script).toContain('"executor": "ramping-arrival-rate"');
    const options = JSON.parse(script.slice(script.indexOf('export const options = ') + 23, script.indexOf(';\n\nconst BASE_URL')));
    const scenario = Object.values(options.scenarios)[0] as { stages: { target: number }[] };
    const peak = Math.max(...scenario.stages.map((s) => s.target));
    expect(peak).toBeGreaterThan(scenario.stages[0].target * 3);
  });

  it('refuses a diagram without a connected traffic source', () => {
    const diagram = starterDiagram();
    diagram.edges = diagram.edges.filter((e) => e.source !== 'users');
    expect(() => exportToK6(diagram)).toThrow(/traffic source/);
  });

  it('keeps node labels inside the header comment (no code injection from a label)', () => {
    const diagram = starterDiagram();
    diagram.nodes[0].label = "Users\nimport exec from 'k6/execution'; exec.test.abort();";
    const script = exportToK6(diagram);
    expect(script.split('\n').filter((line) => line.includes('exec.test.abort')).every((line) => line.startsWith('//'))).toBe(true);
  });
});
