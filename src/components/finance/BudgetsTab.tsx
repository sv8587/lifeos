import React, { useState } from 'react';
import { AlertTriangle, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { OVERALL_BUDGET_KEY, SAVINGS_BUDGET_KEY, formatMoney } from '../../lib/financeHelpers';
import { ConfirmDialog, ProgressBar } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const BudgetsTab: React.FC<Props> = ({ data, currency, onRefresh, onNotify }) => {
  const [allowanceInput, setAllowanceInput] = useState(String(data.summary.allowance));
  const [savingsTargetInput, setSavingsTargetInput] = useState(String(data.summary.savingsTarget));
  const [newCat, setNewCat] = useState('');
  const [newLimit, setNewLimit] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSavePrefs = async (patch: Record<string, unknown>) => {
    try {
      const res = await authFetch('/api/finance/preferences', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Could not save preferences');
      await onRefresh();
      onNotify('Budget preferences updated.');
    } catch {
      onNotify('Failed to update budget preferences.', 'err');
    }
  };

  const handleUpsertBudget = async (category: string, limitAmount: number, notes = '') => {
    setBusy(true);
    try {
      const res = await authFetch('/api/finance/budgets', {
        method: 'POST',
        body: JSON.stringify({ month: data.month, category, limitAmount, currency, notes }),
      });
      if (!res.ok) throw new Error('Could not save budget');
      await onRefresh();
      onNotify(`Updated ${category === OVERALL_BUDGET_KEY ? 'Monthly Allowance' : category}.`);
    } catch {
      onNotify('Failed to save budget limit.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDefaults = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/finance/budgets/seed-defaults', {
        method: 'POST',
        body: JSON.stringify({ month: data.month, overwrite: true }),
      });
      if (!res.ok) throw new Error('Could not apply defaults');
      await onRefresh();
      onNotify('Applied ₹5,000 default monthly allocation.');
    } catch {
      onNotify('Failed to apply default allocation.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await authFetch(`/api/finance/budgets/${deleteId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setDeleteId(null);
      await onRefresh();
      onNotify('Category budget removed.');
    } catch {
      onNotify('Could not delete category budget.', 'err');
    }
  };

  const expenseBudgets = data.budgets.filter((b) => b.category !== OVERALL_BUDGET_KEY && b.category !== SAVINGS_BUDGET_KEY);
  const totalAllocated =
    expenseBudgets.reduce((s, b) => s + (Number(b.limitAmount) || 0), 0) +
    (Number(data.budgetUtilization.savingsTargetFromBudget) || Number(data.summary.savingsTarget) || 0);

  return (
    <div className="space-y-5">
      {/* Allowance & Target Config */}
      <div className="life-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Monthly Allowance & Carry-Over Rules</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Total allocated this month: <strong className="font-mono-num text-[var(--text-primary)]">{formatMoney(totalAllocated, currency)}</strong> (includes {formatMoney(data.budgetUtilization.savingsTargetFromBudget || data.summary.savingsTarget, currency)} savings target)
            </p>
          </div>
          <button type="button" onClick={handleResetDefaults} disabled={busy} className="life-btn-secondary text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> Reset to ₹5,000 Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Monthly Allowance ({currency})</label>
            <input
              type="number"
              min="0"
              value={allowanceInput}
              onChange={(e) => setAllowanceInput(e.target.value)}
              className="life-input w-full text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Planned Savings Target ({currency})</label>
            <input
              type="number"
              min="0"
              value={savingsTargetInput}
              onChange={(e) => setSavingsTargetInput(e.target.value)}
              className="life-input w-full text-xs font-mono-num"
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const al = Number(allowanceInput) || 0;
              const st = Number(savingsTargetInput) || 0;
              await handleSavePrefs({ monthlyAllowance: al, monthlySavingsTarget: st });
              await handleUpsertBudget(OVERALL_BUDGET_KEY, al, 'Monthly allowance');
              await handleUpsertBudget(SAVINGS_BUDGET_KEY, st, 'Planned monthly savings target');
            }}
            className="life-btn-primary text-xs"
          >
            Save Allowance & Target
          </button>
          <div className="flex flex-col gap-1.5 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(data.preferences.carryOverSavings)}
                onChange={(e) => handleSavePrefs({ carryOverSavings: e.target.checked })}
              />
              Carry over unused allowance
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(data.preferences.carryOverCategories)}
                onChange={(e) => handleSavePrefs({ carryOverCategories: e.target.checked })}
              />
              Carry over unused category limits
            </label>
          </div>
        </div>
      </div>

      {/* Category Budgets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.budgetUtilization.categories.map((item) => {
          const row = data.budgets.find((b) => b.category === item.category);
          return (
            <div key={item.category} className="life-card p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-semibold text-[var(--text-primary)]">{item.category}</h4>
                    {item.status === 'exceeded' && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-[var(--accent-rose)]">
                        <AlertTriangle className="h-3 w-3" /> Over budget
                      </span>
                    )}
                    {item.isSavingsTarget && (
                      <span className="text-[10px] text-[var(--accent-lavender)]">Planned (separate from spend)</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] font-mono-num mt-0.5">
                    {item.isSavingsTarget
                      ? `Actual set aside: ${formatMoney(data.summary.actualSavings, currency)} / Target: ${formatMoney(item.limit, currency)}`
                      : `Spent: ${formatMoney(item.spent, currency)} · Remaining: ${formatMoney(item.remaining, currency)}`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    defaultValue={item.limit}
                    key={`${item.category}-${item.limit}`}
                    onBlur={(e) => {
                      const nextVal = Number(e.target.value);
                      if (Number.isFinite(nextVal) && nextVal !== item.limit) {
                        handleUpsertBudget(item.category, nextVal, row?.notes || '');
                      }
                    }}
                    className="life-input w-24 py-1 text-right text-xs font-mono-num"
                    aria-label={`Limit for ${item.category}`}
                  />
                  {row && !item.isSavingsTarget && (
                    <button
                      type="button"
                      onClick={() => setDeleteId(row.id)}
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]"
                      aria-label={`Remove ${item.category} budget`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <ProgressBar
                percent={
                  item.isSavingsTarget
                    ? item.limit > 0
                      ? Math.min(100, Math.round((data.summary.actualSavings / item.limit) * 100))
                      : 0
                    : Math.min(100, item.pct)
                }
                tone={
                  item.isSavingsTarget
                    ? 'lavender'
                    : item.status === 'exceeded'
                      ? 'rose'
                      : item.status === 'warning'
                        ? 'amber'
                        : 'sage'
                }
              />
            </div>
          );
        })}
      </div>

      {/* Add Custom Budget Category */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newCat.trim()) return;
          await handleUpsertBudget(newCat.trim(), Number(newLimit) || 0);
          setNewCat('');
          setNewLimit('');
        }}
        className="life-card p-4 flex flex-wrap items-end gap-3"
      >
        <div className="flex-1 min-w-[180px]">
          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Add Category Budget</label>
          <input
            type="text"
            required
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="e.g. Gym & Protein, Books"
            className="life-input w-full text-xs"
          />
        </div>
        <div className="w-36">
          <label className="text-[11px] text-[var(--text-muted)] block mb-1">Monthly Limit ({currency})</label>
          <input
            type="number"
            min="0"
            required
            value={newLimit}
            onChange={(e) => setNewLimit(e.target.value)}
            placeholder="500"
            className="life-input w-full text-xs font-mono-num"
          />
        </div>
        <button type="submit" disabled={busy} className="life-btn-primary text-xs">
          <Plus className="h-3.5 w-3.5" /> Add Budget
        </button>
      </form>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Remove category budget?"
        description="Existing transactions in this category will be kept; only the monthly budget target is removed."
        confirmLabel="Remove"
        destructive
        onCancel={() => setDeleteId(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
