import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import emptyBotanicalImg from '../../assets/images/empty_editorial_botanical_1798877238184.jpg';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { LIFEOS_CHART_COLORS, LIFEOS_CHART_COLORS_DARK } from '../../lib/theme';
import { useAppStore } from '../../store/useAppStore';
import type { EditorialTone } from './LifePrimitives';

/**
 * Reusable Luxury Burgundy × Modern Editorial Chart Suite for LifeOS.
 * Built on Recharts with live dark/light theming, custom editorial tooltips,
 * botanical empty states, loading skeletons, and tabular numerals.
 */

export function useEditorialChartTheme() {
  const themeMode = useAppStore((s) => s.preferences?.themeMode);
  const isDark = themeMode === 'dark';
  return {
    isDark,
    palette: isDark ? LIFEOS_CHART_COLORS_DARK : LIFEOS_CHART_COLORS,
    gridColor: isDark ? 'rgba(228, 205, 175, 0.08)' : 'rgba(59, 16, 27, 0.07)',
    tickColor: isDark ? '#b5989d' : '#7a5f65',
    axisColor: isDark ? 'rgba(228, 205, 175, 0.14)' : 'rgba(59, 16, 27, 0.12)',
    primary: isDark ? '#D7A6AD' : '#651C2B',
    secondary: isDark ? '#E4CDAF' : '#8E4655',
    sage: isDark ? '#BCC092' : '#767E4D',
    slate: isDark ? '#A2BAD0' : '#58748B',
    terracotta: isDark ? '#DFB07E' : '#B57640',
    lavender: isDark ? '#CBB8DA' : '#8B74A0',
  };
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

export const EditorialTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  unit?: string;
  valueFormatter?: (val: number | string, name?: string) => string;
}> = ({ active, payload, label, unit = '', valueFormatter }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg shadow-[#3b101b]/10 dark:shadow-black/50 min-w-[140px]">
      {label && (
        <p className="text-[11px] font-medium text-[var(--text-muted)] pb-1.5 mb-1.5 border-b border-[var(--border-subtle)]">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.dataKey || entry.name}-${idx}`} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || 'var(--brand-primary)' }}
              />
              <span className="truncate max-w-[130px]">{entry.name || entry.dataKey}</span>
            </span>
            <span className="font-mono-num font-semibold text-[var(--heading-color)] whitespace-nowrap">
              {valueFormatter && entry.value !== undefined
                ? valueFormatter(entry.value, entry.name)
                : `${entry.value ?? 0}${unit}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const ChartEmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}> = ({ title, description, actionLabel, onAction, compact = false }) => (
  <div className={`flex flex-col items-center justify-center text-center px-4 ${compact ? 'py-5 gap-2' : 'py-8 gap-3'}`}>
    <div className={`${compact ? 'w-20 h-14' : 'w-28 h-20'} overflow-hidden rounded-xl opacity-90 dark:opacity-75 dark:mix-blend-luminosity`}>
      <img
        src={emptyBotanicalImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal"
      />
    </div>
    <div className="space-y-1 max-w-xs">
      <p className="text-xs sm:text-[13px] font-medium text-[var(--heading-color)]">{title}</p>
      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{description}</p>
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="life-btn-secondary !py-1.5 !px-3 !text-[11px] mt-0.5"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ChartSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = 'h-60' }) => (
  <div className={`${heightClass} w-full rounded-xl bg-[var(--surface-sunken)]/70 animate-pulse flex items-end gap-2 p-4`}>
    {[35, 62, 48, 80, 55, 70, 42].map((h, i) => (
      <div
        key={i}
        className="flex-1 rounded-t-md bg-[var(--border-subtle)]"
        style={{ height: `${h}%` }}
      />
    ))}
  </div>
);

export const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  eyebrow?: string;
  controls?: React.ReactNode;
  footer?: React.ReactNode;
  tone?: EditorialTone;
  loading?: boolean;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  heightClass?: string;
  className?: string;
  children: React.ReactNode;
}> = ({
  title,
  subtitle,
  eyebrow,
  controls,
  footer,
  tone = 'white',
  loading = false,
  empty = false,
  emptyTitle = 'No activity recorded yet',
  emptyDescription = 'Log your first entry to unlock trends and visual insights.',
  emptyActionLabel,
  onEmptyAction,
  heightClass = 'h-64',
  className = '',
  children,
}) => {
  const toneClass = tone === 'white' ? '' : `editorial-${tone}`;
  return (
    <section
      className={`surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 ${toneClass} ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          {eyebrow && <p className="life-kicker">{eyebrow}</p>}
          <h2 className="font-display text-[17px] font-medium tracking-tight text-[var(--heading-color)] leading-snug">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>}
        </div>
        {controls && <div className="flex flex-wrap items-center gap-1.5 shrink-0">{controls}</div>}
      </div>

      <div className="flex-1 min-w-0">
        {loading ? (
          <ChartSkeleton heightClass={heightClass} />
        ) : empty ? (
          <ChartEmptyState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
          />
        ) : (
          children
        )}
      </div>

      {footer && (
        <div className="pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          {footer}
        </div>
      )}
    </section>
  );
};

export interface SeriesConfig {
  key: string;
  label: string;
  color?: string;
}

export const EditorialLineChart: React.FC<{
  data: Array<Record<string, string | number | null>>;
  xKey: string;
  series: SeriesConfig[];
  heightClass?: string;
  unit?: string;
  yDomain?: [number | 'auto', number | 'auto'];
  showLegend?: boolean;
  valueFormatter?: (val: number | string, name?: string) => string;
}> = ({ data, xKey, series, heightClass = 'h-60', unit = '', yDomain, showLegend = true, valueFormatter }) => {
  const theme = useEditorialChartTheme();
  return (
    <div className={`w-full ${heightClass}`} role="img" aria-label="Line chart visualization">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={theme.gridColor} />
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 11, fill: theme.tickColor }}
            axisLine={{ stroke: theme.axisColor }}
            tickLine={false}
          />
          <YAxis
            domain={yDomain}
            tick={{ fontSize: 11, fill: theme.tickColor }}
            axisLine={false}
            tickLine={false}
            width={36}
          />
          <Tooltip content={<EditorialTooltip unit={unit} valueFormatter={valueFormatter} />} />
          {showLegend && series.length > 1 && (
            <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
          )}
          {series.map((s, idx) => {
            const stroke = s.color || theme.palette[idx % theme.palette.length];
            return (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={stroke}
                strokeWidth={2.25}
                connectNulls
                dot={{ r: 3, strokeWidth: 0, fill: stroke }}
                activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export const EditorialAreaChart: React.FC<{
  data: Array<Record<string, string | number | null>>;
  xKey: string;
  series: SeriesConfig[];
  heightClass?: string;
  unit?: string;
  showLegend?: boolean;
  valueFormatter?: (val: number | string, name?: string) => string;
}> = ({ data, xKey, series, heightClass = 'h-60', unit = '', showLegend = true, valueFormatter }) => {
  const theme = useEditorialChartTheme();
  const gradId = useMemo(() => `lifeArea_${series.map((s) => s.key).join('_').replace(/[^a-zA-Z0-9]/g, '')}`, [series]);
  return (
    <div className={`w-full ${heightClass}`} role="img" aria-label="Area chart visualization">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
          <defs>
            {series.map((s, idx) => {
              const color = s.color || theme.palette[idx % theme.palette.length];
              return (
                <linearGradient key={s.key} id={`${gradId}_${idx}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={theme.isDark ? 0.34 : 0.24} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.01} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={theme.gridColor} />
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 11, fill: theme.tickColor }}
            axisLine={{ stroke: theme.axisColor }}
            tickLine={false}
          />
          <YAxis tick={{ fontSize: 11, fill: theme.tickColor }} axisLine={false} tickLine={false} width={36} />
          <Tooltip content={<EditorialTooltip unit={unit} valueFormatter={valueFormatter} />} />
          {showLegend && series.length > 1 && (
            <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
          )}
          {series.map((s, idx) => {
            const color = s.color || theme.palette[idx % theme.palette.length];
            return (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={color}
                strokeWidth={2.2}
                fill={`url(#${gradId}_${idx})`}
                connectNulls
              />
            );
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const EditorialBarChart: React.FC<{
  data: Array<Record<string, string | number | null>>;
  xKey: string;
  series: SeriesConfig[];
  heightClass?: string;
  unit?: string;
  showLegend?: boolean;
  valueFormatter?: (val: number | string, name?: string) => string;
}> = ({ data, xKey, series, heightClass = 'h-60', unit = '', showLegend = true, valueFormatter }) => {
  const theme = useEditorialChartTheme();
  return (
    <div className={`w-full ${heightClass}`} role="img" aria-label="Bar chart visualization">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 2 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={theme.gridColor} />
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 11, fill: theme.tickColor }}
            axisLine={{ stroke: theme.axisColor }}
            tickLine={false}
          />
          <YAxis tick={{ fontSize: 11, fill: theme.tickColor }} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
          <Tooltip cursor={{ fill: theme.isDark ? 'rgba(228,205,175,0.05)' : 'rgba(59,16,27,0.035)' }} content={<EditorialTooltip unit={unit} valueFormatter={valueFormatter} />} />
          {showLegend && series.length > 1 && (
            <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
          )}
          {series.map((s, idx) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color || theme.palette[idx % theme.palette.length]}
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const EditorialStackedBarChart: React.FC<{
  data: Array<Record<string, string | number | null>>;
  xKey: string;
  series: SeriesConfig[];
  heightClass?: string;
  unit?: string;
  showLegend?: boolean;
  valueFormatter?: (val: number | string, name?: string) => string;
}> = ({ data, xKey, series, heightClass = 'h-60', unit = '', showLegend = true, valueFormatter }) => {
  const theme = useEditorialChartTheme();
  return (
    <div className={`w-full ${heightClass}`} role="img" aria-label="Stacked bar chart visualization">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 2 }}>
          <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={theme.gridColor} />
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 11, fill: theme.tickColor }}
            axisLine={{ stroke: theme.axisColor }}
            tickLine={false}
          />
          <YAxis tick={{ fontSize: 11, fill: theme.tickColor }} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
          <Tooltip cursor={{ fill: theme.isDark ? 'rgba(228,205,175,0.05)' : 'rgba(59,16,27,0.035)' }} content={<EditorialTooltip unit={unit} valueFormatter={valueFormatter} />} />
          {showLegend && (
            <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
          )}
          {series.map((s, idx) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId="stack"
              fill={s.color || theme.palette[idx % theme.palette.length]}
              radius={idx === series.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={38}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface DonutDatum {
  name: string;
  value: number;
  color?: string;
}

export const EditorialDonutChart: React.FC<{
  data: DonutDatum[];
  centerValue: React.ReactNode;
  centerLabel?: string;
  heightClass?: string;
  unit?: string;
  valueFormatter?: (val: number) => string;
  horizontalLegend?: boolean;
}> = ({
  data,
  centerValue,
  centerLabel,
  heightClass = 'h-52',
  unit = '',
  valueFormatter,
  horizontalLegend = false,
}) => {
  const theme = useEditorialChartTheme();
  const filtered = data.filter((d) => d.value > 0);
  const total = filtered.reduce((acc, d) => acc + d.value, 0);

  return (
    <div className={`flex ${horizontalLegend ? 'flex-col' : 'flex-col sm:flex-row'} items-center gap-4`}>
      <div className={`relative w-full ${horizontalLegend ? heightClass : 'sm:w-[54%] ' + heightClass} shrink-0`} role="img" aria-label="Donut breakdown chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={filtered}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="86%"
              paddingAngle={2.5}
              stroke="none"
            >
              {filtered.map((entry, idx) => (
                <Cell key={`${entry.name}-${idx}`} fill={entry.color || theme.palette[idx % theme.palette.length]} />
              ))}
            </Pie>
            <Tooltip
              content={
                <EditorialTooltip
                  unit={unit}
                  valueFormatter={(v) => (valueFormatter ? valueFormatter(Number(v)) : `${v}${unit}`)}
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="font-mono-num text-lg sm:text-xl font-semibold tracking-tight text-[var(--heading-color)] leading-none">
            {centerValue}
          </span>
          {centerLabel && (
            <span className="text-[11px] text-[var(--text-muted)] mt-1 truncate max-w-[110px]">
              {centerLabel}
            </span>
          )}
        </div>
      </div>

      <ul className={`w-full ${horizontalLegend ? 'grid grid-cols-2 gap-x-4 gap-y-1.5' : 'space-y-2'} text-xs min-w-0`}>
        {filtered.slice(0, 6).map((item, idx) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          const swatch = item.color || theme.palette[idx % theme.palette.length];
          return (
            <li key={`${item.name}-${idx}`} className="flex items-center justify-between gap-2 min-w-0">
              <span className="flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: swatch }} />
                <span className="text-[var(--text-secondary)] truncate">{item.name}</span>
              </span>
              <span className="font-mono-num text-[11px] text-[var(--heading-color)] font-medium whitespace-nowrap shrink-0">
                {pct}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export interface RadarDatum {
  subject: string;
  value: number;
  secondary?: number;
  fullMark?: number;
}

export const EditorialRadarChart: React.FC<{
  data: RadarDatum[];
  primaryLabel?: string;
  secondaryLabel?: string;
  heightClass?: string;
}> = ({ data, primaryLabel = 'Current', secondaryLabel, heightClass = 'h-60' }) => {
  const theme = useEditorialChartTheme();
  return (
    <div className={`w-full ${heightClass}`} role="img" aria-label="Domain balance radar chart">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke={theme.gridColor} />
          <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: theme.tickColor }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name={primaryLabel}
            dataKey="value"
            stroke={theme.primary}
            strokeWidth={2}
            fill={theme.primary}
            fillOpacity={theme.isDark ? 0.28 : 0.2}
          />
          {secondaryLabel && (
            <Radar
              name={secondaryLabel}
              dataKey="secondary"
              stroke={theme.sage}
              strokeWidth={1.8}
              fill={theme.sage}
              fillOpacity={0.14}
            />
          )}
          <Tooltip content={<EditorialTooltip unit="%" />} />
          {secondaryLabel && <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} />}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface HeatmapCell {
  date: string;
  count: number;
  label?: string;
}

export const EditorialHeatmap: React.FC<{
  cells: HeatmapCell[];
  maxCount?: number;
  unit?: string;
  columnsClass?: string;
  onCellClick?: (cell: HeatmapCell) => void;
}> = ({ cells, maxCount, unit = 'logged', columnsClass = 'grid-cols-7', onCellClick }) => {
  const computedMax = maxCount || Math.max(1, ...cells.map((c) => c.count));

  const levelClass = (count: number) => {
    if (count <= 0) return 'bg-[var(--surface-sunken)] border border-[var(--border-subtle)]';
    const ratio = count / computedMax;
    if (ratio >= 0.78) return 'bg-[var(--wine-maroon)] dark:bg-[var(--blush-pink)]';
    if (ratio >= 0.52) return 'bg-[var(--dusty-rose)] dark:bg-[var(--blush-pink)]/75';
    if (ratio >= 0.28) return 'bg-[var(--blush-pink)] dark:bg-[var(--blush-pink)]/45';
    return 'bg-[var(--blush-pink)]/45 dark:bg-[var(--blush-pink)]/25';
  };

  return (
    <div className="space-y-2.5">
      <div className={`grid ${columnsClass} gap-1.5`} role="grid" aria-label="Consistency heatmap">
        {cells.map((cell) => {
          const title = cell.label || `${formatDate(cell.date)}: ${cell.count} ${unit}`;
          return (
            <button
              key={cell.date}
              type="button"
              title={title}
              aria-label={title}
              onClick={() => onCellClick?.(cell)}
              className={`aspect-square rounded-[6px] transition-transform duration-150 hover:scale-110 ${levelClass(cell.count)}`}
            />
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span className="font-mono-num">{cells[0] ? formatDate(cells[0].date) : ''}</span>
        <div className="flex items-center gap-1">
          <span>Less</span>
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)]" />
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--blush-pink)]/45 dark:bg-[var(--blush-pink)]/25" />
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--blush-pink)] dark:bg-[var(--blush-pink)]/45" />
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--dusty-rose)] dark:bg-[var(--blush-pink)]/75" />
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--wine-maroon)] dark:bg-[var(--blush-pink)]" />
          <span>More</span>
        </div>
        <span className="font-mono-num">{cells[cells.length - 1] ? formatDate(cells[cells.length - 1].date) : ''}</span>
      </div>
    </div>
  );
};

export const SparklineMini: React.FC<{
  data: Array<{ value: number }>;
  color?: string;
  height?: number;
}> = ({ data, color, height = 34 }) => {
  const theme = useEditorialChartTheme();
  const stroke = color || theme.primary;
  if (data.length === 0) return null;
  return (
    <div style={{ height }} className="w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line type="monotone" dataKey="value" stroke={stroke} strokeWidth={1.8} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface TimelineItem {
  id: string;
  time: string;
  endTime?: string;
  title: string;
  meta?: string;
  completed?: boolean;
  tone?: 'brand' | 'sage' | 'slate' | 'amber' | 'rose';
}

export const EditorialTimeline: React.FC<{
  items: TimelineItem[];
  onToggle?: (item: TimelineItem) => void;
  emptyText?: string;
}> = ({ items, onToggle, emptyText = 'Nothing scheduled for this day.' }) => {
  if (items.length === 0) {
    return (
      <p className="text-xs text-[var(--text-muted)] py-6 text-center">{emptyText}</p>
    );
  }
  const dotColor = (tone?: TimelineItem['tone']) => {
    if (tone === 'sage') return 'bg-[var(--accent-sage)]';
    if (tone === 'slate') return 'bg-[var(--accent-sky)]';
    if (tone === 'amber') return 'bg-[var(--accent-amber)]';
    if (tone === 'rose') return 'bg-[var(--accent-rose)]';
    return 'bg-[var(--brand-primary)]';
  };

  return (
    <ol className="relative space-y-0.5">
      {items.map((item, idx) => (
        <li key={item.id} className="group flex items-stretch gap-3">
          <div className="w-12 pt-1.5 text-right shrink-0">
            <span className="font-mono-num text-[11px] font-medium text-[var(--text-muted)]">
              {item.time}
            </span>
          </div>
          <div className="relative flex flex-col items-center shrink-0">
            <span className={`mt-2.5 h-2 w-2 rounded-full ${item.completed ? 'bg-[var(--accent-sage)]' : dotColor(item.tone)}`} />
            {idx < items.length - 1 && (
              <span className="w-px flex-1 bg-[var(--border-subtle)] my-1" />
            )}
          </div>
          <div className="flex-1 min-w-0 pb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className={`text-[13px] font-medium truncate ${item.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--heading-color)]'}`}>
                {item.title}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {item.endTime ? `${item.time}–${item.endTime}` : item.time}
                {item.meta ? ` · ${item.meta}` : ''}
              </p>
            </div>
            {onToggle && (
              <button
                type="button"
                onClick={() => onToggle(item)}
                aria-label={item.completed ? `Mark ${item.title} incomplete` : `Complete ${item.title}`}
                className={`mt-1 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  item.completed
                    ? 'bg-[var(--accent-sage)] border-[var(--accent-sage)] text-white'
                    : 'border-[var(--border-strong)] text-transparent hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]'
                }`}
              >
                <Check className="h-3 w-3" />
              </button>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
};

export const EditorialMiniCalendar: React.FC<{
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  markedDates: Set<string>;
}> = ({ selectedDate, onSelectDate, markedDates }) => {
  const today = getTodayIsoIst();
  const [cursor, setCursor] = useState(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return new Date(Date.UTC(y || 2027, (m || 1) - 1, 1));
  });

  const year = cursor.getUTCFullYear();
  const month = cursor.getUTCMonth();
  const monthLabel = cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const firstDow = (cursor.getUTCDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  const cells: Array<{ iso: string | null; day: number | null }> = [];
  for (let i = 0; i < firstDow; i++) cells.push({ iso: null, day: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ iso, day: d });
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="font-display text-sm font-medium text-[var(--heading-color)]">{monthLabel}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setCursor(new Date(Date.UTC(year, month - 1, 1)))}
            aria-label="Previous month"
            className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--heading-color)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(Date.UTC(year, month + 1, 1)))}
            aria-label="Next month"
            className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--heading-color)]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="text-[10px] font-medium text-[var(--text-muted)] py-1">
            {d}
          </span>
        ))}
        {cells.map((c, idx) => {
          if (!c.iso || !c.day) return <span key={`e-${idx}`} />;
          const isSelected = c.iso === selectedDate;
          const isToday = c.iso === today;
          const hasMark = markedDates.has(c.iso);
          return (
            <button
              key={c.iso}
              type="button"
              onClick={() => onSelectDate(c.iso!)}
              className={`relative h-7 rounded-lg font-mono-num text-[11px] flex flex-col items-center justify-center transition-colors ${
                isSelected
                  ? 'bg-brand font-semibold'
                  : isToday
                    ? 'bg-[var(--accent-lavender-soft)] text-[var(--brand-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <span>{c.day}</span>
              {hasMark && (
                <span
                  className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                    isSelected ? 'bg-[var(--champagne)]' : 'bg-[var(--dusty-rose)] dark:bg-[var(--blush-pink)]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
