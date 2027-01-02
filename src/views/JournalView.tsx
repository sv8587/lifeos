import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Download,
  FileText,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { PrivacyLockCard } from '../components/PrivacyLockGate';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import type { JournalEntry } from '../types';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface WeeklyReview {
  id: string;
  weekStart: string;
  completedSummary: string;
  postponedSummary: string;
  habitsImproved: string;
  interruptions: string;
  timeAllocation: string;
  nextWeekChanges: string;
}

const MOODS = [
  { key: 'energized', label: 'Energized' },
  { key: 'calm', label: 'Calm' },
  { key: 'focused', label: 'Focused' },
  { key: 'tired', label: 'Tired' },
  { key: 'overwhelmed', label: 'Overwhelmed' },
  { key: 'grateful', label: 'Grateful' },
];

export const JournalView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const hydrate = useAppStore((s) => s.hydrate);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const sensitiveUnlocked = useAppStore((s) => s.sensitiveUnlocked);
  const sensitiveLocked = privacyLockEnabled && !sensitiveUnlocked;

  const rootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'entries' | 'weekly'>('entries');
  useSectionMotion(rootRef, [tab, sensitiveLocked]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [reviews, setReviews] = useState<WeeklyReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [date, setDate] = useState(() => getTodayIsoIst());
  const [entryType, setEntryType] = useState<'daily' | 'weekly'>('daily');
  const [mood, setMood] = useState('calm');
  const [energyLevel, setEnergyLevel] = useState(3);
  const [content, setContent] = useState('');
  const [gratitude, setGratitude] = useState('');
  const [highlights, setHighlights] = useState('');
  const [challenges, setChallenges] = useState('');
  const [tomorrowPriorities, setTomorrowPriorities] = useState('');
  const [saving, setSaving] = useState(false);
  const [summarizingId, setSummarizingId] = useState<string | null>(null);

  const [weekStart, setWeekStart] = useState(() => getTodayIsoIst());
  const [completedSummary, setCompletedSummary] = useState('');
  const [postponedSummary, setPostponedSummary] = useState('');
  const [habitsImproved, setHabitsImproved] = useState('');
  const [interruptions, setInterruptions] = useState('');
  const [timeAllocation, setTimeAllocation] = useState('');
  const [nextWeekChanges, setNextWeekChanges] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadJournal = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/journal');
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries || []);
        setReviews(data.reviews || []);
        if (data.entries?.length && !selectedId) {
          setSelectedId(data.entries[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJournal();
  }, []);

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !highlights.trim() && !gratitude.trim()) {
      pushToast('Write at least a short reflection before saving.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/journal', {
        method: 'POST',
        body: JSON.stringify({
          date,
          entryType,
          mood,
          energyLevel,
          content,
          gratitude,
          highlights,
          challenges,
          tomorrowPriorities,
        }),
      });
      if (!res.ok) throw new Error();
      const { entry } = await res.json();
      setEntries((prev) => [entry, ...prev]);
      setSelectedId(entry.id);
      setContent('');
      setGratitude('');
      setHighlights('');
      setChallenges('');
      setTomorrowPriorities('');
      pushToast('Journal entry saved privately.', 'success');
      hydrate();
    } catch {
      pushToast('Could not save journal entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSummarize = async (entryId: string) => {
    setSummarizingId(entryId);
    try {
      const res = await authFetch(`/api/ai/summarize-journal/${entryId}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Could not generate reflection summary.', 'error');
        return;
      }
      setEntries((prev) =>
        prev.map((item) => (item.id === entryId ? { ...item, aiSummary: data.summary } : item)),
      );
      pushToast('Reflection summary added.', 'success');
    } catch {
      pushToast('AI summary unavailable right now.', 'error');
    } finally {
      setSummarizingId(null);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    const res = await authFetch(`/api/journal/${entryId}`, { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Could not delete entry.', 'error');
      return;
    }
    const next = entries.filter((item) => item.id !== entryId);
    setEntries(next);
    if (selectedId === entryId) {
      setSelectedId(next[0]?.id || null);
    }
    pushToast('Entry removed.', 'info');
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReview(true);
    try {
      const res = await authFetch('/api/weekly-reviews', {
        method: 'POST',
        body: JSON.stringify({
          weekStart,
          completedSummary,
          postponedSummary,
          habitsImproved,
          interruptions,
          timeAllocation,
          nextWeekChanges,
        }),
      });
      if (!res.ok) throw new Error();
      const { review } = await res.json();
      setReviews((prev) => [review, ...prev]);
      setCompletedSummary('');
      setPostponedSummary('');
      setHabitsImproved('');
      setInterruptions('');
      setTimeAllocation('');
      setNextWeekChanges('');
      pushToast('Weekly review saved.', 'success');
    } catch {
      pushToast('Could not save weekly review.', 'error');
    } finally {
      setSavingReview(false);
    }
  };

  const handleExport = async () => {
    try {
      const res = await authFetch('/api/export?scope=journal');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-journal-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Journal export downloaded.', 'success');
    } catch {
      pushToast('Could not export journal.', 'error');
    }
  };

  const selectedEntry = entries.find((item) => item.id === selectedId) || null;

  if (sensitiveLocked) {
    return (
      <div className="py-10">
        <PrivacyLockCard
          title="Private journal locked"
          description="Your daily reflections and weekly reviews are hidden until you unlock with your privacy PIN."
        />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="space-y-1 min-w-0">
          <p className="life-kicker">Health & Self-Care</p>
          <h1 className="life-title text-2xl sm:text-[2.05rem] leading-tight">
            Journal & Reflections
          </h1>
          <p className="life-subtitle flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
            Private to your account · AI summaries run only when you ask
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="life-btn-secondary"
          >
            <Download className="h-3.5 w-3.5" />
            Export Journal
          </button>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-sunken)] p-1 border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setTab('entries')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            tab === 'entries'
              ? 'bg-[var(--surface)] text-[var(--heading-color)] border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--heading-color)] border border-transparent'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Entries ({entries.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('weekly')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            tab === 'weekly'
              ? 'bg-[var(--surface)] text-[var(--heading-color)] border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--heading-color)] border border-transparent'
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Weekly Reviews ({reviews.length})
        </button>
      </div>

      {tab === 'entries' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveEntry} className="lg:col-span-5 surface-card rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">New reflection</h2>
              <span className="text-xs text-stone-500 dark:text-stone-400 font-mono-num">{formatDate(date)}</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Date</span>
                <DateInput
                  value={date}
                  onChange={setDate}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Type</span>
                <select
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value === 'weekly' ? 'weekly' : 'daily')}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                >
                  <option value="daily">Daily check-in</option>
                  <option value="weekly">Weekly reflection</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Mood</span>
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                >
                  {MOODS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">
                  Energy ({energyLevel}/5)
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={energyLevel}
                  onChange={(e) => setEnergyLevel(Number(e.target.value))}
                  className="mt-2.5 w-full accent-brand"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs text-stone-600 dark:text-stone-400">Main entry</span>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="How did today really feel? Write freely — nothing leaves your private account."
                className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 leading-relaxed"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Highlights</span>
                <input
                  value={highlights}
                  onChange={(e) => setHighlights(e.target.value)}
                  placeholder="Small wins today"
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Challenges</span>
                <input
                  value={challenges}
                  onChange={(e) => setChallenges(e.target.value)}
                  placeholder="Friction or blockers"
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Gratitude</span>
                <input
                  value={gratitude}
                  onChange={(e) => setGratitude(e.target.value)}
                  placeholder="One thing you appreciate"
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">Tomorrow priorities</span>
                <input
                  value={tomorrowPriorities}
                  onChange={(e) => setTomorrowPriorities(e.target.value)}
                  placeholder="Top 1–2 intentions"
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save private entry'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {loading ? (
              <div className="surface-card rounded-xl p-8 text-center text-sm text-stone-500">
                Loading journal entries...
              </div>
            ) : entries.length === 0 ? (
              <div className="surface-card rounded-xl p-8 text-center">
                <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
                  No reflections saved yet
                </p>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                  Use the editor to log your first check-in. You can summarize any entry with AI on demand.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1">
                  {entries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedId(entry.id)}
                      className={`text-left rounded-xl border p-3.5 transition-colors ${
                        selectedId === entry.id
                          ? 'border-brand bg-white dark:bg-stone-900'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/50 hover:bg-white dark:hover:bg-stone-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                        <span className="font-mono-num">{formatDate(entry.date)}</span>
                        <span className="capitalize">
                          {entry.mood} · {entry.energyLevel ?? 3}/5
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-stone-800 dark:text-stone-200 line-clamp-2">
                        {entry.content || entry.highlights || entry.gratitude}
                      </p>
                    </button>
                  ))}
                </div>

                {selectedEntry && (
                  <div className="surface-card rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-mono-num">
                          {formatDate(selectedEntry.date)}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 capitalize mt-0.5">
                          {selectedEntry.entryType} · Mood: {selectedEntry.mood} · Energy: {selectedEntry.energyLevel ?? 3}/5
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSummarize(selectedEntry.id)}
                          disabled={summarizingId === selectedEntry.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <FileText className="h-3.5 w-3.5 text-brand" />
                          {summarizingId === selectedEntry.id ? 'Summarizing...' : 'AI Summary'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(selectedEntry.id)}
                          aria-label="Delete entry"
                          className="rounded-lg p-1.5 text-stone-500 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {selectedEntry.content && (
                      <p className="text-sm text-stone-800 dark:text-stone-200 whitespace-pre-wrap leading-relaxed">
                        {selectedEntry.content}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs">
                      {selectedEntry.highlights && (
                        <div>
                          <p className="font-medium text-stone-500 dark:text-stone-400">Highlights</p>
                          <p className="mt-1 text-stone-800 dark:text-stone-200">{selectedEntry.highlights}</p>
                        </div>
                      )}
                      {selectedEntry.challenges && (
                        <div>
                          <p className="font-medium text-stone-500 dark:text-stone-400">Challenges</p>
                          <p className="mt-1 text-stone-800 dark:text-stone-200">{selectedEntry.challenges}</p>
                        </div>
                      )}
                      {selectedEntry.gratitude && (
                        <div>
                          <p className="font-medium text-stone-500 dark:text-stone-400">Gratitude</p>
                          <p className="mt-1 text-stone-800 dark:text-stone-200">{selectedEntry.gratitude}</p>
                        </div>
                      )}
                      {selectedEntry.tomorrowPriorities && (
                        <div>
                          <p className="font-medium text-stone-500 dark:text-stone-400">Tomorrow priorities</p>
                          <p className="mt-1 text-stone-800 dark:text-stone-200">{selectedEntry.tomorrowPriorities}</p>
                        </div>
                      )}
                    </div>

                    {selectedEntry.aiSummary && (
                      <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4">
                        <p className="text-xs font-medium text-brand flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5" />
                          Requested reflection summary
                        </p>
                        <p className="mt-1.5 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                          {selectedEntry.aiSummary}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveReview} className="lg:col-span-6 surface-card rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Weekly review check-in
            </h2>
            <label className="block">
              <span className="text-xs text-stone-600 dark:text-stone-400">Week starting</span>
              <DateInput
                value={weekStart}
                onChange={setWeekStart}
                className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
              />
            </label>
            {[
              { label: 'What was completed well?', value: completedSummary, set: setCompletedSummary },
              { label: 'What got postponed and why?', value: postponedSummary, set: setPostponedSummary },
              { label: 'Which habits improved?', value: habitsImproved, set: setHabitsImproved },
              { label: 'Main interruptions or energy drains', value: interruptions, set: setInterruptions },
              { label: 'How did actual time compare to plan?', value: timeAllocation, set: setTimeAllocation },
              { label: 'Gentle adjustments for next week', value: nextWeekChanges, set: setNextWeekChanges },
            ].map((field) => (
              <label key={field.label} className="block">
                <span className="text-xs text-stone-600 dark:text-stone-400">{field.label}</span>
                <textarea
                  rows={2}
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
                />
              </label>
            ))}
            <button
              type="submit"
              disabled={savingReview}
              className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {savingReview ? 'Saving review...' : 'Save weekly review'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-3">
            {reviews.length === 0 ? (
              <div className="surface-card rounded-xl p-8 text-center text-sm text-stone-500">
                No weekly reviews yet. Reviewing once a week keeps plans realistic without guilt.
              </div>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="surface-card rounded-xl p-5 space-y-2.5">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-mono-num">
                    Week of {formatDate(rev.weekStart)}
                  </p>
                  {rev.completedSummary && (
                    <p className="text-xs text-stone-700 dark:text-stone-300">
                      <span className="font-medium text-stone-500 dark:text-stone-400">Completed:</span> {rev.completedSummary}
                    </p>
                  )}
                  {rev.habitsImproved && (
                    <p className="text-xs text-stone-700 dark:text-stone-300">
                      <span className="font-medium text-stone-500 dark:text-stone-400">Habits:</span> {rev.habitsImproved}
                    </p>
                  )}
                  {rev.postponedSummary && (
                    <p className="text-xs text-stone-700 dark:text-stone-300">
                      <span className="font-medium text-stone-500 dark:text-stone-400">Postponed:</span> {rev.postponedSummary}
                    </p>
                  )}
                  {rev.nextWeekChanges && (
                    <p className="text-xs text-stone-700 dark:text-stone-300">
                      <span className="font-medium text-stone-500 dark:text-stone-400">Next week:</span> {rev.nextWeekChanges}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
