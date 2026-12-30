import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarPlus,
  Check,
  Droplets,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Timer,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PrivacyLockCard } from '../components/PrivacyLockGate';
import { TodayRoutineWidget } from '../components/routines/TodayRoutineWidget';
import { authFetch } from '../lib/firebase';
import { formatDate, formatWeekdayDate, formatWeekdayShort, getTodayIsoIst } from '../lib/dateTimeFormat';
import { useAppStore } from '../store/useAppStore';
import type { DashboardWidgetConfig } from '../types';

interface DashboardSummary {
  date: string;
  dailyCheckIn: {
    intention: string;
    mood: string;
    energyLevel: number | null;
    notes: string;
  } | null;
  academics: {
    pendingAssignmentsCount: number;
    dueSoonAssignments: Array<{ id: string; title: string; dueDate: string | null; status: string }>;
    upcomingExams: Array<{ id: string; title: string; examDate: string }>;
  };
  career: {
    weeklyPracticeMinutes: number;
    weeklySessionsCount: number;
    dsaTotal: number;
    dsaSolved: number;
    skillTracksCount: number;
    averageSkillProgress: number;
  };
  github: {
    trackedReposCount: number;
    openIssuesCount: number;
    openPrsCount: number;
    recentActivity: Array<{ id: string; eventType: string; title: string; occurredAt: string }>;
  };
  languages: Array<{ id: string; language: string; level: string; weeklyMinutes: number; targetMinutesPerWeek: number }>;
  nutrition: {
    mealsLoggedToday: number;
    consumedCalories: number;
    consumedProteinG: number;
    waterMl: number;
    caloriesTarget: number | null;
    proteinTargetG: number | null;
    waterTargetMl: number | null;
  };
  milestones: {
    total: number;
    completed: number;
    upcoming: Array<{ id: string; goalId: string; title: string; dueDate: string | null }>;
  };
  cycle: {
    showDashboardWidget: boolean;
    onboardingCompleted: boolean;
    currentCycleDay: number | null;
    periodStatus: 'period_logged' | 'predicted_period' | 'no_prediction';
    predictedNextPeriodStart: string | null;
    daysUntilNextPeriod: number | null;
    predictionConfidence: 'high' | 'medium' | 'low' | 'insufficient_data';
    predictionNote: string;
    averageCycleLengthDays: number | null;
    recordedCyclesCount: number;
    todayLogged: boolean;
    todayFlow: string | null;
    todayEnergy: number | null;
    todayMood: string | null;
  };
}

function getGreeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'overview', label: 'Daily Overview & Check-in', visible: true, size: 'full', order: 0 },
  { id: 'cycle', label: 'Cycle Overview', visible: true, size: 'sm', order: 1 },
  { id: 'today_routine', label: "Today's Routine", visible: true, size: 'lg', order: 2 },
  { id: 'priorities', label: 'Daily Priorities', visible: true, size: 'md', order: 3 },
  { id: 'schedule', label: 'Daily Schedule', visible: true, size: 'lg', order: 4 },
  { id: 'health', label: 'Health & Wellness', visible: true, size: 'md', order: 5 },
  { id: 'habits', label: 'Daily Anchors & Care', visible: true, size: 'md', order: 6 },
  { id: 'progress', label: 'Career & Academic Progress', visible: true, size: 'md', order: 7 },
  { id: 'goals', label: 'Goals & Milestones', visible: true, size: 'md', order: 8 },
  { id: 'journal', label: 'Daily Reflection', visible: true, size: 'md', order: 9 },
  { id: 'focus', label: 'Weekly Focus', visible: true, size: 'md', order: 10 },
];

const QUICK_MOODS = ['Calm', 'Focused', 'Tired', 'Balanced', 'Low', 'Energized'];

function mergeWithDefaults(saved?: DashboardWidgetConfig[] | null): DashboardWidgetConfig[] {
  if (!saved || saved.length === 0) return DEFAULT_WIDGETS;
  const byId = new Map(saved.map((w) => [w.id, w]));
  const merged = saved.map((w) => ({ ...w }));
  let nextOrder = merged.length;
  for (const def of DEFAULT_WIDGETS) {
    if (!byId.has(def.id)) {
      // Ensure new widgets (especially cycle) appear in sensible position without breaking existing custom order
      merged.push({ ...def, order: nextOrder++ });
    }
  }
  return merged.sort((a, b) => a.order - b.order);
}

export const DashboardView: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const tasks = useAppStore((s) => s.tasks);
  const calendarEvents = useAppStore((s) => s.calendarEvents);
  const habits = useAppStore((s) => s.habits);
  const habitCompletions = useAppStore((s) => s.habitCompletions);
  const goals = useAppStore((s) => s.goals);
  const journalEntries = useAppStore((s) => s.journalEntries);
  const focusSessions = useAppStore((s) => s.focusSessions);
  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const weightLogs = useAppStore((s) => s.weightLogs);
  const fitnessLogs = useAppStore((s) => s.fitnessLogs);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openHealthTab = useAppStore((s) => s.openHealthTab);
  const openFocusTimer = useAppStore((s) => s.openFocusTimer);
  const createTask = useAppStore((s) => s.createTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const updateEvent = useAppStore((s) => s.updateEvent);
  const logHabit = useAppStore((s) => s.logHabit);
  const updatePreferences = useAppStore((s) => s.updatePreferences);
  const pushToast = useAppStore((s) => s.pushToast);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const sensitiveUnlocked = useAppStore((s) => s.sensitiveUnlocked);
  const sensitiveLocked = privacyLockEnabled && !sensitiveUnlocked;

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [quickTask, setQuickTask] = useState('');
  const [intention, setIntention] = useState('');
  const [checkInMood, setCheckInMood] = useState('');
  const [checkInEnergy, setCheckInEnergy] = useState<number | null>(null);
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const [aiNote, setAiNote] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [customizing, setCustomizing] = useState(false);

  // Compact Cycle Quick Log Modal
  const [quickCycleOpen, setQuickCycleOpen] = useState(false);
  const [qcFlow, setQcFlow] = useState<'none' | 'spotting' | 'light' | 'medium' | 'heavy'>('none');
  const [qcMood, setQcMood] = useState('');
  const [qcEnergy, setQcEnergy] = useState<number | null>(null);
  const [savingQc, setSavingQc] = useState(false);

  const now = new Date();
  const today = getTodayIsoIst(now);
  const greeting = getGreeting(now.getHours());
  const dateLabel = formatWeekdayDate(today);
  const layoutMode = preferences?.dashboardLayoutMode || 'compact';
  const compact = layoutMode === 'compact';

  const loadSummary = useCallback(async () => {
    try {
      const res = await authFetch(`/api/dashboard/summary?date=${today}`);
      if (!res.ok) return;
      const data = (await res.json()) as DashboardSummary;
      setSummary(data);
      if (data.dailyCheckIn) {
        setIntention(data.dailyCheckIn.intention || '');
        setCheckInMood(data.dailyCheckIn.mood || '');
        setCheckInEnergy(data.dailyCheckIn.energyLevel ?? null);
      }
      if (data.cycle) {
        setQcFlow((data.cycle.todayFlow as typeof qcFlow) || 'none');
        setQcMood(data.cycle.todayMood || '');
        setQcEnergy(data.cycle.todayEnergy ?? null);
      }
    } catch {
      // Fail quietly during transient network/restart hiccups; dashboard keeps hydrated state
    }
  }, [today]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const saveDailyCheckIn = async (overrides?: { intention?: string; mood?: string; energyLevel?: number | null }) => {
    setSavingCheckIn(true);
    try {
      const payload = {
        date: today,
        intention: overrides?.intention !== undefined ? overrides.intention : intention,
        mood: overrides?.mood !== undefined ? overrides.mood : checkInMood,
        energyLevel: overrides?.energyLevel !== undefined ? overrides.energyLevel : checkInEnergy,
        notes: '',
      };
      const res = await authFetch('/api/daily-checkin', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        pushToast('Could not save daily check-in.', 'error');
        return;
      }
      if (overrides === undefined) {
        pushToast('Daily check-in saved.', 'success');
      }
    } finally {
      setSavingCheckIn(false);
    }
  };

  const saveQuickCycleLog = async () => {
    setSavingQc(true);
    try {
      const res = await authFetch(`/api/cycle/daily/${today}`, {
        method: 'PUT',
        body: JSON.stringify({
          bleedingFlow: qcFlow,
          mood: qcMood,
          energyLevel: qcEnergy,
        }),
      });
      if (!res.ok) {
        pushToast('Could not save cycle log.', 'error');
        return;
      }
      setQuickCycleOpen(false);
      pushToast('Quick cycle check-in saved privately.', 'success');
      loadSummary();
    } finally {
      setSavingQc(false);
    }
  };

  const todayEvents = useMemo(
    () =>
      calendarEvents
        .filter((e) => e.date === today && !e.isCancelled)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [calendarEvents, today],
  );
  const activeTasks = tasks.filter((t) => t.status !== 'cancelled');
  const completedTasks = activeTasks.filter((t) => t.status === 'completed');
  const remainingTasks = activeTasks.filter((t) => ['inbox', 'not_started', 'in_progress', 'deferred'].includes(t.status));
  const overdueCount = remainingTasks.filter((t) => t.deadline && t.deadline < today).length;

  const topPriorities = useMemo(() => {
    const flagged = remainingTasks.filter((t) => t.isTopPriority);
    if (flagged.length >= 3) return flagged.slice(0, 3);
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    const rest = remainingTasks
      .filter((t) => !t.isTopPriority)
      .sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
    return [...flagged, ...rest].slice(0, 3);
  }, [remainingTasks]);

  const todayHabitsDone = useMemo(
    () => new Set(habitCompletions.filter((c) => c.date === today && c.mode !== 'skipped').map((c) => c.habitId)),
    [habitCompletions, today],
  );

  const habitCompletionMode = useMemo(() => {
    const map = new Map<string, string>();
    habitCompletions.filter((c) => c.date === today).forEach((c) => map.set(c.habitId, c.mode));
    return map;
  }, [habitCompletions, today]);

  const plannedFocusHours = useMemo(() => {
    const mins = remainingTasks.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
    return Math.min(Number(preferences?.productiveHoursPerDay || 5.5), +(mins / 60).toFixed(1));
  }, [remainingTasks, preferences]);

  const actualFocusHours = useMemo(() => {
    const mins = focusSessions.filter((f) => f.date === today).reduce((s, f) => s + f.durationMinutes, 0);
    return +(mins / 60).toFixed(1);
  }, [focusSessions, today]);

  const taskRatio = activeTasks.length ? completedTasks.length / activeTasks.length : 0;
  const habitRatio = habits.length ? todayHabitsDone.size / habits.length : 0;
  const dailyScore = Math.round((taskRatio * 0.45 + habitRatio * 0.55) * 100);

  const weeklyFocusData = useMemo(() => {
    const days: Array<{ day: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = getTodayIsoIst(d);
      const mins = focusSessions.filter((s) => s.date === iso).reduce((sum, s) => sum + s.durationMinutes, 0);
      days.push({ day: formatWeekdayShort(iso), minutes: mins });
    }
    return days;
  }, [focusSessions]);

  const widgets = useMemo(() => mergeWithDefaults(preferences?.dashboardWidgets), [preferences?.dashboardWidgets]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTask.trim()) return;
    await createTask({ title: quickTask.trim(), startDate: today, status: 'not_started' });
    setQuickTask('');
    pushToast('Task added.', 'success');
  };

  const handleGenerateGreeting = async () => {
    setLoadingAi(true);
    try {
      const res = await authFetch('/api/ai/greeting', {
        method: 'POST',
        body: JSON.stringify({
          userName: profile?.displayName || 'there',
          timeOfDay: greeting.replace('Good ', ''),
          topTask: topPriorities[0]?.title,
          habitsDone: todayHabitsDone.size,
          habitsTotal: habits.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI unavailable');
      setAiNote(data.message || '');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'AI greeting unavailable right now.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const saveWidgets = (next: DashboardWidgetConfig[]) => {
    updatePreferences({ dashboardWidgets: next.map((w, i) => ({ ...w, order: i })) });
  };

  const moveWidget = (id: string, dir: -1 | 1) => {
    const idx = widgets.findIndex((w) => w.id === id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= widgets.length) return;
    const copy = [...widgets];
    [copy[idx], copy[swap]] = [copy[swap], copy[idx]];
    saveWidgets(copy);
  };

  const toggleWidget = (id: string) => {
    saveWidgets(widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)));
  };

  const cycleSize = (id: string) => {
    const order: DashboardWidgetConfig['size'][] = ['sm', 'md', 'lg', 'full'];
    saveWidgets(
      widgets.map((w) => {
        if (w.id !== id) return w;
        const nextSize = order[(order.indexOf(w.size) + 1) % order.length];
        return { ...w, size: nextSize };
      }),
    );
  };

  const hideSensitiveHealth = () => {
    saveWidgets(
      widgets.map((w) => (w.id === 'cycle' || w.id === 'health' ? { ...w, visible: false } : w)),
    );
    pushToast('Sensitive health widgets hidden (data preserved).', 'info');
  };

  const colSpanClass = (size: DashboardWidgetConfig['size']) => {
    if (size === 'full') return 'lg:col-span-12';
    if (size === 'lg') return 'lg:col-span-8';
    if (size === 'sm') return 'lg:col-span-4';
    return 'lg:col-span-6';
  };

  const cardPad = compact ? 'p-4' : 'p-5';
  const latestWeight = weightLogs[weightLogs.length - 1];
  const latestWorkout = fitnessLogs[0];
  const avgSleep = sleepLogs.length
    ? (sleepLogs.slice(-7).reduce((s, r) => s + Number(r.durationHours), 0) / Math.min(7, sleepLogs.length)).toFixed(1)
    : null;
  const latestJournal = journalEntries[0];

  const cycle = summary?.cycle;
  const cycleProgressPct =
    cycle?.currentCycleDay && cycle?.averageCycleLengthDays
      ? Math.min(100, Math.round((cycle.currentCycleDay / cycle.averageCycleLengthDays) * 100))
      : cycle?.currentCycleDay
        ? Math.min(100, Math.round((cycle.currentCycleDay / 28) * 100))
        : 0;

  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      {/* Welcome header & actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {dateLabel}
            <span className="mx-1.5" aria-hidden="true">·</span>
            Semester 4 starts {formatDate(preferences?.collegeStartDate || '2027-01-07')}
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
            {greeting}, {profile?.displayName || 'Student'}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            {aiNote || 'Consistency over perfection. Focus on what moves today forward while protecting your rest.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleGenerateGreeting}
            disabled={loadingAi}
            className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            {loadingAi ? 'Checking in...' : 'Daily AI check-in'}
          </button>
          <button
            type="button"
            onClick={() => setCustomizing((c) => !c)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('planner')}
            className="px-3.5 py-1.5 rounded-lg bg-brand text-xs font-medium text-white whitespace-nowrap"
          >
            Plan with AI
          </button>
        </div>
      </div>

      {/* DB-backed Daily Check-In + Quick Task Capture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={intention}
              onChange={(e) => setIntention(e.target.value)}
              onBlur={() => saveDailyCheckIn()}
              placeholder="Today's intention (saved to your account)..."
              className="flex-1 bg-transparent text-xs sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={savingCheckIn}
              onClick={() => saveDailyCheckIn()}
              className="text-[11px] font-medium text-brand hover:underline shrink-0"
            >
              {savingCheckIn ? 'Saving...' : 'Save'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-100 dark:border-stone-800">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-stone-500 mr-1">Mood:</span>
              {QUICK_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const next = checkInMood === m ? '' : m;
                    setCheckInMood(next);
                    saveDailyCheckIn({ mood: next });
                  }}
                  className={`rounded-md px-2 py-0.5 text-[11px] border transition-colors ${
                    checkInMood === m
                      ? 'bg-brand/15 border-brand text-brand font-medium'
                      : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-stone-500 mr-0.5">Energy:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    const next = checkInEnergy === n ? null : n;
                    setCheckInEnergy(next);
                    saveDailyCheckIn({ energyLevel: next });
                  }}
                  className={`h-5 w-5 rounded text-[11px] font-mono-num border ${
                    checkInEnergy === n
                      ? 'bg-brand text-white border-brand'
                      : 'border-stone-200 dark:border-stone-700 text-stone-500'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleQuickAdd} className="lg:col-span-5 flex items-center gap-2 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3">
          <input
            type="text"
            value={quickTask}
            onChange={(e) => setQuickTask(e.target.value)}
            placeholder="Quick capture a task..."
            className="flex-1 bg-transparent text-xs sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
      </div>

      {/* Widget customizer panel */}
      {customizing && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Customize dashboard</h2>
              <p className="text-[11px] text-stone-500">Hiding a widget never deletes your saved data. Changes persist to your account.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 p-0.5 text-[11px]">
                {(['compact', 'expanded'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updatePreferences({ dashboardLayoutMode: mode })}
                    className={`rounded px-2.5 py-1 capitalize font-medium ${
                      layoutMode === mode ? 'bg-brand text-white' : 'text-stone-500'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={hideSensitiveHealth}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <Shield className="h-3 w-3" /> Hide health widgets
              </button>
              <button
                type="button"
                onClick={() => saveWidgets(DEFAULT_WIDGETS)}
                className="inline-flex items-center gap-1 text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 px-2 py-1"
              >
                <RotateCcw className="h-3 w-3" /> Reset default
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {widgets.map((w, i) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs"
              >
                <span className="font-medium text-stone-800 dark:text-stone-200 truncate">
                  {w.label} <span className="text-[10px] text-stone-400 uppercase ml-1">{w.size}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => moveWidget(w.id, -1)} disabled={i === 0} className="p-1 disabled:opacity-30" aria-label={`Move ${w.label} up`}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => moveWidget(w.id, 1)} disabled={i === widgets.length - 1} className="p-1 disabled:opacity-30" aria-label={`Move ${w.label} down`}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => cycleSize(w.id)} className="p-1" title="Cycle size (sm/md/lg/full)" aria-label={`Resize ${w.label}`}>
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => toggleWidget(w.id)} className="p-1" aria-label={`Toggle ${w.label} visibility`}>
                    {w.visible ? <Eye className="h-3.5 w-3.5 text-brand" /> : <EyeOff className="h-3.5 w-3.5 text-stone-400" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Configurable Widget Grid */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 ${compact ? 'gap-3' : 'gap-4'} items-stretch`}>
        {widgets
          .filter((w) => w.visible && !(w.id === 'cycle' && cycle?.showDashboardWidget === false))
          .map((w) => {
            if (w.id === 'overview') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad}`}
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: 'Active tasks', value: String(remainingTasks.length), sub: overdueCount ? `${overdueCount} overdue` : `${completedTasks.length} done` },
                      { label: 'Planned focus', value: `${plannedFocusHours}h`, sub: `Cap ${preferences?.productiveHoursPerDay || 5.5}h` },
                      { label: 'Actual focus', value: `${actualFocusHours}h`, sub: 'Logged today' },
                      { label: 'Habits today', value: `${todayHabitsDone.size}/${habits.length}`, sub: 'Full or min' },
                      { label: 'Assignments due', value: String(summary?.academics.pendingAssignmentsCount ?? 0), sub: 'Academics' },
                      { label: 'Daily score', value: `${dailyScore}%`, sub: 'Rest respected' },
                    ].map((kpi) => (
                      <div key={kpi.label} className="min-w-0">
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">{kpi.label}</p>
                        <p className={`mt-0.5 font-mono-num ${compact ? 'text-xl' : 'text-2xl'} font-semibold text-stone-900 dark:text-stone-50`}>
                          {kpi.value}
                        </p>
                        <p className="text-[10px] text-stone-400 dark:text-stone-500 truncate">{kpi.sub}</p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }

            if (w.id === 'cycle') {
              if (sensitiveLocked) {
                return (
                  <section
                    key={w.id}
                    className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} flex flex-col justify-center`}
                  >
                    <PrivacyLockCard title="Personal check-in" compact />
                  </section>
                );
              }
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} flex flex-col justify-between gap-3`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Droplets className="h-4 w-4 text-rose-400 shrink-0" />
                      <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Cycle overview</h2>
                    </div>
                    <Lock className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                        {cycle?.currentCycleDay ? `Day ${cycle.currentCycleDay}` : 'Not set'}
                      </p>
                      <span className="text-[11px] text-stone-500 capitalize">
                        {cycle?.periodStatus === 'period_logged'
                          ? 'Period logged'
                          : cycle?.periodStatus === 'predicted_period'
                            ? 'Est. period'
                            : cycle?.predictedNextPeriodStart
                              ? `Next est. ${formatDate(cycle.predictedNextPeriodStart)}`
                              : 'No prediction'}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-400/80 transition-all"
                        style={{ width: `${cycleProgressPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-stone-500 line-clamp-1">
                      {cycle?.todayLogged
                        ? `Logged today${cycle.todayFlow && cycle.todayFlow !== 'none' ? ` · ${cycle.todayFlow}` : ''}`
                        : cycle?.daysUntilNextPeriod !== null && cycle?.daysUntilNextPeriod !== undefined
                          ? cycle.daysUntilNextPeriod > 0
                            ? `Estimated in ~${cycle.daysUntilNextPeriod} day(s)`
                            : 'Estimated window active'
                          : 'Private tracking · no detailed symptoms shown here'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                    <button
                      type="button"
                      onClick={() => setQuickCycleOpen(true)}
                      className="flex-1 rounded-lg bg-brand/10 border border-brand/30 py-1.5 text-[11px] font-medium text-brand hover:bg-brand/15"
                    >
                      Quick log
                    </button>
                    <button
                      type="button"
                      onClick={() => openHealthTab('cycle')}
                      className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 py-1.5 text-[11px] font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      Open tracker
                    </button>
                  </div>
                </section>
              );
            }

            if (w.id === 'today_routine') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900`}
                >
                  <TodayRoutineWidget compact={compact} cardPad={cardPad} />
                </section>
              );
            }

            if (w.id === 'priorities') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} flex flex-col`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Daily priorities</h2>
                    <button type="button" onClick={() => setActiveNav('tasks')} className="text-xs text-brand hover:underline">
                      View all ({remainingTasks.length})
                    </button>
                  </div>
                  {topPriorities.length === 0 ? (
                    <p className="text-xs text-stone-500 py-4">All clear for now. Use quick capture above to add a priority.</p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                      {topPriorities.map((t, i) => (
                        <li key={t.id} className="py-2 flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => updateTask(t.id, { status: 'completed' })}
                              aria-label={`Complete ${t.title}`}
                              className="mt-0.5 h-4 w-4 rounded-full border border-stone-300 dark:border-stone-600 flex items-center justify-center text-stone-400 hover:border-brand hover:text-brand shrink-0"
                            >
                              <Check className="h-2.5 w-2.5" />
                            </button>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                                {i + 1}. {t.title}
                              </p>
                              <p className="text-[11px] text-stone-500">
                                {t.priority}
                                {t.deadline ? ` · Due ${formatDate(t.deadline)}` : ''}
                                {t.estimatedMinutes ? ` · ~${t.estimatedMinutes}m` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openFocusTimer(t.id)}
                            className="p-1 text-stone-400 hover:text-brand shrink-0"
                            aria-label={`Focus on ${t.title}`}
                          >
                            <Timer className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            }

            if (w.id === 'schedule') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} flex flex-col`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Today&apos;s schedule</h2>
                    <button
                      type="button"
                      onClick={() => setActiveNav('calendar')}
                      className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" /> Calendar
                    </button>
                  </div>
                  {todayEvents.length === 0 ? (
                    <p className="text-xs text-stone-500 py-4">No events scheduled today. Add blocks in Calendar or ask AI Planner.</p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 max-h-56 overflow-y-auto">
                      {todayEvents.map((ev) => (
                        <li key={ev.id} className="py-2 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono-num text-[11px] text-stone-500 w-20 shrink-0">
                              {ev.startTime}–{ev.endTime}
                            </span>
                            <div className="min-w-0">
                              <p className={`text-xs sm:text-sm font-medium truncate ${ev.completed ? 'line-through text-stone-400' : 'text-stone-900 dark:text-stone-100'}`}>
                                {ev.title}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">{ev.category}{ev.location ? ` · ${ev.location}` : ''}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateEvent(ev.id, { completed: !ev.completed })}
                            className={`text-[11px] font-medium px-2 py-1 rounded-md shrink-0 ${
                              ev.completed
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {ev.completed ? 'Done' : 'Check'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            }

            if (w.id === 'health') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} space-y-3`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Health & wellness</h2>
                    <button type="button" onClick={() => openHealthTab('overview')} className="text-xs text-brand hover:underline">
                      Open Health
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5">
                      <p className="text-[10px] text-stone-500">Calories</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{summary?.nutrition.consumedCalories ?? 0}</p>
                      <p className="text-[10px] text-stone-400">{summary?.nutrition.waterMl ?? 0} ml water</p>
                    </div>
                    <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5">
                      <p className="text-[10px] text-stone-500">Sleep (7d)</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{avgSleep ? `${avgSleep}h` : '—'}</p>
                      <p className="text-[10px] text-stone-400">Target {preferences?.bedTime || '23:00'}</p>
                    </div>
                    <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5">
                      <p className="text-[10px] text-stone-500">Weight</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{latestWeight ? `${latestWeight.weightKg} kg` : '—'}</p>
                      <p className="text-[10px] text-stone-400">Private</p>
                    </div>
                    <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5">
                      <p className="text-[10px] text-stone-500">Last activity</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{latestWorkout ? `${latestWorkout.durationMinutes}m` : '—'}</p>
                      <p className="text-[10px] text-stone-400 truncate">{latestWorkout?.exerciseType || 'None logged'}</p>
                    </div>
                  </div>
                </section>
              );
            }

            if (w.id === 'habits') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad}`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Daily anchors & care</h2>
                    <button type="button" onClick={() => setActiveNav('habits')} className="text-xs text-brand hover:underline">
                      Routines
                    </button>
                  </div>
                  <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                    {habits.slice(0, compact ? 4 : 6).map((h) => {
                      const mode = habitCompletionMode.get(h.id);
                      return (
                        <li key={h.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-stone-900 dark:text-stone-100 truncate">{h.title}</p>
                            <p className="text-[10px] text-stone-500 truncate">
                              {mode ? (mode === 'minimum' ? 'Done (minimum)' : mode === 'full' ? 'Done' : 'Rested / skipped') : `Min: ${h.minimumVersion}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => logHabit(h.id, 'skipped')}
                              className={`px-1.5 py-1 rounded text-[11px] ${
                                mode === 'skipped' ? 'bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-stone-100 font-medium' : 'text-stone-400 hover:text-stone-600'
                              }`}
                              title="Rest is never penalized"
                            >
                              Rest
                            </button>
                            <button
                              type="button"
                              onClick={() => logHabit(h.id, 'minimum')}
                              className={`px-2 py-1 rounded text-[11px] font-medium ${
                                mode === 'minimum'
                                  ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                              }`}
                            >
                              Min
                            </button>
                            <button
                              type="button"
                              onClick={() => logHabit(h.id, 'full')}
                              className={`px-2 py-1 rounded text-[11px] font-medium ${
                                mode === 'full'
                                  ? 'bg-brand text-white'
                                  : 'border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                              }`}
                            >
                              Full
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            }

            if (w.id === 'progress') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} space-y-3`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Career & academic progress</h2>
                    <button type="button" onClick={() => setActiveNav('career')} className="text-xs text-brand hover:underline">
                      Explore
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <button type="button" onClick={() => setActiveNav('academics')} className="text-left rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5 hover:border-brand/40">
                      <p className="text-[10px] text-stone-500">Assignments</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{summary?.academics.pendingAssignmentsCount ?? 0} open</p>
                      <p className="text-[10px] text-stone-400">{summary?.academics.upcomingExams.length ?? 0} upcoming exams</p>
                    </button>
                    <button type="button" onClick={() => setActiveNav('career')} className="text-left rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5 hover:border-brand/40">
                      <p className="text-[10px] text-stone-500">DSA & practice</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{summary?.career.dsaSolved ?? 0}/{summary?.career.dsaTotal ?? 0}</p>
                      <p className="text-[10px] text-stone-400">{summary?.career.weeklyPracticeMinutes ?? 0}m this wk</p>
                    </button>
                    <button type="button" onClick={() => setActiveNav('projects')} className="text-left rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5 hover:border-brand/40">
                      <p className="text-[10px] text-stone-500">GitHub repos</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">{summary?.github.trackedReposCount ?? 0}</p>
                      <p className="text-[10px] text-stone-400">{summary?.github.openIssuesCount ?? 0} issues · {summary?.github.openPrsCount ?? 0} PRs</p>
                    </button>
                    <button type="button" onClick={() => setActiveNav('languages')} className="text-left rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800 p-2.5 hover:border-brand/40">
                      <p className="text-[10px] text-stone-500">Languages</p>
                      <p className="font-mono-num font-semibold text-sm mt-0.5">
                        {summary?.languages.reduce((a, l) => a + l.weeklyMinutes, 0) ?? 0}m
                      </p>
                      <p className="text-[10px] text-stone-400 truncate">
                        {summary?.languages.map((l) => l.language).join(', ') || 'Tamil & French'}
                      </p>
                    </button>
                  </div>
                </section>
              );
            }

            if (w.id === 'goals') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad}`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Goals & milestones</h2>
                    <button type="button" onClick={() => setActiveNav('analytics')} className="text-xs text-brand hover:underline">
                      All metrics
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {goals.length === 0 ? (
                      <p className="text-xs text-stone-500 py-3">No active goals yet.</p>
                    ) : (
                      goals.slice(0, compact ? 3 : 5).map((g) => (
                        <div key={g.id}>
                          <div className="flex items-center justify-between text-xs mb-1 gap-2">
                            <span className="font-medium text-stone-800 dark:text-stone-200 truncate">{g.title}</span>
                            <span className="font-mono-num text-stone-500 shrink-0">{g.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                            <div className="h-full bg-brand rounded-full" style={{ width: `${g.progressPercent}%` }} />
                          </div>
                        </div>
                      ))
                    )}
                    {summary?.milestones.total ? (
                      <p className="text-[11px] text-stone-500 pt-1">
                        Milestones completed: <span className="font-mono-num">{summary.milestones.completed}/{summary.milestones.total}</span>
                      </p>
                    ) : null}
                  </div>
                </section>
              );
            }

            if (w.id === 'journal') {
              if (sensitiveLocked) {
                return (
                  <section
                    key={w.id}
                    className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} flex flex-col justify-center`}
                  >
                    <PrivacyLockCard title="Private reflection" compact />
                  </section>
                );
              }
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad} flex flex-col justify-between gap-3`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4 text-brand" /> Daily reflection
                    </h2>
                    <button type="button" onClick={() => setActiveNav('journal')} className="text-xs text-brand hover:underline">
                      Write
                    </button>
                  </div>
                  {latestJournal ? (
                    <div className="space-y-1">
                      <p className="text-xs text-stone-500 font-mono-num">{formatDate(latestJournal.date)} · {latestJournal.mood || 'Reflection'}</p>
                      <p className="text-xs text-stone-700 dark:text-stone-300 line-clamp-2">
                        {latestJournal.highlights || latestJournal.content || 'Recent reflection saved privately.'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500">Take two quiet minutes to note what went well and what can wait.</p>
                  )}
                </section>
              );
            }

            // focus chart widget
            return (
              <section
                key={w.id}
                className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 ${cardPad}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Weekly focus</h2>
                  <span className="font-mono-num text-[11px] text-stone-500">
                    Lv {profile?.level || 1} · {profile?.xp || 0} XP
                  </span>
                </div>
                <div className={compact ? 'h-36' : 'h-48'}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyFocusData}>
                      <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#78716c' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: '#78716c' }} axisLine={false} tickLine={false} width={28} />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="minutes" fill={preferences?.primaryColor || '#7e22ce'} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            );
          })}
      </div>

      {/* Inline Compact Cycle Quick Log Modal */}
      {quickCycleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Quick cycle check-in</h3>
                <p className="text-[11px] text-stone-500 font-mono-num">{formatDate(today)}</p>
              </div>
              <button type="button" onClick={() => setQuickCycleOpen(false)} className="text-stone-400 hover:text-stone-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-stone-600 dark:text-stone-400">Bleeding flow</p>
              <div className="flex flex-wrap gap-1.5">
                {(['none', 'spotting', 'light', 'medium', 'heavy'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setQcFlow(f)}
                    className={`rounded-lg px-2.5 py-1 text-xs capitalize border ${
                      qcFlow === f ? 'bg-rose-500/15 border-rose-500/50 text-rose-600 dark:text-rose-300 font-medium' : 'border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-stone-600 dark:text-stone-400">Mood</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQcMood(qcMood === m ? '' : m)}
                    className={`rounded-lg px-2.5 py-1 text-xs border ${
                      qcMood === m ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-stone-600 dark:text-stone-400">Energy (1–5)</p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQcEnergy(qcEnergy === n ? null : n)}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-mono-num border ${
                      qcEnergy === n ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setQuickCycleOpen(false);
                  openHealthTab('cycle');
                }}
                className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 py-2 text-xs font-medium"
              >
                Full tracker
              </button>
              <button
                type="button"
                disabled={savingQc}
                onClick={saveQuickCycleLog}
                className="flex-1 rounded-lg bg-brand py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {savingQc ? 'Saving...' : 'Save log'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
