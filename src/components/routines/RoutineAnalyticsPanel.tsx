import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { ROUTINE_DOMAIN_META, type RoutineDomain } from '../../lib/routineEngine';
import { LIFEOS_BRAND, resolveBrandPrimary } from '../../lib/theme';
import { useAppStore } from '../../store/useAppStore';
import { DateInput } from '../ui/DateTimeInputs';
import { EditorialTooltip } from '../ui/LifeCharts';
import type { RoutineAnalyticsResponse } from './routineTypes';

interface Props {
  hideSensitiveMetrics: boolean;
  onToggleHideSensitive: (next: boolean) => Promise<void>;
}

const DOMAIN_OPTIONS = Object.keys(ROUTINE_DOMAIN_META) as RoutineDomain[];

export const RoutineAnalyticsPanel: React.FC<Props> = ({
  hideSensitiveMetrics,
  onToggleHideSensitive,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const preferences = useAppStore((s) => s.preferences);
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [data, setData] = useState<RoutineAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Add progress milestone form
  const [domain, setDomain] = useState<RoutineDomain>('fitness');
  const [label, setLabel] = useState('');
  const [valueNum, setValueNum] = useState('');
  const [unit, setUnit] = useState('');
  const [valueText, setValueText] = useState('');
  const [date, setDate] = useState(getTodayIsoIst());
  const [isSensitive, setIsSensitive] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/routine-engine/analytics?range=${range}&date=${getTodayIsoIst()}`);
      if (res.ok) {
        setData((await res.json()) as RoutineAnalyticsResponse);
      }
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await authFetch('/api/routine-engine/export');
      if (!res.ok) {
        pushToast('Could not export routine data.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-routine-export-${formatDate(getTodayIsoIst())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Routine JSON exported.', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleAddMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const res = await authFetch('/api/routine-engine/metrics', {
      method: 'POST',
      body: JSON.stringify({
        domain,
        metricKey: 'milestone',
        label: label.trim(),
        valueNum: valueNum ? Number(valueNum) : null,
        unit: unit.trim(),
        valueText: valueText.trim(),
        date,
        isSensitive,
      }),
    });
    if (res.ok) {
      setLabel('');
      setValueNum('');
      setUnit('');
      setValueText('');
      pushToast('Milestone saved.', 'success');
      loadAnalytics();
    } else {
      pushToast('Could not save milestone.', 'error');
    }
  };

  const primaryColor = resolveBrandPrimary(preferences?.primaryColor, preferences?.themeMode === 'dark');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
          {(['7d', '30d'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                range === r ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'
              }`}
            >
              {r === '7d' ? 'Last 7 days' : 'Last 30 days'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await onToggleHideSensitive(!hideSensitiveMetrics);
              loadAnalytics();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200"
          >
            {hideSensitiveMetrics ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {hideSensitiveMetrics ? 'Show sensitive metrics' : 'Hide sensitive metrics'}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting...' : 'Export JSON'}
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-xs text-stone-500">
          Loading routine trends...
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Skincare consistency</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.skincareConsistencyPct}%</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Haircare sessions</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.hairWashCount}</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Yoga minutes</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.yogaMinutes}m</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Workouts logged</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.workoutSessions}</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Kathak hours</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.kathakHours}h</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Editing sessions</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.editingSessions}</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Reading minutes</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.readingMinutes}m</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5">
              <p className="text-[11px] text-stone-500">Journaling consistency</p>
              <p className="font-mono-num text-lg font-semibold mt-0.5">{data.indicators.journalingConsistencyPct}%</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2">
              <h3 className="text-sm font-semibold">Daily completions (Full & Minimum wins)</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#78716c' }} interval={range === '30d' ? 4 : 0} />
                    <YAxis tick={{ fontSize: 10, fill: '#78716c' }} width={24} allowDecimals={false} />
                    <Tooltip content={<EditorialTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="completed" name="Full" stackId="a" fill={primaryColor} radius={[0, 0, 0, 0]} />
                    <Bar dataKey="minimum" name="Minimum" stackId="a" fill={LIFEOS_BRAND.terracotta} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="skipped" name="Rest/Skip" fill={LIFEOS_BRAND.champagne} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2">
              <h3 className="text-sm font-semibold">Energy, sleep quality & stress trend</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#78716c' }} interval={range === '30d' ? 4 : 0} />
                    <YAxis domain={[0, 5]} tick={{ fontSize: 10, fill: '#78716c' }} width={24} />
                    <Tooltip content={<EditorialTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="energy" name="Energy" stroke={primaryColor} strokeWidth={2} connectNulls />
                    <Line type="monotone" dataKey="sleepQuality" name="Sleep" stroke={LIFEOS_BRAND.mutedSage} strokeWidth={2} connectNulls />
                    <Line type="monotone" dataKey="stress" name="Stress" stroke={LIFEOS_BRAND.dustyRose} strokeWidth={1.8} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Domain consistency breakdown */}
          {data.domainConsistency.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold">Consistency by domain ({formatDate(data.startDate)} – {formatDate(data.endDate)})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {data.domainConsistency.map((dc) => {
                  const meta = ROUTINE_DOMAIN_META[dc.domain as RoutineDomain];
                  return (
                    <div key={dc.domain} className="rounded-lg border border-stone-200/80 dark:border-stone-800 p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-medium capitalize">{meta?.shortLabel || dc.domain}</span>
                        <span className="font-mono-num text-stone-500">{dc.consistencyPct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${dc.consistencyPct}%` }} />
                      </div>
                      <p className="text-[11px] text-stone-500">
                        {dc.full} full · {dc.minimum} minimum · {dc.skipped} rest/skip · {dc.minutes}m
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Skin & scalp observation log (hidden when sensitive metrics hidden) */}
          {!hideSensitiveMetrics && data.symptomTrend.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold">Skin, scalp & hair fall observation log</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-100 dark:border-stone-800 text-stone-500">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Skin</th>
                      <th className="py-2 pr-3 font-medium">Scalp</th>
                      <th className="py-2 font-medium">Hair fall</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {data.symptomTrend.slice(-10).reverse().map((s) => (
                      <tr key={s.date}>
                        <td className="py-2 pr-3 font-mono-num text-stone-500">{s.label}</td>
                        <td className="py-2 pr-3">{s.skinCondition || '—'}</td>
                        <td className="py-2 pr-3">{s.scalpCondition || '—'}</td>
                        <td className="py-2">{s.hairFallPerception || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Flexibility & strength milestones CRUD */}
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
            <h3 className="text-sm font-semibold">Strength, flexibility & personal milestones</h3>
            <form onSubmit={handleAddMetric} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as RoutineDomain)}
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
              >
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d} value={d}>{ROUTINE_DOMAIN_META[d].shortLabel}</option>
                ))}
              </select>
              <input
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Milestone (e.g. Toe touch stretch)"
                className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <input
                value={valueNum}
                onChange={(e) => setValueNum(e.target.value)}
                type="number"
                step="0.5"
                placeholder="Value"
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num"
              />
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Unit (kg / sec)"
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
              />
              <DateInput
                value={date}
                onChange={setDate}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs"
              />
              <input
                value={valueText}
                onChange={(e) => setValueText(e.target.value)}
                placeholder="Note (e.g. felt steadier today)"
                className="sm:col-span-4 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 dark:text-stone-400">
                <input type="checkbox" checked={isSensitive} onChange={(e) => setIsSensitive(e.target.checked)} />
                Sensitive
              </label>
              <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand px-3 py-2 text-white font-medium">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>

            {data.metrics.length === 0 ? (
              <p className="text-xs text-stone-500 py-2">No milestones recorded yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {data.metrics.map((m) => (
                  <li key={m.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-stone-900 dark:text-stone-100">
                        {m.label}
                        {m.valueNum ? ` — ${m.valueNum} ${m.unit}` : ''}
                      </p>
                      <p className="text-[11px] text-stone-500 capitalize">
                        {m.domain}{m.valueText ? ` · ${m.valueText}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-[11px] text-stone-400">{formatDate(m.date)}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/routine-engine/metrics/${m.id}`, { method: 'DELETE' });
                          loadAnalytics();
                        }}
                        className="text-stone-400 hover:text-red-500"
                        aria-label="Delete milestone"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-[11px] text-stone-500 rounded-lg border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 px-3 py-2">
            {data.disclaimer}
          </p>
        </>
      ) : null}
    </div>
  );
};
