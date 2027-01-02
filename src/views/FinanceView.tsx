import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { getTodayIsoIst } from '../lib/dateTimeFormat';
import { getMonthLabel, getPreviousMonthKey } from '../lib/financeHelpers';
import { SegmentedTabs } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import { FINANCE_TABS, type FinanceOverviewPayload, type FinanceTabId } from '../components/finance/FinanceTypes';
import { FinanceOverviewTab } from '../components/finance/FinanceOverviewTab';
import { EverydayExpensesTab } from '../components/finance/EverydayExpensesTab';
import { BudgetsTab } from '../components/finance/BudgetsTab';
import { CollegeExpensesTab } from '../components/finance/CollegeExpensesTab';
import { TravelTab } from '../components/finance/TravelTab';
import { InvestmentsNetWorthTab } from '../components/finance/InvestmentsNetWorthTab';
import { LargePurchasesTab } from '../components/finance/LargePurchasesTab';
import { SavingsGoalsTab } from '../components/finance/SavingsGoalsTab';
import { FinanceAnalyticsTab } from '../components/finance/FinanceAnalyticsTab';

function nextMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return monthKey;
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export const FinanceView: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  useSectionMotion(sectionRef);

  const [activeTab, setActiveTab] = useState<FinanceTabId>('overview');
  const [month, setMonth] = useState(() => getTodayIsoIst().slice(0, 7));
  const [data, setData] = useState<FinanceOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [addSignal, setAddSignal] = useState(0);
  const [importSignal, setImportSignal] = useState(0);

  const notify = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3500);
  }, []);

  const load = useCallback(async () => {
    setLoading((prev) => (data ? prev : true));
    setError(null);
    try {
      const res = await authFetch(`/api/finance/overview?month=${month}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load finance data');
      }
      const json: FinanceOverviewPayload = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Finance module');
    } finally {
      setLoading(false);
    }
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const scheduleReview = async () => {
    try {
      const today = getTodayIsoIst();
      const res = await authFetch('/api/finance/review-reminder', {
        method: 'POST',
        body: JSON.stringify({ date: today }),
      });
      if (!res.ok) throw new Error('Failed');
      notify('Monthly finance review scheduled on your calendar for 20:00.');
    } catch {
      notify('Could not schedule reminder.', 'err');
    }
  };

  const currency = data?.preferences?.defaultCurrency || 'INR';

  return (
    <div ref={sectionRef} className="space-y-6 pb-10">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="space-y-1">
          <p className="life-kicker">LifeOS · Financial Command</p>
          <h1 className="life-title text-2xl sm:text-[1.85rem] leading-tight">Money & Finance</h1>
          <p className="life-subtitle">
            Track your ₹5,000 monthly allowance, savings goals, college fees, hometown flights, and net worth separately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setMonth((m) => getPreviousMonthKey(m))}
              className="px-2 py-1.5 hover:bg-[var(--surface-hover)] text-[var(--text-secondary)]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 py-1.5 text-xs font-mono-num font-medium text-[var(--text-primary)] min-w-[78px] text-center">
              {getMonthLabel(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((m) => nextMonthKey(m))}
              className="px-2 py-1.5 hover:bg-[var(--surface-hover)] text-[var(--text-secondary)]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button type="button" onClick={scheduleReview} className="life-btn-secondary text-xs">
            <CalendarPlus className="h-3.5 w-3.5" /> Review Reminder
          </button>
          <button type="button" onClick={load} className="life-btn-secondary text-xs" aria-label="Refresh finance data">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            toast.tone === 'err'
              ? 'border-[var(--accent-rose)] bg-[var(--surface)] text-[var(--accent-rose)]'
              : 'border-[var(--accent-sage)] bg-[var(--surface)] text-[var(--accent-sage)]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* 9-Tab Navigation */}
      <SegmentedTabs
        tabs={FINANCE_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          badge:
            t.id === 'expenses' && data?.summary.reviewCount
              ? data.summary.reviewCount
              : undefined,
        }))}
        active={activeTab}
        onChange={setActiveTab}
      />

      {loading && !data ? (
        <div className="life-card p-10 text-center text-xs text-[var(--text-muted)]">Loading your finance workspace...</div>
      ) : error && !data ? (
        <div className="life-card p-8 text-center space-y-3">
          <p className="text-sm text-[var(--accent-rose)]">{error}</p>
          <button type="button" onClick={load} className="life-btn-secondary text-xs">Retry</button>
        </div>
      ) : data ? (
        <>
          {activeTab === 'overview' && (
            <FinanceOverviewTab
              data={data}
              currency={currency}
              onNavigateTab={setActiveTab}
              onQuickAddExpense={() => {
                setActiveTab('expenses');
                setAddSignal((s) => s + 1);
              }}
              onOpenImport={() => {
                setActiveTab('expenses');
                setImportSignal((s) => s + 1);
              }}
            />
          )}
          {activeTab === 'expenses' && (
            <EverydayExpensesTab
              data={data}
              currency={currency}
              onRefresh={load}
              onNotify={notify}
              openAddSignal={addSignal}
              openImportSignal={importSignal}
            />
          )}
          {activeTab === 'budgets' && (
            <BudgetsTab data={data} currency={currency} onRefresh={load} onNotify={notify} />
          )}
          {activeTab === 'college' && (
            <CollegeExpensesTab data={data} currency={currency} onRefresh={load} onNotify={notify} />
          )}
          {activeTab === 'travel' && (
            <TravelTab data={data} currency={currency} onRefresh={load} onNotify={notify} />
          )}
          {activeTab === 'investments' && (
            <InvestmentsNetWorthTab data={data} currency={currency} onRefresh={load} onNotify={notify} />
          )}
          {activeTab === 'large_purchases' && (
            <LargePurchasesTab data={data} currency={currency} onRefresh={load} onNotify={notify} />
          )}
          {activeTab === 'savings' && (
            <SavingsGoalsTab data={data} currency={currency} onRefresh={load} onNotify={notify} />
          )}
          {activeTab === 'analytics' && (
            <FinanceAnalyticsTab data={data} currency={currency} />
          )}
        </>
      ) : null}
    </div>
  );
};
export default FinanceView;
