"use client"

import React from "react"
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import type { ChartPoint } from "@/lib/data/dashboard"
import { cn } from "@/lib/utils"

const config = {
  value: { label: "Este Período", color: "var(--brand-green)" },
  secondary: { label: "Período Anterior", color: "#D1D5DB" },
} satisfies ChartConfig

export const CHART_COLORS = ["#79c325", "#09211b", "#f3f9f6", "#bcf49d", "#fff085"]

export const CHART_COLORS_VIVID = ["#79c325", "#2563eb", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4", "#f97316"]

export const CHART_COLORS_CATEGORY = ["#79c325", "#2563eb", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4", "#f97316", "#14b8a6", "#e11d48"]

export function formatCompact(value: number) {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value || 0)
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0)
}

export function getFormatter(format?: "currency" | "compact" | "number" | "quantity") {
  if (format === "currency") return formatCurrency
  if (format === "number") return (v: number) => v.toLocaleString("pt-BR")
  if (format === "quantity") return (v: number) => `${v} un`
  return formatCompact
}

export type ChartEmptyVariant = "line" | "bar" | "donut" | "horizontal-bar"

/**
 * Cloudflare-inspired subtle ghost chart placeholder tailored to each chart type.
 */
export function ChartEmptyState({
  variant = "line",
  label = "Nenhum dado",
  className,
}: {
  variant?: ChartEmptyVariant
  label?: string
  className?: string
}) {
  return (
    <div className={cn("relative w-full h-full min-h-[190px] flex items-center justify-center overflow-hidden select-none", className)}>
      {variant === "line" && (
        <svg
          viewBox="0 0 480 180"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="w-full h-full text-brand-border dark:text-dark-border"
        >
          <defs>
            <linearGradient id="emptyLineGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1="0" y1="45" x2="480" y2="45" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1" />
          <line x1="0" y1="95" x2="480" y2="95" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1" />
          <line x1="0" y1="145" x2="480" y2="145" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1" />
          <path
            d="M0,108 C32,102 58,118 92,114 C128,110 156,128 186,104 C214,82 232,58 256,80 C282,104 316,112 350,96 C384,80 412,74 438,110 C454,132 468,122 480,104 L480,180 L0,180 Z"
            fill="url(#emptyLineGrad)"
          />
          <path
            d="M0,108 C32,102 58,118 92,114 C128,110 156,128 186,104 C214,82 232,58 256,80 C282,104 316,112 350,96 C384,80 412,74 438,110 C454,132 468,122 480,104"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.85"
            strokeWidth="1.75"
          />
        </svg>
      )}

      {variant === "bar" && (
        <svg
          viewBox="0 0 480 180"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="w-full h-full text-brand-border dark:text-dark-border"
        >
          <line x1="0" y1="45" x2="480" y2="45" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1" />
          <line x1="0" y1="95" x2="480" y2="95" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1" />
          <line x1="0" y1="145" x2="480" y2="145" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1" />
          {[
            { x: 24, y: 112, h: 56 },
            { x: 86, y: 76, h: 92 },
            { x: 148, y: 98, h: 70 },
            { x: 210, y: 54, h: 114 },
            { x: 272, y: 88, h: 80 },
            { x: 334, y: 64, h: 104 },
            { x: 396, y: 104, h: 64 },
          ].map((b, i) => (
            <rect
              key={i}
              x={b.x}
              y={b.y}
              width="36"
              height={b.h}
              rx="6"
              fill="currentColor"
              fillOpacity="0.28"
              stroke="currentColor"
              strokeOpacity="0.65"
              strokeWidth="1.25"
            />
          ))}
        </svg>
      )}

      {variant === "donut" && (
        <div className="flex items-center justify-center gap-6 w-full px-4">
          <svg
            viewBox="0 0 160 160"
            aria-hidden="true"
            className="w-[152px] h-[152px] shrink-0 text-brand-border dark:text-dark-border"
          >
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.3"
              strokeWidth="18"
            />
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.7"
              strokeWidth="18"
              strokeDasharray="130 235"
              strokeDashoffset="20"
              strokeLinecap="round"
            />
            <circle
              cx="80"
              cy="80"
              r="58"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.45"
              strokeWidth="18"
              strokeDasharray="85 280"
              strokeDashoffset="-125"
              strokeLinecap="round"
            />
          </svg>
          <div className="hidden sm:flex flex-col gap-3 flex-1 max-w-[160px]">
            {[78, 60, 44, 32].map((w, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-sm bg-brand-border/70 dark:bg-dark-border/70 shrink-0" />
                <div
                  className="h-2.5 rounded-full bg-brand-border/45 dark:bg-dark-border/45"
                  style={{ width: `${w}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "horizontal-bar" && (
        <div className="w-full flex flex-col justify-center gap-4 px-2">
          {[82, 64, 48, 34].map((pct, i) => (
            <div key={i} className="flex flex-col gap-1.5 w-full">
              <div className="flex items-center justify-between">
                <div
                  className="h-2.5 rounded-full bg-brand-border/55 dark:bg-dark-border/55"
                  style={{ width: `${Math.max(24, pct - 28)}%` }}
                />
                <div className="h-2.5 w-12 rounded-full bg-brand-border/40 dark:bg-dark-border/40" />
              </div>
              <div className="w-full h-2 rounded-full bg-brand-border/25 dark:bg-dark-border/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-brand-border/65 dark:bg-dark-border/65"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="px-4 py-1.5 rounded-full bg-white/95 dark:bg-dark-surface/95 border border-brand-border dark:border-dark-border text-[13px] font-semibold text-brand-inactive-text dark:text-dark-body shadow-sm backdrop-blur-[2px]">
          {label}
        </span>
      </div>
    </div>
  )
}

/**
 * Universal custom tooltip with solid branding, bold typography and dark mode support
 */
export function CustomChartTooltip({ active, payload, label, formatter, valuePrefix = "", valueSuffix = "", labels }: any) {
  if (!active || !payload || !payload.length) return null

  const title = label || payload[0]?.payload?.label
  const showNames = payload.length > 1 || !title

  return (
    <div className="bg-white dark:bg-dark-surface rounded-2xl border border-brand-border dark:border-dark-border p-3.5 shadow-xl flex flex-col gap-2 font-sans min-w-[160px] z-50 pointer-events-none">
      {title && (
        <p className="text-[13px] font-bold text-brand-dark dark:text-dark-heading border-b border-brand-border/60 dark:border-dark-border/60 pb-1.5 mb-0.5">
          {title}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        {payload.map((entry: any, index: number) => {
          const color = entry.color || entry.stroke || entry.fill || entry.payload?.fill || "var(--color-brand-green, #79c325)"
          const name = labels?.[entry.dataKey]
            ?? (entry.name === "value" ? "Este Período"
              : entry.name === "secondary" ? "Período Anterior"
                : (entry.name || entry.dataKey || "Valor"))
          const rawVal = entry.value
          let displayVal = rawVal
          if (formatter) {
            displayVal = formatter(rawVal, name, entry)
          } else if (typeof rawVal === "number") {
            displayVal = rawVal.toLocaleString("pt-BR")
          }
          return (
            <div key={index} className="flex items-center justify-between gap-4">
              {showNames && (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-[12px] font-semibold text-brand-inactive-text dark:text-dark-body truncate max-w-[130px]">
                    {name}
                  </span>
                </div>
              )}
              <span className={`text-[12px] font-bold text-brand-dark dark:text-dark-heading shrink-0 tabular-nums ${showNames ? "" : "w-full text-center"}`}>
                {valuePrefix}{displayVal}{valueSuffix}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export const CustomPieTooltip = ({ active, payload, formatter }: any) => {
  if (active && payload && payload.length) {
    const entry = payload[0]
    const color = entry.payload.fill || entry.color || "var(--color-brand-green, #79c325)"
    const rawVal = entry.value
    const valFormatted = formatter
      ? formatter(rawVal)
      : typeof rawVal === "number"
        ? rawVal.toLocaleString("pt-BR")
        : rawVal

    return (
      <div className="bg-white dark:bg-dark-surface rounded-2xl border border-brand-border dark:border-dark-border p-3.5 shadow-xl flex flex-col gap-2 font-sans min-w-[150px] pointer-events-none z-50">
        <p className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">{entry.name || entry.payload.label}</p>
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
            <span className="text-[12px] font-semibold text-brand-inactive-text dark:text-dark-body">
              Valor
            </span>
          </div>
          <span className="text-[12px] font-bold text-brand-dark dark:text-dark-heading">
            {valFormatted}
          </span>
        </div>
      </div>
    )
  }
  return null
}

export function DashboardLineChart({
  data,
  colors = ["#79c325", "#94a3b8"],
  showLegend = false,
  legendLabels,
  format,
  height = "h-[260px]",
}: {
  data: any[]
  colors?: string[]
  showLegend?: boolean
  legendLabels?: Record<string, string>
  format?: "currency" | "compact" | "number" | "quantity"
  height?: string
}) {
  const valueFormatter = getFormatter(format)
  const keys = Object.keys(data?.[0] || {}).filter(k => k !== "label" && k !== "id")
  const hasData = Boolean(
    data &&
    data.length > 0 &&
    keys.length > 0 &&
    data.some(point => keys.some(k => {
      const n = Number(point?.[k])
      return !Number.isNaN(n) && n !== 0
    }))
  )

  if (!hasData) {
    return (
      <div className={cn("w-full mt-2", height)}>
        <ChartEmptyState variant="line" />
      </div>
    )
  }

  return (
    <div className={cn("w-full mt-2", height)}>
      <ChartContainer config={config} className="h-full w-full">
        <LineChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 10 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" className="text-brand-border/60 dark:text-dark-border/40" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={12}
            minTickGap={25}
            tick={{ fill: 'currentColor', className: 'text-brand-inactive-text dark:text-dark-body text-[11px] font-semibold' }}
          />
          <YAxis
            tickFormatter={formatCompact}
            tickLine={false}
            axisLine={false}
            width={65}
            tick={{ fill: 'currentColor', className: 'text-brand-inactive-text dark:text-dark-body text-[11px] font-semibold' }}
          />
          <Tooltip content={<CustomChartTooltip formatter={valueFormatter} labels={legendLabels} />} />
          {keys.map((key, i) => {
            const isComparisonLine = key === "secondary" && (!colors[i] || colors[i] === "#94a3b8")
            const strokeColor = isComparisonLine ? colors[0] : colors[i % colors.length]
            return (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                name={legendLabels?.[key] || key}
                stroke={strokeColor}
                strokeOpacity={isComparisonLine ? 0.38 : 1}
                strokeDasharray={isComparisonLine ? "5 4" : undefined}
                strokeWidth={i === 0 ? 3 : 2}
                dot={false}
                activeDot={{
                  r: i === 0 ? 6 : 4,
                  fill: strokeColor,
                  fillOpacity: isComparisonLine ? 0.55 : 1,
                  stroke: "#ffffff",
                  strokeWidth: 2,
                }}
              />
            )
          })}
        </LineChart>
      </ChartContainer>
      {showLegend && (
        <div className="flex flex-wrap items-center justify-center gap-4 mt-3">
          {keys.map((k, i) => (
            <div key={k} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: colors[i % colors.length] }} />
              <span className="text-[12px] font-bold text-brand-inactive-text dark:text-dark-body">
                {legendLabels?.[k] || k}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function DashboardBarChart({
  data,
  colors,
  showLegend = false,
  layout = "vertical",
  legendLabels,
  compareLabel,
  format,
  height = "h-[240px]",
}: {
  data: Array<ChartPoint & { secondary?: number }>
  colors?: string[]
  showLegend?: boolean
  layout?: "vertical" | "horizontal"
  legendLabels?: Record<string, string>
  compareLabel?: string
  format?: "currency" | "compact" | "number" | "quantity"
  height?: string
}) {
  const valueFormatter = getFormatter(format)
  const barColors = colors || [CHART_COLORS_VIVID[0]]
  const hasMultiColor = barColors.length > 1
  const hasComparison = Boolean(data && data.some(d => d.secondary !== undefined))
  const hasData = Boolean(
    data &&
    data.length > 0 &&
    data.some(d => {
      const n = Number(d?.value)
      const s = d?.secondary !== undefined ? Number(d.secondary) : 0
      return (!Number.isNaN(n) && n !== 0) || (!Number.isNaN(s) && s !== 0)
    })
  )

  if (!hasData) {
    return (
      <div className={cn("w-full mt-2", height)}>
        <ChartEmptyState variant="bar" />
      </div>
    )
  }

  const resolvedLabels = {
    value: legendLabels?.value || (hasComparison ? "Este Período" : "Valor"),
    ...(hasComparison ? { secondary: legendLabels?.secondary || compareLabel || "Período Anterior" } : {}),
    ...legendLabels,
  }

  return (
    <div className={cn("w-full mt-2", height)}>
      <ChartContainer config={config} className="h-full w-full">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 10 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" className="text-brand-border/60 dark:text-dark-border/40" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={14}
            tick={{ fill: 'currentColor', className: 'text-brand-inactive-text dark:text-dark-body text-[11px] font-semibold' }}
          />
          <YAxis
            tickFormatter={formatCompact}
            tickLine={false}
            axisLine={false}
            width={65}
            tick={{ fill: 'currentColor', className: 'text-brand-inactive-text dark:text-dark-body text-[11px] font-semibold' }}
          />
          <Tooltip content={<CustomChartTooltip formatter={valueFormatter} labels={resolvedLabels} />} />
          {hasComparison && (
            <Bar dataKey="secondary" name={resolvedLabels.secondary} radius={[6, 6, 0, 0]} fillOpacity={0.28}>
              {data.map((entry, index) => <Cell key={index} fill={(entry as any).fill || barColors[index % barColors.length]} fillOpacity={0.28} />)}
            </Bar>
          )}
          <Bar dataKey="value" name={resolvedLabels.value} radius={[6, 6, 0, 0]}>
            {data.map((entry, index) => <Cell key={index} fill={(entry as any).fill || barColors[index % barColors.length]} />)}
          </Bar>
        </BarChart>
      </ChartContainer>
      {showLegend && (
        <div className="flex flex-wrap items-center justify-center gap-3 mt-3">
          {data.map((d, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: hasMultiColor ? barColors[i % barColors.length] : barColors[0] }} />
              <span className="text-[12px] font-bold text-brand-inactive-text dark:text-dark-body">
                {legendLabels?.[String(d.label)] || String(d.label)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Standard Donut / Round chart layout:
 * Donut on Left side with center value, and structured Legend on Right side (max 5-6 items)
 */
export function DashboardDonutChart({
  data,
  compareData,
  compareLabel,
  totalValue,
  totalLabel = "Total",
  innerRadius = 52,
  outerRadius = 72,
  className,
  colors = CHART_COLORS_CATEGORY,
  maxLegendItems = 6,
  format,
}: {
  data: ChartPoint[]
  compareData?: ChartPoint[]
  compareLabel?: string
  totalValue?: string | number
  totalLabel?: string
  innerRadius?: number
  outerRadius?: number
  className?: string
  colors?: string[]
  maxLegendItems?: number
  format?: "currency" | "compact" | "number" | "quantity"
}) {
  const valueFormatter = getFormatter(format)
  const sortedData = [...(data || [])].sort((a, b) => Number(b.value || 0) - Number(a.value || 0))
  const displayLegend = sortedData.slice(0, maxLegendItems)
  const sumTotal = sortedData.reduce((acc, item) => acc + Number(item.value || 0), 0)
  const displayedTotal = totalValue !== undefined ? String(totalValue) : formatCompact(sumTotal)

  const compareMap = new Map<string, number>()
  for (const item of compareData || []) {
    compareMap.set(String(item.label), Number(item.value || 0))
  }
  const hasComparison = Boolean(compareData && compareData.some(c => Number(c.value || 0) > 0))
  const alignedCompare = hasComparison
    ? sortedData
        .map((item, idx) => ({
          label: `${item.label} (${compareLabel || "Anterior"})`,
          value: compareMap.get(String(item.label)) || 0,
          fill: (item.fill as string) || colors[idx % colors.length],
        }))
        .filter(item => item.value > 0)
    : []

  if (sortedData.length === 0 || sumTotal <= 0) {
    return (
      <div className={cn("w-full my-auto min-h-[180px] flex items-center justify-center", className)}>
        <ChartEmptyState variant="donut" />
      </div>
    )
  }

  const effectiveInnerRadius = hasComparison ? Math.max(innerRadius, 56) : innerRadius
  const compareOuterRadius = effectiveInnerRadius - 4
  const compareInnerRadius = Math.max(compareOuterRadius - 9, 32)

  return (
    <div className={cn("flex flex-col sm:flex-row items-center justify-between gap-6 w-full my-auto", className)}>
      {/* Donut chart on Left */}
      <div className="relative shrink-0 flex items-center justify-center w-[160px] h-[160px]">
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-1">
          <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body leading-tight truncate max-w-[82px]">
            {totalLabel}
          </span>
          <span className={cn("font-extrabold text-brand-dark dark:text-dark-heading tracking-tight leading-tight mt-0.5 truncate max-w-[92px]", hasComparison ? "text-[14px]" : "text-[17px]")}>
            {displayedTotal}
          </span>
        </div>
        <ChartContainer config={config} className="w-[160px] h-[160px]">
          <PieChart>
            <Tooltip content={<CustomPieTooltip formatter={valueFormatter} />} />
            {hasComparison && alignedCompare.length > 0 && (
              <Pie
                data={alignedCompare}
                dataKey="value"
                nameKey="label"
                innerRadius={compareInnerRadius}
                outerRadius={compareOuterRadius}
                paddingAngle={2}
                stroke="none"
                cx="50%"
                cy="50%"
              >
                {alignedCompare.map((entry, index) => (
                  <Cell key={index} fill={entry.fill} fillOpacity={0.3} />
                ))}
              </Pie>
            )}
            <Pie
              data={sortedData}
              dataKey="value"
              nameKey="label"
              innerRadius={effectiveInnerRadius}
              outerRadius={outerRadius}
              paddingAngle={2}
              cx="50%"
              cy="50%"
            >
              {sortedData.map((entry, index) => (
                <Cell key={index} fill={(entry.fill as string) || colors[index % colors.length]} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
      </div>

      {/* Legend list on Right */}
      <div className="flex-1 w-full flex flex-col justify-center gap-2.5 min-w-0">
        {displayLegend.map((item, idx) => {
          const color = (item.fill as string) || colors[idx % colors.length]
          const currVal = Number(item.value || 0)
          const pct = sumTotal > 0 ? ((currVal / sumTotal) * 100).toFixed(0) : "0"
          const valFormatted = valueFormatter
            ? valueFormatter(currVal)
            : (typeof item.value === "number" ? item.value.toLocaleString("pt-BR") : item.value)
          const prevVal = hasComparison ? (compareMap.get(String(item.label)) || 0) : null
          const deltaPct = prevVal !== null
            ? (prevVal <= 0 ? (currVal > 0 ? 100 : 0) : Math.round(((currVal - prevVal) / prevVal) * 100))
            : null

          return (
            <div key={idx} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
                <span className="text-[12px] font-bold text-brand-dark dark:text-dark-heading truncate max-w-[110px]" title={String(item.label)}>
                  {item.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 text-right">
                <span className="text-[12px] font-bold text-brand-dark dark:text-dark-heading tabular-nums">
                  {valFormatted}
                </span>
                {deltaPct !== null ? (
                  <span
                    className={cn(
                      "text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                      deltaPct > 0 && "bg-brand-green-secondary text-brand-green",
                      deltaPct < 0 && "bg-[#fce6e5] text-[#cc4745]",
                      deltaPct === 0 && "bg-brand-gray/60 dark:bg-dark-border/60 text-brand-inactive-text dark:text-dark-body"
                    )}
                    title={prevVal !== null ? `${compareLabel || "Período anterior"}: ${valueFormatter ? valueFormatter(prevVal) : prevVal}` : undefined}
                  >
                    {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-brand-inactive-text dark:text-dark-body">
                    ({pct}%)
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Standard Horizontal Bar List for top items / rankings:
 * Title positioned ABOVE full-width bar, eliminating recharts whitespace margins and layout clipping
 */
export function HorizontalBarRankingList({
  items,
  colors = CHART_COLORS_VIVID,
  maxItems = 5,
  format,
  compareLabel,
  className,
}: {
  items: Array<{ label: string; value: number | string; previousValue?: number; subtitle?: string }>
  colors?: string[]
  maxItems?: number
  format?: "currency" | "compact" | "number" | "quantity"
  compareLabel?: string
  className?: string
}) {
  const valueFormatter = getFormatter(format)
  const displayItems = (items || []).slice(0, maxItems)
  const hasComparison = displayItems.some(i => i.previousValue !== undefined)
  const maxVal = Math.max(
    ...displayItems.flatMap(i => [Number(i.value) || 0, Number(i.previousValue) || 0]),
    1
  )
  const hasData = displayItems.length > 0 && displayItems.some(i => {
    const n = Number(i.value)
    const p = i.previousValue !== undefined ? Number(i.previousValue) : 0
    return (!Number.isNaN(n) && n !== 0) || (!Number.isNaN(p) && p !== 0)
  })

  if (!hasData) {
    return (
      <div className={cn("w-full my-auto", className)}>
        <ChartEmptyState variant="horizontal-bar" />
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col justify-center gap-3.5 w-full my-auto", className)}>
      {displayItems.map((item, index) => {
        const numVal = Number(item.value) || 0
        const prevVal = item.previousValue !== undefined ? Number(item.previousValue) || 0 : null
        const percentage = numVal > 0 ? Math.min(Math.max((numVal / maxVal) * 100, 4), 100) : 0
        const prevPercentage = prevVal !== null && prevVal > 0 ? Math.min(Math.max((prevVal / maxVal) * 100, 4), 100) : 0
        const color = colors[index % colors.length]
        const formattedVal = valueFormatter
          ? valueFormatter(numVal)
          : (typeof item.value === "number" ? item.value.toLocaleString("pt-BR") : item.value)
        const deltaPct = prevVal !== null
          ? (prevVal <= 0 ? (numVal > 0 ? 100 : 0) : Math.round(((numVal - prevVal) / prevVal) * 100))
          : null

        return (
          <div key={index} className="flex flex-col gap-1 w-full">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading truncate max-w-[60%]" title={item.label}>
                {item.label}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading tabular-nums">
                  {formattedVal}
                </span>
                {deltaPct !== null && (
                  <span
                    className={cn(
                      "text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums",
                      deltaPct > 0 && "bg-brand-green-secondary text-brand-green",
                      deltaPct < 0 && "bg-[#fce6e5] text-[#cc4745]",
                      deltaPct === 0 && "bg-brand-gray/60 dark:bg-dark-border/60 text-brand-inactive-text dark:text-dark-body"
                    )}
                    title={prevVal !== null ? `${compareLabel || "Período anterior"}: ${valueFormatter ? valueFormatter(prevVal) : prevVal}` : undefined}
                  >
                    {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="w-full h-2 bg-brand-border/60 dark:bg-dark-border/60 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${percentage}%`, backgroundColor: color }}
                />
              </div>
              {hasComparison && (
                <div
                  className="w-full h-1.5 bg-brand-border/35 dark:bg-dark-border/35 rounded-full overflow-hidden"
                  title={prevVal !== null ? `${compareLabel || "Período anterior"}: ${valueFormatter ? valueFormatter(prevVal) : prevVal}` : undefined}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${prevPercentage}%`, backgroundColor: color, opacity: 0.32 }}
                  />
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Legacy DashboardPieChart maintained for backwards compatibility */
export function DashboardPieChart({
  data,
  totalValue,
  totalLabel,
  half,
  innerRadius = 50,
  outerRadius = 70,
  className,
  showLegend = false,
  colors = CHART_COLORS_CATEGORY,
}: {
  data: ChartPoint[]
  totalValue?: string
  totalLabel?: string
  half?: boolean
  innerRadius?: number
  outerRadius?: number
  className?: string
  showLegend?: boolean
  colors?: string[]
}) {
  return (
    <DashboardDonutChart
      data={data}
      totalValue={totalValue}
      totalLabel={totalLabel}
      innerRadius={innerRadius}
      outerRadius={outerRadius}
      className={className}
      colors={colors}
      maxLegendItems={showLegend ? 6 : 0}
    />
  )
}
