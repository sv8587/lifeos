import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Maximize2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import type { DashboardWidgetConfig } from '../types';

function getGreeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'overview', label: 'Daily Overview', visible: true, size: 'full', order: 0 },
  { id: 'priorities', label: 'Top Three Priorities', visible: true, size: 'md', order: 1 },
  { id: 'schedule', label: 'Daily Schedule', visible: true, size: 'lg', order: 2 },
  { id: 'habits', label: 'Daily Anchors & Habits', visible: true, size: 'md', order: 3 },
  { id: 'progress', label: 'Weekly Progress & Focus', visible: true, size: 'md', order: 4 },
  { id: 'goals', label: 'Active Goals', visible: true, size: 'md', order: 5 },
  { id: 'health', label: 'Sleep & Fitness Trend', visible: true, size: 'md', order: 6 },
];

export const DashboardView: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const tasks = useAppStore((s) => s.tasks);
  const calendarEvents = useAppStore((s) => s.calendarEvents);
  const habits = useAppStore((s) => s.habits);
  const habitCompletions = useAppStore((s) => s.habitCompletions);
  const goals = useAppStore((s) => s.goals);
  const focusSessions = useAppStore((s) => s.focusSessions);
  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const weightLogs = useAppStore((s) => s.weightLogs);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openFocusTimer = useAppStore((s) => s.openFocusTimer);
  const createTask = useAppStore((s) => s.createTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const updateEvent = useAppStore((s) => s.updateEvent);
  const logHabit = useAppStore((s) => s.logHabit);
  const updatePreferences = useAppStore((s) => s.updatePreferences);
  const pushToast = useAppStore((s) => s.pushToast);

  const [quickTask, setQuickTask] = useState('');
  const [intention, setIntention] = useState(() => localStorage.getItem('lifeos_daily_intention') || '');
  const [aiNote, setAiNote] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [customizing, setCustomizing] = useState(false);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const greeting = getGreeting(now.getHours());
  const dateLabel = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const todayEvents = useMemo(
    () => calendarEvents.filter((e) => e.date === today && !e.isCancelled).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [calendarEvents, today],
  );
  const activeTasks = tasks.filter((t) => t.status !== 'cancelled');
  const completedTasks = activeTasks.filter((t) => t.status === 'completed');
  const remainingTasks = activeTasks.filter((t) => ['inbox', 'not_started', 'in_progress', 'deferred'].includes(t.status));
  const topPriorities = useMemo(() => {
    const flagged = remainingTasks.filter((t) => t.isTopPriority);
    if (flagged.length >= 3) return flagged.slice(0, 3);
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    const rest = remainingTasks
      .filter((t) => !t.isTopPriority)
      .sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
    return [...flagged, ...rest].slice(0, 3);
  }, [remainingTasks]);

  const todayHabitsDone = useMemo(() => {
    const set = new Set(habitCompletions.filter((c) => c.date === today && c.mode !== 'skipped').map((c) => c.habitId));
    return set;
  }, [habitCompletions, today]);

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

  // Transparent consistency-based score (never punishes planned rest)
  const taskRatio = activeTasks.length ? completedTasks.length / activeTasks.length : 0;
  const habitRatio = habits.length ? todayHabitsDone.size / habits.length : 0;
  const dailyScore = Math.round((taskRatio * 0.45 + habitRatio * 0.55) * 100);

  const weeklyFocusData = useMemo(() => {
    const days: Array<{ day: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const mins = focusSessions.filter((s) => s.date === iso).reduce((sum, s) => sum + s.durationMinutes, 0);
      days.push({ day: d.toLocaleDateString('en-IN', { weekday: 'short' }), minutes: mins });
    }
    return days;
  }, [focusSessions]);

  const widgets = useMemo(() => {
    const list = preferences?.dashboardWidgets?.length ? preferences.dashboardWidgets : DEFAULT_WIDGETS;
    return [...list].sort((a, b) => a.order - b.order);
  }, [preferences]);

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
    const order: DashboardWidgetConfig['size'][] = ['md', 'lg', 'full'];
    saveWidgets(
      widgets.map((w) => {
        if (w.id !== id) return w;
        const nextSize = order[(order.indexOf(w.size) + 1) % order.length];
        return { ...w, size: nextSize };
      }),
    );
  };

  const colSpanClass = (size: DashboardWidgetConfig['size']) => {
    if (size === 'full') return 'lg:col-span-12';
    if (size === 'lg') return 'lg:col-span-8';
    return 'lg:col-span-6';
  };

  const latestWeight = weightLogs[weightLogs.length - 1];
  const avgSleep = sleepLogs.length
    ? (sleepLogs.slice(-7).reduce((s, r) => s + Number(r.durationHours), 0) / Math.min(7, sleepLogs.length)).toFixed(1)
    : null;

  return (
    <div className="space-y-6">
      {/* Welcome header & quick capture */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {dateLabel}
            <span className="mx-1.5" aria-hidden="true">·</span>
            Semester 4 starts {preferences?.collegeStartDate || '2027-01-07'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
            {greeting}, {profile?.displayName || 'Student'}
          </h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            {aiNote || 'Consistency over perfection. Focus on what genuinely moves today forward while protecting your rest.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleGenerateGreeting}
            disabled={loadingAi}
            className="px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            {loadingAi ? 'Checking in...' : 'Daily AI check-in'}
          </button>
          <button
            type="button"
            onClick={() => setCustomizing((c) => !c)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize widgets
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('planner')}
            className="px-4 py-2 rounded-lg bg-brand text-xs font-medium text-white whitespace-nowrap"
          >
            Plan day with AI
          </button>
        </div>
      </div>

      {/* Daily Intention + Quick Task Capture */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <input
          type="text"
          value={intention}
          onChange={(e) => {
            setIntention(e.target.value);
            localStorage.setItem('lifeos_daily_intention', e.target.value);
          }}
          placeholder="Today's intention (e.g. Finish API routes gently, sleep by 11 PM)"
          className="w-full rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
        />
        <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={quickTask}
            onChange={(e) => setQuickTask(e.target.value)}
            placeholder="Quick capture a task and press Enter..."
            className="flex-1 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>
      </div>

      {/* Quick Actions row */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { label: 'Add task', onClick: () => setActiveNav('tasks') },
          { label: 'Start focus session', onClick: () => openFocusTimer(null) },
          { label: 'Log habit', onClick: () => setActiveNav('habits') },
          { label: 'Write journal', onClick: () => setActiveNav('journal') },
          { label: 'Record weight', onClick: () => setActiveNav('health') },
          { label: 'Add event', onClick: () => setActiveNav('calendar') },
        ].map((act) => (
          <button
            key={act.label}
            type="button"
            onClick={act.onClick}
            className="px-3.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-600 transition-colors whitespace-nowrap shrink-0"
          >
            {act.label}
          </button>
        ))}
      </div>

      {/* Widget customizer panel */}
      {customizing && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Arrange dashboard widgets</h2>
            <button
              type="button"
              onClick={() => saveWidgets(DEFAULT_WIDGETS)}
              className="inline-flex items-center gap-1 text-xs text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore defaults
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {widgets.map((w, i) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs"
              >
                <span className="font-medium text-stone-800 dark:text-stone-200 truncate">{w.label}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => moveWidget(w.id, -1)} disabled={i === 0} className="p-1 disabled:opacity-30" aria-label={`Move ${w.label} up`}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => moveWidget(w.id, 1)} disabled={i === widgets.length - 1} className="p-1 disabled:opacity-30" aria-label={`Move ${w.label} down`}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => cycleSize(w.id)} className="p-1" aria-label={`Resize ${w.label}`}>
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {widgets
          .filter((w) => w.visible)
          .map((w) => {
            if (w.id === 'overview') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5`}
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                    {[
                      { label: 'Total tasks', value: String(activeTasks.length), sub: `${remainingTasks.length} remaining` },
                      { label: 'Completed', value: String(completedTasks.length), sub: 'All time saved' },
                      { label: 'Planned focus', value: `${plannedFocusHours}h`, sub: `Cap ${preferences?.productiveHoursPerDay || 5.5}h` },
                      { label: 'Actual focus', value: `${actualFocusHours}h`, sub: 'Logged today' },
                      { label: 'Habits today', value: `${todayHabitsDone.size}/${habits.length}`, sub: 'Full or minimum' },
                      { label: 'Daily score', value: `${dailyScore}%`, sub: 'Rest never penalized' },
                    ].map((kpi) => (
                      <div key={kpi.label} className="min-w-0">
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate">{kpi.label}</p>
                        <p className="mt-1 font-mono-num text-2xl font-semibold text-stone-900 dark:text-stone-50">
                          {kpi.value}
                        </p>
                        <p className="mt-0.5 text-xs text-stone-400 dark:text-stone-500 truncate">{kpi.sub}</p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }

            if (w.id === 'priorities') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-col`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Top three priorities</h2>
                    <button type="button" onClick={() => setActiveNav('tasks')} className="text-xs text-brand hover:underline whitespace-nowrap">
                      View all
                    </button>
                  </div>
                  {topPriorities.length === 0 ? (
                    <div className="flex-1 flex flex-col items-start justify-center py-6 text-sm text-stone-500 dark:text-stone-400">
                      <p>No active priorities yet.</p>
                      <button type="button" onClick={() => setActiveNav('tasks')} className="mt-2 text-xs font-medium text-brand hover:underline">
                        Add your first task
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                      {topPriorities.map((t, i) => (
                        <li key={t.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() => updateTask(t.id, { status: 'completed' })}
                              aria-label={`Complete ${t.title}`}
                              className="mt-0.5 h-5 w-5 rounded-full border border-stone-300 dark:border-stone-600 flex items-center justify-center text-stone-400 hover:border-brand hover:text-brand shrink-0"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                                {i + 1}. {t.title}
                              </p>
                              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                                {t.category} · {t.priority}
                                {t.estimatedMinutes ? ` · ${t.isEstimate ? '~' : ''}${t.estimatedMinutes}m` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openFocusTimer(t.id)}
                            className="p-1.5 text-stone-400 hover:text-brand shrink-0"
                            aria-label={`Focus on ${t.title}`}
                          >
                            <Timer className="h-4 w-4" />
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
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-col`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Today&apos;s schedule</h2>
                    <button
                      type="button"
                      onClick={() => setActiveNav('calendar')}
                      className="inline-flex items-center gap-1 text-xs text-brand hover:underline whitespace-nowrap"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Open calendar
                    </button>
                  </div>
                  {todayEvents.length === 0 ? (
                    <div className="flex-1 flex flex-col items-start justify-center py-6 text-sm text-stone-500 dark:text-stone-400">
                      <p>No time blocks scheduled for today yet.</p>
                      <p className="text-xs mt-1">Ask the AI Planner to draft a realistic schedule or add blocks manually in Calendar.</p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                      {todayEvents.map((ev) => (
                        <li key={ev.id} className="py-2.5 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-4 min-w-0">
                            <span className="font-mono-num text-xs text-stone-500 dark:text-stone-400 w-24 shrink-0">
                              {ev.startTime}–{ev.endTime}
                            </span>
                            <div className="min-w-0">
                              <p className={`text-sm font-medium truncate ${ev.completed ? 'line-through text-stone-400' : 'text-stone-900 dark:text-stone-100'}`}>
                                {ev.title}
                              </p>
                              <p className="text-xs text-stone-500 dark:text-stone-400">
                                {ev.category} · {ev.eventType}{ev.location ? ` · ${ev.location}` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateEvent(ev.id, { completed: !ev.completed })}
                            className={`text-xs font-medium px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 ${
                              ev.completed
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            {ev.completed ? 'Done' : 'Complete'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            }

            if (w.id === 'habits') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Daily anchors</h2>
                    <button type="button" onClick={() => setActiveNav('habits')} className="text-xs text-brand hover:underline whitespace-nowrap">
                      Routines
                    </button>
                  </div>
                  <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                    {habits.slice(0, 6).map((h) => {
                      const mode = habitCompletionMode.get(h.id);
                      return (
                        <li key={h.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">{h.title}</p>
                            <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                              {mode ? (mode === 'minimum' ? 'Completed (minimum)' : mode === 'full' ? 'Completed' : 'Skipped') : `Min: ${h.minimumVersion}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => logHabit(h.id, 'minimum')}
                              className={`px-2 py-1 rounded text-xs font-medium ${
                                mode === 'minimum'
                                  ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                              }`}
                            >
                              Min
                            </button>
                            <button
                              type="button"
                              onClick={() => logHabit(h.id, 'full')}
                              className={`px-2.5 py-1 rounded text-xs font-medium ${
                                mode === 'full'
                                  ? 'bg-brand text-white'
                                  : 'border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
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
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Weekly focus minutes</h2>
                    <span className="font-mono-num text-xs text-stone-500 dark:text-stone-400">
                      Level {profile?.level || 1} · {profile?.xp || 0} XP
                    </span>
                  </div>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weeklyFocusData}>
                        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#78716c' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#78716c' }} axisLine={false} tickLine={false} width={32} />
                        <Tooltip
                          cursor={{ fill: 'rgba(15,118,110,0.08)' }}
                          contentStyle={{ borderRadius: 8, border: '1px solid #e7e5e4', fontSize: 12 }}
                        />
                        <Bar dataKey="minutes" fill={preferences?.primaryColor || '#0f766e'} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              );
            }

            if (w.id === 'goals') {
              return (
                <section
                  key={w.id}
                  className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Active goals</h2>
                    <button type="button" onClick={() => setActiveNav('analytics')} className="text-xs text-brand hover:underline whitespace-nowrap">
                      All metrics
                    </button>
                  </div>
                  <div className="space-y-3">
                    {goals.slice(0, 5).map((g) => (
                      <div key={g.id}>
                        <div className="flex items-center justify-between text-xs mb-1 gap-2">
                          <span className="font-medium text-stone-800 dark:text-stone-200 truncate">{g.title}</span>
                          <span className="font-mono-num text-stone-500 shrink-0">{g.progressPercent}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                          <div className="h-full bg-brand rounded-full" style={{ width: `${g.progressPercent}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            }

            // health widget
            return (
              <section
                key={w.id}
                className={`${colSpanClass(w.size)} surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Sleep & fitness trend</h2>
                  <button type="button" onClick={() => setActiveNav('health')} className="text-xs text-brand hover:underline whitespace-nowrap">
                    Open tracker
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-stone-500 dark:text-stone-400">7-day avg sleep</p>
                    <p className="mt-1 font-mono-num text-xl font-semibold text-stone-900 dark:text-stone-50">
                      {avgSleep ? `${avgSleep}h` : '—'}
                    </p>
                    <p className="text-xs text-stone-400 mt-0.5">Target {preferences?.bedTime || '23:00'}–{preferences?.wakeUpTime || '06:00'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500 dark:text-stone-400">Latest weight</p>
                    <p className="mt-1 font-mono-num text-xl font-semibold text-stone-900 dark:text-stone-50">
                      {latestWeight ? `${latestWeight.weightKg} kg` : '—'}
                    </p>
                    <p className="text-xs text-stone-400 mt-0.5">10 kg sustainable goal</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-stone-100 dark:border-stone-800 flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                  <CheckCircle2 className="h-3.5 w-3.5 text-brand shrink-0" />
                  <span>Bedtime target {preferences?.bedTime || '23:00'} protected in AI schedule plans.</span>
                </div>
              </section>
            );
          })}
      </div>
    </div>
  );
};
