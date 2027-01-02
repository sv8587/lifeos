import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Compass, MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate } from '../lib/dateTimeFormat';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, ModalShell, PageHeader, SegmentedTabs, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import { DateInput } from '../components/ui/DateTimeInputs';

interface BucketItem {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  targetTimeframe: string;
  priority: 'low' | 'medium' | 'high';
  status: 'dream' | 'planned' | 'in_progress' | 'completed';
  estimatedCost: string | null;
  completedDate: string | null;
  memories: string;
  linkedGoalId: string | null;
  linkedProjectId: string | null;
}

const CATEGORIES = ['Experience', 'Travel', 'Learning', 'Creative', 'Adventure', 'Career', 'Personal'];

export const BucketListView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const [items, setItems] = useState<BucketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'dream' | 'planned' | 'in_progress' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BucketItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BucketItem | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Experience',
    location: '',
    targetTimeframe: '',
    priority: 'medium' as 'low' | 'medium' | 'high',
    status: 'dream' as 'dream' | 'planned' | 'in_progress' | 'completed',
    estimatedCost: '',
    completedDate: '',
    memories: '',
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/bucket-list');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { items: BucketItem[] };
      setItems(data.items || []);
    } catch {
      pushToast('Could not load bucket list.', 'error');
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
      title: '',
      description: '',
      category: 'Experience',
      location: '',
      targetTimeframe: '',
      priority: 'medium',
      status: 'dream',
      estimatedCost: '',
      completedDate: '',
      memories: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: BucketItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      location: item.location,
      targetTimeframe: item.targetTimeframe,
      priority: item.priority,
      status: item.status,
      estimatedCost: item.estimatedCost ? String(Number(item.estimatedCost)) : '',
      completedDate: item.completedDate || '',
      memories: item.memories,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const body = {
      title: form.title.trim(),
      description: form.description,
      category: form.category,
      location: form.location,
      targetTimeframe: form.targetTimeframe,
      priority: form.priority,
      status: form.status,
      estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : null,
      completedDate: form.completedDate || null,
      memories: form.memories,
    };
    const res = await authFetch(editing ? `/api/life/bucket-list/${editing.id}` : '/api/life/bucket-list', {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: BucketItem };
      setItems((prev) => (editing ? prev.map((x) => (x.id === data.item.id ? data.item : x)) : [data.item, ...prev]));
      setModalOpen(false);
      pushToast(editing ? 'Bucket list item updated.' : 'Added to bucket list.', 'success');
    } else {
      pushToast('Failed to save item.', 'error');
    }
  };

  const handleConvert = async (item: BucketItem, target: 'goal' | 'project') => {
    const res = await authFetch(`/api/life/bucket-list/${item.id}/convert`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: BucketItem; alreadyLinked?: boolean };
      setItems((prev) => prev.map((x) => (x.id === data.item.id ? data.item : x)));
      pushToast(
        data.alreadyLinked
          ? `Already linked to a ${target}.`
          : `Converted into a ${target}!`,
        'success',
      );
    } else {
      pushToast(`Could not convert to ${target}.`, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/bucket-list/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      pushToast('Deleted.', 'success');
    }
    setDeleteTarget(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab !== 'all' && item.status !== tab) return false;
      if (catFilter !== 'All' && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, tab, catFilter, search]);

  const totalCost = items.reduce((acc, i) => acc + (i.estimatedCost ? Number(i.estimatedCost) : 0), 0);

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Vision & Growth"
        title="Bucket List"
        subtitle="Track life experiences and convert any dream straight into an active Goal or Project."
        actions={
          <button type="button" onClick={openCreate} className="life-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Add dream
          </button>
        }
      />

      <div className="surface-card rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatDatum label="Total dreams" value={items.length} />
        <StatDatum label="Planned / active" value={items.filter((i) => i.status === 'planned' || i.status === 'in_progress').length} tone="lavender" />
        <StatDatum label="Completed" value={items.filter((i) => i.status === 'completed').length} tone="sage" />
        <StatDatum label="Est. budget" value={`₹${Math.round(totalCost).toLocaleString('en-IN')}`} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            { id: 'all', label: 'All', badge: items.length },
            { id: 'dream', label: 'Dreams' },
            { id: 'planned', label: 'Planned' },
            { id: 'in_progress', label: 'In progress' },
            { id: 'completed', label: 'Completed' },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="life-input pl-8 !py-1.5 !text-xs w-44" />
          </div>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="life-input !py-1.5 !text-xs w-32">
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--text-muted)] py-10 text-center">Loading bucket list...</p>
      ) : filtered.length === 0 ? (
        <div className="surface-card rounded-xl">
          <EmptyState icon={Compass} title="No bucket list items yet" description="Save places to visit, skills to try, or milestones to experience." action={<button type="button" onClick={openCreate} className="life-btn-secondary">Add first item</button>} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="surface-card rounded-xl p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{item.category} · {item.status.replace('_', ' ')}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => openEdit(item)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(item)} className="p-1 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {item.description && <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{item.description}</p>}
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-muted)]">
                  {item.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{item.location}</span>}
                  {item.targetTimeframe && <span>{item.targetTimeframe}</span>}
                  {item.estimatedCost && <span className="font-mono-num">₹{Number(item.estimatedCost).toLocaleString('en-IN')}</span>}
                  {item.completedDate && <span className="font-mono-num text-[var(--accent-sage)]">{formatDate(item.completedDate)}</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)] text-[11px]">
                {item.linkedGoalId ? (
                  <button type="button" onClick={() => setActiveNav('vision')} className="inline-flex items-center gap-1 text-[var(--accent-sage)] hover:underline">
                    Linked goal <ArrowUpRight className="h-3 w-3" />
                  </button>
                ) : (
                  <button type="button" onClick={() => void handleConvert(item, 'goal')} className="text-brand hover:underline">
                    Turn into Goal
                  </button>
                )}
                <span className="text-[var(--border-strong)]">·</span>
                {item.linkedProjectId ? (
                  <button type="button" onClick={() => setActiveNav('projects')} className="inline-flex items-center gap-1 text-[var(--accent-sage)] hover:underline">
                    Linked project <ArrowUpRight className="h-3 w-3" />
                  </button>
                ) : (
                  <button type="button" onClick={() => void handleConvert(item, 'project')} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline">
                    Turn into Project
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit bucket list item' : 'Add to bucket list'} maxWidth="lg">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Title *</span>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="life-input" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Category</span>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="life-input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Status</span>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as BucketItem['status'] })} className="life-input">
                <option value="dream">Dream</option>
                <option value="planned">Planned</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Priority</span>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as BucketItem['priority'] })} className="life-input">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Location</span>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Timeframe</span>
              <input value={form.targetTimeframe} onChange={(e) => setForm({ ...form, targetTimeframe: e.target.value })} placeholder="e.g., Summer 2027" className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Est. cost (₹)</span>
              <input type="number" min="0" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} className="life-input font-mono-num" />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Description</span>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="life-input w-full" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Completed date</span>
              <DateInput value={form.completedDate} onChange={(v) => setForm({ ...form, completedDate: v })} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Memories</span>
              <input value={form.memories} onChange={(e) => setForm({ ...form, memories: e.target.value })} className="life-input" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary">Cancel</button>
            <button type="submit" className="life-btn-primary">Save</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete item?"
        description={`"${deleteTarget?.title || ''}" will be removed from your bucket list.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
