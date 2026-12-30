import React, { useState } from 'react';
import { ExternalLink, Trash2, Upload } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';
import { useAppStore } from '../../store/useAppStore';

export interface PracticeSessionItem {
  id: string;
  trackId: string;
  platform: string;
  problemTitle: string;
  problemUrl: string;
  topic: string;
  difficulty: string;
  status: string;
  durationMinutes: number;
  attempts: number;
  revisitDate: string | null;
  notes: string;
  date: string;
  source: string;
}

export interface TrackStatItem {
  trackId: string;
  name: string;
  weeklyTargetHours: number;
  resourcesTotal: number;
  resourcesCompleted: number;
  resourcesInProgress: number;
  milestonesTotal: number;
  milestonesCompleted: number;
  practiceHoursTotal: number;
  practiceHoursWeek: number;
  exercisesCompleted: number;
  needsRevisionCount: number;
}

interface Props {
  tracks: Array<{ id: string; name: string }>;
  sessions: PracticeSessionItem[];
  trackStats: TrackStatItem[];
  onReload: () => void;
}

const PLATFORMS = ['LeetCode', 'Codeforces', 'HackerRank', 'CSES', 'PortSwigger', 'TryHackMe', 'Hack The Box', 'Full Stack Open', 'Kaggle', 'AWS Skill Builder', 'Other'];

export const PracticeWorkspace: React.FC<Props> = ({ tracks, sessions, trackStats, onReload }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [trackId, setTrackId] = useState(tracks[0]?.id || '');
  const [platform, setPlatform] = useState('LeetCode');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [topic, setTopic] = useState('Arrays & Hashing');
  const [difficulty, setDifficulty] = useState('medium');
  const [status, setStatus] = useState('solved');
  const [duration, setDuration] = useState('30');
  const [revisit, setRevisit] = useState('');
  const [importing, setImporting] = useState(false);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTrack = trackId || tracks[0]?.id;
    if (!targetTrack || !title.trim()) return;
    const res = await authFetch('/api/career/hub/sessions', {
      method: 'POST',
      body: JSON.stringify({
        trackId: targetTrack,
        platform,
        problemTitle: title.trim(),
        problemUrl: url.trim(),
        topic: topic.trim(),
        difficulty,
        status,
        durationMinutes: Number(duration || 30),
        revisitDate: revisit || null,
      }),
    });
    if (res.ok) {
      setTitle(''); setUrl(''); setRevisit('');
      pushToast('Practice session logged (synced to DSA tracker where applicable).', 'success');
      onReload();
    } else {
      pushToast('Failed to log practice session.', 'error');
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetTrack = trackId || tracks[0]?.id;
    if (!file || !targetTrack) return;
    setImporting(true);
    try {
      const csv = await file.text();
      const res = await authFetch('/api/career/hub/sessions/import-csv', {
        method: 'POST',
        body: JSON.stringify({ trackId: targetTrack, platform, csv }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CSV import failed');
      pushToast(`Imported ${data.importedCount} practice session(s).`, 'success');
      onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Import error', 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Evidence-based track dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {trackStats.map((st) => (
          <div key={st.trackId} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold truncate">{st.name}</h3>
              <span className="font-mono-num text-[11px] text-brand">{st.practiceHoursWeek}h / {st.weeklyTargetHours}h</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] text-stone-500">
              <div><span className="font-mono-num text-stone-900 dark:text-stone-100 font-semibold">{st.exercisesCompleted}</span><br />solved</div>
              <div><span className="font-mono-num text-stone-900 dark:text-stone-100 font-semibold">{st.milestonesCompleted}/{st.milestonesTotal}</span><br />milestones</div>
              <div><span className="font-mono-num text-stone-900 dark:text-stone-100 font-semibold">{st.resourcesCompleted}/{st.resourcesTotal}</span><br />resources</div>
            </div>
            {st.needsRevisionCount > 0 && (
              <p className="text-[11px] text-amber-500">{st.needsRevisionCount} marked for revision</p>
            )}
          </div>
        ))}
      </div>

      {/* Fast practice logger */}
      <form onSubmit={handleLog} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Fast practice logger</h3>
            <p className="text-[11px] text-stone-500">No fake auto-sync claims — log LeetCode, Codeforces, security labs, or courses directly, or import CSV.</p>
          </div>
          <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs hover:bg-stone-50 dark:hover:bg-stone-800">
            <Upload className="h-3.5 w-3.5" />
            <span>{importing ? 'Importing...' : 'Import CSV'}</span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvImport} className="hidden" disabled={importing} />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select value={trackId || tracks[0]?.id || ''} onChange={(e) => setTrackId(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
            {tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
            {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Problem / lab / module title" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs" />
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
            <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
            <option value="solved">Solved</option><option value="completed">Completed</option><option value="attempted">Attempted</option><option value="needs_revision">Needs revision</option>
          </select>
          <input type="number" min="1" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Min" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num" />
          <DateInput value={revisit} onChange={setRevisit} title="Revisit date" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
          <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Log session</button>
        </div>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Direct problem / lab URL (optional)" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
      </form>

      {/* Practice log table */}
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-x-auto">
        {sessions.length === 0 ? (
          <p className="text-xs text-stone-500 text-center py-8">No practice sessions logged yet. Tip: you can also say &ldquo;Solved 2 LeetCode DP problems for 50 minutes&rdquo; in AI Planner.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
              <tr>
                <th className="p-3 font-medium">Title</th>
                <th className="p-3 font-medium">Platform</th>
                <th className="p-3 font-medium">Topic</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium text-right">Time</th>
                <th className="p-3 font-medium text-right">Date</th>
                <th className="p-3 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="p-3 font-medium">
                    <div className="flex items-center gap-1.5">
                      <span>{s.problemTitle}</span>
                      {s.problemUrl && (
                        <a href={s.problemUrl} target="_blank" rel="noreferrer" className="text-brand">
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="p-3 text-stone-500">{s.platform}</td>
                  <td className="p-3 text-stone-500">{s.topic}</td>
                  <td className="p-3">
                    <select
                      value={s.status}
                      onChange={async (e) => {
                        await authFetch(`/api/career/hub/sessions/${s.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: e.target.value }),
                        });
                        onReload();
                      }}
                      className="rounded border border-stone-200 dark:border-stone-700 bg-transparent px-1.5 py-0.5 text-[11px]"
                    >
                      <option value="solved">Solved</option>
                      <option value="completed">Completed</option>
                      <option value="attempted">Attempted</option>
                      <option value="needs_revision">Needs revision</option>
                      <option value="reviewed">Reviewed</option>
                    </select>
                  </td>
                  <td className="p-3 text-right font-mono-num">{s.durationMinutes}m</td>
                  <td className="p-3 text-right font-mono-num text-stone-500">{formatDate(s.date)}</td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/career/hub/sessions/${s.id}`, { method: 'DELETE' });
                        onReload();
                      }}
                      className="text-stone-400 hover:text-red-500"
                    >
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
  );
};
