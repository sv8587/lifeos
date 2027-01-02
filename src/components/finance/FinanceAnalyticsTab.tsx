import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { COLLEGE_ACADEMIC_YEARS, formatMoney } from '../../lib/financeHelpers';
import type { FinanceOverviewPayload } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
}

interface AnalyticsRes {
  avgMonthlySpend: number;
  totalYearSpend: number;
  essentialTotal: number;
  discretionaryTotal: number;
  highestCategory: { category: string; total: number } | null;
  lowestCategory: { category: string; total: number } | null;
  rankedCategories: Array<{ category: string; total: number }>;
  monthlySeries: Array<{ month: string; label: string; expense: number; count: number }>;
  collegeTotals: FinanceOverviewPayload['collegeTotals'];
  largePurchaseImpact: { count: number; total: number; includedCount: number; includedTotal: number };
  observations: FinanceOverviewPayload['observations'];
}

export const FinanceAnalyticsTab: React.FC<Props> = ({ data, currency }) => {
  const [year, setYear] = useState(data.month.slice(0, 4));
  const [academicYear, setAcademicYear] = useState('');
  const [category, setCategory] = useState('');
  const [expenseType, setExpenseType] = useState('');
  const [analytics, setAnalytics] = useState<AnalyticsRes | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ month: data.month, year });
    if (academicYear) qs.set('academicYear', academicYear);
    if (category) qs.set('category', category);
    if (expenseType) qs.set('expenseType', expenseType);
    let active = true;
    authFetch(`/api/finance/analytics?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setAnalytics(json);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [data.month, year, academicYear, category, expenseType]);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="life-card p-4 flex flex-wrap items-center gap-2.5">
        <select value={year} onChange={(e) => setYear(e.target.value)} className="life-input text-xs py-1.5">
          {['2025', '2026', '2027', '2028'].map((y) => <option key={y} value={y}>Year {y}</option>)}
        </select>
        <select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className="life-input text-xs py-1.5">
          <option value="">All Academic Years</option>
          {COLLEGE_ACADEMIC_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="life-input text-xs py-1.5">
          <option value="">All Categories</option>
          {data.categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={expenseType} onChange={(e) => setExpenseType(e.target.value)} className="life-input text-xs py-1.5">
          <option value="">Essential + Discretionary</option>
          <option value="essential">Essential Only</option>
          <option value="discretionary">Discretionary Only</option>
        </select>
      </div>

      {!analytics ? (
        <div className="life-card p-8 text-center text-xs text-[var(--text-muted)]">Loading analytics...</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="life-card p-4 space-y-1">
              <p className="text-[11px] text-[var(--text-muted)]">Total Spend ({year})</p>
              <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">{formatMoney(analytics.totalYearSpend, currency)}</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Filtered everyday expenses</p>
            </div>
            <div className="life-card p-4 space-y-1">
              <p className="text-[11px] text-[var(--text-muted)]">Average Monthly Spend</p>
              <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">{formatMoney(analytics.avgMonthlySpend, currency)}</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Across populated months</p>
            </div>
            <div className="life-card p-4 space-y-1">
              <p className="text-[11px] text-[var(--text-muted)]">Highest Category</p>
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{analytics.highestCategory?.category || '—'}</p>
              <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                {analytics.highestCategory ? formatMoney(analytics.highestCategory.total, currency) : 'No spend recorded'}
              </p>
            </div>
            <div className="life-card p-4 space-y-1">
              <p className="text-[11px] text-[var(--text-muted)]">Essential vs Discretionary</p>
              <p className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                {formatMoney(analytics.essentialTotal, currency)} / {formatMoney(analytics.discretionaryTotal, currency)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">Split-adjusted totals</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="life-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">12-Month Expenditure ({year})</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.monthlySeries}>
                    <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(v: unknown) => formatMoney(Number(v), currency)}
                    />
                    <Bar dataKey="expense" name="Spent" fill="var(--brand-primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="life-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">College & Hometown Travel Rollup</h3>
              <div className="space-y-2.5">
                {analytics.collegeTotals.years.map((y) => (
                  <div key={y.academicYear} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-xs space-y-1">
                    <div className="flex justify-between font-medium text-[var(--text-primary)]">
                      <span>{y.academicYear}</span>
                      <span className="font-mono-num">{formatMoney(y.combinedNoDoubleCount, currency)}</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
                      College excl. travel: {formatMoney(y.collegeExcludingTravel, currency)} · Flights: {formatMoney(y.travelTabTotal > 0 ? y.travelTabTotal : y.travelInCollegeLedger, currency)}
                    </p>
                  </div>
                ))}
                <div className="rounded-lg border border-[var(--border-subtle)] p-3 text-xs flex justify-between">
                  <span className="text-[var(--text-secondary)]">Large purchases ({year}): {analytics.largePurchaseImpact.count} item(s)</span>
                  <span className="font-mono-num text-[var(--text-primary)]">{formatMoney(analytics.largePurchaseImpact.total, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="life-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Data-Backed Observations</h3>
            <div className="space-y-2">
              {analytics.observations.map((obs) => (
                <div key={obs.id} className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-xs">
                  {obs.tone === 'warning' ? (
                    <AlertCircle className="h-4 w-4 text-[var(--accent-amber)] shrink-0 mt-0.5" />
                  ) : obs.tone === 'positive' ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--accent-sage)] shrink-0 mt-0.5" />
                  ) : (
                    <Info className="h-4 w-4 text-[var(--accent-lavender)] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{obs.title}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{obs.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
