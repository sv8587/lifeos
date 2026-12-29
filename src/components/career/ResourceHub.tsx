import React, { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';

export interface PlatformResourceItem {
  id: string;
  trackId: string;
  name: string;
  platform: string;
  url: string;
  category: string;
  topic: string;
  difficulty: string;
  resourceType: string;
  estimatedMinutes: number | null;
  status: string;
  notes: string;
  lastAccessedAt: string | null;
  isBookmarked: boolean;
  isPreloaded: boolean;
}

interface TrackItem {
  id: string;
  name: string;
}

interface Props {
  tracks: TrackItem[];
  resources: PlatformResourceItem[];
  onReload: () => void;
}

export const ResourceHub: React.FC<Props> = ({ tracks, resources, onReload }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [platform, setPlatform] = useState('');
  const [url, setUrl] = useState('');
  const [trackId, setTrackId] = useState(tracks[0]?.id || '');
  const [topic, setTopic] = useState('');
  const [resourceType, setResourceType] = useState('reference_guide');
  const [difficulty, setDifficulty] = useState('beginner');

  const categories = useMemo(
    () => Array.from(new Set(resources.map((r) => r.category).filter(Boolean))).sort(),
    [resources],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && r.resourceType !== typeFilter) return false;
      if (statusFilter === 'bookmarked' && !r.isBookmarked) return false;
      if (statusFilter !== 'all' && statusFilter !== 'bookmarked' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.platform} ${r.topic} ${r.category} ${r.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, search, categoryFilter, typeFilter, statusFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTrack = trackId || tracks[0]?.id;
    if (!targetTrack) return;
    const res = await authFetch('/api/career/hub/resources', {
      method: 'POST',
      body: JSON.stringify({
        trackId: targetTrack,
        name: name.trim(),
        platform: platform.trim(),
        url: url.trim(),
        category: tracks.find((t) => t.id === targetTrack)?.name.split(' ')[0] || 'Custom',
        topic: topic.trim(),
        resourceType,
        difficulty,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setName(''); setPlatform(''); setUrl(''); setTopic('');
      setShowAdd(false);
      pushToast('Resource added to library.', 'success');
      onReload();
    } else {
      pushToast(data.error || 'Could not add resource.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Direct Learning Resource Hub</h2>
            <p className="text-xs text-stone-500">
              {resources.length} curated starter & custom resources across all 9 tracks. Preloaded items start uncompleted.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add resource
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <div className="relative sm:col-span-2">
            <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search LeetCode, MDN, PyTorch, PortSwigger..."
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-8 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs"
          >
            <option value="all">All statuses</option>
            <option value="bookmarked">Bookmarked</option>
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            ['all', 'All types'],
            ['practice_platform', 'Practice'],
            ['documentation', 'Docs'],
            ['course', 'Courses'],
            ['tutorial', 'Tutorials'],
            ['reference_guide', 'Guides'],
            ['certification', 'Certs'],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTypeFilter(val)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                typeFilter === val
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-50 dark:hover:bg-stone-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {showAdd && (
          <form onSubmit={handleAdd} className="pt-3 border-t border-stone-100 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Resource name" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="Platform (e.g. MDN)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <select value={trackId || tracks[0]?.id || ''} onChange={(e) => setTrackId(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
              {tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <div className="flex gap-1.5">
              <select value={resourceType} onChange={(e) => setResourceType(e.target.value)} className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
                <option value="practice_platform">Practice</option>
                <option value="documentation">Docs</option>
                <option value="course">Course</option>
                <option value="tutorial">Tutorial</option>
                <option value="project">Project</option>
                <option value="certification">Certification</option>
                <option value="reference_guide">Reference</option>
              </select>
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-24 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
                <option value="beginner">Beginner</option>
                <option value="intermediate">Interm.</option>
                <option value="advanced">Adv.</option>
              </select>
              <button type="submit" className="rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white">Save</button>
            </div>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((r) => (
          <div key={r.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-stone-400">
                    {r.category} · {r.resourceType.replace('_', ' ')}
                  </p>
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">{r.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/career/hub/resources/${r.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ isBookmarked: !r.isBookmarked }),
                    });
                    onReload();
                  }}
                  className={r.isBookmarked ? 'text-brand' : 'text-stone-400 hover:text-stone-600'}
                  title="Bookmark resource"
                >
                  <Bookmark className="h-3.5 w-3.5" fill={r.isBookmarked ? 'currentColor' : 'none'} />
                </button>
              </div>
              <p className="text-xs text-stone-500">{r.topic || r.platform} · <span className="capitalize">{r.difficulty}</span></p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <select
                value={r.status}
                onChange={async (e) => {
                  await authFetch(`/api/career/hub/resources/${r.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: e.target.value }),
                  });
                  onReload();
                }}
                className="rounded border border-stone-200 dark:border-stone-700 bg-transparent px-2 py-1 text-[11px]"
              >
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
              <div className="flex items-center gap-2">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => {
                    authFetch(`/api/career/hub/resources/${r.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ markAccessed: true }),
                    }).catch(() => {});
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
                {!r.isPreloaded && (
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/career/hub/resources/${r.id}`, { method: 'DELETE' });
                      onReload();
                    }}
                    className="text-stone-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-xs text-stone-500 col-span-full py-6 text-center">No resources match your current filter.</p>
        )}
      </div>
    </div>
  );
};
