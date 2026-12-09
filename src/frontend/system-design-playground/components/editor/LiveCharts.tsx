import React, { useMemo, useRef, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Maximize2, Minimize2, Table2 } from 'lucide-react';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { formatMs, formatRate } from '../../simulation/format';
import type { SeriesPoint } from '../../simulation/types';

// ---------- Bảng màu (đã kiểm tra trên nền sáng #ffffff: dải sáng, độ bão hoà, tách màu cho người mù màu, độ tương phản với nền chỉ ở mức cảnh báo nên luôn kèm chú thích và bảng số) ----------

/** Màu phân loại theo thứ tự cố định (bước màu cho nền sáng); màu gắn với node, không theo thứ hạng */
const SERIES_COLORS = ['#257de0', '#f47230', '#00b894'];
/** Màu trạng thái "critical" - chỉ dùng cho request lỗi */
const CRITICAL = '#dc3c3d';
const INK_PRIMARY = '#191919';
const INK_SECONDARY = '#666666';
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';

/** Hiển thị 2 phút mô phỏng gần nhất */
const WINDOW_SECONDS = 120;
/**
 * Tối đa 3 node mỗi biểu đồ tài nguyên. Các đường có thể đứng cạnh bất kỳ đường nào nên bảng màu
 * phải phân biệt được mọi cặp; chỉ 3 màu đầu đạt yêu cầu đó (kể cả với người mù màu).
 */
const MAX_NODE_LINES = 3;
const UTIL_THRESHOLD = 0.8;

interface SeriesDef {
  key: string;
  name: string;
  color: string;
  dashed?: boolean;
}

interface ChartDef {
  id: string;
  title: string;
  series: SeriesDef[];
  format: (value: number) => string;
  /** Nhãn trục y gọn hơn format */
  axisFormat?: (value: number) => string;
  /** Miền trục y cố định (ví dụ 0..100%) */
  domain?: [number, number];
  threshold?: { value: number; label: string };
  empty?: string;
}

type Row = Record<string, number | null>;

// ---------- Tooltip ----------

interface TooltipEntry {
  dataKey?: string | number;
  value?: number | string | null;
  name?: string;
  color?: string;
}

const ChartTooltip: React.FC<{
  active?: boolean;
  label?: number | string;
  payload?: TooltipEntry[];
  format: (value: number) => string;
}> = ({ active, label, payload, format }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-border bg-white px-2.5 py-1.5 shadow-lg text-[11px]">
      <div className="mb-1" style={{ color: INK_SECONDARY }}>
        t = {label}s
      </div>
      {payload.map((entry) => (
        <div key={String(entry.dataKey)} className="flex items-center gap-2">
          <span className="inline-block w-2.5 h-0.5 rounded" style={{ backgroundColor: entry.color }} />
          <span className="font-mono font-semibold" style={{ color: INK_PRIMARY }}>
            {typeof entry.value === 'number' ? format(entry.value) : '—'}
          </span>
          <span style={{ color: INK_SECONDARY }}>{entry.name}</span>
        </div>
      ))}
    </div>
  );
};

// ---------- Một biểu đồ ----------

const Legend: React.FC<{ series: SeriesDef[] }> = ({ series }) => (
  <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
    {series.map((s) => (
      <span key={s.key} className="flex items-center gap-1 text-[10px] min-w-0" style={{ color: INK_SECONDARY }}>
        <span
          className="inline-block w-3 h-0.5 rounded shrink-0"
          style={{ backgroundColor: s.color, opacity: s.dashed ? 0.7 : 1 }}
        />
        <span className="truncate max-w-[110px]">{s.name}</span>
      </span>
    ))}
  </div>
);

const DataTable: React.FC<{ chart: ChartDef; rows: Row[] }> = ({ chart, rows }) => {
  const recent = rows.slice(-15).reverse();
  return (
    <div className="max-h-[220px] overflow-auto">
      <table className="w-full text-[11px] font-mono">
        <thead className="sticky top-0 bg-surface">
          <tr style={{ color: INK_SECONDARY }}>
            <th className="text-left font-medium py-1 pr-3">t</th>
            {chart.series.map((s) => (
              <th key={s.key} className="text-right font-medium py-1 px-2 whitespace-nowrap">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {recent.map((row) => (
            <tr key={row.t ?? 0} className="border-t border-border" style={{ color: INK_PRIMARY }}>
              <td className="py-0.5 pr-3" style={{ color: INK_SECONDARY }}>
                {row.t}s
              </td>
              {chart.series.map((s) => (
                <td key={s.key} className="text-right py-0.5 px-2">
                  {typeof row[s.key] === 'number' ? chart.format(row[s.key] as number) : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const ChartCard: React.FC<{
  chart: ChartDef;
  rows: Row[];
  expanded: boolean;
  onToggleExpand: () => void;
}> = ({ chart, rows, expanded, onToggleExpand }) => {
  const [showTable, setShowTable] = useState(false);
  const height = expanded ? 240 : 110;
  const hasSeries = chart.series.length > 0;

  return (
    <div className="flex flex-col min-w-0">
      <div className="flex items-center justify-between mb-1">
        <h4 className="text-[11px] font-semibold" style={{ color: INK_PRIMARY }}>
          {chart.title}
        </h4>
        <div className="flex items-center gap-1">
          {expanded && (
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className={`p-0.5 rounded hover:text-ink ${showTable ? 'text-ink' : 'text-muted'}`}
              title={showTable ? 'Show chart' : 'Show table'}
            >
              <Table2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-0.5 rounded text-muted hover:text-ink"
            title={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!hasSeries ? (
        <div className="flex items-center justify-center text-[11px]" style={{ height, color: INK_SECONDARY }}>
          {chart.empty ?? 'No data'}
        </div>
      ) : showTable && expanded ? (
        <DataTable chart={chart} rows={rows} />
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 4, right: 6, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={GRID} strokeWidth={1} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={['dataMin', 'dataMax']}
                tick={{ fill: INK_SECONDARY, fontSize: 10 }}
                tickFormatter={(t: number) => `${t}s`}
                stroke={AXIS}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                width={48}
                domain={chart.domain ?? [0, 'auto']}
                tick={{ fill: INK_SECONDARY, fontSize: 10 }}
                tickFormatter={chart.axisFormat ?? chart.format}
                stroke={AXIS}
                tickLine={false}
                axisLine={false}
                tickCount={expanded ? 5 : 3}
                allowDecimals={false}
              />
              {chart.threshold && (
                <ReferenceLine
                  y={chart.threshold.value}
                  stroke={INK_SECONDARY}
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                  label={expanded ? { value: chart.threshold.label, fill: INK_SECONDARY, fontSize: 10, position: 'insideTopRight' } : undefined}
                />
              )}
              <Tooltip
                content={<ChartTooltip format={chart.format} />}
                cursor={{ stroke: INK_SECONDARY, strokeWidth: 1, strokeOpacity: 0.6 }}
                isAnimationActive={false}
              />
              {chart.series.map((s) => (
                <Line
                  key={s.key}
                  dataKey={s.key}
                  name={s.name}
                  type="monotone"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray={s.dashed ? '5 3' : undefined}
                  dot={false}
                  activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
                  isAnimationActive={false}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      {hasSeries && chart.series.length > 1 && <Legend series={chart.series} />}
    </div>
  );
};

// ---------- Dữ liệu ----------

/**
 * Chọn tối đa MAX_NODE_LINES node có giá trị đỉnh cao nhất trong cửa sổ.
 * Node chưa từng vượt 1% bị bỏ để biểu đồ không đầy đường nằm sát đáy.
 */
function topNodes(points: SeriesPoint[], pick: (point: SeriesPoint, id: string) => number | undefined): string[] {
  const peaks = new Map<string, number>();
  for (const point of points) {
    for (const id of Object.keys(point.nodes)) {
      const value = pick(point, id);
      if (value === undefined) continue;
      peaks.set(id, Math.max(peaks.get(id) ?? 0, value));
    }
  }
  return [...peaks.entries()]
    .filter(([, peak]) => peak >= 0.01)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_NODE_LINES)
    .map(([id]) => id);
}

const percent = (value: number) => `${Math.round(value)}%`;

/** Biểu đồ trực tiếp: throughput, độ trễ, tài nguyên chính và bộ nhớ của các node nóng nhất */
export const LiveCharts: React.FC = () => {
  const series = useLiveSimStore((s) => s.series);
  const status = useLiveSimStore((s) => s.status);
  const diagramNodes = useDiagramStore((s) => s.nodes);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Màu gắn cố định với node trong suốt một lần chạy (không đổi theo thứ hạng); lần chạy mới cấp lại từ đầu
  const runId = useLiveSimStore((s) => s.runId);
  const colors = useRef({ runId: -1, byChart: new Map<string, Map<string, string>>() });
  if (colors.current.runId !== runId) colors.current = { runId, byChart: new Map() };
  /**
   * Gán màu cho các node đang hiện trong một biểu đồ: node giữ màu cũ nếu còn hiện,
   * node mới nhận màu còn trống trong 3 màu đầu.
   */
  const assignColors = (chartId: string, ids: string[]): Map<string, string> => {
    let map = colors.current.byChart.get(chartId);
    if (!map) {
      map = new Map();
      colors.current.byChart.set(chartId, map);
    }
    const palette = SERIES_COLORS.slice(0, MAX_NODE_LINES);
    const result = new Map<string, string>();
    for (const id of ids) {
      const previous = map.get(id);
      if (previous && ![...result.values()].includes(previous)) result.set(id, previous);
    }
    for (const id of ids) {
      if (result.has(id)) continue;
      const free = palette.find((color) => ![...result.values()].includes(color)) ?? palette[0];
      result.set(id, free);
    }
    for (const [id, color] of result) map.set(id, color);
    return result;
  };

  const labelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of diagramNodes) map.set(node.id, (node.data as { label?: string }).label || node.id);
    return map;
  }, [diagramNodes]);

  const { rows, charts } = useMemo(() => {
    const last = series.length > 0 ? series[series.length - 1].t : 0;
    const window = series.filter((point) => point.t > last - WINDOW_SECONDS);

    const utilNodes = topNodes(window, (point, id) => point.nodes[id]?.u);
    const memoryNodes = topNodes(window, (point, id) => point.nodes[id]?.m);
    const utilColors = assignColors('utilization', utilNodes);
    const memoryColors = assignColors('memory', memoryNodes);

    const rows: Row[] = window.map((point) => {
      const row: Row = {
        t: point.t,
        ok: point.throughput,
        failed: point.offered * point.errorRate,
        avg: point.avgLatencyMs,
        p95: point.p95LatencyMs,
        p99: point.p99LatencyMs,
      };
      for (const id of utilNodes) row[`u:${id}`] = point.nodes[id] ? point.nodes[id].u * 100 : null;
      for (const id of memoryNodes) row[`m:${id}`] = point.nodes[id]?.m !== undefined ? point.nodes[id].m! * 100 : null;
      return row;
    });

    const charts: ChartDef[] = [
      {
        id: 'throughput',
        title: 'Throughput (req/s)',
        format: formatRate,
        axisFormat: (value) => (value === 0 ? '0' : formatRate(value)),
        series: [
          { key: 'ok', name: 'Successful', color: SERIES_COLORS[0] },
          { key: 'failed', name: 'Failed', color: CRITICAL },
        ],
      },
      {
        id: 'latency',
        title: 'Latency',
        format: formatMs,
        axisFormat: (value) => (value === 0 ? '0' : formatMs(value).replace(' ', '')),
        series: [
          { key: 'avg', name: 'Average', color: SERIES_COLORS[0] },
          { key: 'p95', name: 'p95', color: SERIES_COLORS[1] },
          { key: 'p99', name: 'p99', color: SERIES_COLORS[2] },
        ],
      },
      {
        id: 'utilization',
        title: 'CPU / connection use',
        format: percent,
        domain: [0, 100],
        threshold: { value: UTIL_THRESHOLD * 100, label: `${UTIL_THRESHOLD * 100}%` },
        empty: 'No loaded components yet',
        series: utilNodes.map((id) => ({ key: `u:${id}`, name: labelById.get(id) ?? id, color: utilColors.get(id)! })),
      },
      {
        id: 'memory',
        title: 'Memory use',
        format: percent,
        domain: [0, 100],
        threshold: { value: 80, label: '80%' },
        empty: 'No servers or workers',
        series: memoryNodes.map((id) => ({ key: `m:${id}`, name: labelById.get(id) ?? id, color: memoryColors.get(id)! })),
      },
    ];
    return { rows, charts };
    // assignColors đọc/ghi ref nên không cần là dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, labelById, runId]);

  if (status === 'stopped' || series.length === 0) {
    return (
      <div className="text-[11px] py-6 text-center" style={{ color: INK_SECONDARY }}>
        {status === 'stopped' ? 'Run the simulation to see live charts.' : 'Collecting data…'}
      </div>
    );
  }

  const expandedChart = charts.find((chart) => chart.id === expanded);
  if (expandedChart) {
    return <ChartCard chart={expandedChart} rows={rows} expanded onToggleExpand={() => setExpanded(null)} />;
  }

  return (
    <div className="grid grid-cols-4 gap-4">
      {charts.map((chart) => (
        <ChartCard key={chart.id} chart={chart} rows={rows} expanded={false} onToggleExpand={() => setExpanded(chart.id)} />
      ))}
    </div>
  );
};
