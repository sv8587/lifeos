import React, { useEffect, useState } from 'react';
import { PiggyBank, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { FINANCE_SAVINGS_CATEGORIES, formatMoney } from '../../lib/financeHelpers';
import { DateInput } from '../ui/DateTimeInputs';
import { ConfirmDialog, EmptyState, ModalShell, ProgressBar } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload, SavingsGoalRow } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const SavingsGoalsTab: React.FC<Props> = ({ data, currency, onRefresh, onNotify }) => {
  const { savingsSummary, savingsGoals, month } = data;
  const [plannedInput, setPlannedInput] = useState(String(savingsSummary.plannedThisMonth));
  const [actualInput, setActualInput] = useState(String(savingsSummary.actualThisMonth));
  const [investInput, setInvestInput] = useState(String(savingsSummary.investmentContributionThisMonth));
  const [logNotes, setLogNotes] = useState(savingsSummary.monthlyLogNotes || '');
  const [busy, setBusy] = useState(false);

  const [goalModal, setGoalModal] = useState(false);
  const [gTitle, setGTitle] = useState('');
  const [gCategory, setGCategory] = useState('Emergency Fund');
  const [gTarget, setGTarget] = useState('');
  const [gCurrent, setGCurrent] = useState('0');
  const [gDate, setGDate] = useState('');
  const [gSync, setGSync] = useState(true);

  const [contribGoal, setContribGoal] = useState<SavingsGoalRow | null>(null);
  const [cAmount, setCAmount] = useState('');
  const [cDate, setCDate] = useState(getTodayIsoIst());
  const [cNote, setCNote] = useState('');
  const [deleteGoal, setDeleteGoal] = useState<SavingsGoalRow | null>(null);

  useEffect(() => {
    setPlannedInput(String(savingsSummary.plannedThisMonth));
    setActualInput(String(savingsSummary.actualThisMonth));
    setInvestInput(String(savingsSummary.investmentContributionThisMonth));
    setLogNotes(savingsSummary.monthlyLogNotes || '');
  }, [month, savingsSummary.plannedThisMonth, savingsSummary.actualThisMonth, savingsSummary.investmentContributionThisMonth, savingsSummary.monthlyLogNotes]);

  const saveMonthlyLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch(`/api/finance/monthly-savings/${month}`, {
        method: 'PUT',
        body: JSON.stringify({
          plannedAmount: Number(plannedInput || 0),
          actualSetAside: Number(actualInput || 0),
          investmentContribution: Number(investInput || 0),
          notes: logNotes,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      await onRefresh();
      onNotify('Monthly savings log saved.');
    } catch {
      onNotify('Could not save monthly savings log.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleInvestCount = async (checked: boolean) => {
    const res = await authFetch('/api/finance/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ countInvestmentsAsSavings: checked }),
    });
    if (res.ok) {
      await onRefresh();
      onNotify(checked ? 'Investments now count toward savings KPI.' : 'Investments tracked separately from cash savings.');
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authFetch('/api/finance/savings-goals', {
        method: 'POST',
        body: JSON.stringify({
          title: gTitle.trim(),
          category: gCategory,
          targetAmount: Number(gTarget),
          currentAmount: Number(gCurrent || 0),
          currency,
          targetDate: gDate || null,
          syncToGoals: gSync,
        }),
      });
      if (!res.ok) throw new Error('Create failed');
      setGoalModal(false);
      setGTitle(''); setGTarget(''); setGCurrent('0'); setGDate('');
      await onRefresh();
      onNotify('Savings goal created.');
    } catch {
      onNotify('Failed to create savings goal.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleAddContrib = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/finance/savings-goals/${contribGoal.id}/contributions`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(cAmount), date: cDate, note: cNote }),
      });
      if (!res.ok) throw new Error('Failed');
      setContribGoal(null);
      setCAmount(''); setCNote('');
      await onRefresh();
      onNotify('Contribution recorded.');
    } catch {
      onNotify('Could not add contribution.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGoal = async () => {
    if (!deleteGoal) return;
    const res = await authFetch(`/api/finance/savings-goals/${deleteGoal.id}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteGoal(null);
      await onRefresh();
      onNotify('Savings goal deleted.');
    }
  };

  return (
    <div className="space-y-5">
      {/* 3-Bucket Monthly Savings Separation */}
      <div className="life-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">3-Bucket Monthly Savings Tracker ({month.slice(5)}-{month.slice(0, 4)})</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Strictly separates planned target, actual cash set aside, and investment contributions.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(data.preferences.countInvestmentsAsSavings)}
              onChange={(e) => handleToggleInvestCount(e.target.checked)}
            />
            Count investment contributions in savings KPI
          </label>
        </div>

        <form onSubmit={saveMonthlyLog} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">1. Planned Savings Target</label>
            <input type="number" min="0" step="0.01" value={plannedInput} onChange={(e) => setPlannedInput(e.target.value)} className="life-input w-full text-xs font-mono-num" />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">2. Actual Cash Set Aside</label>
            <input type="number" min="0" step="0.01" value={actualInput} onChange={(e) => setActualInput(e.target.value)} className="life-input w-full text-xs font-mono-num" />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">3. Investment Contributions</label>
            <input type="number" min="0" step="0.01" value={investInput} onChange={(e) => setInvestInput(e.target.value)} className="life-input w-full text-xs font-mono-num" />
          </div>
          <button type="submit" disabled={busy} className="life-btn-primary text-xs">
            {busy ? 'Saving...' : 'Save Monthly Log'}
          </button>
        </form>
        <input
          type="text"
          value={logNotes}
          onChange={(e) => setLogNotes(e.target.value)}
          placeholder="Optional note for this month (e.g. Moved ₹750 to savings account on 28th)"
          className="life-input w-full text-xs"
        />
      </div>

      {/* Custom Savings Goals */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Custom Savings Goals</h3>
          <p className="text-xs text-[var(--text-secondary)] font-mono-num">
            Total saved: {formatMoney(savingsSummary.totalSaved, currency)} / {formatMoney(savingsSummary.totalTarget, currency)} ({savingsSummary.overallPct}%)
          </p>
        </div>
        <button type="button" onClick={() => setGoalModal(true)} className="life-btn-primary text-xs">
          <Plus className="h-3.5 w-3.5" /> New Goal
        </button>
      </div>

      {savingsGoals.length === 0 ? (
        <div className="life-card">
          <EmptyState
            icon={PiggyBank}
            title="No savings goals created yet"
            description="Set targets for an Emergency Fund, electronics, travel, or personal milestones and optionally sync them to LifeOS Goals."
            action={<button type="button" onClick={() => setGoalModal(true)} className="life-btn-primary text-xs"><Plus className="h-3.5 w-3.5" /> Create Savings Goal</button>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {savingsGoals.map((g) => {
            const target = Number(g.targetAmount) || 0;
            const current = Number(g.currentAmount) || 0;
            const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
            return (
              <div key={g.id} className="life-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">{g.title}</h4>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {g.category} {g.targetDate ? `· Target ${formatDate(g.targetDate)}` : ''}
                      {g.goalId ? ' · Synced to Goals' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => { setContribGoal(g); setCDate(getTodayIsoIst()); }} className="life-btn-secondary text-[11px] py-1 px-2.5">
                      + Add Funds
                    </button>
                    <button type="button" onClick={() => setDeleteGoal(g)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex justify-between text-xs font-mono-num">
                  <span className="text-[var(--text-primary)] font-medium">{formatMoney(current, g.currency)}</span>
                  <span className="text-[var(--text-secondary)]">of {formatMoney(target, g.currency)} ({pct}%)</span>
                </div>
                <ProgressBar percent={pct} tone={pct >= 100 ? 'sage' : 'lavender'} />
                {g.contributions.length > 0 && (
                  <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1 max-h-28 overflow-y-auto">
                    {g.contributions.slice(0, 4).map((c) => (
                      <div key={c.id} className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{formatDate(c.date)} {c.note ? `· ${c.note}` : ''}</span>
                        <span className="font-mono-num text-[var(--accent-sage)]">+{formatMoney(c.amount, g.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ModalShell open={goalModal} onClose={() => setGoalModal(false)} title="Create Savings Goal" maxWidth="md">
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Goal Name</label>
            <input type="text" required value={gTitle} onChange={(e) => setGTitle(e.target.value)} className="life-input w-full text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Category</label>
              <select value={gCategory} onChange={(e) => setGCategory(e.target.value)} className="life-input w-full text-xs">
                {FINANCE_SAVINGS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Target Date</label>
              <DateInput value={gDate} onChange={setGDate} className="life-input w-full text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Target Amount ({currency})</label>
              <input type="number" min="1" required value={gTarget} onChange={(e) => setGTarget(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Starting Amount</label>
              <input type="number" min="0" value={gCurrent} onChange={(e) => setGCurrent(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input type="checkbox" checked={gSync} onChange={(e) => setGSync(e.target.checked)} />
            Sync progress with LifeOS Goals
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setGoalModal(false)} className="life-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">Create</button>
          </div>
        </form>
      </ModalShell>

      <ModalShell open={Boolean(contribGoal)} onClose={() => setContribGoal(null)} title={`Add funds to ${contribGoal?.title}`} maxWidth="sm">
        <form onSubmit={handleAddContrib} className="space-y-3">
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Amount ({currency})</label>
            <input type="number" min="1" step="0.01" required value={cAmount} onChange={(e) => setCAmount(e.target.value)} className="life-input w-full text-xs font-mono-num" />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Date</label>
            <DateInput value={cDate} onChange={setCDate} className="life-input w-full text-xs" required />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Note</label>
            <input type="text" value={cNote} onChange={(e) => setCNote(e.target.value)} className="life-input w-full text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setContribGoal(null)} className="life-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">Save</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteGoal)}
        title="Delete savings goal?"
        description={`Remove "${deleteGoal?.title}" and its contribution log?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteGoal(null)}
        onConfirm={handleDeleteGoal}
      />
    </div>
  );
};
