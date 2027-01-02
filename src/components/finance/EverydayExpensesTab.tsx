import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Repeat,
  Search,
  Split,
  Trash2,
  Upload,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import {
  FINANCE_PAYMENT_METHODS,
  formatMoney,
  suggestCategoryAndType,
  validateSplits,
} from '../../lib/financeHelpers';
import { DateInput } from '../ui/DateTimeInputs';
import { ConfirmDialog, EmptyState, ModalShell } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload, TransactionRow } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  openAddSignal: number;
  openImportSignal: number;
}

interface SplitDraft {
  category: string;
  subcategory: string;
  amount: string;
  classification: 'essential' | 'discretionary';
  notes: string;
}

export const EverydayExpensesTab: React.FC<Props> = ({
  data,
  currency,
  onRefresh,
  onNotify,
  openAddSignal,
  openImportSignal,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [onlyReview, setOnlyReview] = useState(false);
  const [scopeAllMonths, setScopeAllMonths] = useState(false);
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amt_desc' | 'amt_asc'>('date_desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TransactionRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [busy, setBusy] = useState(false);

  // Form state
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food outside mess');
  const [subcategory, setSubcategory] = useState('');
  const [classification, setClassification] = useState<'essential' | 'discretionary' | 'transfer'>('discretionary');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIsoIst());
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceInterval, setRecurrenceInterval] = useState('monthly');
  const [accountTransfer, setAccountTransfer] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [manualCatTouched, setManualCatTouched] = useState(false);
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splits, setSplits] = useState<SplitDraft[]>([]);

  const lastAddSignal = React.useRef(openAddSignal);
  const lastImportSignal = React.useRef(openImportSignal);

  const openNew = () => {
    setEditing(null);
    setTxType('expense');
    setAmount('');
    setCategory(data.categories[0] || 'Food outside mess');
    setSubcategory('');
    setClassification('discretionary');
    setDescription('');
    setDate(getTodayIsoIst());
    setPaymentMethod('UPI');
    setNotes('');
    setReceiptUrl('');
    setIsRecurring(false);
    setRecurrenceInterval('monthly');
    setAccountTransfer(false);
    setNeedsReview(false);
    setManualCatTouched(false);
    setSplitEnabled(false);
    setSplits([]);
    setModalOpen(true);
  };

  React.useEffect(() => {
    if (openAddSignal > lastAddSignal.current) {
      lastAddSignal.current = openAddSignal;
      openNew();
    }
  });

  React.useEffect(() => {
    if (openImportSignal > lastImportSignal.current) {
      lastImportSignal.current = openImportSignal;
      setImportOpen(true);
    }
  });

  const openEdit = (tx: TransactionRow) => {
    setEditing(tx);
    setTxType(tx.type);
    setAmount(String(tx.amount));
    setCategory(tx.category);
    setSubcategory(tx.subcategory || '');
    setClassification(tx.classification || 'discretionary');
    setDescription(tx.description);
    setDate(tx.date);
    setPaymentMethod(tx.paymentMethod || 'UPI');
    setNotes(tx.notes || '');
    setReceiptUrl(tx.receiptUrl || '');
    setIsRecurring(Boolean(tx.isRecurring));
    setRecurrenceInterval(tx.recurrenceInterval || 'monthly');
    setAccountTransfer(Boolean(tx.accountTransfer));
    setNeedsReview(Boolean(tx.needsReview));
    setManualCatTouched(true);
    if (tx.isSplit && tx.splits && tx.splits.length >= 2) {
      setSplitEnabled(true);
      setSplits(
        tx.splits.map((s) => ({
          category: s.category,
          subcategory: s.subcategory || '',
          amount: String(s.amount),
          classification: s.classification === 'essential' ? 'essential' : 'discretionary',
          notes: s.notes || '',
        })),
      );
    } else {
      setSplitEnabled(false);
      setSplits([]);
    }
    setModalOpen(true);
  };

  const suggestion = useMemo(() => suggestCategoryAndType(description), [description]);

  const handleDescChange = (val: string) => {
    setDescription(val);
    if (!manualCatTouched && txType === 'expense' && val.trim().length >= 3) {
      const s = suggestCategoryAndType(val);
      setCategory(s.category);
      setClassification(s.classification);
      setNeedsReview(s.needsReview);
    }
  };

  const toggleSplit = (enabled: boolean) => {
    setSplitEnabled(enabled);
    if (enabled && splits.length < 2) {
      const total = Number(amount) || 0;
      const half = total > 0 ? (total / 2).toFixed(2) : '';
      const rest = total > 0 ? (total - Number(half)).toFixed(2) : '';
      setSplits([
        { category: category || 'Local transportation', subcategory: '', amount: half, classification: 'essential', notes: '' },
        { category: 'Food outside mess', subcategory: '', amount: rest, classification: 'discretionary', notes: '' },
      ]);
    }
  };

  const splitCheck = useMemo(() => {
    if (!splitEnabled) return null;
    return validateSplits(Number(amount) || 0, splits.map((s) => ({ category: s.category, amount: Number(s.amount) || 0 })));
  }, [splitEnabled, amount, splits]);

  const filtered = useMemo(() => {
    const base = scopeAllMonths ? data.transactions : data.monthTransactions;
    const q = search.trim().toLowerCase();
    const out = base.filter((t) => {
      if (catFilter !== 'all') {
        const matchesParent = t.category === catFilter;
        const matchesSplit = t.isSplit && (t.splits || []).some((s) => s.category === catFilter);
        if (!matchesParent && !matchesSplit) return false;
      }
      if (classFilter !== 'all' && t.classification !== classFilter) return false;
      if (onlyReview && !t.needsReview) return false;
      if (q) {
        const hay = `${t.description} ${t.category} ${t.notes} ${t.paymentMethod} ${(t.splits || []).map((s) => s.category).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    out.sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amt_desc') return Number(b.amount) - Number(a.amount);
      if (sortBy === 'amt_asc') return Number(a.amount) - Number(b.amount);
      return b.date.localeCompare(a.date);
    });
    return out;
  }, [data.transactions, data.monthTransactions, scopeAllMonths, search, catFilter, classFilter, onlyReview, sortBy]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      onNotify('Enter an amount greater than 0.', 'err');
      return;
    }
    if (splitEnabled && splitCheck && !splitCheck.valid) {
      onNotify(splitCheck.error || 'Split lines must match total amount.', 'err');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        type: txType,
        amount: amtNum,
        currency,
        category,
        subcategory,
        classification: accountTransfer ? 'transfer' : classification,
        description: description.trim(),
        notes,
        date,
        paymentMethod,
        isRecurring,
        recurrenceInterval: isRecurring ? recurrenceInterval : 'none',
        accountTransfer,
        needsReview,
        receiptUrl: receiptUrl.trim(),
        splits: splitEnabled
          ? splits.map((s) => ({
              category: s.category,
              subcategory: s.subcategory,
              amount: Number(s.amount),
              classification: s.classification,
              notes: s.notes,
            }))
          : [],
      };
      const res = editing
        ? await authFetch(`/api/finance/transactions/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await authFetch('/api/finance/transactions', { method: 'POST', body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save transaction');
      setModalOpen(false);
      await onRefresh();
      onNotify(editing ? 'Transaction updated.' : 'Transaction added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (tx: TransactionRow) => {
    try {
      const res = await authFetch(`/api/finance/transactions/${tx.id}/duplicate`, {
        method: 'POST',
        body: JSON.stringify({ date: getTodayIsoIst() }),
      });
      if (!res.ok) throw new Error('Could not duplicate transaction');
      await onRefresh();
      onNotify('Transaction duplicated for today.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Duplicate failed', 'err');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await authFetch(`/api/finance/transactions/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete transaction');
      setDeleteTarget(null);
      await onRefresh();
      onNotify('Transaction deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'err');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await authFetch('/api/finance/transactions/export-csv');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lifeos-finance-transactions.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Exported transactions CSV.');
    } catch {
      onNotify('Could not export CSV.', 'err');
    }
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/finance/transactions/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Import failed');
      setImportOpen(false);
      setCsvText('');
      await onRefresh();
      onNotify(`Imported ${body.imported} row(s), skipped ${body.skipped} duplicate(s), ${body.flaggedForReview} flagged for review.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="life-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, notes, split..."
              className="life-input pl-8 py-1.5 text-xs w-full"
            />
          </div>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="life-input py-1.5 text-xs">
            <option value="all">All Categories</option>
            {data.categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="life-input py-1.5 text-xs">
            <option value="all">All Types</option>
            <option value="essential">Essential</option>
            <option value="discretionary">Discretionary</option>
            <option value="transfer">Account Transfer</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="life-input py-1.5 text-xs">
            <option value="date_desc">Newest First</option>
            <option value="date_asc">Oldest First</option>
            <option value="amt_desc">Highest Amount</option>
            <option value="amt_asc">Lowest Amount</option>
          </select>
          <button
            type="button"
            onClick={() => setOnlyReview((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
              onlyReview
                ? 'border-[var(--accent-amber)] text-[var(--accent-amber)] bg-[var(--surface-sunken)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            Needs Review ({data.transactions.filter((t) => t.needsReview).length})
          </button>
          <button
            type="button"
            onClick={() => setScopeAllMonths((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs ${
              scopeAllMonths
                ? 'border-[var(--brand-primary)] text-[var(--text-primary)] bg-[var(--surface-sunken)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {scopeAllMonths ? 'All Months' : 'Selected Month'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onClick={() => setImportOpen(true)} className="life-btn-secondary text-xs py-1.5 px-3">
            <Upload className="h-3.5 w-3.5" /> Import CSV
          </button>
          <button type="button" onClick={handleExportCsv} className="life-btn-secondary text-xs py-1.5 px-3">
            <Download className="h-3.5 w-3.5" /> Export
          </button>
          <button type="button" onClick={openNew} className="life-btn-primary text-xs py-1.5 px-3">
            <Plus className="h-3.5 w-3.5" /> Add Transaction
          </button>
        </div>
      </div>

      {/* Transactions List */}
      <div className="life-card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No everyday transactions match"
            description="Record daily expenses, split mixed bills (like Cab + Lunch), or import a historical CSV statement."
            action={
              <button type="button" onClick={openNew} className="life-btn-primary text-xs">
                <Plus className="h-3.5 w-3.5" /> Add First Transaction
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--surface-sunken)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Date</th>
                  <th className="text-left px-4 py-2.5 font-medium">Description</th>
                  <th className="text-left px-4 py-2.5 font-medium">Category</th>
                  <th className="text-left px-4 py-2.5 font-medium">Type</th>
                  <th className="text-left px-4 py-2.5 font-medium">Method</th>
                  <th className="text-right px-4 py-2.5 font-medium">Amount</th>
                  <th className="text-right px-4 py-2.5 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-[var(--surface-hover)]/50">
                    <td className="px-4 py-3 font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                      {formatDate(t.date)}
                    </td>
                    <td className="px-4 py-3 min-w-[200px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[var(--text-primary)]">{t.description}</span>
                        {t.isSplit && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[10px] text-[var(--accent-lavender)]">
                            <Split className="h-2.5 w-2.5" /> Split ({t.splits?.length || 0})
                          </span>
                        )}
                        {t.isRecurring && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[10px] text-[var(--text-secondary)]">
                            <Repeat className="h-2.5 w-2.5" /> {t.recurrenceInterval}
                          </span>
                        )}
                        {t.needsReview && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[10px] text-[var(--accent-amber)]">
                            <AlertTriangle className="h-2.5 w-2.5" /> Review
                          </span>
                        )}
                        {t.receiptUrl && (
                          <a
                            href={t.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10px] text-[var(--accent-lavender)] hover:underline"
                          >
                            Receipt <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      {t.isSplit && t.splits && t.splits.length > 0 && (
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {t.splits.map((s) => `${s.category}: ${formatMoney(s.amount, t.currency)}`).join(' · ')}
                        </p>
                      )}
                      {t.notes && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{t.notes}</p>}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] whitespace-nowrap">
                      {t.isSplit ? 'Mixed (Split)' : t.category}
                      {t.subcategory && <span className="text-[var(--text-muted)]"> · {t.subcategory}</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap capitalize text-[var(--text-secondary)]">
                      {t.accountTransfer ? 'Transfer (excl.)' : t.type === 'income' ? 'Income' : t.classification}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] whitespace-nowrap">{t.paymentMethod}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono-num font-medium whitespace-nowrap ${
                        t.accountTransfer
                          ? 'text-[var(--text-muted)]'
                          : t.type === 'income'
                            ? 'text-[var(--accent-sage)]'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {t.type === 'income' ? '+' : '-'}
                      {formatMoney(t.amount, t.currency)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(t)}
                          title="Duplicate for today"
                          className="p-1.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          title="Edit"
                          className="p-1.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(t)}
                          title="Delete"
                          className="p-1.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] hover:text-[var(--accent-rose)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Transaction Modal (with Auto-Category + Split Editor) */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Transaction' : 'Add Everyday Transaction'}
        subtitle="Supports auto-category suggestion, receipt links, and split allocations."
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Entry Type</label>
              <select value={txType} onChange={(e) => setTxType(e.target.value as 'income' | 'expense')} className="life-input w-full text-xs">
                <option value="expense">Expense</option>
                <option value="income">Income / Allowance</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Amount ({currency})</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                className="life-input w-full text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Date (DD-MM-YYYY)</label>
              <DateInput value={date} onChange={setDate} className="life-input w-full text-xs" required />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Description / Merchant</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => handleDescChange(e.target.value)}
              placeholder="e.g. Cab + Lunch, Domino's Pizza, Blinkit groceries, Jio recharge"
              className="life-input w-full text-xs"
            />
            {txType === 'expense' && description.trim().length >= 3 && (
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Suggested: <strong className="text-[var(--text-primary)]">{suggestion.category}</strong> ({suggestion.classification}) — {suggestion.reason}
              </p>
            )}
          </div>

          {!splitEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] text-[var(--text-muted)] block mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => {
                    setManualCatTouched(true);
                    setCategory(e.target.value);
                  }}
                  className="life-input w-full text-xs"
                >
                  {data.categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[var(--text-muted)] block mb-1">Subcategory (optional)</label>
                <input
                  type="text"
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  placeholder="e.g. Auto, Coffee"
                  className="life-input w-full text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-[var(--text-muted)] block mb-1">Classification</label>
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as typeof classification)}
                  className="life-input w-full text-xs"
                >
                  <option value="essential">Essential</option>
                  <option value="discretionary">Discretionary</option>
                  <option value="transfer">Transfer (excl. from totals)</option>
                </select>
              </div>
            </div>
          )}

          {/* Split Transaction Toggle & Editor */}
          {txType === 'expense' && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={splitEnabled}
                    onChange={(e) => toggleSplit(e.target.checked)}
                    className="rounded"
                  />
                  Split across multiple categories (e.g. Cab ₹200 + Lunch ₹300)
                </label>
                {splitEnabled && (
                  <button
                    type="button"
                    onClick={() =>
                      setSplits((prev) => [
                        ...prev,
                        { category: 'Miscellaneous', subcategory: '', amount: '', classification: 'discretionary', notes: '' },
                      ])
                    }
                    className="text-xs text-[var(--accent-lavender)] hover:underline"
                  >
                    + Add split line
                  </button>
                )}
              </div>

              {splitEnabled && (
                <div className="space-y-2">
                  {splits.map((s, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={s.category}
                        onChange={(e) =>
                          setSplits((prev) => prev.map((row, i) => (i === idx ? { ...row, category: e.target.value } : row)))
                        }
                        className="life-input col-span-5 text-xs py-1.5"
                      >
                        {data.categories.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={s.amount}
                        onChange={(e) =>
                          setSplits((prev) => prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row)))
                        }
                        placeholder="Amt"
                        className="life-input col-span-3 text-xs py-1.5 font-mono-num"
                      />
                      <select
                        value={s.classification}
                        onChange={(e) =>
                          setSplits((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, classification: e.target.value as 'essential' | 'discretionary' } : row,
                            ),
                          )
                        }
                        className="life-input col-span-3 text-xs py-1.5"
                      >
                        <option value="essential">Essential</option>
                        <option value="discretionary">Discretionary</option>
                      </select>
                      <button
                        type="button"
                        disabled={splits.length <= 2}
                        onClick={() => setSplits((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 p-1 text-[var(--text-muted)] hover:text-[var(--accent-rose)] disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {splitCheck && (
                    <p
                      className={`text-[11px] font-mono-num ${
                        splitCheck.valid ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-rose)]'
                      }`}
                    >
                      Allocated: {formatMoney(splitCheck.sum, currency)} / {formatMoney(Number(amount) || 0, currency)} · Remaining:{' '}
                      {formatMoney(splitCheck.remaining, currency)}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Payment Method</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="life-input w-full text-xs">
                {FINANCE_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Receipt Link (optional https:// URL)</label>
              <input
                type="url"
                value={receiptUrl}
                onChange={(e) => setReceiptUrl(e.target.value)}
                placeholder="https://..."
                className="life-input w-full text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
              Recurring
            </label>
            {isRecurring && (
              <select value={recurrenceInterval} onChange={(e) => setRecurrenceInterval(e.target.value)} className="life-input py-1 text-xs">
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            )}
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={accountTransfer} onChange={(e) => setAccountTransfer(e.target.checked)} />
              Self/account transfer (exclude from spending)
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={needsReview} onChange={(e) => setNeedsReview(e.target.checked)} />
              Flag for review
            </label>
          </div>

          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Notes</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="life-input w-full text-xs" />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">
              {busy ? 'Saving...' : editing ? 'Save Changes' : 'Add Transaction'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* CSV Import Modal */}
      <ModalShell
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Historical / Monthly CSV"
        subtitle="Auto-categorizes merchants, preserves original descriptions, flags mixed spends for review, and skips duplicates."
        maxWidth="lg"
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Required columns: <strong>Date</strong> (DD-MM-YYYY or YYYY-MM-DD) and <strong>Amount</strong>. Optional: Type, Category, Subcategory, Classification, Description, Payment Method, Recurring, Notes.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              file.text().then((txt) => setCsvText(txt));
            }}
            className="text-xs text-[var(--text-secondary)]"
          />
          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Date,Amount,Description,Payment Method\n15-01-2027,250,Dominos pizza,UPI\n16-01-2027,500,Cab + Lunch,UPI'}
            className="life-input w-full text-xs font-mono-num"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setImportOpen(false)} className="life-btn-secondary text-xs">
              Cancel
            </button>
            <button type="button" disabled={busy || !csvText.trim()} onClick={handleImportCsv} className="life-btn-primary text-xs">
              {busy ? 'Importing...' : 'Import Rows'}
            </button>
          </div>
        </div>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete transaction?"
        description={`This will permanently remove "${deleteTarget?.description}" (${formatMoney(deleteTarget?.amount, currency)}) and any split lines.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
