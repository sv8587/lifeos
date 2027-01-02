import React, { useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { ResourceHub, type PlatformResourceItem } from '../components/career/ResourceHub';
import { PracticeWorkspace, type PracticeSessionItem, type TrackStatItem } from '../components/career/PracticeWorkspace';
import { formatDate } from '../lib/dateTimeFormat';
import { DateInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface Track {
  id: string;
  name: string;
  description: string;
  currentLevel: string;
  rotationDay: string;
  weeklyTargetHours: string;
  progressPercent: number;
}
interface Milestone {
  id: string;
  trackId: string;
  title: string;
  level: string;
  type: string;
  url: string;
  completed: boolean;
}
interface Resource {
  id: string;
  trackId: string;
  title: string;
  resourceType: string;
  url: string;
}
interface DsaProblem {
  id: string;
  title: string;
  platform: string;
  topic: string;
  difficulty: string;
  attemptedDate: string;
  status: string;
  solutionUrl: string;
  revisitDate: string | null;
  notes: string;
}

export const CareerView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [dsa, setDsa] = useState<DsaProblem[]>([]);
  const [selectedTrackId, setSelectedTrackId] = useState('');
  const [tab, setTab] = useState<'roadmaps' | 'hub' | 'practice' | 'rotation' | 'dsa'>('roadmaps');
  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, [tab]);
  const [hubResources, setHubResources] = useState<PlatformResourceItem[]>([]);
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionItem[]>([]);
  const [trackStats, setTrackStats] = useState<TrackStatItem[]>([]);

  const [msTitle, setMsTitle] = useState('');
  const [msLevel, setMsLevel] = useState('beginner');
  const [msType, setMsType] = useState('project');
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');

  const [dsaTitle, setDsaTitle] = useState('');
  const [dsaPlatform, setDsaPlatform] = useState('LeetCode');
  const [dsaTopic, setDsaTopic] = useState('Arrays');
  const [dsaDiff, setDsaDiff] = useState('medium');
  const [dsaRevisit, setDsaRevisit] = useState('');

  const load = async () => {
    const [res, hubRes] = await Promise.all([authFetch('/api/career'), authFetch('/api/career/hub')]);
    if (res.ok) {
      const data = await res.json();
      setTracks(data.tracks || []);
      setMilestones(data.milestones || []);
      setResources(data.resources || []);
      setDsa(data.dsaProblems || []);
      if (!selectedTrackId && data.tracks?.[0]?.id) setSelectedTrackId(data.tracks[0].id);
    }
    if (hubRes.ok) {
      const h = await hubRes.json();
      setHubResources(h.resources || []);
      setPracticeSessions(h.sessions || []);
      setTrackStats(h.trackStats || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId);
  const trackMs = milestones.filter((m) => m.trackId === selectedTrackId);
  const trackRes = resources.filter((r) => r.trackId === selectedTrackId);

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim() || !selectedTrackId) return;
    const res = await authFetch('/api/career/milestones', {
      method: 'POST',
      body: JSON.stringify({ trackId: selectedTrackId, title: msTitle.trim(), level: msLevel, type: msType }),
    });
    if (res.ok) {
      setMsTitle('');
      pushToast('Milestone added.', 'success');
      load();
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim() || !selectedTrackId) return;
    const res = await authFetch('/api/career/resources', {
      method: 'POST',
      body: JSON.stringify({ trackId: selectedTrackId, title: resTitle.trim(), url: resUrl.trim() }),
    });
    if (res.ok) {
      setResTitle('');
      setResUrl('');
      load();
    } else {
      pushToast('Use a valid http:// or https:// URL.', 'error');
    }
  };

  const handleAddDsa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dsaTitle.trim()) return;
    const res = await authFetch('/api/career/dsa', {
      method: 'POST',
      body: JSON.stringify({
        title: dsaTitle.trim(),
        platform: dsaPlatform,
        topic: dsaTopic,
        difficulty: dsaDiff,
        revisitDate: dsaRevisit || null,
        status: 'solved',
      }),
    });
    if (res.ok) {
      setDsaTitle('');
      setDsaRevisit('');
      pushToast('DSA problem logged.', 'success');
      load();
    }
  };

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header>
        <h1 className="life-title text-[var(--text-primary)]">Career & Skills</h1>
        <p className="life-subtitle mt-1.5">
          Nine rotating CSE tracks prioritizing shipped projects, exercises, and real code over passive courses.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
        {([
          { id: 'roadmaps', label: '9 Skill Tracks' },
          { id: 'hub', label: 'Resource Hub' },
          { id: 'practice', label: 'Practice Workspaces' },
          { id: 'rotation', label: 'Weekly Rotation' },
          { id: 'dsa', label: 'DSA Tracker' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === t.id ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'hub' && <ResourceHub tracks={tracks} resources={hubResources} onReload={load} />}
      {tab === 'practice' && (
        <PracticeWorkspace tracks={tracks} sessions={practiceSessions} trackStats={trackStats} onReload={load} />
      )}

      {tab === 'roadmaps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2">
            {tracks.map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => setSelectedTrackId(tr.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                  selectedTrackId === tr.id
                    ? 'border-brand bg-white dark:bg-stone-900'
                    : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-400 dark:hover:border-stone-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">{tr.name}</span>
                  <span className="font-mono-num text-xs text-stone-500 shrink-0">{tr.progressPercent}%</span>
                </div>
                <div className="mt-2 h-1 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                  <div className="h-full bg-brand" style={{ width: `${tr.progressPercent}%` }} />
                </div>
              </button>
            ))}
          </div>

          {selectedTrack && (
            <div className="lg:col-span-8 space-y-4">
              <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">{selectedTrack.name}</h2>
                <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{selectedTrack.description}</p>
                <p className="mt-2 text-xs text-stone-500">
                  Suggested focus day: {selectedTrack.rotationDay || 'Flexible'} · Weekly target: {selectedTrack.weeklyTargetHours}h
                </p>
              </div>

              <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                <h3 className="text-sm font-semibold">Practical milestones & projects</h3>
                <form onSubmit={handleAddMilestone} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input required value={msTitle} onChange={(e) => setMsTitle(e.target.value)} placeholder="e.g. Deploy REST API with Docker" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
                  <select value={msLevel} onChange={(e) => setMsLevel(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                  <div className="flex gap-1.5">
                    <select value={msType} onChange={(e) => setMsType(e.target.value)} className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
                      <option value="project">Project</option>
                      <option value="exercise">Exercise</option>
                      <option value="repo">GitHub repo</option>
                      <option value="deployment">Deploy</option>
                      <option value="oss">Open source</option>
                    </select>
                    <button type="submit" className="rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white">Add</button>
                  </div>
                </form>

                {trackMs.length === 0 ? (
                  <p className="text-xs text-stone-500">No milestones yet. Add concrete projects or exercises to track real execution.</p>
                ) : (
                  <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
                    {trackMs.map((m) => (
                      <li key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/career/milestones/${m.id}`, { method: 'PATCH', body: JSON.stringify({ completed: !m.completed }) });
                              load();
                            }}
                            className={`h-5 w-5 rounded border flex items-center justify-center ${m.completed ? 'bg-brand border-brand text-white' : 'border-stone-300 dark:border-stone-600 text-transparent'}`}
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <div>
                            <p className={m.completed ? 'line-through text-stone-400' : 'text-stone-900 dark:text-stone-100'}>{m.title}</p>
                            <p className="text-xs text-stone-500 capitalize">{m.level} · {m.type}</p>
                          </div>
                        </div>
                        <button type="button" onClick={async () => { await authFetch(`/api/career/milestones/${m.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                <h3 className="text-sm font-semibold">Saved resources</h3>
                <form onSubmit={handleAddResource} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input required value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder="Resource title" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
                  <input value={resUrl} onChange={(e) => setResUrl(e.target.value)} placeholder="https://..." className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
                  <button type="submit" className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium">Add resource</button>
                </form>
                <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                  {trackRes.map((r) => (
                    <li key={r.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-stone-800 dark:text-stone-200">{r.title}</span>
                      <div className="flex items-center gap-2">
                        {r.url && (
                          <a href={r.url} target="_blank" rel="noreferrer" className="text-brand inline-flex items-center gap-1 hover:underline">
                            Open <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        <button type="button" onClick={async () => { await authFetch(`/api/career/resources/${r.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'rotation' && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
          <p className="text-xs text-stone-500 mb-4">Rotating focus keeps progress steady without trying to study all nine areas every day.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
              const items = tracks.filter((t) => t.rotationDay === day);
              return (
                <div key={day} className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3.5">
                  <p className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">{day}</p>
                  {items.length === 0 ? (
                    <p className="text-xs text-stone-400">Light review / buffer day</p>
                  ) : (
                    items.map((t) => (
                      <div key={t.id} className="text-xs text-stone-800 dark:text-stone-200 py-1">
                        {t.name} <span className="text-stone-400">· {t.weeklyTargetHours}h/wk</span>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'dsa' && (
        <div className="space-y-4">
          <form onSubmit={handleAddDsa} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
            <input required value={dsaTitle} onChange={(e) => setDsaTitle(e.target.value)} placeholder="Problem name" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input value={dsaPlatform} onChange={(e) => setDsaPlatform(e.target.value)} placeholder="Platform" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs" />
            <input value={dsaTopic} onChange={(e) => setDsaTopic(e.target.value)} placeholder="Topic" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs" />
            <select value={dsaDiff} onChange={(e) => setDsaDiff(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <div className="flex gap-1.5">
              <DateInput value={dsaRevisit} onChange={setDsaRevisit} title="Revisit date" className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
              <button type="submit" className="inline-flex items-center rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </form>

          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-x-auto">
            {dsa.length === 0 ? (
              <p className="text-sm text-stone-500 text-center py-8">No DSA problems logged yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                  <tr>
                    <th className="p-3 font-medium">Problem</th>
                    <th className="p-3 font-medium">Platform</th>
                    <th className="p-3 font-medium">Topic</th>
                    <th className="p-3 font-medium">Difficulty</th>
                    <th className="p-3 font-medium">Status</th>
                    <th className="p-3 font-medium text-right">Revisit</th>
                    <th className="p-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {dsa.map((p) => (
                    <tr key={p.id}>
                      <td className="p-3 font-medium text-stone-900 dark:text-stone-100">{p.title}</td>
                      <td className="p-3 text-stone-500">{p.platform}</td>
                      <td className="p-3 text-stone-500">{p.topic}</td>
                      <td className="p-3 capitalize">{p.difficulty}</td>
                      <td className="p-3 capitalize">{p.status}</td>
                      <td className="p-3 text-right font-mono-num text-stone-500">{p.revisitDate ? formatDate(p.revisitDate) : '—'}</td>
                      <td className="p-3 text-right">
                        <button type="button" onClick={async () => { await authFetch(`/api/career/dsa/${p.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
