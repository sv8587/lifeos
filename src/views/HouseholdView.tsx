import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, CheckSquare, Home, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate } from '../lib/dateTimeFormat';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, ModalShell, PageHeader, SegmentedTabs, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import { DateInput } from '../components/ui/DateTimeInputs';

interface HouseholdItem {
  id: string;
  itemType: 'chore' | 'supply' | 'maintenance' | 'bill' | 'appliance';
  title: string;
  roomOrArea: string;
  status: 'pending' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'done';
  quantity: string;
  dueDate: string | null;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  estimatedCost: string | null;
  vendorOrWarranty: string;
  linkedCalendarEventId: string | null;
  linkedTaskId: string | null;
  notes: string;
}

export const HouseholdView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);

  const [items, setItems] = useState<HouseholdItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | HouseholdItem['itemType']>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HouseholdItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HouseholdItem | null>(null);

  const [form, setForm] = useState({
    itemType: 'chore' as HouseholdItem['itemType'],
    title: '',
    roomOrArea: 'Room',
    status: 'pending' as HouseholdItem['status'],
    quantity: '',
    dueDate: '',
    recurrence: 'none' as HouseholdItem['recurrence'],
    estimatedCost: '',
    vendorOrWarranty: '',
    notes: '',
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/household');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { items: HouseholdItem[] };
      setItems(data.items || []);
    } catch {
      pushToast('Could not load household items.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      itemType: tab === 'all' ? 'chore' : tab,
      title: '',
      roomOrArea: 'Room',
      status: tab === 'supply' ? 'in_stock' : 'pending',
      quantity: '',
      dueDate: '',
      recurrence: 'none',
      estimatedCost: '',
      vendorOrWarranty: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: HouseholdItem) => {
    setEditing(item);
    setForm({
      itemType: item.itemType,
      title: item.title,
      roomOrArea: item.roomOrArea,
      status: item.status,
      quantity: item.quantity,
      dueDate: item.dueDate || '',
      recurrence: item.recurrence,
      estimatedCost: item.estimatedCost ? String(Number(item.estimatedCost)) : '',
      vendorOrWarranty: item.vendorOrWarranty,
      notes: item.notes,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const payload = {
      itemType: form.itemType,
      title: form.title.trim(),
      roomOrArea: form.roomOrArea || 'Room',
      status: form.status,
      quantity: form.quantity,
      dueDate: form.dueDate || null,
      recurrence: form.recurrence,
      estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : null,
      vendorOrWarranty: form.vendorOrWarranty,
      notes: form.notes,
    };
    const res = await authFetch(editing ? `/api/life/household/${editing.id}` : '/api/life/household', {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: HouseholdItem };
      setItems((prev) => (editing ? prev.map((x) => (x.id === data.item.id ? data.item : x)) : [data.item, ...prev]));
      setModalOpen(false);
      pushToast(editing ? 'Updated.' : 'Household item added.', 'success');
    } else {
      pushToast('Failed to save item.', 'error');
    }
  };

  const quickStatus = async (item: HouseholdItem, next: HouseholdItem['status']) => {
    const res = await authFetch(`/api/life/household/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: HouseholdItem };
      setItems((prev) => prev.map((x) => (x.id === data.item.id ? data.item : x)));
    }
  };

  const pushCalendar = async (item: HouseholdItem) => {
    const res = await authFetch(`/api/life/household/${item.id}/push-to-calendar`, { method: 'POST' });
    if (res.ok) {
      await loadItems();
      pushToast('Added to Calendar.', 'success');
    }
  };

  const pushTask = async (item: HouseholdItem) => {
    const res = await authFetch(`/api/life/household/${item.id}/push-to-task`, { method: 'POST' });
    if (res.ok) {
      await loadItems();
      pushToast('Added to Tasks.', 'success');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/household/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      pushToast('Removed.', 'success');
    }
    setDeleteTarget(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab !== 'all' && item.itemType !== tab) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.roomOrArea.toLowerCase().includes(q);
    });
  }, [items, tab, search]);

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Lifestyle"
        title="Household"
        subtitle="Track chores, hostel/room supplies, maintenance, bills, and appliances — push any item straight to Calendar or Tasks."
        actions={
          <button type="button" onClick={openCreate} className="life-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Add item
          </button>
        }
      />

      <div className="surface-card rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatDatum label="Total items" value={items.length} />
        <StatDatum label="Pending chores" value={items.filter((i) => i.itemType === 'chore' && i.status !== 'done').length} tone="lavender" />
        <StatDatum label="Low / out of stock" value={items.filter((i) => i.status === 'low_stock' || i.status === 'out_of_stock').length} tone="rose" />
        <StatDatum label="Bills & maintenance" value={items.filter((i) => i.itemType === 'bill' || i.itemType === 'maintenance').length} tone="amber" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            { id: 'all', label: 'All', badge: items.length },
            { id: 'chore', label: 'Chores' },
            { id: 'supply', label: 'Supplies' },
            { id: 'maintenance', label: 'Maintenance' },
            { id: 'bill', label: 'Bills' },
            { id: 'appliance', label: 'Appliances' },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="life-input pl-8 !py-1.5 !text-xs w-44" />
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--text-muted)] py-10 text-center">Loading household items...</p>
      ) : filtered.length === 0 ? (
        <div className="surface-card rounded-xl">
          <EmptyState icon={Home} title="Nothing tracked here yet" description="Add room chores, toiletries/supplies, laundry, bills, or appliances." action={<button type="button" onClick={openCreate} className="life-btn-secondary">Add first item</button>} />
        </div>
      ) : (
        <div className="surface-card rounded-xl divide-y divide-[var(--border-subtle)] overflow-hidden">
          {filtered.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-hover)]/40 transition-colors">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[var(--text-primary)]">{item.title}</span>
                  <span className="text-[11px] text-[var(--text-muted)] capitalize">{item.itemType} · {item.roomOrArea}</span>
                  {item.quantity && <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">Qty: {item.quantity}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  {item.dueDate && <span className="font-mono-num">Due: {formatDate(item.dueDate)}</span>}
                  {item.recurrence !== 'none' && <span className="capitalize">{item.recurrence}</span>}
                  {item.estimatedCost && <span className="font-mono-num">₹{Number(item.estimatedCost).toLocaleString('en-IN')}</span>}
                  {item.vendorOrWarranty && <span>{item.vendorOrWarranty}</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={item.status}
                  onChange={(e) => void quickStatus(item, e.target.value as HouseholdItem['status'])}
                  className="life-input !py-1 !text-[11px] w-28"
                >
                  <option value="pending">Pending</option>
                  <option value="done">Done</option>
                  <option value="in_stock">In stock</option>
                  <option value="low_stock">Low stock</option>
                  <option value="out_of_stock">Out of stock</option>
                </select>
                <button type="button" onClick={() => void pushCalendar(item)} title="Add to Calendar" className="life-btn-secondary !px-2 !py-1.5">
                  <CalendarPlus className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => void pushTask(item)} title="Add to Tasks" className="life-btn-secondary !px-2 !py-1.5">
                  <CheckSquare className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => openEdit(item)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setDeleteTarget(item)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit household item' : 'Add household item'} maxWidth="lg">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Title *</span>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="life-input" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Type</span>
              <select value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value as HouseholdItem['itemType'] })} className="life-input">
                <option value="chore">Chore</option>
                <option value="supply">Supply</option>
                <option value="maintenance">Maintenance</option>
                <option value="bill">Bill</option>
                <option value="appliance">Appliance</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Room / Area</span>
              <input value={form.roomOrArea} onChange={(e) => setForm({ ...form, roomOrArea: e.target.value })} className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Status</span>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as HouseholdItem['status'] })} className="life-input">
                <option value="pending">Pending</option>
                <option value="done">Done</option>
                <option value="in_stock">In stock</option>
                <option value="low_stock">Low stock</option>
                <option value="out_of_stock">Out of stock</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Due date</span>
              <DateInput value={form.dueDate} onChange={(v) => setForm({ ...form, dueDate: v })} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Recurrence</span>
              <select value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value as HouseholdItem['recurrence'] })} className="life-input">
                <option value="none">None</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Est. cost (₹)</span>
              <input type="number" min="0" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} className="life-input font-mono-num" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Quantity</span>
              <input value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="e.g., 2 bottles" className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Vendor / Warranty</span>
              <input value={form.vendorOrWarranty} onChange={(e) => setForm({ ...form, vendorOrWarranty: e.target.value })} className="life-input" />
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
        title="Delete household item?"
        description={`"${deleteTarget?.title || ''}" will be permanently deleted.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
