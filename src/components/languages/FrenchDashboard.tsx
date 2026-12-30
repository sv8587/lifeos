import React, { useEffect, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import { DuolingoCard, type DuolingoIntegration } from '../integrations/DuolingoCard';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';

interface FrenchActivityLog {
  id: string;
  activityType: string;
  source: string;
  topic: string;
  durationMinutes: number;
  date: string;
  masteryStatus: 'understood' | 'needs_revision' | 'difficult';
  notes: string;
}

interface FrenchDashboardData {
  track: {
    id: string;
    language: string;
    currentLevel: string;
    dailyGoalMinutes: number;
    milestones: Array<{ id: string; title: string; level: string; completed: boolean }>;
  };
  duolingo: DuolingoIntegration | null;
  activityLogs: FrenchActivityLog[];
  summary: {
    weeklyPracticeMinutes: number;
    weeklyDuolingoMinutes: number;
    weeklyOtherMinutes: number;
    duolingoLessonsCompleted: number;
    vocabularyCount: number;
    grammarMinutes: number;
    speakingMinutes: number;
    listeningMinutes: number;
    readingMinutes: number;
    writingMinutes: number;
    lifeOsStreak: number;
    lastActivityDate: string | null;
    weakTopics: Array<{ id: string; topic: string; activityType: string; masteryStatus: string; date: string }>;
    milestonesDone: number;
    milestonesTotal: number;
  };
}

const ACTIVITY_TYPES = [
  { id: 'duolingo_lesson', label: 'Completed a Duolingo lesson', source: 'duolingo' },
  { id: 'vocabulary', label: 'Practised vocabulary', source: 'other' },
  { id: 'grammar', label: 'Studied grammar', source: 'other' },
  { id: 'listening', label: 'Listening practice', source: 'other' },
  { id: 'speaking', label: 'Speaking practice', source: 'other' },
  { id: 'reading', label: 'Reading practice', source: 'other' },
  { id: 'writing', label: 'Writing practice', source: 'other' },
];

export const FrenchDashboard: React.FC<{ onDataChanged?: () => void }> = ({ onDataChanged }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [data, setData] = useState<FrenchDashboardData | null>(null);
  const [activityType, setActivityType] = useState('duolingo_lesson');
  const [topic, setTopic] = useState('');
  const [duration, setDuration] = useState('15');
  const [mastery, setMastery] = useState<'understood' | 'needs_revision' | 'difficult'>('understood');
  const [date, setDate] = useState(getTodayIsoIst());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await authFetch('/api/languages/french/dashboard');
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // Fail quietly; parent workspace shows status if unreachable
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!data) {
    return <p className="text-xs text-stone-500 py-4">Loading French dashboard...</p>;
  }

  const s = data.summary;
  const weeklyTarget = data.track.dailyGoalMinutes * 7;
  const weeklyPct = weeklyTarget > 0 ? Math.min(100, Math.round((s.weeklyPracticeMinutes / weeklyTarget) * 100)) : 0;

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const selectedMeta = ACTIVITY_TYPES.find((a) => a.id === activityType);
      const res = await authFetch('/api/languages/french/activity', {
        method: 'POST',
        body: JSON.stringify({
          trackId: data.track.id,
          activityType,
          source: selectedMeta?.source || 'other',
          topic: topic.trim() || selectedMeta?.label || 'French practice',
          durationMinutes: Number(duration || 15),
          masteryStatus: mastery,
          date,
          notes: notes.trim(),
        }),
      });
      if (!res.ok) throw new Error('Failed to log practice');
      setTopic('');
      setNotes('');
      pushToast('French practice logged.', 'success');
      await load();
      onDataChanged?.();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Error saving practice', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleMilestone = async (msId: string) => {
    const next = data.track.milestones.map((m) => (m.id === msId ? { ...m, completed: !m.completed } : m));
    const res = await authFetch(`/api/languages/tracks/${data.track.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ milestones: next }),
    });
    if (res.ok) load();
  };

  return (
    <div className="space-y-4">
      <DuolingoCard
        trackId={data.track.id}
        duolingo={data.duolingo}
        lastActivityDate={s.lastActivityDate}
        onUpdated={() => {
          load();
          onDataChanged?.();
        }}
      />

      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">French learning overview</h3>
            <p className="text-xs text-stone-500">
              {data.track.currentLevel} · Daily target {data.track.dailyGoalMinutes} min · LifeOS streak{' '}
              <span className="font-mono-num">{s.lifeOsStreak}d</span>
            </p>
          </div>
          <span className="font-mono-num text-xs text-stone-500">
            {s.weeklyPracticeMinutes} / {weeklyTarget} min this week
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
          <div className="h-full bg-brand transition-all" style={{ width: `${weeklyPct}%` }} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Duolingo (7d)</p>
            <p className="font-mono-num text-base font-semibold mt-0.5">{s.weeklyDuolingoMinutes} min</p>
            <p className="text-[10px] text-stone-400">{s.duolingoLessonsCompleted} lessons total</p>
          </div>
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Other French (7d)</p>
            <p className="font-mono-num text-base font-semibold mt-0.5">{s.weeklyOtherMinutes} min</p>
            <p className="text-[10px] text-stone-400">{s.vocabularyCount} vocab cards</p>
          </div>
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Skills logged</p>
            <p className="font-mono-num text-[11px] mt-1 text-stone-600 dark:text-stone-300">
              G:{s.grammarMinutes}m · S:{s.speakingMinutes}m · L:{s.listeningMinutes}m
            </p>
            <p className="font-mono-num text-[11px] text-stone-500">R:{s.readingMinutes}m · W:{s.writingMinutes}m</p>
          </div>
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Milestones</p>
            <p className="font-mono-num text-base font-semibold mt-0.5">
              {s.milestonesDone}/{s.milestonesTotal}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-2">
          <p className="text-xs font-medium text-stone-700 dark:text-stone-300">Milestones</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {(data.track.milestones || []).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleMilestone(m.id)}
                className="flex items-center gap-2 text-left rounded-lg border border-stone-200 dark:border-stone-800 px-2.5 py-1.5 text-xs hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <span
                  className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                    m.completed ? 'bg-brand border-brand text-white' : 'border-stone-300 dark:border-stone-600 text-transparent'
                  }`}
                >
                  <Check className="h-3 w-3" />
                </span>
                <span className={m.completed ? 'line-through text-stone-400' : ''}>{m.title}</span>
                <span className="ml-auto text-[10px] text-stone-400">{m.level}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleLog}
        className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
      >
        <h3 className="text-sm font-semibold">Quick practice logger</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={activityType}
            onChange={(e) => setActivityType(e.target.value)}
            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
          >
            {ACTIVITY_TYPES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic / unit (no need to list every Duolingo word)"
            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <DateInput
            value={date}
            onChange={setDate}
            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num"
          />
          <input
            type="number"
            min="1"
            max="240"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="Minutes"
            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num"
          />
          <select
            value={mastery}
            onChange={(e) => setMastery(e.target.value as 'understood' | 'needs_revision' | 'difficult')}
            className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs"
          >
            <option value="understood">Understood</option>
            <option value="needs_revision">Needs revision</option>
            <option value="difficult">Difficult</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
          >
            {saving ? 'Logging...' : 'Log practice'}
          </button>
        </div>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional notes"
          className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
        />
      </form>

      {data.activityLogs.length > 0 && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-2.5">
          <h3 className="text-sm font-semibold">Recent French activity</h3>
          <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
            {data.activityLogs.slice(0, 12).map((l) => (
              <li key={l.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-stone-900 dark:text-stone-100">
                    {l.topic} <span className="text-stone-400 font-normal">· {l.source === 'duolingo' ? 'Duolingo' : 'Other'}</span>
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {formatDate(l.date)} · {l.durationMinutes} min · {l.activityType.replace('_', ' ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={l.masteryStatus}
                    onChange={async (e) => {
                      await authFetch(`/api/languages/french/activity/${l.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ masteryStatus: e.target.value }),
                      });
                      load();
                    }}
                    className="rounded border border-stone-200 dark:border-stone-700 bg-transparent px-2 py-1 text-[11px]"
                  >
                    <option value="understood">Understood</option>
                    <option value="needs_revision">Needs revision</option>
                    <option value="difficult">Difficult</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/languages/french/activity/${l.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-stone-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
