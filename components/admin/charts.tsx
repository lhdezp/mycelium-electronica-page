"use client";

import { cn } from "@/lib/utils";

/**
 * Simple bar chart using pure CSS.
 * Works for time series and categorical comparisons.
 */
export function BarChart({
  data,
  height = 200,
  showValues = true,
  color = "blue",
  className,
}: {
  data: Array<{ label: string; value: number; hint?: string }>;
  height?: number;
  showValues?: boolean;
  color?: "blue" | "green" | "amber" | "navy";
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-slate-400">
        Sin datos para mostrar
      </div>
    );
  }

  const max = Math.max(...data.map((d) => d.value), 1);

  const colorClasses = {
    blue: "bg-brand-blue",
    green: "bg-emerald-500",
    amber: "bg-amber-500",
    navy: "bg-brand-navy",
  };

  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <div className="flex min-w-full items-end gap-1" style={{ height }}>
        {data.map((item, index) => {
          const barHeight = max > 0 ? (item.value / max) * 100 : 0;
          return (
            <div
              key={`${item.label}-${index}`}
              className="group relative flex min-w-[24px] flex-1 flex-col items-center"
            >
              <div className="relative flex w-full flex-1 items-end justify-center">
                <div
                  className={cn(
                    "w-full max-w-[32px] rounded-t transition-all group-hover:opacity-80",
                    colorClasses[color]
                  )}
                  style={{ height: `${barHeight}%` }}
                  title={`${item.label}: ${item.value.toLocaleString("es-419")}${item.hint ? ` (${item.hint})` : ""}`}
                />
                {showValues && item.value > 0 && (
                  <span className="absolute -top-5 text-[10px] font-bold tabular-nums text-slate-600 opacity-0 transition-opacity group-hover:opacity-100">
                    {item.value >= 1000
                      ? `${(item.value / 1000).toFixed(1)}k`
                      : item.value.toLocaleString("es-419")}
                  </span>
                )}
              </div>
              {data.length <= 12 && (
                <span className="mt-2 truncate text-[10px] text-slate-500">
                  {item.label.length > 6 ? `${item.label.slice(0, 5)}…` : item.label}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Comparison bar chart for period-over-period analysis.
 * Shows two bars per category (current vs previous).
 */
export function ComparisonBarChart({
  data,
  height = 200,
  className,
}: {
  data: Array<{
    label: string;
    current: number;
    previous: number;
  }>;
  height?: number;
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-slate-400">
        Sin datos para comparar
      </div>
    );
  }

  const max = Math.max(...data.flatMap((d) => [d.current, d.previous]), 1);

  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <div className="flex min-w-full items-end gap-4" style={{ height }}>
        {data.map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            className="group flex min-w-[60px] flex-1 flex-col items-center"
          >
            <div className="relative flex w-full flex-1 items-end justify-center gap-1">
              {/* Previous period bar */}
              <div
                className="w-full max-w-[20px] rounded-t bg-slate-300 opacity-70 transition-all group-hover:opacity-100"
                style={{ height: `${(item.previous / max) * 100}%` }}
                title={`${item.label} (anterior): ${item.previous.toLocaleString("es-419")}`}
              />
              {/* Current period bar */}
              <div
                className="w-full max-w-[20px] rounded-t bg-brand-blue transition-all group-hover:opacity-80"
                style={{ height: `${(item.current / max) * 100}%` }}
                title={`${item.label} (actual): ${item.current.toLocaleString("es-419")}`}
              />
            </div>
            <span className="mt-2 truncate text-[10px] text-slate-500">
              {item.label.length > 8 ? `${item.label.slice(0, 7)}…` : item.label}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-center gap-6 text-xs">
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded bg-slate-300" />
          <span className="text-slate-500">Período anterior</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded bg-brand-blue" />
          <span className="text-slate-500">Período actual</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Horizontal bar chart for rankings (top products, top locations, etc).
 */
export function HorizontalBarChart({
  data,
  maxValue,
  showRank = true,
  className,
}: {
  data: Array<{ label: string; value: number; subtitle?: string }>;
  maxValue?: number;
  showRank?: boolean;
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-20 items-center justify-center text-sm text-slate-400">
        Sin datos
      </div>
    );
  }

  const max = maxValue ?? Math.max(...data.map((d) => d.value), 1);

  return (
    <div className={cn("space-y-2", className)}>
      {data.map((item, index) => (
        <div key={`${item.label}-${index}`} className="group">
          <div className="flex items-center gap-2">
            {showRank && (
              <span className="w-6 shrink-0 text-right text-xs font-bold text-slate-400">
                {index + 1}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-bold text-brand-navy">
                  {item.label}
                </span>
                <span className="shrink-0 text-sm font-extrabold tabular-nums text-brand-navy">
                  {item.value.toLocaleString("es-419")}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-brand-blue transition-all group-hover:bg-brand-blue-dark"
                  style={{ width: `${(item.value / max) * 100}%` }}
                />
              </div>
              {item.subtitle && (
                <p className="mt-0.5 text-[11px] text-slate-400">{item.subtitle}</p>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Simple line chart approximation using stacked bars for trends.
 */
export function TrendChart({
  data,
  height = 120,
  className,
}: {
  data: Array<{ label: string; value: number }>;
  height?: number;
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-20 items-center justify-center text-sm text-slate-400">
        Sin datos de tendencia
      </div>
    );
  }

  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className={cn("relative w-full", className)}>
      {/* Y-axis labels */}
      <div className="absolute left-0 top-0 flex h-full flex-col justify-between py-1 text-[10px] text-slate-400">
        <span>{max.toLocaleString("es-419")}</span>
        <span>{Math.round(max / 2).toLocaleString("es-419")}</span>
        <span>0</span>
      </div>

      {/* Chart area */}
      <div className="ml-10">
        <div className="relative w-full overflow-x-auto">
          {/* Grid lines */}
          <div
            className="absolute left-0 top-0 w-full"
            style={{ height }}
            aria-hidden="true"
          >
            {[0, 25, 50, 75, 100].map((pct) => (
              <div
                key={pct}
                className="absolute left-0 w-full border-t border-dashed border-slate-200"
                style={{ top: `${pct}%` }}
              />
            ))}
          </div>

          {/* Bars as line approximation */}
          <div className="flex h-full items-end gap-[2px]" style={{ height }}>
            {data.map((item, index) => (
              <div
                key={`${item.label}-${index}`}
                className="group relative flex-1"
              >
                <div
                  className="w-full bg-brand-blue/70 transition-all group-hover:bg-brand-blue"
                  style={{ height: `${(item.value / max) * 100}%` }}
                  title={`${item.label}: ${item.value.toLocaleString("es-419")}`}
                />
              </div>
            ))}
          </div>
        </div>

        {/* X-axis labels (show only some to avoid crowding) */}
        <div className="mt-1 flex gap-[2px]">
          {data.map((item, index) => {
            const showLabel =
              data.length <= 7 ||
              index === 0 ||
              index === data.length - 1 ||
              index === Math.floor(data.length / 2);
            return (
              <div key={`${item.label}-label-${index}`} className="flex-1 text-center">
                <span className="text-[9px] text-slate-400">
                  {showLabel ? item.label : ""}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Progress indicator for growth percentages.
 */
export function GrowthIndicator({
  value,
  label,
  size = "md",
}: {
  value: number;
  label?: string;
  size?: "sm" | "md";
}) {
  const isPositive = value >= 0;
  const absValue = Math.abs(value);

  return (
    <div className="inline-flex items-center gap-1">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold",
          isPositive
            ? "bg-emerald-100 text-emerald-700"
            : "bg-red-100 text-red-700"
        )}
      >
        <span>{isPositive ? "↑" : "↓"}</span>
        <span>{absValue.toFixed(1)}%</span>
      </span>
      {label && (
        <span className={cn("text-slate-500", size === "sm" ? "text-[10px]" : "text-xs")}>
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * Pie/donut chart approximation using conic-gradient.
 */
export function DonutChart({
  data,
  size = 120,
  className,
}: {
  data: Array<{ label: string; value: number; color?: string }>;
  size?: number;
  className?: string;
}) {
  if (data.length === 0 || data.every((d) => d.value === 0)) {
    return (
      <div className="flex h-20 items-center justify-center text-sm text-slate-400">
        Sin datos
      </div>
    );
  }

  const total = data.reduce((sum, d) => sum + d.value, 0);
  const defaultColors = [
    "#2563eb", // blue
    "#10b981", // green
    "#f59e0b", // amber
    "#6366f1", // indigo
    "#ec4899", // pink
    "#8b5cf6", // violet
    "#06b6d4", // cyan
    "#f97316", // orange
  ];

  let currentAngle = 0;
  const segments: Array<{ label: string; value: number; color: string; start: number; end: number }> = [];

  data.forEach((item, index) => {
    const angle = (item.value / total) * 360;
    const color = item.color ?? defaultColors[index % defaultColors.length];
    segments.push({
      label: item.label,
      value: item.value,
      color,
      start: currentAngle,
      end: currentAngle + angle,
    });
    currentAngle += angle;
  });

  const gradientStops = segments
    .map((s) => `${s.color} ${s.start}deg ${s.end}deg`)
    .join(", ");

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div
        className="relative shrink-0 rounded-full"
        style={{
          width: size,
          height: size,
          background: `conic-gradient(${gradientStops})`,
        }}
      >
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
          style={{ width: size * 0.5, height: size * 0.5 }}
        />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <div
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ backgroundColor: s.color }}
            />
            <span className="truncate text-xs text-slate-600">
              {s.label}
            </span>
            <span className="ml-auto text-xs font-bold tabular-nums text-slate-700">
              {s.value.toLocaleString("es-419")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
