import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, RefreshCw, Target } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import type { SupportedLanguage } from '../../lib/languageCurriculum';
import { formatDate } from '../../lib/dateTimeFormat';

type RangeKey = '7d' | '30d' | '90d' | '365d';

interface AnalyticsResponse {
  range: RangeKey;
  startDate: string;
  today: string;
  byLanguage: Array<{
    language: SupportedLanguage;
    minutes: number;
    hours: number;
    vocabTotal: number;
    vocabMastered: number;
    dueCards: number;
    lessonsCompleted: number;
    lessonsNeedsRevision: number;
    avgQuizPct: number | null;
    color: string;
  }>;
  trend: Array<{ label: string; minutes: number }>;
  skillBreakdown: Array<{ skill: string; minutes: number }>;
  needsAttention: Array<{ language: SupportedLanguage; dueCards: number; lessonsNeedsRevision: number }>;
  weeklyReport: {
    weekStart: string;
    weekMinutes: number;
    whatLearned: string[];
    whatRevised: string[];
    whatStruggled: string[];
    nextWeek: string[];
  };
}

const RANGES: Array<{ id: RangeKey; label: string }> = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: '365d', label: '1 year' },
];

export const LanguageAnalyticsPanel: React.FC<{ onOpenLanguage: (lang: SupportedLanguage) => void }> = ({
  onOpenLanguage,
}) => {
  const [range, setRange] = useState<RangeKey>('30d');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    authFetch(`/api/language-hub/analytics?range=${range}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (json) setData(json);
        else setError('Could not load language analytics.');
      })
      .catch(() => {
        if (active) setError('Network hiccup loading analytics. Please switch tabs or refresh.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">Language Analytics</h2>
          <p className="text-xs text-stone-500">
            Progress trends, skill balance, vocabulary retention, and weekly learning report.
          </p>
        </div>
        <div className="flex items-center rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                range === r.id
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-xs text-stone-500">
          Loading analytics...
        </div>
      ) : data ? (
        <>
          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Practice trend (minutes)</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.18)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} stroke="var(--border-subtle)" />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} stroke="var(--border-subtle)" allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        fontSize: 12,
                        borderRadius: 8,
                        backgroundColor: 'var(--surface-elevated)',
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <Area type="monotone" dataKey="minutes" stroke="#a78bfa" fill="#a78bfa" fillOpacity={0.14} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Minutes by language</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byLanguage} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,113,108,0.18)" />
                    <XAxis dataKey="language" tick={{ fontSize: 11 }} stroke="#a8a29e" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#a8a29e" allowDecimals={false} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e7e5e4' }} />
                    <Bar dataKey="minutes" radius={[6, 6, 0, 0]}>
                      {data.byLanguage.map((entry) => (
                        <Cell key={entry.language} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Table breakdown + Skill mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 overflow-x-auto">
              <h3 className="text-sm font-semibold mb-3">Language breakdown</h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-stone-500 border-b border-stone-200 dark:border-stone-800">
                    <th className="py-2 pr-3 font-medium">Language</th>
                    <th className="py-2 px-2 font-medium">Hours</th>
                    <th className="py-2 px-2 font-medium">Lessons</th>
                    <th className="py-2 px-2 font-medium">Vocab</th>
                    <th className="py-2 px-2 font-medium">Due</th>
                    <th className="py-2 pl-2 font-medium">Quiz avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {data.byLanguage.map((row) => (
                    <tr key={row.language} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => onOpenLanguage(row.language)}
                          className="font-medium text-stone-900 dark:text-stone-100 hover:text-brand"
                        >
                          {row.language}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num">{row.hours}h</td>
                      <td className="py-2.5 px-2 font-mono-num">{row.lessonsCompleted}</td>
                      <td className="py-2.5 px-2 font-mono-num">
                        {row.vocabMastered}/{row.vocabTotal}
                      </td>
                      <td className="py-2.5 px-2 font-mono-num">
                        <span className={row.dueCards >= 5 ? 'text-amber-600 font-semibold' : ''}>{row.dueCards}</span>
                      </td>
                      <td className="py-2.5 pl-2 font-mono-num">
                        {row.avgQuizPct !== null ? `${row.avgQuizPct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-4 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Skill distribution</h3>
              {data.skillBreakdown.length === 0 ? (
                <p className="text-xs text-stone-500">Log practice sessions to see your skill mix.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {data.skillBreakdown.slice(0, 7).map((s) => {
                    const max = data.skillBreakdown[0]?.minutes || 1;
                    const pct = Math.max(6, Math.round((s.minutes / max) * 100));
                    return (
                      <li key={s.skill} className="space-y-1">
                        <div className="flex justify-between capitalize">
                          <span className="text-stone-700 dark:text-stone-300">{s.skill}</span>
                          <span className="font-mono-num text-stone-500">{s.minutes}m</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                          <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Deterministic Weekly Learning Report */}
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Weekly Learning Report</h3>
                <p className="text-[11px] text-stone-500">
                  Since {formatDate(data.weeklyReport.weekStart)} · {data.weeklyReport.weekMinutes} min logged across all languages
                </p>
              </div>
              {data.needsAttention.length > 0 && (
                <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                  Needs attention: {data.needsAttention.map((n) => n.language).join(', ')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 p-3.5 space-y-1.5">
                <p className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> What you learned
                </p>
                {data.weeklyReport.whatLearned.length === 0 ? (
                  <p className="text-stone-500">No new lessons or cards logged yet this week.</p>
                ) : (
                  <ul className="space-y-1 text-stone-600 dark:text-stone-400">
                    {data.weeklyReport.whatLearned.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 p-3.5 space-y-1.5">
                <p className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 text-blue-600" /> What you revised
                </p>
                {data.weeklyReport.whatRevised.length === 0 ? (
                  <p className="text-stone-500">No flashcard reviews or quizzes yet this week.</p>
                ) : (
                  <ul className="space-y-1 text-stone-600 dark:text-stone-400">
                    {data.weeklyReport.whatRevised.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 p-3.5 space-y-1.5">
                <p className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-600" /> What you struggled with
                </p>
                {data.weeklyReport.whatStruggled.length === 0 ? (
                  <p className="text-stone-500">Nothing flagged as difficult this week.</p>
                ) : (
                  <ul className="space-y-1 text-stone-600 dark:text-stone-400">
                    {data.weeklyReport.whatStruggled.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 p-3.5 space-y-1.5">
                <p className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-brand" /> Next week focus
                </p>
                <ul className="space-y-1 text-stone-600 dark:text-stone-400">
                  {data.weeklyReport.nextWeek.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </>
      ) : error ? (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-xs text-stone-500">
          {error}
        </div>
      ) : null}
    </div>
  );
};
