import React, { useMemo, useState } from 'react';
import { Pencil, Plane, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { COLLEGE_ACADEMIC_YEARS, formatMoney } from '../../lib/financeHelpers';
import { DateInput } from '../ui/DateTimeInputs';
import { ConfirmDialog, ModalShell } from '../ui/LifePrimitives';
import type { FinanceOverviewPayload, TravelExpenseRow } from './FinanceTypes';

interface Props {
  data: FinanceOverviewPayload;
  currency: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const TravelTab: React.FC<Props> = ({ data, currency, onRefresh, onNotify }) => {
  const [yearFilter, setYearFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TravelExpenseRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TravelExpenseRow | null>(null);
  const [busy, setBusy] = useState(false);

  const [academicYear, setAcademicYear] = useState('Year 2');
  const [route, setRoute] = useState('AMD-MAA');
  const [origin, setOrigin] = useState('AMD');
  const [destination, setDestination] = useState('MAA');
  const [airline, setAirline] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'booked' | 'completed' | 'cancelled' | 'summary'>('completed');
  const [tripGroupId, setTripGroupId] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditing(null);
    setAcademicYear('Year 2');
    setRoute('AMD-MAA');
    setOrigin('AMD');
    setDestination('MAA');
    setAirline('');
    setBookingDate('');
    setTravelDate('');
    setAmount('');
    setStatus('completed');
    setTripGroupId('');
    setReceiptUrl('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (r: TravelExpenseRow) => {
    setEditing(r);
    setAcademicYear(r.academicYear);
    setRoute(r.route);
    setOrigin(r.origin || 'AMD');
    setDestination(r.destination || 'MAA');
    setAirline(r.airline || '');
    setBookingDate(r.bookingDate || '');
    setTravelDate(r.travelDate || '');
    setAmount(String(r.amount));
    setStatus(r.status);
    setTripGroupId(r.tripGroupId || '');
    setReceiptUrl(r.receiptUrl || '');
    setNotes(r.notes || '');
    setModalOpen(true);
  };

  const filtered = useMemo(
    () => data.travelExpenses.filter((r) => yearFilter === 'all' || r.academicYear === yearFilter),
    [data.travelExpenses, yearFilter],
  );

  const summaryByYear = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of data.travelExpenses) {
      if (r.status === 'cancelled') continue;
      map.set(r.academicYear, (map.get(r.academicYear) || 0) + (Number(r.amount) || 0));
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [data.travelExpenses]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        academicYear,
        route: route.trim() || `${origin}-${destination}`,
        origin: origin.trim().toUpperCase(),
        destination: destination.trim().toUpperCase(),
        airline: airline.trim(),
        bookingDate: bookingDate || null,
        travelDate: travelDate || null,
        amount: Number(amount),
        currency,
        status,
        tripGroupId: tripGroupId.trim(),
        receiptUrl: receiptUrl.trim(),
        notes,
      };
      const res = editing
        ? await authFetch(`/api/finance/travel/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await authFetch('/api/finance/travel', { method: 'POST', body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save flight entry');
      setModalOpen(false);
      await onRefresh();
      onNotify(editing ? 'Flight entry updated.' : 'Flight entry added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await authFetch(`/api/finance/travel/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setDeleteTarget(null);
      await onRefresh();
      onNotify('Flight entry deleted.');
    } catch {
      onNotify('Could not delete entry.', 'err');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {summaryByYear.map(([yr, total]) => (
          <div key={yr} className="life-card p-4 space-y-1">
            <p className="text-[11px] text-[var(--text-muted)]">{yr} Hometown Flights</p>
            <p className="font-mono-num text-xl font-semibold text-[var(--text-primary)]">{formatMoney(total, currency)}</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Separate from local transport & allowance</p>
          </div>
        ))}
        <div className="life-card p-4 space-y-1">
          <p className="text-[11px] text-[var(--text-muted)]">All-Time Hometown Flights</p>
          <p className="font-mono-num text-xl font-semibold text-[var(--accent-lavender)]">
            {formatMoney(data.collegeTotals.grandTravelTab, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">AMD ↔ MAA & custom routes</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="life-input text-xs py-1.5">
          <option value="all">All Academic Years</option>
          {COLLEGE_ACADEMIC_YEARS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <button type="button" onClick={openNew} className="life-btn-primary text-xs">
          <Plus className="h-3.5 w-3.5" /> Add Flight
        </button>
      </div>

      <div className="life-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[var(--surface-sunken)] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Academic Year</th>
                <th className="text-left px-4 py-2.5 font-medium">Route</th>
                <th className="text-left px-4 py-2.5 font-medium">Airline</th>
                <th className="text-left px-4 py-2.5 font-medium">Travel Date</th>
                <th className="text-left px-4 py-2.5 font-medium">Status</th>
                <th className="text-right px-4 py-2.5 font-medium">Amount</th>
                <th className="text-right px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--surface-hover)]/50">
                  <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">{r.academicYear}</td>
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Plane className="h-3.5 w-3.5 text-[var(--accent-lavender)]" />
                      {r.route}
                    </span>
                    {r.tripGroupId && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                        Trip: {r.tripGroupId}
                      </span>
                    )}
                    {r.notes && <p className="text-[11px] font-normal text-[var(--text-muted)] mt-0.5">{r.notes}</p>}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">{r.airline || '—'}</td>
                  <td className="px-4 py-3 font-mono-num text-[var(--text-secondary)] whitespace-nowrap">
                    {r.travelDate ? formatDate(r.travelDate) : 'Annual Summary'}
                  </td>
                  <td className="px-4 py-3 capitalize text-[var(--text-secondary)]">{r.status}</td>
                  <td className="px-4 py-3 text-right font-mono-num font-medium text-[var(--text-primary)]">
                    {formatMoney(r.amount, r.currency)}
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

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Flight' : 'Add Hometown Flight'} maxWidth="lg">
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
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Quick Route</label>
              <select
                value={['AMD-MAA', 'MAA-AMD'].includes(route) ? route : 'custom'}
                onChange={(e) => {
                  if (e.target.value === 'AMD-MAA') {
                    setRoute('AMD-MAA'); setOrigin('AMD'); setDestination('MAA');
                  } else if (e.target.value === 'MAA-AMD') {
                    setRoute('MAA-AMD'); setOrigin('MAA'); setDestination('AMD');
                  } else {
                    setRoute('');
                  }
                }}
                className="life-input w-full text-xs"
              >
                <option value="AMD-MAA">AMD → MAA</option>
                <option value="MAA-AMD">MAA → AMD</option>
                <option value="custom">Custom Route</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Amount ({currency})</label>
              <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="life-input w-full text-xs font-mono-num" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Origin</label>
              <input type="text" required value={origin} onChange={(e) => { setOrigin(e.target.value); setRoute(`${e.target.value.toUpperCase()}-${destination.toUpperCase()}`); }} className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Destination</label>
              <input type="text" required value={destination} onChange={(e) => { setDestination(e.target.value); setRoute(`${origin.toUpperCase()}-${e.target.value.toUpperCase()}`); }} className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Airline</label>
              <input type="text" value={airline} onChange={(e) => setAirline(e.target.value)} placeholder="IndiGo, Air India..." className="life-input w-full text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Booking Date</label>
              <DateInput value={bookingDate} onChange={setBookingDate} className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Travel Date</label>
              <DateInput value={travelDate} onChange={setTravelDate} className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="life-input w-full text-xs">
                <option value="booked">Booked</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="summary">Annual Summary</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Return-Journey Group ID (optional)</label>
              <input type="text" value={tripGroupId} onChange={(e) => setTripGroupId(e.target.value)} placeholder="e.g. Diwali-2026" className="life-input w-full text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Ticket URL (optional https://)</label>
              <input type="url" value={receiptUrl} onChange={(e) => setReceiptUrl(e.target.value)} className="life-input w-full text-xs" />
            </div>
          </div>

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
        title="Delete flight entry?"
        description={`Remove ${deleteTarget?.route} (${formatMoney(deleteTarget?.amount, currency)})?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
