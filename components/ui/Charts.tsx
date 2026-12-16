"use client";

import { useMemo, useState } from "react";

import { cn, formatNumber } from "@/lib/utils";

export interface ChartPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export function AreaChart({
  data,
  primaryLabel = "Sales",
  secondaryLabel,
  height = 240,
  format = (value: number) => `৳${formatNumber(Math.round(value))}`,
  emptyMessage = "No data in this range yet.",
}: {
  data: ChartPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
  format?: (value: number) => string;
  emptyMessage?: string;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const width = 720;
  const padding = { top: 16, right: 16, bottom: 28, left: 54 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const chart = useMemo(() => {
    const values = data.flatMap((point) =>
      point.secondary === undefined ? [point.primary] : [point.primary, point.secondary],
    );
    const maxValue = Math.max(1, ...values);
    const niceMax = Math.max(10, Math.ceil(maxValue / 10) * 10);
    const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;
    const x = (index: number) => padding.left + (data.length > 1 ? index * stepX : innerW / 2);
    const y = (value: number) => padding.top + innerH - (Math.max(0, value) / niceMax) * innerH;

    const linePath = (getter: (point: ChartPoint) => number) =>
      data
        .map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(2)} ${y(getter(point)).toFixed(2)}`)
        .join(" ");

    const primaryLine = linePath((point) => point.primary);
    const secondaryLine = secondaryLabel ? linePath((point) => point.secondary ?? 0) : "";
    const areaPath =
      data.length > 0
        ? `${primaryLine} L ${x(data.length - 1).toFixed(2)} ${(padding.top + innerH).toFixed(2)} L ${x(0).toFixed(2)} ${(padding.top + innerH).toFixed(2)} Z`
        : "";

    const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      value: niceMax * ratio,
      y: padding.top + innerH - ratio * innerH,
    }));

    return { niceMax, x, y, primaryLine, secondaryLine, areaPath, ticks };
  }, [data, innerH, innerW, padding.left, padding.top, secondaryLabel]);

  if (data.length === 0) {
    return (
      <div className="h-[200px] flex items-center justify-center rounded border border-dashed border-border">
        <p className="font-body text-body-sm text-secondary-text">{emptyMessage}</p>
      </div>
    );
  }

  const active = hoverIndex !== null ? data[hoverIndex] : null;
  const activeX = hoverIndex !== null ? chart.x(hoverIndex) : 0;

  return (
    <div className="flex flex-col gap-sm">
      <div className="flex flex-wrap items-center gap-md">
        <span className="inline-flex items-center gap-xs font-label text-label-md text-secondary-text">
          <span className="w-2.5 h-2.5 rounded-full bg-voltage-violet" />
          {primaryLabel}
        </span>
        {secondaryLabel ? (
          <span className="inline-flex items-center gap-xs font-label text-label-md text-secondary-text">
            <span className="w-2.5 h-2.5 rounded-full bg-acid-lime" />
            {secondaryLabel}
          </span>
        ) : null}
      </div>

      <div className="relative w-full" style={{ height }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-full"
          role="img"
          aria-label={`${primaryLabel} chart`}
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const relative = ((event.clientX - rect.left) / rect.width) * width;
            const ratio = (relative - padding.left) / innerW;
            const index = Math.round(ratio * (data.length - 1));
            if (index >= 0 && index < data.length) setHoverIndex(index);
            else setHoverIndex(null);
          }}
        >
          <defs>
            <linearGradient id="sgs-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {chart.ticks.map((tick) => (
            <g key={tick.y}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={tick.y}
                y2={tick.y}
                stroke="#303149"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
              <text
                x={padding.left - 8}
                y={tick.y + 3}
                textAnchor="end"
                fill="#76768E"
                fontSize="10"
                fontFamily="Inter, sans-serif"
              >
                {tick.value >= 1000 ? `${(tick.value / 1000).toFixed(tick.value >= 10000 ? 0 : 1)}k` : Math.round(tick.value)}
              </text>
            </g>
          ))}

          <path d={chart.areaPath} fill="url(#sgs-area-fill)" />
          <path d={chart.primaryLine} fill="none" stroke="#8B5CF6" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          {chart.secondaryLine ? (
            <path d={chart.secondaryLine} fill="none" stroke="#B4F461" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          ) : null}

          {data.map((point, index) => {
            const isLast = index === data.length - 1;
            const showLabel =
              index === 0 || isLast || (data.length > 3 && index === Math.floor((data.length - 1) / 2));
            return showLabel ? (
              <text
                key={`${point.label}-${index}`}
                x={chart.x(index)}
                y={height - 8}
                textAnchor={index === 0 ? "start" : isLast ? "end" : "middle"}
                fill="#76768E"
                fontSize="10"
                fontFamily="Inter, sans-serif"
              >
                {point.label}
              </text>
            ) : null;
          })}

          {hoverIndex !== null ? (
            <g>
              <line
                x1={activeX}
                x2={activeX}
                y1={padding.top}
                y2={padding.top + innerH}
                stroke="#8B5CF6"
                strokeOpacity="0.5"
              />
              <circle cx={activeX} cy={chart.y(data[hoverIndex].primary)} r="4" fill="#8B5CF6" stroke="#10111B" strokeWidth="2" />
              {secondaryLabel ? (
                <circle
                  cx={activeX}
                  cy={chart.y(data[hoverIndex].secondary ?? 0)}
                  r="4"
                  fill="#B4F461"
                  stroke="#10111B"
                  strokeWidth="2"
                />
              ) : null}
            </g>
          ) : null}
        </svg>

        {active ? (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded border border-border bg-elevated-surface px-sm py-xs shadow-xl whitespace-nowrap"
            style={{
              left: `${Math.min(78, Math.max(2, (activeX / width) * 100))}%`,
            }}
          >
            <p className="font-label text-label-sm text-secondary-text">{active.label}</p>
            <p className="font-label text-label-md text-primary-text tabular-nums">{format(active.primary)}</p>
            {secondaryLabel ? (
              <p className="font-label text-label-md text-acid-lime tabular-nums">{format(active.secondary ?? 0)}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function StatusBars({
  items,
}: {
  items: Array<{ label: string; value: number; className: string }>;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="flex flex-col gap-sm">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-sm">
          <span className="w-20 shrink-0 font-label text-label-md text-secondary-text">{item.label}</span>
          <div className="flex-1 h-2 rounded-full bg-elevated-surface overflow-hidden">
            <div
              className={cn("h-full rounded-full", item.className)}
              style={{ width: `${Math.max(item.value > 0 ? 3 : 0, (item.value / max) * 100)}%` }}
            />
          </div>
          <span className="w-14 text-right font-label text-label-md text-primary-text tabular-nums">
            {formatNumber(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
