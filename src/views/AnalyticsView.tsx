import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Download,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

export const AnalyticsView: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const tasks = useAppStore((s) => s.tasks);
  const focusSessions = useAppStore((s) => s.focusSessions);
  const habits = useAppStore((s) => s.habits);
  const habitCompletions = useAppStore((s) => s.habitCompletions);
  const skillTracks = useAppStore((s) => s.skillTracks);
  const weightLogs = useAppStore((s) => s.weightLogs);
  const sleepLogs = useAppStore((s) => s.sleepLogs);
  const goals = useAppStore((s) => s.goals);
  const achievements = useAppStore((s) => s.achievements);
  const saveGoal = useAppStore((s) => s.saveGoal);
  const updateGoal = useAppStore((s) => s.updateGoal);
  const deleteGoal = useAppStore((s) => s.deleteGoal);
  const pushToast = useAppStore((s) => s.pushToast);

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalCategory, setNewGoalCategory] = useState('Personal Projects');
  const [newGoalDate, setNewGoalDate] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);
  const [nutDays, setNutDays] = useState<7 | 14 | 30>(14);
  const rootRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<'7d' | '30d' | '3m' | '12m'>('30d');
  useSectionMotion(rootRef, [range]);
  const [overview, setOverview] = useState<{
    tasks: { total: number; completedTotal: number; completedInRange: number; pending: number };
    focus: { totalMinutes: number; sessionsCount: number; series: Array<{ date: string; label: string; minutes: number }> };
    habits: { activeCount: number; completionsInRange: number; consistencyPct: number };
    academics: { assignmentsTotal: number; assignmentsCompleted: number };
    career: { practiceMinutesInRange: number; practiceSessionsInRange: number; dsaTotal: number; dsaSolved: number };
    projects: { total: number; completed: number; active: number; avgProgress: number };
    moodAndEnergy: { moodFrequency: Array<{ mood: string; count: number }>; energySeries: Array<{ date: string; label: string; energy: number }> };
    note: string;
  } | null>(null);
  const [cycleAnalytics, setCycleAnalytics] = useState<{
    insights: {
      averageCycleLengthDays: number | null;
      averagePeriodDurationDays: number | null;
      cycleLengthVariationDays: number | null;
      recordedCyclesCount: number;
      predictionConfidence: string;
      predictionNote: string;
    };
    symptomFrequency: Array<{ symptom: string; count: number }>;
    moodFrequency: Array<{ mood: string; count: number }>;
    hasSufficientCrossData: boolean;
    correlationNote: string;
    disclaimer: string;
  } | null>(null);
  const [nutAnalytics, setNutAnalytics] = useState<{
    daily: Array<{
      date: string;
      label: string;
      calories: number;
      protein: number;
      fibre: number;
      waterMl: number;
      mealsLogged: number;
      outsideCount: number;
      skippedCount: number;
      weightKg: number | null;
    }>;
    summary: {
      loggedDaysCount: number;
      avgCalories: number;
      avgProtein: number;
      avgFibre: number;
      avgWaterMl: number;
      totalMealsLogged: number;
      outsideMealsCount: number;
      skippedMealsCount: number;
      mealConsistencyPct: number;
    };
  } | null>(null);
  const [extSnap, setExtSnap] = useState<{
    finance?: { currency: string; income: number; expenses: number; savingsRate: number | null; budgetRemaining: number | null };
    reading?: { completedYear: number; annualTarget: number; pages: number; hours: number; streak: number };
    growth?: { totalHours: number; activeTracks: number; completedTracks: number; milestonesDone: number; streak: number };
  }>({});

  useEffect(() => {
    let active = true;
    const today = getTodayIsoIst();
    Promise.allSettled([
      authFetch(`/api/finance/overview?month=${today.slice(0, 7)}`).then((r) => (r.ok ? r.json() : null)),
      authFetch(`/api/reading/overview?year=${today.slice(0, 4)}`).then((r) => (r.ok ? r.json() : null)),
      authFetch(`/api/growth/overview?year=2027&month=${Number(today.slice(5, 7)) || 1}`).then((r) => (r.ok ? r.json() : null)),
    ]).then(([f, r, g]) => {
      if (!active) return;
      const fin = f.status === 'fulfilled' ? f.value : null;
      const rd = r.status === 'fulfilled' ? r.value : null;
      const gr = g.status === 'fulfilled' ? g.value : null;
      setExtSnap({
        finance: fin
          ? {
              currency: fin.preferences?.defaultCurrency || 'INR',
              income: fin.summary?.income ?? 0,
              expenses: fin.summary?.expense ?? 0,
              savingsRate: fin.summary?.savingsRatePct ?? null,
              budgetRemaining: fin.budgetUtilization?.overall?.remaining ?? null,
            }
          : undefined,
        reading: rd
          ? {
              completedYear: rd.insights?.completedThisYearCount ?? 0,
              annualTarget: rd.goals?.annualBookTarget ?? 12,
              pages: rd.insights?.totalPagesRead ?? 0,
              hours: rd.insights?.totalHours ?? 0,
              streak: rd.insights?.streakDays ?? 0,
            }
          : undefined,
        growth: gr
          ? {
              totalHours: gr.kpis?.totalLearningHours ?? 0,
              activeTracks: gr.kpis?.activeTracksCount ?? 0,
              completedTracks: gr.kpis?.monthlyTracksCompleted ?? 0,
              milestonesDone: gr.kpis?.totalMilestonesCompleted ?? 0,
              streak: gr.kpis?.streakDays ?? 0,
            }
          : undefined,
      });
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    authFetch(`/api/nutrition/analytics?days=${nutDays}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setNutAnalytics(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [nutDays]);

  useEffect(() => {
    let active = true;
    const today = getTodayIsoIst();
    Promise.all([
      authFetch(`/api/analytics/overview?range=${range}&date=${today}`).then((r) => (r.ok ? r.json() : null)),
      authFetch(`/api/cycle/analytics?range=${range}&date=${today}`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([ov, cy]) => {
        if (!active) return;
        if (ov) setOverview(ov);
        if (cy) setCycleAnalytics(cy);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [range]);

  const isDark = preferences?.themeMode !== 'light';
  const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(20,20,28,0.08)';
  const tickColor = isDark ? '#9897a6' : '#5e5d6b';
  const brandColor =
    preferences?.primaryColor && preferences.primaryColor.toLowerCase() !== '#0f766e'
      ? preferences.primaryColor
      : isDark
        ? '#a78bfa'
        : '#6d52c7';
  const accentColor = preferences?.accentColor || (isDark ? '#d4a359' : '#b37d35');

  const last7Days = useMemo(() => {
    const today = getTodayIsoIst();
    const [y, m, d] = today.split('-').map(Number);
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(Date.UTC(y, m - 1, d - i));
      days.push(dt.toISOString().slice(0, 10));
    }
    return days;
  }, []);

  const taskCompletionData = useMemo(() => {
    return last7Days.map((day) => {
      const completed = tasks.filter(
        (t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === day,
      ).length;
      const focusMins = focusSessions
        .filter((s) => s.date === day)
        .reduce((acc, s) => acc + s.durationMinutes, 0);
      return {
        label: formatDate(day),
        completed,
        focusMins,
      };
    });
  }, [last7Days, tasks, focusSessions]);

  const habitStats = useMemo(() => {
    const activeHabits = habits.filter((h) => h.isActive);
    const totalSlots = activeHabits.length * 7;
    if (totalSlots === 0) return { rate: 0, full: 0, minimum: 0 };
    const daySet = new Set(last7Days);
    const recent = habitCompletions.filter((c) => daySet.has(c.date) && c.mode !== 'skipped');
    const full = recent.filter((c) => c.mode === 'full').length;
    const minimum = recent.filter((c) => c.mode === 'minimum').length;
    return {
      rate: Math.min(100, Math.round((recent.length / totalSlots) * 100)),
      full,
      minimum,
    };
  }, [habits, habitCompletions, last7Days]);

  const categoryFocus = useMemo(() => {
    const map = new Map<string, number>();
    for (const fs of focusSessions) {
      map.set(fs.category, (map.get(fs.category) || 0) + fs.durationMinutes);
    }
    return Array.from(map.entries())
      .map(([category, minutes]) => ({ category, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 6);
  }, [focusSessions]);

  const weightChartData = useMemo(
    () => weightLogs.slice(-14).map((w) => ({ label: formatDate(w.date), weight: Number(w.weightKg) })),
    [weightLogs],
  );

  const sleepChartData = useMemo(
    () => sleepLogs.slice(-14).map((s) => ({ label: formatDate(s.date), hours: Number(s.durationHours) })),
    [sleepLogs],
  );

  const totalCompletedTasks = tasks.filter((t) => t.status === 'completed').length;
  const totalFocusMinutes = focusSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const xpProgress = (profile?.xp ?? 0) % 200;

  // Transparent, gentle score: rewards task completions, focus, and showing up (minimum or full). Rest is never penalized.
  const consistencyScore = useMemo(() => {
    const completedLast7 = taskCompletionData.reduce((acc, d) => acc + d.completed, 0);
    const taskPart = Math.min(35, completedLast7 * 5);
    const habitPart = Math.round((habitStats.rate / 100) * 45);
    const focusPart = Math.min(20, Math.round((taskCompletionData.reduce((acc, d) => acc + d.focusMins, 0) / 300) * 20));
    return Math.min(100, taskPart + habitPart + focusPart);
  }, [taskCompletionData, habitStats.rate]);

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    await saveGoal({
      title: newGoalTitle.trim(),
      category: newGoalCategory,
      targetDate: newGoalDate || null,
      status: 'active',
      progressPercent: 0,
    });
    setNewGoalTitle('');
    setNewGoalDate('');
    pushToast('Goal added.', 'success');
  };

  const handleExport = async (scope: 'all' | 'tasks' | 'goals' | 'journal' | 'cycle') => {
    setExporting(scope);
    try {
      const res = await authFetch(`/api/export?scope=${scope}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-export-${scope}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast(`Exported ${scope} data.`, 'success');
    } catch {
      pushToast('Could not export data.', 'error');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="life-title text-[var(--text-primary)]">
            Analytics & Goals
          </h1>
          <p className="life-subtitle mt-1.5">
            Progress trends across habits, focus, health, and career — rest is never penalized
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 p-0.5 text-xs bg-white dark:bg-stone-900">
            {(['7d', '30d', '3m', '12m'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-2.5 py-1 font-medium font-mono-num ${
                  range === r ? 'bg-brand text-white' : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          {(['all', 'tasks', 'goals', 'journal', 'cycle'] as const).map((scope) => (
            <button
              key={scope}
              type="button"
              onClick={() => handleExport(scope)}
              disabled={exporting === scope}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === scope ? 'Exporting...' : `Export ${scope}`}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400">7-day consistency score</p>
          <p className="mt-2 text-3xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
            {consistencyScore}
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            45% habits · 35% tasks · 20% focus
          </p>
        </div>
        <div className="surface-card rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400">Habit show-up rate</p>
          <p className="mt-2 text-3xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
            {habitStats.rate}%
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {habitStats.full} full · {habitStats.minimum} minimum
          </p>
        </div>
        <div className="surface-card rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400">Tasks completed</p>
          <p className="mt-2 text-3xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
            {totalCompletedTasks}
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length} remaining
          </p>
        </div>
        <div className="surface-card rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400">Focus time logged</p>
          <p className="mt-2 text-3xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
            {(totalFocusMinutes / 60).toFixed(1)}h
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 font-mono-num">
            {totalFocusMinutes} total minutes
          </p>
        </div>
      </div>

      {/* Primary Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Focus minutes (last 7 days)
          </h2>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={taskCompletionData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#1c1917' : '#ffffff',
                    borderColor: gridColor,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="focusMins" name="Focus min" stroke={brandColor} fill={brandColor} fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Tasks finished (last 7 days)
          </h2>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskCompletionData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#1c1917' : '#ffffff',
                    borderColor: gridColor,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="completed" name="Completed" fill={accentColor} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Weight trend (kg)
          </h2>
          {weightChartData.length === 0 ? (
            <p className="mt-10 text-center text-xs text-stone-500">Log entries in Health & Fitness to view your trend.</p>
          ) : (
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={['dataMin - 1', 'dataMax + 1']} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1c1917' : '#ffffff',
                      borderColor: gridColor,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke={brandColor} strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Sleep duration (hours)
          </h2>
          {sleepChartData.length === 0 ? (
            <p className="mt-10 text-center text-xs text-stone-500">Log sleep in Health & Fitness to visualize rest consistency.</p>
          ) : (
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sleepChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 12]} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1c1917' : '#ffffff',
                      borderColor: gridColor,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Line type="monotone" dataKey="hours" name="Hours" stroke={accentColor} strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Nutrition & Meal Trends */}
      <section data-gsap-reveal className="surface-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Nutrition & hydration trends
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Real logged records only. Weight trends fluctuate naturally with water, sleep, and sodium — no single meal determines weight change.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 p-0.5 text-xs">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setNutDays(d)}
                className={`rounded-md px-2.5 py-1 font-medium font-mono-num ${
                  nutDays === d
                    ? 'bg-brand text-white'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        {!nutAnalytics || (nutAnalytics.summary.loggedDaysCount === 0 && nutAnalytics.summary.avgWaterMl === 0) ? (
          <p className="py-6 text-center text-xs text-stone-500">
            Log meals or hydration in Health & Fitness → Nutrition & Meals to visualize trends here.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
                <p className="text-stone-500">Avg kcal / day</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{nutAnalytics.summary.avgCalories}</p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
                <p className="text-stone-500">Avg protein</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{nutAnalytics.summary.avgProtein} g</p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
                <p className="text-stone-500">Avg fibre</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{nutAnalytics.summary.avgFibre} g</p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
                <p className="text-stone-500">Consistency</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{nutAnalytics.summary.mealConsistencyPct}%</p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
                <p className="text-stone-500">Outside meals</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{nutAnalytics.summary.outsideMealsCount}</p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
                <p className="text-stone-500">Skipped meals</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{nutAnalytics.summary.skippedMealsCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-52">
                <p className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-2">Estimated daily calories (kcal)</p>
                <ResponsiveContainer width="100%" height="90%">
                  <BarChart data={nutAnalytics.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} width={36} />
                    <Tooltip contentStyle={{ backgroundColor: isDark ? '#1c1917' : '#ffffff', borderColor: gridColor, borderRadius: 8, fontSize: 12 }} />
                    <Bar dataKey="calories" name="Calories (kcal)" fill={brandColor} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="h-52">
                <p className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-2">Protein (g) & Fibre (g) trend</p>
                <ResponsiveContainer width="100%" height="90%">
                  <LineChart data={nutAnalytics.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip contentStyle={{ backgroundColor: isDark ? '#1c1917' : '#ffffff', borderColor: gridColor, borderRadius: 8, fontSize: 12 }} />
                    <Line type="monotone" dataKey="protein" name="Protein (g)" stroke={brandColor} strokeWidth={2} dot={{ r: 2 }} />
                    <Line type="monotone" dataKey="fibre" name="Fibre (g)" stroke={accentColor} strokeWidth={2} dot={{ r: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="h-48 lg:col-span-2">
                <p className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-2">Hydration (ml/day · avg {nutAnalytics.summary.avgWaterMl} ml)</p>
                <ResponsiveContainer width="100%" height="88%">
                  <AreaChart data={nutAnalytics.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} width={40} />
                    <Tooltip contentStyle={{ backgroundColor: isDark ? '#1c1917' : '#ffffff', borderColor: gridColor, borderRadius: 8, fontSize: 12 }} />
                    <Area type="monotone" dataKey="waterMl" name="Water (ml)" stroke="#0284c7" fill="#0284c7" fillOpacity={0.14} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Expanded Cross-Module, Mood/Energy & Private Cycle Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section data-gsap-reveal className="surface-card rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Cross-module progress ({range})
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {overview?.note || 'Metrics reflect only your recorded LifeOS activity.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Academics</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {overview?.academics.assignmentsCompleted ?? 0}/{overview?.academics.assignmentsTotal ?? 0}
              </p>
              <p className="text-[11px] text-stone-400">assignments completed</p>
            </div>
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Career & DSA</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {overview?.career.dsaSolved ?? 0}/{overview?.career.dsaTotal ?? 0}
              </p>
              <p className="text-[11px] text-stone-400">{overview?.career.practiceMinutesInRange ?? 0}m practice in {range}</p>
            </div>
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Projects</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {overview?.projects.avgProgress ?? 0}%
              </p>
              <p className="text-[11px] text-stone-400">{overview?.projects.completed ?? 0}/{overview?.projects.total ?? 0} completed</p>
            </div>
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Habits ({range})</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {overview?.habits.consistencyPct ?? 0}%
              </p>
              <p className="text-[11px] text-stone-400">{overview?.habits.completionsInRange ?? 0} check-ins</p>
            </div>
          </div>
          {overview && overview.moodAndEnergy.energySeries.length > 0 ? (
            <div className="h-44 pt-2">
              <p className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">Daily energy trend (1–5)</p>
              <ResponsiveContainer width="100%" height="90%">
                <LineChart data={overview.moodAndEnergy.energySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[1, 5]} tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} width={24} />
                  <Tooltip contentStyle={{ backgroundColor: isDark ? '#1c1917' : '#ffffff', borderColor: gridColor, borderRadius: 8, fontSize: 12 }} />
                  <Line type="monotone" dataKey="energy" name="Energy" stroke={brandColor} strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-stone-500 py-4 text-center">Log energy check-ins on the Dashboard to view mood & energy trends.</p>
          )}
        </section>

        <section data-gsap-reveal className="surface-card rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Private cycle & symptom trends ({range})
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {cycleAnalytics?.correlationNote || 'Informational only — no medical causation implied.'}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Avg cycle</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {cycleAnalytics?.insights.averageCycleLengthDays ? `${cycleAnalytics.insights.averageCycleLengthDays}d` : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Avg period</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {cycleAnalytics?.insights.averagePeriodDurationDays ? `${cycleAnalytics.insights.averagePeriodDurationDays}d` : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
              <p className="text-stone-500">Variation</p>
              <p className="mt-1 text-lg font-semibold font-mono-num">
                {cycleAnalytics?.insights.cycleLengthVariationDays !== null && cycleAnalytics?.insights.cycleLengthVariationDays !== undefined
                  ? `${cycleAnalytics.insights.cycleLengthVariationDays}d`
                  : '—'}
              </p>
            </div>
          </div>
          {!cycleAnalytics?.symptomFrequency?.length ? (
            <p className="text-xs text-stone-500 py-8 text-center">
              No symptoms logged in this timeframe. Record entries inside Health & Fitness → Cycle & Period.
            </p>
          ) : (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cycleAnalytics.symptomFrequency.slice(0, 6)} layout="vertical">
                  <XAxis type="number" allowDecimals={false} tick={{ fill: tickColor, fontSize: 10 }} />
                  <YAxis type="category" dataKey="symptom" width={100} tick={{ fill: tickColor, fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: isDark ? '#1c1917' : '#ffffff', borderColor: gridColor, borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" name="Days logged" fill="#e11d48" fillOpacity={0.75} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="text-[10px] text-stone-400">
            {cycleAnalytics?.disclaimer || 'Cycle estimates are informational only, not medical advice, and never for contraception.'}
          </p>
        </section>
      </div>

      {/* Career Tracks & Focus Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div data-gsap-reveal className="surface-card rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Career & skill track progress
          </h2>
          {skillTracks.length === 0 ? (
            <p className="text-xs text-stone-500">No skill tracks yet.</p>
          ) : (
            <div className="space-y-2.5">
              {skillTracks.map((track) => (
                <div key={track.id}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-stone-800 dark:text-stone-200 truncate">{track.name}</span>
                    <span className="font-mono-num text-stone-500 dark:text-stone-400">{track.progressPercent}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                    <div
                      data-gsap-bar
                      className="h-full origin-left rounded-full bg-brand transition-all"
                      style={{ width: `${track.progressPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div data-gsap-reveal className="surface-card rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Focus time by category
          </h2>
          {categoryFocus.length === 0 ? (
            <p className="text-xs text-stone-500">Start a focus timer session to track where your energy goes.</p>
          ) : (
            <div className="space-y-2.5">
              {categoryFocus.map((item) => (
                <div key={item.category} className="flex items-center justify-between text-sm border-b border-stone-100 dark:border-stone-800 pb-2 last:border-0">
                  <span className="text-stone-800 dark:text-stone-200">{item.category}</span>
                  <span className="font-mono-num text-xs text-stone-500 dark:text-stone-400">
                    {item.minutes} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Achievements & Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div data-gsap-reveal className="lg:col-span-5 surface-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Award className="h-4 w-4 text-brand" />
              Level & Milestones
            </h2>
            <span className="text-xs font-mono-num text-stone-500 dark:text-stone-400">
              Level {profile?.level ?? 1} · {profile?.xp ?? 0} XP
            </span>
          </div>
          <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
            <div
              data-gsap-bar
              className="h-full origin-left rounded-full bg-brand"
              style={{ width: `${Math.round((xpProgress / 200) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {200 - xpProgress} XP to Level {(profile?.level ?? 1) + 1} · Showing up in minimum mode earns steady XP too.
          </p>
          <div className="space-y-2 pt-1">
            {achievements.length === 0 ? (
              <p className="text-xs text-stone-500">Complete tasks, habits, or reflections to unlock gentle milestones.</p>
            ) : (
              achievements.map((ach) => (
                <div key={ach.id} className="flex items-center justify-between gap-3 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                  <div>
                    <p className="text-xs font-medium text-stone-900 dark:text-stone-100">{ach.title}</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">{ach.description}</p>
                  </div>
                  <span className="text-xs font-mono-num text-brand shrink-0">+{ach.xpAwarded} XP</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div data-gsap-reveal className="lg:col-span-7 surface-card rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Target className="h-4 w-4 text-brand" />
            Long-term goals
          </h2>
          <form onSubmit={handleAddGoal} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="Add a goal (e.g. Solve 120 DSA problems)"
              className="sm:col-span-5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
            />
            <input
              value={newGoalCategory}
              onChange={(e) => setNewGoalCategory(e.target.value)}
              placeholder="Category"
              className="sm:col-span-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
            />
            <DateInput
              value={newGoalDate}
              onChange={setNewGoalDate}
              className="sm:col-span-2 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num text-stone-900 dark:text-stone-100"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="space-y-3">
            {goals.length === 0 ? (
              <p className="text-xs text-stone-500">No goals created yet.</p>
            ) : (
              goals.map((goal) => (
                <div key={goal.id} className="rounded-lg border border-stone-200 dark:border-stone-800 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                        {goal.title}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {goal.category}
                        {goal.targetDate ? ` · Target ${formatDate(goal.targetDate)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteGoal(goal.id)}
                      aria-label="Delete goal"
                      className="text-stone-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={goal.progressPercent}
                      onChange={(e) => updateGoal(goal.id, { progressPercent: Number(e.target.value) })}
                      className="flex-1 accent-brand"
                    />
                    <span className="text-xs font-mono-num text-stone-600 dark:text-stone-300 w-9 text-right">
                      {goal.progressPercent}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Finance, Reading & Personal Growth Cross-Module Snapshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card rounded-xl p-5 space-y-2 text-xs">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Money & Finance (This Month)</p>
          <p className="text-lg font-semibold font-mono-num">
            {extSnap.finance?.currency === 'USD' ? '$' : '₹'}{Math.round(extSnap.finance?.expenses ?? 0).toLocaleString('en-IN')} spent
          </p>
          <p className="text-[var(--text-muted)] font-mono-num">
            Income: {extSnap.finance?.currency === 'USD' ? '$' : '₹'}{Math.round(extSnap.finance?.income ?? 0).toLocaleString('en-IN')}
            {extSnap.finance?.savingsRate !== null && extSnap.finance?.savingsRate !== undefined ? ` · ${extSnap.finance.savingsRate}% saved` : ''}
          </p>
        </div>
        <div className="surface-card rounded-xl p-5 space-y-2 text-xs">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Books & Reading</p>
          <p className="text-lg font-semibold font-mono-num">
            {extSnap.reading?.completedYear ?? 0} / {extSnap.reading?.annualTarget ?? 12} books
          </p>
          <p className="text-[var(--text-muted)] font-mono-num">
            {extSnap.reading?.pages ?? 0} pages · {extSnap.reading?.hours ?? 0}h · {extSnap.reading?.streak ?? 0}d streak
          </p>
        </div>
        <div className="surface-card rounded-xl p-5 space-y-2 text-xs">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Skills & Growth (Two-Track)</p>
          <p className="text-lg font-semibold font-mono-num">
            {extSnap.growth?.totalHours ?? 0}h logged
          </p>
          <p className="text-[var(--text-muted)] font-mono-num">
            {extSnap.growth?.completedTracks ?? 0}/24 tracks · {extSnap.growth?.milestonesDone ?? 0} milestones · {extSnap.growth?.streak ?? 0}d streak
          </p>
        </div>
      </div>
    </div>
  );
};
