import { loadMultiplier, type LoadProfileId } from '../simulation/loadProfiles';
import type { Diagram, DiagramNode } from '../diagram/model';
import { kindLabel } from '../diagram/model';

// ============================================
// Sinh script k6 từ sơ đồ: mỗi traffic source thành một scenario "arrival rate"
// (tốc độ = Rate, số VU tối đa = Users, timeout = Client timeout), bắn vào node đầu tiên nó nối tới.
// Kịch bản tải của mô phỏng được chuyển thành các stage của ramping-arrival-rate.
// URL thật lấy từ biến môi trường BASE_URL khi chạy k6; mỗi entry có biến riêng để trỏ khác nhau.
// ============================================

export interface K6ExportOptions {
  /** Thời lượng chạy với kịch bản Baseline (giây) */
  durationSeconds?: number;
  loadProfile?: LoadProfileId;
  /** Ngưỡng p95 cho threshold, ví dụ lấy từ mô phỏng; bỏ trống thì không đặt */
  p95ThresholdMs?: number;
  /** Ngưỡng tỉ lệ lỗi cho threshold (0..1) */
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

/** Thời lượng mặc định của từng kịch bản tải, đủ để thấy hết hình dạng */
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

/** Các cặp (traffic source → node đầu tiên nó gọi) */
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
  // Source chia đều tải cho các node nó nối tới (giống mô phỏng khi weight bằng nhau)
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

/** Stage ramping-arrival-rate mỗi 10 s theo hệ số của kịch bản tải */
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
      // Số VU tối đa = số user của source: giống mô phỏng, tải là vòng kín nên không vượt quá số user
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

  const header = [
    '// k6 load test generated by SystemPlay',
    `// Load profile: ${profile}, ${seconds}s`,
    '//',
    '// Entry points (set a URL per entry, or BASE_URL for all):',
    ...targets.map((t) => `//   ${t.envVar.padEnd(28)} ${t.sourceLabel} → ${t.targetLabel} (${t.targetKind}), ${t.rate} req/s, up to ${t.maxVUs} VUs`),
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
