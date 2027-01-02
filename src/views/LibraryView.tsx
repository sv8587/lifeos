import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, ExternalLink, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, ModalShell, PageHeader, SegmentedTabs, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface LibraryResource {
  id: string;
  title: string;
  resourceType: 'article' | 'video' | 'course' | 'paper' | 'podcast' | 'pdf' | 'tool' | 'template' | 'bookmark';
  authorOrCreator: string;
  url: string;
  topic: string;
  tags: string[];
  status: 'to_consume' | 'in_progress' | 'completed' | 'reference';
  rating: number | null;
  notes: string;
  linkedProjectId: string | null;
  linkedGoalId: string | null;
}

const RESOURCE_TYPES: LibraryResource['resourceType'][] = [
  'article', 'video', 'course', 'paper', 'podcast', 'pdf', 'tool', 'template', 'bookmark',
];

export const LibraryView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const projects = useAppStore((s) => s.projects);
  const goals = useAppStore((s) => s.goals);

  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | LibraryResource['status']>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LibraryResource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryResource | null>(null);

  const [form, setForm] = useState({
    title: '',
    resourceType: 'article' as LibraryResource['resourceType'],
    authorOrCreator: '',
    url: '',
    topic: 'General',
    tagsRaw: '',
    status: 'to_consume' as LibraryResource['status'],
    rating: '',
    notes: '',
    linkedProjectId: '',
    linkedGoalId: '',
  });

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/library');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { resources: LibraryResource[] };
      setResources(data.resources || []);
    } catch {
      pushToast('Could not load library resources.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      resourceType: 'article',
      authorOrCreator: '',
      url: '',
      topic: 'General',
      tagsRaw: '',
      status: 'to_consume',
      rating: '',
      notes: '',
      linkedProjectId: '',
      linkedGoalId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: LibraryResource) => {
    setEditing(r);
    setForm({
      title: r.title,
      resourceType: r.resourceType,
      authorOrCreator: r.authorOrCreator,
      url: r.url,
      topic: r.topic,
      tagsRaw: (r.tags || []).join(', '),
      status: r.status,
      rating: r.rating ? String(r.rating) : '',
      notes: r.notes,
      linkedProjectId: r.linkedProjectId || '',
      linkedGoalId: r.linkedGoalId || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const payload = {
      title: form.title.trim(),
      resourceType: form.resourceType,
      authorOrCreator: form.authorOrCreator,
      url: form.url.trim(),
      topic: form.topic.trim() || 'General',
      tags: form.tagsRaw.split(',').map((t) => t.trim()).filter(Boolean),
      status: form.status,
      rating: form.rating ? Number(form.rating) : null,
      notes: form.notes,
      linkedProjectId: form.linkedProjectId || null,
      linkedGoalId: form.linkedGoalId || null,
    };
    const res = await authFetch(editing ? `/api/life/library/${editing.id}` : '/api/life/library', {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as { resource: LibraryResource };
      setResources((prev) => (editing ? prev.map((x) => (x.id === data.resource.id ? data.resource : x)) : [data.resource, ...prev]));
      setModalOpen(false);
      pushToast(editing ? 'Resource updated.' : 'Saved to Library.', 'success');
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      pushToast(err.error || 'Could not save resource. URLs must start with http:// or https://', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/library/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setResources((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      pushToast('Resource removed.', 'success');
    }
    setDeleteTarget(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (typeFilter !== 'all' && r.resourceType !== typeFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.topic.toLowerCase().includes(q) ||
        r.authorOrCreator.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [resources, statusFilter, typeFilter, search]);

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Vision & Growth"
        title="Library"
        subtitle="Articles, videos, courses, papers, PDFs, tools, and templates — separate from your Books & Reading shelf."
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setActiveNav('reading')} className="life-btn-secondary">
              Books & Reading
            </button>
            <button type="button" onClick={openCreate} className="life-btn-primary">
              <Plus className="h-3.5 w-3.5" />
              Add resource
            </button>
          </div>
        }
      />

      <div className="surface-card rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatDatum label="Total saved" value={resources.length} />
        <StatDatum label="To consume" value={resources.filter((r) => r.status === 'to_consume').length} tone="amber" />
        <StatDatum label="In progress" value={resources.filter((r) => r.status === 'in_progress').length} tone="lavender" />
        <StatDatum label="Completed / ref" value={resources.filter((r) => r.status === 'completed' || r.status === 'reference').length} tone="sage" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            { id: 'all', label: 'All', badge: resources.length },
            { id: 'to_consume', label: 'Queue' },
            { id: 'in_progress', label: 'In progress' },
            { id: 'completed', label: 'Done' },
            { id: 'reference', label: 'Reference' },
          ]}
          active={statusFilter}
          onChange={setStatusFilter}
        />
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, topic..." className="life-input pl-8 !py-1.5 !text-xs w-44" />
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="life-input !py-1.5 !text-xs w-32 capitalize">
            <option value="all">All types</option>
            {RESOURCE_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--text-muted)] py-10 text-center">Loading library...</p>
      ) : filtered.length === 0 ? (
        <div className="surface-card rounded-xl">
          <EmptyState icon={Bookmark} title="No resources saved yet" description="Save courses, articles, research papers, tools, or video playlists here." action={<button type="button" onClick={openCreate} className="life-btn-secondary">Add first resource</button>} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((r) => (
            <div key={r.id} className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{r.resourceType} · {r.topic}</p>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2 mt-0.5">{r.title}</h3>
                    {r.authorOrCreator && <p className="text-xs text-[var(--text-secondary)]">{r.authorOrCreator}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => openEdit(r)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(r)} className="p-1 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {r.notes && <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{r.notes}</p>}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>{r.status.replace('_', ' ')}</span>
                  {r.rating && (
                    <span className="inline-flex items-center gap-0.5 text-[var(--accent-amber)] font-mono-num">
                      <Star className="h-3 w-3 fill-current" /> {r.rating}
                    </span>
                  )}
                </div>
                {r.url && (r.url.startsWith('https://') || r.url.startsWith('http://')) && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit resource' : 'Add library resource'} maxWidth="lg">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Title *</span>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="life-input" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Type</span>
              <select value={form.resourceType} onChange={(e) => setForm({ ...form, resourceType: e.target.value as LibraryResource['resourceType'] })} className="life-input capitalize">
                {RESOURCE_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Status</span>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LibraryResource['status'] })} className="life-input">
                <option value="to_consume">To consume</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="reference">Reference</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Rating (1–5)</span>
              <input type="number" min={1} max={5} value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} className="life-input font-mono-num" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Author / Creator</span>
              <input value={form.authorOrCreator} onChange={(e) => setForm({ ...form, authorOrCreator: e.target.value })} className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Topic</span>
              <input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className="life-input" />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">URL (http:// or https://)</span>
            <input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." className="life-input" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Link project</span>
              <select value={form.linkedProjectId} onChange={(e) => setForm({ ...form, linkedProjectId: e.target.value })} className="life-input">
                <option value="">None</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Link goal</span>
              <select value={form.linkedGoalId} onChange={(e) => setForm({ ...form, linkedGoalId: e.target.value })} className="life-input">
                <option value="">None</option>
                {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Tags (comma separated)</span>
            <input value={form.tagsRaw} onChange={(e) => setForm({ ...form, tagsRaw: e.target.value })} className="life-input" />
          </label>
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
        title="Remove resource?"
        description={`"${deleteTarget?.title || ''}" will be removed from your Library.`}
        confirmLabel="Remove"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
