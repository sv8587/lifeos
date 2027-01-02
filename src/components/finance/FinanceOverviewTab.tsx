import React from 'react';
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
import { AlertCircle, ArrowRight, CheckCircle2, Info, Plus, Upload } from 'lucide-react';
import { formatMoney } from '../../lib/financeHelpers';
import { ProgressBar } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload, FinanceTabId } from './FinanceTypes';

const CHART_COLORS = [
  'var(--brand-primary)',
  'var(--accent-sage)',
  'var(--accent-amber)',
  'var(--accent-rose)',
  '#7c9eb2',
  '#9c89b8',
  '#81b29a',
  '#e07a5f',
];

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onNavigateTab: (tab: FinanceTabId) => void;
  onQuickAddExpense: () => void;
  onOpenImport: () => void;
}

export const FinanceOverviewTab: React.FC<Props> = ({
  data,
  currency,
  onNavigateTab,
  onQuickAddExpense,
  onOpenImport,
}) => {
  const { summary, budgetUtilization, monthlySeries, collegeTotals, netWorth, observations, dataGaps } = data;
  const essentialTotal = summary.essentialSpend;
  const discretionaryTotal = summary.discretionarySpend;
  const splitSum = essentialTotal + discretionaryTotal;
  const essentialPct = splitSum > 0 ? Math.round((essentialTotal / splitSum) * 100) : 0;
  const discretionaryPct = splitSum > 0 ? 100 - essentialPct : 0;

  const allowanceTone =
    summary.allowanceUsedPct >= 100
      ? 'rose'
      : summary.allowanceUsedPct >= (data.preferences.lowBudgetWarnPct || 80)
        ? 'amber'
        : 'sage';

  return (
    <div className="space-y-6">
      {/* Main Allowance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Monthly Allowance</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.allowance, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">Separate from college & flights</p>
        </div>

        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Spent This Month</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(summary.expense, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
            {summary.allowanceUsedPct}% of allowance
          </p>
        </div>

        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Remaining Allowance</p>
          <p
            className={`font-mono-num text-xl font-semibold ${
              summary.remainingAllowance < 0 ? 'text-[var(--accent-rose)]' : 'text-[var(--accent-sage)]'
            }`}
          >
            {formatMoney(summary.remainingAllowance, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
            Avg {formatMoney(summary.avgDailySpending, currency)}/day
          </p>
        </div>

        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Savings Target</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-lavender)]">
            {formatMoney(summary.savingsTarget, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">Planned monthly target</p>
        </div>

        <div className="life-card p-4 space-y-1 col-span-2 lg:col-span-1">
          <p className="text-[11px] text-[var(--text-muted)]">Actual Savings Set Aside</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-sage)]">
            {formatMoney(summary.actualSavings, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {summary.savingsTarget > 0
              ? `${Math.round((summary.actualSavings / summary.savingsTarget) * 100)}% of target`
              : 'Not logged yet'}
          </p>
        </div>
      </div>

      {/* Budget Utilization Progress Bar */}
      <div className="life-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Allowance Utilization</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {formatMoney(summary.everydayExpense, currency)} everyday spends
              {summary.includedLargePurchases > 0
                ? ` + ${formatMoney(summary.includedLargePurchases, currency)} opted-in large purchases`
                : ''}
              {data.carryOverAmount > 0 ? ` · ${formatMoney(data.carryOverAmount, currency)} carry-over` : ''}
            </p>
          </div>
          <span className="font-mono-num text-sm font-medium text-[var(--text-primary)]">
            {summary.allowanceUsedPct}% used
          </span>
        </div>
        <ProgressBar percent={Math.min(100, summary.allowanceUsedPct)} tone={allowanceTone} heightClass="h-2.5" />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <div className="flex items-center gap-4 text-[var(--text-secondary)]">
            <span>
              Essential: <strong className="font-mono-num text-[var(--text-primary)]">{formatMoney(essentialTotal, currency)}</strong> ({essentialPct}%)
            </span>
            <span>
              Discretionary: <strong className="font-mono-num text-[var(--text-primary)]">{formatMoney(discretionaryTotal, currency)}</strong> ({discretionaryPct}%)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onQuickAddExpense} className="life-btn-primary text-xs py-1.5 px-3">
              <Plus className="h-3.5 w-3.5" /> Add Expense
            </button>
            <button type="button" onClick={onOpenImport} className="life-btn-secondary text-xs py-1.5 px-3">
              <Upload className="h-3.5 w-3.5" /> Import CSV
            </button>
          </div>
        </div>
      </div>

      {/* Honest Data Gap Notice (never fabricates historical rows!) */}
      {(dataGaps.historicalDailyExpensesMissing || dataGaps.investmentsEmpty || dataGaps.collegeNotRecordedCount > 0) && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[var(--accent-lavender)] shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--text-secondary)] space-y-1">
              <p className="font-medium text-[var(--text-primary)]">Historical data status</p>
              <p>
                {dataGaps.historicalDailyExpensesMissing
                  ? 'No Aug 2025–Dec 2026 daily expense records are imported yet. '
                  : ''}
                {dataGaps.investmentsEmpty
                  ? 'No investment or balance-sheet entries recorded yet. '
                  : ''}
                {dataGaps.collegeNotRecordedCount > 0
                  ? `${dataGaps.collegeNotRecordedCount} Year 2 college categories are marked "Not recorded" instead of ₹0.`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenImport}
            className="life-btn-secondary text-xs shrink-0 self-start sm:self-center"
          >
            Import Historical CSV
          </button>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="life-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Monthly Spending vs Allowance (6 Months)</h3>
            <span className="text-[11px] text-[var(--text-muted)]">MM-YYYY</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries}>
                <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => formatMoney(Number(value), currency)}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Spent"
                  stroke="var(--brand-primary)"
                  fill="var(--brand-primary)"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="actualSavings"
                  name="Actual Savings"
                  stroke="var(--accent-sage)"
                  fill="var(--accent-sage)"
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="life-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Category Spending Breakdown</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('budgets')}
              className="text-xs text-[var(--accent-lavender)] hover:underline inline-flex items-center gap-1"
            >
              Manage budgets <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {summary.categoryBreakdown.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[var(--text-muted)] text-center px-6">
              Add everyday expenses for this month to see category distribution and split-adjusted totals.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.categoryBreakdown.slice(0, 7)} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={126}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => formatMoney(Number(value), currency)}
                  />
                  <Bar dataKey="total" name="Spent" radius={[0, 4, 4, 0]}>
                    {summary.categoryBreakdown.slice(0, 7).map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Separate Buckets Snapshot + Observations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('college')}
          className="life-card p-4 text-left hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">College Expenses (Separate)</span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </div>
          <p className="font-mono-num text-lg font-semibold text-[var(--text-primary)]">
            {formatMoney(collegeTotals.grandCollegeRecorded, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Y1 + Y2 recorded · Combined w/ flights: {formatMoney(collegeTotals.grandCombinedNoDoubleCount, currency)} (no double-count)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('travel')}
          className="life-card p-4 text-left hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Hometown Flights (Separate)</span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </div>
          <p className="font-mono-num text-lg font-semibold text-[var(--text-primary)]">
            {formatMoney(collegeTotals.grandTravelTab, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Year 1 & Year 2 flight totals tracked outside local transport
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('investments')}
          className="life-card p-4 text-left hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Net Worth (Manual Valuation)</span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </div>
          <p className="font-mono-num text-lg font-semibold text-[var(--text-primary)]">
            {formatMoney(netWorth.netWorth, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Assets {formatMoney(netWorth.totalAssets, currency)} − Liabilities {formatMoney(netWorth.totalLiabilities, currency)}
          </p>
        </button>
      </div>

      {/* Budget vs Actual Snapshot & Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="life-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Budget vs Actual</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('budgets')}
              className="text-xs text-[var(--accent-lavender)] hover:underline"
            >
              Edit limits
            </button>
          </div>
          <div className="space-y-3">
            {budgetUtilization.categories.filter((c) => !c.isSavingsTarget).slice(0, 6).map((b) => (
              <div key={b.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-primary)] truncate">{b.category}</span>
                  <span className="font-mono-num text-[var(--text-secondary)] shrink-0 ml-2">
                    {formatMoney(b.spent, currency)} / {formatMoney(b.limit, currency)} ({b.pct}%)
                  </span>
                </div>
                <ProgressBar
                  percent={Math.min(100, b.pct)}
                  tone={b.status === 'exceeded' ? 'rose' : b.status === 'warning' ? 'amber' : 'sage'}
                />
              </div>
            ))}
            {budgetUtilization.categories.filter((c) => !c.isSavingsTarget).length === 0 && (
              <p className="text-xs text-[var(--text-muted)] py-4">No category budgets configured for this month.</p>
            )}
          </div>
        </div>

        <div className="life-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Observations</h3>
          <div className="space-y-2.5">
            {observations.map((obs) => (
              <div
                key={obs.id}
                className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3"
              >
                {obs.tone === 'warning' ? (
                  <AlertCircle className="h-4 w-4 text-[var(--accent-amber)] shrink-0 mt-0.5" />
                ) : obs.tone === 'positive' ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--accent-sage)] shrink-0 mt-0.5" />
                ) : (
                  <Info className="h-4 w-4 text-[var(--accent-lavender)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--text-primary)]">{obs.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{obs.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
