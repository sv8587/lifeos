import React, { useState } from 'react';
import { ExternalLink, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { LARGE_PURCHASE_CATEGORIES, formatMoney } from '../../lib/financeHelpers';
import { DateInput } from '../ui/DateTimeInputs';
import { ConfirmDialog, EmptyState, ModalShell } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload, LargePurchaseRow } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const LargePurchasesTab: React.FC<Props> = ({ data, currency, onRefresh, onNotify }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LargePurchaseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LargePurchaseRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getTodayIsoIst());
  const [category, setCategory] = useState('Electronics');
  const [reason, setReason] = useState('');
  const [paymentSource, setPaymentSource] = useState('Bank Transfer');
  const [includedInAllowance, setIncludedInAllowance] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditing(null);
    setName(''); setAmount(''); setPurchaseDate(getTodayIsoIst()); setCategory('Electronics'); setReason(''); setPaymentSource('Bank Transfer'); setIncludedInAllowance(false); setReceiptUrl(''); setNotes('');
    setModalOpen(true);
  };

  const openEdit = (r: LargePurchaseRow) => {
    setEditing(r);
    setName(r.name); setAmount(String(r.amount)); setPurchaseDate(r.purchaseDate); setCategory(r.category); setReason(r.reason || ''); setPaymentSource(r.paymentSource || 'Bank Transfer'); setIncludedInAllowance(Boolean(r.includedInAllowance)); setReceiptUrl(r.receiptUrl || ''); setNotes(r.notes || '');
    setModalOpen(true);
  };

  const handleToggleInclude = async (r: LargePurchaseRow) => {
    try {
      const res = await authFetch(`/api/finance/large-purchases/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ includedInAllowance: !r.includedInAllowance }),
      });
      if (!res.ok) throw new Error('Update failed');
      await onRefresh();
      onNotify(!r.includedInAllowance ? 'Included in monthly allowance impact.' : 'Excluded from monthly allowance.');
    } catch {
      onNotify('Could not toggle allowance inclusion.', 'err');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        amount: Number(amount),
        currency,
        purchaseDate,
        category,
        reason: reason.trim(),
        paymentSource: paymentSource.trim(),
        includedInAllowance,
        receiptUrl: receiptUrl.trim(),
        notes,
      };
      const res = editing
        ? await authFetch(`/api/finance/large-purchases/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await authFetch('/api/finance/large-purchases', { method: 'POST', body: JSON.stringify(payload) });
      if (!res.ok) throw new Error('Save failed');
      setModalOpen(false);
      await onRefresh();
      onNotify(editing ? 'Large purchase updated.' : 'Large purchase logged.');
    } catch {
      onNotify('Failed to save large purchase.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await authFetch(`/api/finance/large-purchases/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setDeleteTarget(null);
      await onRefresh();
      onNotify('Large purchase deleted.');
    } catch {
      onNotify('Failed to delete entry.', 'err');
    }
  };

  const monthLargeTotal = data.largePurchases
    .filter((p) => p.purchaseDate.startsWith(`${data.month}-`))
    .reduce((s, p) => s + (Number(p.amount) || 0), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">All-Time Large Purchases</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(data.largePurchaseTotal, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">{data.largePurchases.length} item(s) tracked separately</p>
        </div>
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">This Month (Excluded + Included)</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(monthLargeTotal, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Opted into allowance: {formatMoney(data.summary.includedLargePurchases, currency)}
          </p>
        </div>
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Hypothetical Allowance Impact</p>
          <p className={`font-mono-num text-xl font-semibold ${data.summary.allowance - data.summary.everydayExpense - monthLargeTotal < 0 ? 'text-[var(--accent-rose)]' : 'text-[var(--accent-sage)]'}`}>
            {formatMoney(data.summary.allowance - data.summary.everydayExpense - monthLargeTotal, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">If every large purchase hit allowance</p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <Info className="h-4 w-4 text-[var(--accent-lavender)] shrink-0 mt-0.5" />
          <p>
            One-off major items (laptop, phone, gear) stay outside your ₹5,000 monthly allowance by default. Toggle inclusion per item to evaluate its impact on a case-by-case basis.
          </p>
        </div>
        <button type="button" onClick={openNew} className="life-btn-primary text-xs">
          <Plus className="h-3.5 w-3.5" /> Log Large Purchase
        </button>
      </div>

      <div className="life-card overflow-hidden">
        {data.largePurchases.length === 0 ? (
          <EmptyState
            title="No large purchases logged"
            description="Track electronics, furniture, or major one-off purchases here without distorting everyday monthly budgets."
            action={<button type="button" onClick={openNew} className="life-btn-primary text-xs"><Plus className="h-3.5 w-3.5" /> Log Purchase</button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--surface-sunken)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Date</th>
                  <th className="text-left px-4 py-2.5 font-medium">Item</th>
                  <th className="text-left px-4 py-2.5 font-medium">Category</th>
                  <th className="text-left px-4 py-2.5 font-medium">Source</th>
                  <th className="text-center px-4 py-2.5 font-medium">In Allowance?</th>
                  <th className="text-right px-4 py-2.5 font-medium">Amount</th>
                  <th className="text-right px-4 py-2.5 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.largePurchases.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--surface-hover)]/50">
                    <td className="px-4 py-3 font-mono-num text-[var(--text-secondary)] whitespace-nowrap">{formatDate(r.purchaseDate)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-[var(--text-primary)]">{r.name}</span>
                        {r.receiptUrl && (
                          <a href={r.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-[var(--accent-lavender)] inline-flex items-center gap-0.5 hover:underline">
                            Receipt <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      {r.reason && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{r.reason}</p>}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{r.category}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{r.paymentSource}</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleInclude(r)}
                        className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                          r.includedInAllowance
                            ? 'border-[var(--accent-amber)] text-[var(--accent-amber)] bg-[var(--surface-sunken)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {r.includedInAllowance ? 'Included' : 'Excluded'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-medium text-[var(--text-primary)]">{formatMoney(r.amount, r.currency)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setDeleteTarget(r)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Large Purchase' : 'Log Large Purchase'} maxWidth="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Item Name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Amount ({currency})</label>
              <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Purchase Date</label>
              <DateInput value={purchaseDate} onChange={setPurchaseDate} className="life-input w-full text-xs" required />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="life-input w-full text-xs">
                {LARGE_PURCHASE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Payment Source</label>
              <input type="text" value={paymentSource} onChange={(e) => setPaymentSource(e.target.value)} placeholder="Savings, Family, Bank..." className="life-input w-full text-xs" />
            </div>
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Reason / Context</label>
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} className="life-input w-full text-xs" />
          </div>
          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Receipt URL (optional https://)</label>
            <input type="url" value={receiptUrl} onChange={(e) => setReceiptUrl(e.target.value)} className="life-input w-full text-xs" />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input type="checkbox" checked={includedInAllowance} onChange={(e) => setIncludedInAllowance(e.target.checked)} />
            Count toward this month's ₹5,000 allowance calculation
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">{busy ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete large purchase?"
        description={`Remove "${deleteTarget?.name}" (${formatMoney(deleteTarget?.amount, currency)})?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
