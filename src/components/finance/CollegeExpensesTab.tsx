import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ExternalLink, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { COLLEGE_ACADEMIC_YEARS, COLLEGE_EXPENSE_CATEGORIES, formatMoney } from '../../lib/financeHelpers';
import { DateInput } from '../ui/DateTimeInputs';
import { ConfirmDialog, ModalShell } from '../ui/LifePrimitives';
import type { CollegeExpenseRow, FinanceOverviewPayload } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const CollegeExpensesTab: React.FC<Props> = ({ data, currency, onRefresh, onNotify }) => {
  const [yearFilter, setYearFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CollegeExpenseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CollegeExpenseRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [academicYear, setAcademicYear] = useState('Year 2');
  const [semester, setSemester] = useState('Annual');
  const [category, setCategory] = useState('Tuition');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'paid' | 'pending' | 'overdue' | 'not_recorded'>('paid');
  const [paymentDate, setPaymentDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [isTravelAggregate, setIsTravelAggregate] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditing(null);
    setAcademicYear('Year 2');
    setSemester('Annual');
    setCategory('Tuition');
    setDescription('');
    setAmount('');
    setStatus('paid');
    setPaymentDate('');
    setDueDate('');
    setIsTravelAggregate(false);
    setReceiptUrl('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (r: CollegeExpenseRow) => {
    setEditing(r);
    setAcademicYear(r.academicYear);
    setSemester(r.semester || 'Annual');
    setCategory(r.category);
    setDescription(r.description);
    setAmount(r.amount === null || r.amount === undefined ? '' : String(r.amount));
    setStatus(r.status);
    setPaymentDate(r.paymentDate || '');
    setDueDate(r.dueDate || '');
    setIsTravelAggregate(Boolean(r.isTravelAggregate));
    setReceiptUrl(r.receiptUrl || '');
    setNotes(r.notes || '');
    setModalOpen(true);
  };

  const filtered = useMemo(
    () =>
      data.collegeExpenses.filter((r) => yearFilter === 'all' || r.academicYear === yearFilter),
    [data.collegeExpenses, yearFilter],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        academicYear,
        semester,
        category,
        description: description.trim(),
        amount: status === 'not_recorded' ? null : Number(amount || 0),
        currency,
        status,
        paymentDate: paymentDate || null,
        dueDate: dueDate || null,
        isTravelAggregate: isTravelAggregate || category === 'Travel',
        receiptUrl: receiptUrl.trim(),
        notes,
      };
      const res = editing
        ? await authFetch(`/api/finance/college-expenses/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await authFetch('/api/finance/college-expenses', { method: 'POST', body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save college expense');
      setModalOpen(false);
      await onRefresh();
      onNotify(editing ? 'College expense updated.' : 'College expense added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await authFetch(`/api/finance/college-expenses/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setDeleteTarget(null);
      await onRefresh();
      onNotify('College expense deleted.');
    } catch {
      onNotify('Could not delete record.', 'err');
    }
  };

  const yoyChart = data.collegeTotals.years.map((y) => ({
    year: y.academicYear,
    collegeExcludingTravel: y.collegeExcludingTravel,
    travel: y.travelTabTotal > 0 ? y.travelTabTotal : y.travelInCollegeLedger,
  }));

  return (
    <div className="space-y-5">
      {/* KPI Rollup */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {data.collegeTotals.years.map((y) => (
          <div key={y.academicYear} className="life-card p-4 space-y-1">
            <p className="text-[11px] text-[var(--text-muted)]">{y.academicYear} Recorded Total</p>
            <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">
              {formatMoney(y.recordedCollegeTotal, currency)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {y.notRecordedCount > 0
                ? `${y.notRecordedCount} category(s) Not recorded`
                : `Combined incl. flights: ${formatMoney(y.combinedNoDoubleCount, currency)}`}
            </p>
          </div>
        ))}
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">All Years Combined (No Double-Count)</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-lavender)]">
            {formatMoney(data.collegeTotals.grandCombinedNoDoubleCount, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Excludes duplicate Travel summary line
          </p>
        </div>
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">Pending / Not Recorded</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-amber)]">
            {data.collegeTotals.totalNotRecorded}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">Kept distinct from ₹0</p>
        </div>
      </div>

      {/* Double-count prevention notice */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="h-4 w-4 text-[var(--accent-lavender)] shrink-0 mt-0.5" />
        <p>
          College expenses are kept strictly separate from your <strong className="text-[var(--text-primary)]">₹5,000 monthly allowance</strong>.
          Year 1 Travel ({formatMoney(60625, currency)}) is marked as a linked aggregate so combined totals never double-count flights tracked in the Travel tab.
          Missing Year 2 entries are explicitly shown as <strong className="text-[var(--text-primary)]">Not recorded</strong> — never assumed to be ₹0.
        </p>
      </div>

      {/* Year Comparison Chart */}
      {yoyChart.length > 0 && (
        <div className="life-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Academic Year Comparison (No Double-Counting)</h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yoyChart}>
                <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={62} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown) => formatMoney(Number(v), currency)}
                />
                <Bar dataKey="collegeExcludingTravel" name="College (excl. flights)" fill="var(--brand-primary)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="travel" name="Hometown Flights" fill="var(--accent-sage)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Filter & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="life-input text-xs py-1.5">
            <option value="all">All Academic Years</option>
            {COLLEGE_ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        <button type="button" onClick={openNew} className="life-btn-primary text-xs">
          <Plus className="h-3.5 w-3.5" /> Add College Expense
        </button>
      </div>

      {/* Table */}
      <div className="life-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[var(--surface-sunken)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Year / Sem</th>
                <th className="text-left px-4 py-2.5 font-medium">Category</th>
                <th className="text-left px-4 py-2.5 font-medium">Description</th>
                <th className="text-left px-4 py-2.5 font-medium">Status</th>
                <th className="text-left px-4 py-2.5 font-medium">Date</th>
                <th className="text-right px-4 py-2.5 font-medium">Amount</th>
                <th className="text-right px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--surface-hover)]/50">
                  <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                    {r.academicYear} · {r.semester}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-[var(--text-primary)]">{r.category}</td>
                  <td className="px-4 py-3 min-w-[200px]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[var(--text-primary)]">{r.description}</span>
                      {r.isTravelAggregate && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--accent-lavender)]">
                          Linked to Travel
                        </span>
                      )}
                      {r.receiptUrl && (
                        <a
                          href={r.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] text-[var(--accent-lavender)] inline-flex items-center gap-0.5 hover:underline"
                        >
                          Receipt <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    {r.notes && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{r.notes}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`capitalize text-[11px] font-medium ${
                        r.status === 'paid'
                          ? 'text-[var(--accent-sage)]'
                          : r.status === 'overdue'
                            ? 'text-[var(--accent-rose)]'
                            : r.status === 'not_recorded'
                              ? 'text-[var(--accent-amber)]'
                              : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {r.status === 'not_recorded' ? 'Not recorded' : r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                    {r.paymentDate ? formatDate(r.paymentDate) : r.dueDate ? `Due ${formatDate(r.dueDate)}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-medium whitespace-nowrap text-[var(--text-primary)]">
                    {r.status === 'not_recorded' || r.amount === null ? (
                      <span className="text-[var(--accent-amber)]">Not recorded</span>
                    ) : (
                      formatMoney(r.amount, r.currency)
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(r)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit College Expense' : 'Add College Expense / Future Fee'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Academic Year</label>
              <select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className="life-input w-full text-xs">
                {COLLEGE_ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Semester</label>
              <input type="text" value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="Annual / Sem 3" className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="life-input w-full text-xs">
                {COLLEGE_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Description</label>
            <input type="text" required value={description} onChange={(e) => setDescription(e.target.value)} className="life-input w-full text-xs" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="life-input w-full text-xs">
                <option value="paid">Paid</option>
                <option value="pending">Pending / Planned</option>
                <option value="overdue">Overdue</option>
                <option value="not_recorded">Not recorded (do not assume ₹0)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Amount ({currency})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={status === 'not_recorded'}
                required={status !== 'not_recorded'}
                value={status === 'not_recorded' ? '' : amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={status === 'not_recorded' ? 'Not recorded' : '425000'}
                className="life-input w-full text-xs font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Payment Date (DD-MM-YYYY)</label>
              <DateInput value={paymentDate} onChange={setPaymentDate} className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Due Date (optional)</label>
              <DateInput value={dueDate} onChange={setDueDate} className="life-input w-full text-xs" />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Receipt URL (optional https://)</label>
            <input type="url" value={receiptUrl} onChange={(e) => setReceiptUrl(e.target.value)} className="life-input w-full text-xs" />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input type="checkbox" checked={isTravelAggregate} onChange={(e) => setIsTravelAggregate(e.target.checked)} />
            Linked Travel aggregate (exclude from combined College + Travel totals to prevent double-counting)
          </label>

          <div>
            <label className="text-[11px] text-[var(--text-muted)] block mb-1">Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="life-input w-full text-xs" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary text-xs">Cancel</button>
            <button type="submit" disabled={busy} className="life-btn-primary text-xs">{busy ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete college expense?"
        description={`Remove "${deleteTarget?.description}" from ${deleteTarget?.academicYear}?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
