"use client";

/**
 * Wiederverwendbare Diagramme (Recharts) im App-Design.
 * Eine Datenreihe je Diagramm in Lime, zurückhaltendes Raster,
 * Tooltip bei Hover/Touch. Unter jedem Diagramm gibt es optional eine
 * Tabellenansicht (Barrierefreiheit).
 */
import { useId, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { Table2 } from "lucide-react";

const ACCENT = "#c5f82a";
const GRID = "#26262b";
const AXIS = "#6b6b75";

export interface Point {
  label: string;
  value: number | null;
  /** zusätzlicher Text im Tooltip */
  detail?: string;
}

function ChartTooltip({ active, payload, unit, format }: Partial<TooltipContentProps<number, string>> & { unit?: string; format?: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Point;
  if (p.value === null || p.value === undefined) return null;
  return (
    <div className="rounded-xl border border-line bg-surface-2/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="text-muted">{p.label}</p>
      <p className="mt-0.5 text-sm font-semibold text-fg tabular-nums">
        {format ? format(p.value) : p.value.toLocaleString("de-DE", { maximumFractionDigits: 1 })}
        {unit ? ` ${unit}` : ""}
      </p>
      {p.detail && <p className="mt-0.5 text-muted">{p.detail}</p>}
    </div>
  );
}

function DataTable({ data, unit, valueLabel }: { data: Point[]; unit?: string; valueLabel: string }) {
  return (
    <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-line">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-surface-2 text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Zeitpunkt</th>
            <th className="px-3 py-2 text-right font-medium">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {data
            .filter((d) => d.value !== null)
            .map((d, i) => (
              <tr key={i} className="border-t border-line/60">
                <td className="px-3 py-1.5">{d.label}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {d.value?.toLocaleString("de-DE", { maximumFractionDigits: 2 })} {unit}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function ChartFrame({ children, data, unit, valueLabel, height }: { children: ReactNode; data: Point[]; unit?: string; valueLabel: string; height: number }) {
  const [table, setTable] = useState(false);
  return (
    <div>
      <div style={{ height }} className="w-full">
        {children}
      </div>
      <button type="button" onClick={() => setTable((t) => !t)} className="mt-2 inline-flex items-center gap-1 text-[11px] text-subtle hover:text-muted">
        <Table2 className="h-3.5 w-3.5" /> {table ? "Tabelle ausblenden" : "Als Tabelle anzeigen"}
      </button>
      {table && <DataTable data={data} unit={unit} valueLabel={valueLabel} />}
    </div>
  );
}

const yTick = (v: number) => v.toLocaleString("de-DE", { maximumFractionDigits: 1, notation: v >= 10000 ? "compact" : "standard" });

/** Verlauf über die Zeit (Fläche mit Linie). */
export function TrendChart({
  data,
  unit,
  valueLabel = "Wert",
  height = 220,
  target,
  zeroBased = false,
  format,
}: {
  data: Point[];
  unit?: string;
  valueLabel?: string;
  height?: number;
  target?: number | null;
  zeroBased?: boolean;
  format?: (v: number) => string;
}) {
  const id = useId().replace(/:/g, "");
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  const min = Math.min(...values, target ?? Infinity);
  const max = Math.max(...values, target ?? -Infinity);
  const pad = Math.max(1, (max - min) * 0.15);
  const domain: [number, number] = zeroBased ? [0, Math.ceil(max + pad)] : [Math.floor(min - pad), Math.ceil(max + pad)];
  return (
    <ChartFrame data={data} unit={unit} valueLabel={valueLabel} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity={0.28} />
              <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis domain={values.length ? domain : [0, 1]} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={48} tickFormatter={yTick} />
          {target !== undefined && target !== null && (
            <ReferenceLine y={target} stroke="#9b9ba5" strokeDasharray="4 4" label={{ value: "Ziel", fill: "#9b9ba5", fontSize: 11, position: "insideTopRight" }} />
          )}
          <Tooltip content={<ChartTooltip unit={unit} format={format} />} cursor={{ stroke: "#3a3a42", strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey="value"
            stroke={ACCENT}
            strokeWidth={2}
            fill={`url(#g${id})`}
            connectNulls
            dot={data.length <= 24 ? { r: 3, fill: ACCENT, stroke: "#141417", strokeWidth: 2 } : false}
            activeDot={{ r: 5, fill: ACCENT, stroke: "#141417", strokeWidth: 2 }}
            isAnimationActive
            animationDuration={600}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** Balken pro Zeitraum/Kategorie. */
export function BarSeries({ data, unit, valueLabel = "Wert", height = 220, format, horizontal = false }: { data: Point[]; unit?: string; valueLabel?: string; height?: number; format?: (v: number) => string; horizontal?: boolean }) {
  return (
    <ChartFrame data={data} unit={unit} valueLabel={valueLabel} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        {horizontal ? (
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={6}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={yTick} />
            <YAxis type="category" dataKey="label" tick={{ fill: "#c4c4cc", fontSize: 12 }} tickLine={false} axisLine={false} width={104} />
            <Tooltip content={<ChartTooltip unit={unit} format={format} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
            <Bar dataKey="value" fill={ACCENT} radius={[0, 4, 4, 0]} maxBarSize={18} animationDuration={600} />
          </BarChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={48} allowDecimals={false} tickFormatter={yTick} />
            <Tooltip content={<ChartTooltip unit={unit} format={format} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
            <Bar dataKey="value" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={32} animationDuration={600} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** Radar für die Verteilung auf Muskelgruppen. */
export function MuscleRadar({ data, unit, valueLabel = "Wert", height = 300 }: { data: Point[]; unit?: string; valueLabel?: string; height?: number }) {
  return (
    <ChartFrame data={data} unit={unit} valueLabel={valueLabel} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke={GRID} />
          <PolarAngleAxis dataKey="label" tick={{ fill: "#9b9ba5", fontSize: 11 }} />
          <Tooltip content={<ChartTooltip unit={unit} />} />
          <Radar dataKey="value" stroke={ACCENT} strokeWidth={2} fill={ACCENT} fillOpacity={0.2} animationDuration={600} />
        </RadarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
