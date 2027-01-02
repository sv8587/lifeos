import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarPlus, CheckSquare, Pencil, Plane, Plus, Square, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate } from '../lib/dateTimeFormat';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, ModalShell, PageHeader, SectionHeader, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import { DateInput, TimeInput } from '../components/ui/DateTimeInputs';

interface ItineraryItem {
  id: string;
  day: string;
  title: string;
  time: string;
  notes: string;
}

interface PackingItem {
  id: string;
  item: string;
  packed: boolean;
}

interface TripItem {
  id: string;
  title: string;
  destination: string;
  origin: string;
  startDate: string | null;
  endDate: string | null;
  status: 'planning' | 'booked' | 'completed' | 'cancelled';
  academicYear: string;
  budgetAmount: string | null;
  tripGroupId: string;
  itinerary: ItineraryItem[];
  packingList: PackingItem[];
  linkedCalendarEventId: string | null;
  notes: string;
  linkedFinanceTotal: number;
  linkedFinanceCount: number;
}

export const TravelView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const [trips, setTrips] = useState<TripItem[]>([]);
  const [financeSummary, setFinanceSummary] = useState<{
    totalRecords: number;
    totalSpent: number;
    availableTripGroups: string[];
  }>({ totalRecords: 0, totalSpent: 0, availableTripGroups: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TripItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TripItem | null>(null);

  const [packText, setPackText] = useState('');
  const [itinForm, setItinForm] = useState({ day: 'Day 1', time: '09:00', title: '', notes: '' });

  const [form, setForm] = useState({
    title: '',
    destination: '',
    origin: '',
    startDate: '',
    endDate: '',
    status: 'planning' as TripItem['status'],
    academicYear: '',
    budgetAmount: '',
    tripGroupId: '',
    notes: '',
  });

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/travel-trips');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        trips: TripItem[];
        financeTravelSummary: typeof financeSummary;
      };
      setTrips(data.trips || []);
      setFinanceSummary(data.financeTravelSummary || { totalRecords: 0, totalSpent: 0, availableTripGroups: [] });
      setSelectedId((prev) => prev || data.trips?.[0]?.id || null);
    } catch {
      pushToast('Could not load travel trips.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  const active = trips.find((t) => t.id === selectedId) || null;

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      destination: '',
      origin: '',
      startDate: '',
      endDate: '',
      status: 'planning',
      academicYear: '',
      budgetAmount: '',
      tripGroupId: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: TripItem) => {
    setEditing(t);
    setForm({
      title: t.title,
      destination: t.destination,
      origin: t.origin,
      startDate: t.startDate || '',
      endDate: t.endDate || '',
      status: t.status,
      academicYear: t.academicYear,
      budgetAmount: t.budgetAmount ? String(Number(t.budgetAmount)) : '',
      tripGroupId: t.tripGroupId,
      notes: t.notes,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.destination.trim()) return;
    const payload = {
      title: form.title.trim(),
      destination: form.destination.trim(),
      origin: form.origin,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      status: form.status,
      academicYear: form.academicYear,
      budgetAmount: form.budgetAmount ? Number(form.budgetAmount) : null,
      tripGroupId: form.tripGroupId.trim(),
      notes: form.notes,
    };
    const res = await authFetch(editing ? `/api/life/travel-trips/${editing.id}` : '/api/life/travel-trips', {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setModalOpen(false);
      await loadTrips();
      pushToast(editing ? 'Trip updated.' : 'Trip planned.', 'success');
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      pushToast(err.error || 'Could not save trip.', 'error');
    }
  };

  const updateTripArrays = async (trip: TripItem, patch: { itinerary?: ItineraryItem[]; packingList?: PackingItem[] }) => {
    const res = await authFetch(`/api/life/travel-trips/${trip.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await loadTrips();
    }
  };

  const pushToCalendar = async (trip: TripItem) => {
    const res = await authFetch(`/api/life/travel-trips/${trip.id}/add-to-calendar`, { method: 'POST' });
    if (res.ok) {
      await loadTrips();
      pushToast('Added trip to Calendar.', 'success');
    } else {
      pushToast('Could not add trip to Calendar.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/travel-trips/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setTrips((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      if (selectedId === deleteTarget.id) setSelectedId(null);
      pushToast('Trip deleted.', 'success');
    }
    setDeleteTarget(null);
  };

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Lifestyle"
        title="Travel"
        subtitle="Plan itineraries, packing lists, and trip budgets — linked directly to your existing Finance travel ledger so flights are never double-counted."
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setActiveNav('finance')} className="life-btn-secondary">
              Finance Flight Ledger
            </button>
            <button type="button" onClick={openCreate} className="life-btn-primary">
              <Plus className="h-3.5 w-3.5" />
              Plan trip
            </button>
          </div>
        }
      />

      <div className="surface-card rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatDatum label="Planned trips" value={trips.length} />
        <StatDatum label="Upcoming / booked" value={trips.filter((t) => t.status === 'booked' || t.status === 'planning').length} tone="lavender" />
        <StatDatum label="Finance flight records" value={financeSummary.totalRecords} detail="From Money & Finance" />
        <StatDatum label="Total flights ledger" value={`₹${Math.round(financeSummary.totalSpent).toLocaleString('en-IN')}`} tone="sage" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 surface-card rounded-xl p-3 space-y-1.5 max-h-[600px] overflow-y-auto">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">Loading trips...</p>
          ) : trips.length === 0 ? (
            <EmptyState icon={Plane} title="No trips planned yet" description="Create a trip to build itineraries and packing checklists alongside your finance flight records." action={<button type="button" onClick={openCreate} className="life-btn-secondary">Plan first trip</button>} />
          ) : (
            trips.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left rounded-lg p-3 border transition-colors ${
                  t.id === selectedId
                    ? 'bg-[var(--surface-sunken)] border-[var(--border-strong)]'
                    : 'border-transparent hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-[var(--text-primary)] truncate">{t.title}</p>
                  <span className="text-[10px] text-[var(--text-muted)] capitalize shrink-0">{t.status}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t.origin ? `${t.origin} → ` : ''}{t.destination}</p>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono-num mt-1.5">
                  <span>{t.startDate ? formatDate(t.startDate) : 'TBD'}</span>
                  {t.linkedFinanceTotal > 0 && <span className="text-[var(--accent-sage)]">₹{Math.round(t.linkedFinanceTotal).toLocaleString('en-IN')} linked</span>}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-8 surface-card rounded-xl p-5">
          {!active ? (
            <EmptyState icon={Plane} title="Select a trip" description="Pick a trip from the list to manage its itinerary and packing checklist." />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">{active.title}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {active.origin ? `${active.origin} → ` : ''}{active.destination}
                    {active.startDate ? ` · ${formatDate(active.startDate)}` : ''}
                    {active.endDate ? ` to ${formatDate(active.endDate)}` : ''}
                  </p>
                  {active.tripGroupId && (
                    <p className="text-[11px] text-[var(--accent-sage)] font-mono-num mt-1">
                      Linked Finance group "{active.tripGroupId}": {active.linkedFinanceCount} flight record(s) · ₹{Math.round(active.linkedFinanceTotal).toLocaleString('en-IN')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => void pushToCalendar(active)} className="life-btn-secondary !py-1.5">
                    <CalendarPlus className="h-3.5 w-3.5" />
                    {active.linkedCalendarEventId ? 'Re-add to Calendar' : 'Add to Calendar'}
                  </button>
                  <button type="button" onClick={() => openEdit(active)} className="life-btn-secondary !px-2.5 !py-1.5">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => setDeleteTarget(active)} className="life-btn-secondary !px-2.5 !py-1.5 text-[var(--accent-rose)]">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-3">
                  <SectionHeader title="Itinerary" meta={`${active.itinerary.length}`} />
                  <div className="grid grid-cols-3 gap-1.5">
                    <input value={itinForm.day} onChange={(e) => setItinForm({ ...itinForm, day: e.target.value })} placeholder="Day 1" className="life-input !py-1 !text-xs" />
                    <TimeInput value={itinForm.time} onChange={(v) => setItinForm({ ...itinForm, time: v })} />
                    <button
                      type="button"
                      onClick={() => {
                        if (!itinForm.title.trim()) return;
                        const next = [...active.itinerary, { id: `it_${Date.now()}`, ...itinForm, title: itinForm.title.trim() }];
                        void updateTripArrays(active, { itinerary: next });
                        setItinForm({ ...itinForm, title: '', notes: '' });
                      }}
                      className="life-btn-secondary !py-1 !text-xs"
                    >
                      Add stop
                    </button>
                  </div>
                  <input
                    value={itinForm.title}
                    onChange={(e) => setItinForm({ ...itinForm, title: e.target.value })}
                    placeholder="Activity or transit step..."
                    className="life-input !py-1.5 !text-xs"
                  />
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {active.itinerary.map((it) => (
                      <div key={it.id} className="flex items-start justify-between gap-2 rounded-lg bg-[var(--surface-sunken)] px-3 py-2 text-xs">
                        <div>
                          <p className="font-medium text-[var(--text-primary)]">{it.title}</p>
                          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{it.day} · {it.time}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void updateTripArrays(active, { itinerary: active.itinerary.filter((x) => x.id !== it.id) })}
                          className="text-[var(--text-muted)] hover:text-[var(--accent-rose)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <SectionHeader
                    title="Packing list"
                    meta={`${active.packingList.filter((p) => p.packed).length}/${active.packingList.length}`}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      value={packText}
                      onChange={(e) => setPackText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && packText.trim()) {
                          void updateTripArrays(active, {
                            packingList: [...active.packingList, { id: `pk_${Date.now()}`, item: packText.trim(), packed: false }],
                          });
                          setPackText('');
                        }
                      }}
                      placeholder="Add item to pack..."
                      className="life-input flex-1 !py-1.5 !text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!packText.trim()) return;
                        void updateTripArrays(active, {
                          packingList: [...active.packingList, { id: `pk_${Date.now()}`, item: packText.trim(), packed: false }],
                        });
                        setPackText('');
                      }}
                      className="life-btn-secondary !py-1.5 !text-xs"
                    >
                      Add
                    </button>
                  </div>
                  <div className="space-y-1 max-h-60 overflow-y-auto">
                    {active.packingList.map((pk) => (
                      <div key={pk.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--surface-hover)] text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            void updateTripArrays(active, {
                              packingList: active.packingList.map((x) => (x.id === pk.id ? { ...x, packed: !x.packed } : x)),
                            })
                          }
                        >
                          {pk.packed ? <CheckSquare className="h-4 w-4 text-[var(--accent-sage)]" /> : <Square className="h-4 w-4 text-[var(--text-muted)]" />}
                        </button>
                        <span className={`flex-1 ${pk.packed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>{pk.item}</span>
                        <button
                          type="button"
                          onClick={() => void updateTripArrays(active, { packingList: active.packingList.filter((x) => x.id !== pk.id) })}
                          className="text-[var(--text-muted)] hover:text-[var(--accent-rose)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit trip' : 'Plan trip'} maxWidth="lg">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Trip title *</span>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Semester Break Home" className="life-input" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Origin</span>
              <input value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} placeholder="MAA" className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Destination *</span>
              <input required value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} placeholder="AMD" className="life-input" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Start date</span>
              <DateInput value={form.startDate} onChange={(v) => setForm({ ...form, startDate: v })} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">End date</span>
              <DateInput value={form.endDate} onChange={(v) => setForm({ ...form, endDate: v })} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Status</span>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TripItem['status'] })} className="life-input">
                <option value="planning">Planning</option>
                <option value="booked">Booked</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Budget (₹)</span>
              <input type="number" min="0" value={form.budgetAmount} onChange={(e) => setForm({ ...form, budgetAmount: e.target.value })} className="life-input font-mono-num" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Link Finance trip group ID</span>
              <input list="lifeos-trip-groups" value={form.tripGroupId} onChange={(e) => setForm({ ...form, tripGroupId: e.target.value })} placeholder="Optional tripGroupId" className="life-input" />
              <datalist id="lifeos-trip-groups">
                {financeSummary.availableTripGroups.map((g) => <option key={g} value={g} />)}
              </datalist>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Notes</span>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="life-input w-full" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary">Cancel</button>
            <button type="submit" className="life-btn-primary">Save</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete trip?"
        description={`"${deleteTarget?.title || ''}" will be removed. Your Finance flight records stay intact.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
