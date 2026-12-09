import { loadMultiplier, type LoadProfileId } from '../simulation/loadProfiles';
import type { Diagram, DiagramNode } from '../diagram/model';
import { kindLabel } from '../diagram/model';
import { BRAND } from '../config/brand';

// ============================================
// Generate a k6 script from the diagram: each traffic source becomes an "arrival rate" scenario
// (rate = Rate, max VUs = Users, timeout = Client timeout), hitting the first node it connects to.
// The simulation's load profile is converted into ramping-arrival-rate stages.
// The real URL comes from the BASE_URL environment variable when running k6; each entry has its own variable so it can point elsewhere.
// ============================================

export interface K6ExportOptions {
  /** Run duration with the Baseline load profile (seconds) */
  durationSeconds?: number;
  loadProfile?: LoadProfileId;
  /** p95 threshold, e.g. taken from the simulation; leave empty to skip */
  p95ThresholdMs?: number;
  /** Error-rate threshold (0..1) */
  maxErrorRate?: number;
}

export interface K6Target {
  scenario: string;
  sourceLabel: string;
  targetLabel: string;
  targetKind: string;
  envVar: string;
  rate: number;
  maxVUs: number;
  timeoutMs: number;
}

/** Default duration of each load profile, long enough to show its full shape */
const PROFILE_SECONDS: Record<LoadProfileId, number> = {
  baseline: 60,
  morningRamp: 150,
  flashCrowd: 80,
  rampThenSpike: 100,
};

const identifier = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[^\w]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'entry';

/** Pairs of (traffic source → first node it calls) */
export function findTargets(diagram: Diagram): K6Target[] {
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
  const used = new Set<string>();
  const targets: K6Target[] = [];
  for (const source of diagram.nodes.filter((n) => n.kind === 'trafficSource')) {
    for (const edge of diagram.edges.filter((e) => e.source === source.id)) {
      const target = byId.get(edge.target);
      if (!target || target.kind === 'trafficSource') continue;
      let scenario = identifier(`${source.label}_to_${target.label}`);
      while (used.has(scenario)) scenario += '_';
      used.add(scenario);
      targets.push(describeTarget(scenario, source, target, diagram.edges.filter((e) => e.source === source.id).length));
    }
  }
  return targets;
}

function describeTarget(scenario: string, source: DiagramNode, target: DiagramNode, fanOut: number): K6Target {
  // A source splits load evenly across the nodes it connects to (same as the simulation with equal weights)
  const share = 1 / Math.max(fanOut, 1);
  return {
    scenario,
    sourceLabel: source.label,
    targetLabel: target.label,
    targetKind: kindLabel(target.kind),
    envVar: `URL_${identifier(target.label).toUpperCase()}`,
    rate: Math.max(1, Math.round((source.params.requestsPerSecond ?? 1) * share)),
    maxVUs: Math.max(1, Math.round((source.params.users ?? 1) * share)),
    timeoutMs: Math.round(source.params.timeoutMs ?? 30000),
  };
}

/** ramping-arrival-rate stages every 10 s following the load profile's multiplier */
function stages(rate: number, profile: LoadProfileId, seconds: number): { duration: string; target: number }[] {
  const step = 10;
  const result: { duration: string; target: number }[] = [];
  for (let t = step; t <= seconds; t += step) {
    result.push({ duration: `${step}s`, target: Math.max(1, Math.round(rate * loadMultiplier(profile, t))) });
  }
  return result;
}

export function exportToK6(diagram: Diagram, options: K6ExportOptions = {}): string {
  const targets = findTargets(diagram);
  if (targets.length === 0) {
    throw new Error('No traffic source connected to a component. Add “Users” (or another client) and connect it.');
  }
  const profile = options.loadProfile ?? 'baseline';
  const seconds = options.durationSeconds ?? PROFILE_SECONDS[profile];

  const scenarios: Record<string, unknown> = {};
  for (const target of targets) {
    const common = {
      exec: 'hit',
      timeUnit: '1s',
      preAllocatedVUs: Math.min(target.maxVUs, Math.max(1, Math.ceil(target.rate / 10))),
      // Max VUs = the source's user count: like the simulation, load is closed-loop so it never exceeds the user count
      maxVUs: target.maxVUs,
      env: { TARGET_URL_VAR: target.envVar, TIMEOUT: `${target.timeoutMs}ms` },
      tags: { entry: target.scenario },
    };
    scenarios[target.scenario] =
      profile === 'baseline'
        ? { executor: 'constant-arrival-rate', rate: target.rate, duration: `${seconds}s`, ...common }
        : { executor: 'ramping-arrival-rate', startRate: Math.max(1, Math.round(target.rate * loadMultiplier(profile, 0))), stages: stages(target.rate, profile, seconds), ...common };
  }

  const thresholds: Record<string, string[]> = {
    http_req_failed: [`rate<${options.maxErrorRate ?? 0.01}`],
  };
  if (options.p95ThresholdMs && options.p95ThresholdMs > 0) {
    thresholds.http_req_duration = [`p(95)<${Math.ceil(options.p95ThresholdMs)}`];
  }

  // Labels come from the diagram (possibly an imported file): keep them on one line so they cannot leave the comment
  const oneLine = (text: string) => text.replace(/[\r\n\u2028\u2029]+/g, ' ');
  const header = [
    `// k6 load test generated by ${BRAND.fullName} (${BRAND.siteUrl})`,
    `// Load profile: ${profile}, ${seconds}s`,
    '//',
    '// Entry points (set a URL per entry, or BASE_URL for all):',
    ...targets.map((t) => `//   ${t.envVar.padEnd(28)} ${oneLine(t.sourceLabel)} → ${oneLine(t.targetLabel)} (${oneLine(t.targetKind)}), ${t.rate} req/s, up to ${t.maxVUs} VUs`),
    '//',
    `// Run: k6 run -e BASE_URL=https://staging.example.com load-test.js`,
  ].join('\n');

  return `${header}
import http from 'k6/http';
import { check } from 'k6';

export const options = ${JSON.stringify({ scenarios, thresholds }, null, 2)};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export function hit() {
  const url = __ENV[__ENV.TARGET_URL_VAR] || BASE_URL;
  const res = http.get(url, { timeout: __ENV.TIMEOUT });
  check(res, { 'status is 2xx/3xx': (r) => r.status >= 200 && r.status < 400 });
}
`;
}

export function downloadK6Script(script: string, filename = 'load-test.js'): void {
  const blob = new Blob([script], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
