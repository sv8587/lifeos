import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Settings2, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { SkincarePanel } from '../components/routines/SkincarePanel';
import { HaircarePanel } from '../components/routines/HaircarePanel';
import { YogaPanel } from '../components/routines/YogaPanel';
import { RoutineSuggestionsBar, type RoutineSuggestion } from '../components/routines/RoutineSuggestionsBar';
import { RoutineEngineHub } from '../components/routines/RoutineEngineHub';
import { LifestyleOnboardingModal } from '../components/routines/LifestyleOnboardingModal';
import type { RoutineEngineState } from '../components/routines/routineTypes';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface HobbySession {
  id: string;
  hobbyName: string;
  sessionType: string;
  date: string;
  durationMinutes: number;
  topic: string;
  notes: string;
}

export const HabitsView: React.FC = () => {
  const habits = useAppStore((s) => s.habits);
  const completions = useAppStore((s) => s.habitCompletions);
  const logHabit = useAppStore((s) => s.logHabit);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);

  const routineIntent = useAppStore((s) => s.routineIntent);
  const setRoutineIntent = useAppStore((s) => s.setRoutineIntent);

  const rootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'my_routine' | 'anchors' | 'skincare' | 'haircare' | 'yoga' | 'hobbies'>('my_routine');
  useSectionMotion(rootRef, [tab]);
  const [engineSubTab, setEngineSubTab] = useState<'today' | 'domains' | 'weekly_review' | 'progress'>('today');
  const [engineState, setEngineState] = useState<RoutineEngineState | null>(null);
  const [engineLoading, setEngineLoading] = useState(true);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('self_care');
  const [normalVer, setNormalVer] = useState('');
  const [minVer, setMinVer] = useState('');

  const [hobbies, setHobbies] = useState<HobbySession[]>([]);
  const [hobbyName, setHobbyName] = useState('Kathak');
  const [sessionType, setSessionType] = useState('practice');
  const [topic, setTopic] = useState('');
  const [duration, setDuration] = useState('30');
  const [routinesData, setRoutinesData] = useState<{
    skincare: Pick<React.ComponentProps<typeof SkincarePanel>, 'profile' | 'products' | 'steps'>;
    haircare: Pick<React.ComponentProps<typeof HaircarePanel>, 'profile' | 'products' | 'steps'>;
    yoga: Pick<React.ComponentProps<typeof YogaPanel>, 'programme' | 'sessions'>;
    suggestions: RoutineSuggestion[];
  } | null>(null);
  const [comfortNote, setComfortNote] = useState<string | null>(null);

  const today = getTodayIsoIst();

  const loadHobbies = async () => {
    const res = await authFetch('/api/hobbies');
    if (res.ok) {
      const data = await res.json();
      setHobbies(data.sessions || []);
    }
  };

  const loadRoutines = async () => {
    const res = await authFetch('/api/routines/overview');
    if (res.ok) {
      setRoutinesData(await res.json());
    }
  };

  const loadEngineState = useCallback(async () => {
    setEngineLoading(true);
    try {
      const res = await authFetch(`/api/routine-engine/state?date=${getTodayIsoIst()}`);
      if (res.ok) {
        setEngineState((await res.json()) as RoutineEngineState);
      }
    } finally {
      setEngineLoading(false);
    }
  }, []);

  const loadComfortContext = async () => {
    const todayIso = getTodayIsoIst();
    const [cRes, dRes] = await Promise.all([
      authFetch(`/api/cycle/summary?date=${todayIso}`),
      authFetch(`/api/daily-checkin?date=${todayIso}`),
    ]);
    const cData = cRes.ok ? await cRes.json() : null;
    const dData = dRes.ok ? await dRes.json() : null;
    const symptoms: string[] = cData?.todayLog?.physicalSymptoms || [];
    const energy: number | null = cData?.todayLog?.energyLevel ?? dData?.checkIn?.energyLevel ?? null;
    const hasDiscomfort = symptoms.some((s) => /cramp|back|fatigue|headache|nausea|dizz/i.test(s));
    if (hasDiscomfort || (typeof energy === 'number' && energy <= 2)) {
      setComfortNote(
        'Based on what you logged today (lower energy or physical discomfort), you may prefer gentle stretching, shorter movement, or rest. Choose whatever feels right — rest is always respected.',
      );
    } else if (typeof energy === 'number' && energy >= 4) {
      setComfortNote(
        'You logged strong energy today — feel free to follow your usual session or adjust duration as you prefer.',
      );
    } else {
      setComfortNote(null);
    }
  };

  useEffect(() => {
    loadHobbies();
    loadRoutines();
    loadEngineState();
    loadComfortContext();
  }, [loadEngineState]);

  useEffect(() => {
    if (!routineIntent) return;
    setTab('my_routine');
    if (routineIntent === 'profile') {
      setOnboardingOpen(true);
    } else {
      setEngineSubTab(routineIntent);
    }
    setRoutineIntent(null);
  }, [routineIntent, setRoutineIntent]);

  const getTodayMode = (habitId: string) =>
    completions.find((c) => c.habitId === habitId && c.date === today)?.mode;

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="life-title text-[var(--text-primary)]">Self-care, Habits & Hobbies</h1>
          <p className="life-subtitle mt-1">
            Minimum versions count as real completions. Showing up gently keeps consistency alive.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOnboardingOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-brand/50"
        >
          <Settings2 className="h-3.5 w-3.5 text-brand" />
          Personal Profile
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
        {([
          ['my_routine', 'My Routine'],
          ['anchors', 'Daily anchors'],
          ['skincare', 'Skincare'],
          ['haircare', 'Haircare'],
          ['yoga', 'Yoga (7-Day)'],
          ['hobbies', 'Kathak & hobbies'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === id ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab !== 'my_routine' && routinesData && <RoutineSuggestionsBar suggestions={routinesData.suggestions || []} onReload={() => { loadRoutines(); loadEngineState(); }} />}

      {tab === 'my_routine' && (
        <RoutineEngineHub
          state={engineState}
          loading={engineLoading}
          initialSubTab={engineSubTab}
          onReload={() => { loadEngineState(); loadRoutines(); }}
          onOpenOnboarding={() => setOnboardingOpen(true)}
        />
      )}

      {tab === 'skincare' && routinesData && (
        <SkincarePanel
          profile={routinesData.skincare.profile}
          products={routinesData.skincare.products}
          steps={routinesData.skincare.steps}
          onReload={() => { loadRoutines(); hydrate(); }}
        />
      )}
      {tab === 'haircare' && routinesData && (
        <HaircarePanel
          profile={routinesData.haircare.profile}
          products={routinesData.haircare.products}
          steps={routinesData.haircare.steps}
          onReload={() => { loadRoutines(); hydrate(); }}
        />
      )}
      {tab === 'yoga' && routinesData && (
        <div className="space-y-4">
          {comfortNote && (
            <div className="rounded-xl border border-brand/25 bg-brand/5 px-4 py-3 text-xs text-stone-700 dark:text-stone-300">
              {comfortNote}
            </div>
          )}
          <YogaPanel
            programme={routinesData.yoga.programme}
            sessions={routinesData.yoga.sessions}
            onReload={() => { loadRoutines(); hydrate(); }}
          />
        </div>
      )}

      {tab === 'anchors' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {habits.map((h) => {
              const mode = getTodayMode(h.id);
              return (
                <div key={h.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{h.title}</h3>
                      <p className="text-xs text-stone-500 mt-0.5 capitalize">
                        {h.category.replace('_', ' ')} · Streak: <span className="font-mono-num">{h.streakCount}d</span> · Best: <span className="font-mono-num">{h.bestStreak}d</span>
                      </p>
                    </div>
                    {!h.isDailyAnchor && (
                      <button type="button" onClick={async () => { await authFetch(`/api/habits/${h.id}`, { method: 'DELETE' }); await hydrate(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    )}
                  </div>
                  <div className="space-y-1 text-xs text-stone-600 dark:text-stone-400">
                    <p><span className="font-medium text-stone-800 dark:text-stone-200">Normal:</span> {h.normalVersion}</p>
                    <p><span className="font-medium text-stone-800 dark:text-stone-200">Minimum day:</span> {h.minimumVersion}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                    <button
                      type="button"
                      onClick={() => logHabit(h.id, 'full')}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-colors ${mode === 'full' ? 'bg-brand text-white' : 'border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'}`}
                    >
                      {mode === 'full' ? 'Full done' : 'Complete full'}
                    </button>
                    <button
                      type="button"
                      onClick={() => logHabit(h.id, 'minimum')}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-colors ${mode === 'minimum' ? 'bg-amber-600 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'}`}
                    >
                      {mode === 'minimum' ? 'Minimum done' : 'Log minimum'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/habits', {
                method: 'POST',
                body: JSON.stringify({ title: title.trim(), category, normalVersion: normalVer.trim(), minimumVersion: minVer.trim() }),
              });
              if (res.ok) {
                setTitle(''); setNormalVer(''); setMinVer('');
                pushToast('Habit added.', 'success');
                await hydrate();
              }
            }}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold">Add custom routine or habit</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Habit title" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs">
                <option value="self_care">Self-care</option><option value="yoga">Yoga</option><option value="skincare">Skincare</option><option value="haircare">Haircare</option><option value="fitness">Fitness</option><option value="language">Language</option>
              </select>
              <input required value={normalVer} onChange={(e) => setNormalVer(e.target.value)} placeholder="Normal version" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              <input required value={minVer} onChange={(e) => setMinVer(e.target.value)} placeholder="Minimum-day version" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            </div>
            <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Add habit</button>
          </form>
        </div>
      )}
      {tab === 'hobbies' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/hobbies', {
                method: 'POST',
                body: JSON.stringify({ hobbyName: hobbyName.trim(), sessionType, topic: topic.trim(), durationMinutes: Number(duration) }),
              });
              if (res.ok) {
                setTopic('');
                pushToast('Session logged.', 'success');
                loadHobbies();
              }
            }}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input required value={hobbyName} onChange={(e) => setHobbyName(e.target.value)} placeholder="Hobby (e.g. Kathak)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <select value={sessionType} onChange={(e) => setSessionType(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs">
              <option value="practice">Practice</option>
              <option value="class">Class</option>
              <option value="repertoire">Repertoire</option>
              <option value="theory">Theory prep</option>
              <option value="performance">Performance prep</option>
              <option value="milestone">Milestone</option>
            </select>
            <input required value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Focus / tatkaar / tukda / notes" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <div className="flex gap-2">
              <input type="number" min="5" value={duration} onChange={(e) => setDuration(e.target.value)} className="w-16 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
              <button type="submit" className="flex-1 rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white">Log</button>
            </div>
          </form>

          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
            {hobbies.length === 0 ? <p className="text-sm text-stone-500 text-center py-6">No Kathak or hobby sessions logged yet.</p> : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
                {hobbies.map((s) => (
                  <li key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{s.hobbyName}: {s.topic}</p>
                      <p className="text-xs text-stone-500 capitalize">{s.sessionType} · {s.durationMinutes} min</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-xs text-stone-400">{formatDate(s.date)}</span>
                      <button type="button" onClick={async () => { await authFetch(`/api/hobbies/${s.id}`, { method: 'DELETE' }); loadHobbies(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <LifestyleOnboardingModal
        open={onboardingOpen}
        initialProfile={engineState?.profile || engineState?.defaultProfile || null}
        hasExistingRoutine={Boolean(engineState && engineState.items.length > 0)}
        onClose={() => setOnboardingOpen(false)}
        onSaved={() => { loadEngineState(); loadRoutines(); }}
      />
    </div>
  );
};
