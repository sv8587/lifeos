import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, FileText, Folder, Pin, Plus, Save, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate } from '../lib/dateTimeFormat';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, PageHeader, SegmentedTabs } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface NoteItem {
  id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  isPinned: boolean;
  isArchived: boolean;
  linkedProjectId: string | null;
  linkedGoalId: string | null;
  linkedTaskId: string | null;
  linkedSubjectId: string | null;
  updatedAt: string;
}

const DEFAULT_FOLDERS = ['General', 'Ideas', 'Academics', 'Projects', 'Personal', 'Meeting Notes'];

export const NotesView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);
  const projects = useAppStore((s) => s.projects);
  const goals = useAppStore((s) => s.goals);
  const tasks = useAppStore((s) => s.tasks);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'active' | 'pinned' | 'archived'>('active');
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);

  // Draft fields for selected note
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [folder, setFolder] = useState('General');
  const [tagsRaw, setTagsRaw] = useState('');
  const [linkedProjectId, setLinkedProjectId] = useState('');
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState('');

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/notes');
      if (!res.ok) throw new Error('Failed to fetch notes');
      const data = (await res.json()) as { notes: NoteItem[] };
      setNotes(data.notes || []);
    } catch {
      pushToast('Could not load notes.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const selectedNote = useMemo(() => notes.find((n) => n.id === selectedId) || null, [notes, selectedId]);

  useEffect(() => {
    if (selectedNote) {
      setTitle(selectedNote.title);
      setContent(selectedNote.content);
      setFolder(selectedNote.folder || 'General');
      setTagsRaw((selectedNote.tags || []).join(', '));
      setLinkedProjectId(selectedNote.linkedProjectId || '');
      setLinkedGoalId(selectedNote.linkedGoalId || '');
      setLinkedTaskId(selectedNote.linkedTaskId || '');
    }
  }, [selectedNote]);

  const folders = useMemo(() => {
    const set = new Set<string>(DEFAULT_FOLDERS);
    for (const n of notes) if (n.folder) set.add(n.folder);
    return ['All', ...Array.from(set)];
  }, [notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (tab === 'archived' && !n.isArchived) return false;
      if (tab === 'active' && n.isArchived) return false;
      if (tab === 'pinned' && (!n.isPinned || n.isArchived)) return false;
      if (folderFilter !== 'All' && n.folder !== folderFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    if (sortBy === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [notes, tab, folderFilter, search, sortBy]);

  const handleCreate = async () => {
    setSaving(true);
    try {
      const res = await authFetch('/api/life/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Untitled note',
          content: '',
          folder: folderFilter !== 'All' ? folderFilter : 'General',
          tags: [],
        }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { note: NoteItem };
      setNotes((prev) => [data.note, ...prev]);
      setSelectedId(data.note.id);
      setTab('active');
      pushToast('Note created.', 'success');
    } catch {
      pushToast('Could not create note.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!selectedNote || !title.trim()) {
      pushToast('Title is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await authFetch(`/api/life/notes/${selectedNote.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim(),
          content,
          folder: folder.trim() || 'General',
          tags,
          linkedProjectId: linkedProjectId || null,
          linkedGoalId: linkedGoalId || null,
          linkedTaskId: linkedTaskId || null,
        }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { note: NoteItem };
      setNotes((prev) => prev.map((n) => (n.id === data.note.id ? data.note : n)));
      pushToast('Note saved.', 'success');
    } catch {
      pushToast('Failed to save note.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleFlag = async (note: NoteItem, key: 'isPinned' | 'isArchived') => {
    const res = await authFetch(`/api/life/notes/${note.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [key]: !note[key] }),
    });
    if (res.ok) {
      const data = (await res.json()) as { note: NoteItem };
      setNotes((prev) => prev.map((n) => (n.id === data.note.id ? data.note : n)));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/notes/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setNotes((prev) => prev.filter((n) => n.id !== deleteTarget.id));
      if (selectedId === deleteTarget.id) setSelectedId(null);
      pushToast('Note deleted.', 'success');
    } else {
      pushToast('Failed to delete note.', 'error');
    }
    setDeleteTarget(null);
  };

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Productivity"
        title="Notes"
        subtitle="Capture ideas, study notes, and project specs — linked directly to your tasks, goals, and projects."
        actions={
          <button type="button" onClick={() => void handleCreate()} disabled={saving} className="life-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            New note
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            { id: 'active', label: 'Active', badge: notes.filter((n) => !n.isArchived).length },
            { id: 'pinned', label: 'Pinned', badge: notes.filter((n) => n.isPinned && !n.isArchived).length },
            { id: 'archived', label: 'Archived', badge: notes.filter((n) => n.isArchived).length },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes or tags..."
              className="life-input pl-8 !py-1.5 !text-xs w-48 sm:w-56"
            />
          </div>
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="life-input !py-1.5 !text-xs w-36"
          >
            {folders.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updated' | 'title')}
            className="life-input !py-1.5 !text-xs w-32"
          >
            <option value="updated">Recent</option>
            <option value="title">A–Z</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 surface-card rounded-xl p-3 space-y-1.5 max-h-[640px] overflow-y-auto">
          {loading ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">Loading notes...</p>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No notes here yet"
              description="Create a note to keep thoughts, drafts, or links organized alongside your work."
              action={
                <button type="button" onClick={() => void handleCreate()} className="life-btn-secondary">
                  Create first note
                </button>
              }
            />
          ) : (
            filtered.map((n) => {
              const isSelected = n.id === selectedId;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  className={`w-full text-left rounded-lg p-3 transition-colors border ${
                    isSelected
                      ? 'bg-[var(--surface-sunken)] border-[var(--border-strong)]'
                      : 'border-transparent hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">{n.title}</p>
                    {n.isPinned && <Pin className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5" />}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1">
                    {n.content || 'Empty note'}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Folder className="h-3 w-3" />
                      {n.folder}
                    </span>
                    <span className="font-mono-num">{formatDate(n.updatedAt.slice(0, 10))}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8 surface-card rounded-xl p-5">
          {!selectedNote ? (
            <EmptyState
              icon={FileText}
              title="Select a note to edit"
              description="Pick a note from the list or start a fresh one."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Note title"
                  className="bg-transparent text-lg font-medium text-[var(--text-primary)] outline-none flex-1 min-w-[200px]"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void toggleFlag(selectedNote, 'isPinned')}
                    className={`life-btn-secondary !px-2.5 !py-1.5 ${selectedNote.isPinned ? 'text-brand border-[var(--border-strong)]' : ''}`}
                    title={selectedNote.isPinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleFlag(selectedNote, 'isArchived')}
                    className="life-btn-secondary !px-2.5 !py-1.5"
                    title={selectedNote.isArchived ? 'Restore' : 'Archive'}
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedNote)}
                    className="life-btn-secondary !px-2.5 !py-1.5 text-[var(--accent-rose)]"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className="life-btn-primary !py-1.5"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Folder</span>
                  <input
                    type="text"
                    value={folder}
                    onChange={(e) => setFolder(e.target.value)}
                    list="lifeos-note-folders"
                    className="life-input"
                  />
                  <datalist id="lifeos-note-folders">
                    {folders.filter((f) => f !== 'All').map((f) => <option key={f} value={f} />)}
                  </datalist>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Tags (comma separated)</span>
                  <input
                    type="text"
                    value={tagsRaw}
                    onChange={(e) => setTagsRaw(e.target.value)}
                    placeholder="exam, architecture, idea"
                    className="life-input"
                  />
                </label>
              </div>

              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={12}
                placeholder="Write your note..."
                className="life-input w-full leading-relaxed resize-y"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Link project</span>
                  <select value={linkedProjectId} onChange={(e) => setLinkedProjectId(e.target.value)} className="life-input">
                    <option value="">None</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Link goal</span>
                  <select value={linkedGoalId} onChange={(e) => setLinkedGoalId(e.target.value)} className="life-input">
                    <option value="">None</option>
                    {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Link task</span>
                  <select value={linkedTaskId} onChange={(e) => setLinkedTaskId(e.target.value)} className="life-input">
                    <option value="">None</option>
                    {tasks.slice(0, 50).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete note?"
        description={`"${deleteTarget?.title || ''}" will be permanently removed.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
