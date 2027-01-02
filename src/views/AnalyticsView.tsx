import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Download, Plus, Target, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import {
  EmptyState,
  MetricCard,
  PageHeader,
  ProgressBar,
  ProgressRing,
  SectionHeader,
} from '../components/ui/LifePrimitives';
import {
  ChartCard,
  EditorialAreaChart,
  EditorialBarChart,
  EditorialDonutChart,
  EditorialHeatmap,
  EditorialLineChart,
  EditorialRadarChart,
  EditorialTooltip,
  useEditorialChartTheme,
} from '../components/ui/LifeCharts';

export const AnalyticsView: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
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
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const chartTheme = useEditorialChartTheme();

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

  const last28DaysHeatmap = useMemo(() => {
    const today = getTodayIsoIst();
    const [y, m, d] = today.split('-').map(Number);
    const activeHabits = habits.filter((h) => h.isActive).length || 1;
    const cells = [];
    for (let i = 27; i >= 0; i--) {
      const dt = new Date(Date.UTC(y, m - 1, d - i));
      const iso = dt.toISOString().slice(0, 10);
      const habitCount = habitCompletions.filter((c) => c.date === iso && c.mode !== 'skipped').length;
      const taskCount = tasks.filter((t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === iso).length;
      const focusCount = focusSessions.some((f) => f.date === iso) ? 1 : 0;
      const score = habitCount + taskCount + focusCount;
      cells.push({
        date: iso,
        count: score,
        label: `${formatDate(iso)}: ${habitCount}/${activeHabits} habits · ${taskCount} tasks${focusCount ? ' · focus logged' : ''}`,
      });
    }
    return cells;
  }, [habits, habitCompletions, tasks, focusSessions]);

  const taskCompletionData = useMemo(() => {
    return last7Days.map((day) => {
      const completed = tasks.filter(
        (t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === day,
      ).length;
      const focusMins = focusSessions
        .filter((s) => s.date === day)
        .reduce((acc, s) => acc + s.durationMinutes, 0);
      return {
        label: formatDate(day).slice(0, 5),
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
    () => weightLogs.slice(-14).map((w) => ({ label: formatDate(w.date).slice(0, 5), weight: Number(w.weightKg) })),
    [weightLogs],
  );

  const sleepChartData = useMemo(
    () => sleepLogs.slice(-14).map((s) => ({ label: formatDate(s.date).slice(0, 5), hours: Number(s.durationHours) })),
    [sleepLogs],
  );

  const totalCompletedTasks = tasks.filter((t) => t.status === 'completed').length;
  const remainingTasks = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length;
  const totalFocusMinutes = focusSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const taskCompletionPct = tasks.length > 0 ? Math.round((totalCompletedTasks / tasks.length) * 100) : 0;
  const xpProgress = (profile?.xp ?? 0) % 200;

  const consistencyScore = useMemo(() => {
    const completedLast7 = taskCompletionData.reduce((acc, d) => acc + d.completed, 0);
    const taskPart = Math.min(35, completedLast7 * 5);
    const habitPart = Math.round((habitStats.rate / 100) * 45);
    const focusPart = Math.min(20, Math.round((taskCompletionData.reduce((acc, d) => acc + d.focusMins, 0) / 300) * 20));
    return Math.min(100, taskPart + habitPart + focusPart);
  }, [taskCompletionData, habitStats.rate]);

  const lifeBalanceData = useMemo(() => {
    const acadPct =
      overview && overview.academics.assignmentsTotal > 0
        ? Math.round((overview.academics.assignmentsCompleted / overview.academics.assignmentsTotal) * 100)
        : 0;
    const careerPct =
      overview && overview.career.dsaTotal > 0
        ? Math.round((overview.career.dsaSolved / overview.career.dsaTotal) * 100)
        : 0;
    const readPct =
      extSnap.reading && extSnap.reading.annualTarget > 0
        ? Math.min(100, Math.round((extSnap.reading.completedYear / extSnap.reading.annualTarget) * 100))
        : 0;
    const avgGoal =
      goals.length > 0
        ? Math.round(goals.reduce((acc, g) => acc + (g.progressPercent || 0), 0) / goals.length)
        : 0;
    return [
      { subject: 'Habits', value: overview?.habits.consistencyPct ?? habitStats.rate },
      { subject: 'Tasks', value: taskCompletionPct },
      { subject: 'Projects', value: overview?.projects.avgProgress ?? 0 },
      { subject: 'Academics', value: acadPct },
      { subject: 'Career', value: careerPct },
      { subject: 'Reading', value: readPct || avgGoal },
    ];
  }, [overview, habitStats.rate, taskCompletionPct, extSnap.reading, goals]);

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

  const hasAnyFocus = taskCompletionData.some((d) => d.focusMins > 0);
  const hasAnyTaskDone = taskCompletionData.some((d) => d.completed > 0);
  const hasAnyBalance = lifeBalanceData.some((d) => d.value > 0);
  const hasAnyHeatmap = last28DaysHeatmap.some((c) => c.count > 0);

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header>
        <PageHeader
          eyebrow="Insights & Direction"
          title="Analytics & Goals"
          subtitle="Live trends across habits, focus, health, academics, and personal growth — rest days are never penalized."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-0.5 text-xs">
                {(['7d', '30d', '3m', '12m'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`rounded-lg px-2.5 py-1 font-medium font-mono-num transition-colors ${
                      range === r
                        ? 'bg-brand text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--heading-color)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 py-1">
                <Download className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                <select
                  aria-label="Export scope"
                  disabled={exporting !== null}
                  value=""
                  onChange={(e) => {
                    const val = e.target.value as 'all' | 'tasks' | 'goals' | 'journal' | 'cycle';
                    if (val) void handleExport(val);
                  }}
                  className="bg-transparent text-xs font-medium text-[var(--text-primary)] outline-none cursor-pointer pr-1"
                >
                  <option value="">{exporting ? `Exporting ${exporting}...` : 'Export JSON...'}</option>
                  <option value="all">Export all data</option>
                  <option value="tasks">Export tasks</option>
                  <option value="goals">Export goals</option>
                  <option value="journal">Export journal</option>
                  <option value="cycle">Export cycle</option>
                </select>
              </div>
            </div>
          }
        />
      </div>

      {/* Editorial KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          tone="blush"
          label="7-day consistency"
          value={consistencyScore}
          detail="45% habits · 35% tasks · 20% focus"
          visual={<ProgressRing percent={consistencyScore} tone="brand" label={`${consistencyScore}`} />}
        />
        <MetricCard
          tone="sage"
          label="Habit show-up rate"
          value={`${habitStats.rate}%`}
          detail={`${habitStats.full} full · ${habitStats.minimum} minimum`}
          visual={<ProgressRing percent={habitStats.rate} tone="sage" label={`${habitStats.rate}%`} />}
          onClick={() => setActiveNav('habits')}
        />
        <MetricCard
          tone="slate"
          label="Tasks completed"
          value={totalCompletedTasks}
          detail={`${remainingTasks} remaining`}
          visual={<ProgressRing percent={taskCompletionPct} tone="slate" label={`${taskCompletionPct}%`} />}
          onClick={() => setActiveNav('tasks')}
        />
        <MetricCard
          tone="champagne"
          label="Focus time logged"
          value={`${(totalFocusMinutes / 60).toFixed(1)}h`}
          detail={`${totalFocusMinutes} total minutes`}
          visual={<ProgressRing percent={Math.min(100, Math.round((totalFocusMinutes / 600) * 100))} tone="amber" label={`${Math.round(totalFocusMinutes / 60)}h`} />}
        />
      </div>

      {/* Signature Row: Radar Balance + 28-Day Heatmap */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <ChartCard
          className="xl:col-span-5"
          eyebrow="Balance"
          title="Domain balance radar"
          subtitle={`Snapshot across six core LifeOS domains (${range})`}
          empty={!hasAnyBalance}
          emptyTitle="Start tracking to see balance"
          emptyDescription="Complete tasks, habits, or assignments to shape your personal radar."
          emptyActionLabel="Open Habits"
          onEmptyAction={() => setActiveNav('habits')}
          heightClass="h-64"
        >
          <EditorialRadarChart data={lifeBalanceData} primaryLabel="Score" heightClass="h-64" />
        </ChartCard>

        <ChartCard
          className="xl:col-span-7"
          eyebrow="Consistency"
          title="28-day activity cadence"
          subtitle="Combined daily rhythm of habits, completed tasks, and focus sessions"
          empty={!hasAnyHeatmap}
          emptyTitle="Your cadence grid is ready"
          emptyDescription="Every habit check-in, finished task, or focus block fills a tile here."
          emptyActionLabel="Log a habit"
          onEmptyAction={() => setActiveNav('habits')}
          heightClass="h-56"
        >
          <EditorialHeatmap cells={last28DaysHeatmap} columnsClass="grid-cols-7 sm:grid-cols-14" unit="actions" />
        </ChartCard>
      </div>

      {/* Primary Time-Series Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          eyebrow="Deep Work"
          title="Focus minutes"
          subtitle="Last 7 days"
          empty={!hasAnyFocus}
          emptyTitle="No focus sessions this week"
          emptyDescription="Start a focus timer from your tasks or dashboard to build your trend."
          emptyActionLabel="Go to Tasks"
          onEmptyAction={() => setActiveNav('tasks')}
          heightClass="h-56"
        >
          <EditorialAreaChart
            data={taskCompletionData}
            xKey="label"
            series={[{ key: 'focusMins', label: 'Focus min', color: chartTheme.primary }]}
            unit=" min"
            showLegend={false}
            heightClass="h-56"
          />
        </ChartCard>

        <ChartCard
          eyebrow="Momentum"
          title="Tasks finished"
          subtitle="Last 7 days"
          empty={!hasAnyTaskDone}
          emptyTitle="No tasks finished in 7 days"
          emptyDescription="Check off a priority on your dashboard or task board to see daily throughput."
          emptyActionLabel="Open Tasks"
          onEmptyAction={() => setActiveNav('tasks')}
          heightClass="h-56"
        >
          <EditorialBarChart
            data={taskCompletionData}
            xKey="label"
            series={[{ key: 'completed', label: 'Completed', color: chartTheme.terracotta }]}
            showLegend={false}
            heightClass="h-56"
          />
        </ChartCard>

        <ChartCard
          eyebrow="Body"
          title="Weight trend"
          subtitle="Recent 14 entries (kg)"
          empty={weightChartData.length === 0}
          emptyTitle="No weight logs yet"
          emptyDescription="Log entries in Health & Fitness to follow gentle long-term trends."
          emptyActionLabel="Open Health"
          onEmptyAction={() => setActiveNav('health')}
          heightClass="h-52"
        >
          <EditorialLineChart
            data={weightChartData}
            xKey="label"
            series={[{ key: 'weight', label: 'Weight (kg)', color: chartTheme.primary }]}
            unit=" kg"
            yDomain={['auto', 'auto']}
            showLegend={false}
            heightClass="h-52"
          />
        </ChartCard>

        <ChartCard
          eyebrow="Recovery"
          title="Sleep duration"
          subtitle="Recent 14 nights (hours)"
          empty={sleepChartData.length === 0}
          emptyTitle="No sleep logs yet"
          emptyDescription="Log sleep in Health & Fitness to visualize your rest consistency."
          emptyActionLabel="Open Health"
          onEmptyAction={() => setActiveNav('health')}
          heightClass="h-52"
        >
          <EditorialLineChart
            data={sleepChartData}
            xKey="label"
            series={[{ key: 'hours', label: 'Sleep (h)', color: chartTheme.sage }]}
            unit=" h"
            yDomain={[0, 12]}
            showLegend={false}
            heightClass="h-52"
          />
        </ChartCard>
      </div>

      {/* Nutrition & Meal Trends */}
      <ChartCard
        eyebrow="Nourishment"
        title="Nutrition & hydration trends"
        subtitle="Real logged records only. Weight fluctuates naturally with water, sleep, and sodium."
        controls={
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-0.5 text-xs">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setNutDays(d)}
                className={`rounded-lg px-2.5 py-1 font-medium font-mono-num transition-colors ${
                  nutDays === d
                    ? 'bg-brand text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--heading-color)]'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        }
        empty={!nutAnalytics || (nutAnalytics.summary.loggedDaysCount === 0 && nutAnalytics.summary.avgWaterMl === 0)}
        emptyTitle="No nutrition entries yet"
        emptyDescription="Log meals or hydration in Health & Fitness → Nutrition & Meals to visualize trends here."
        emptyActionLabel="Open Health"
        onEmptyAction={() => setActiveNav('health')}
      >
        {nutAnalytics && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Avg kcal / day', value: nutAnalytics.summary.avgCalories },
                { label: 'Avg protein', value: `${nutAnalytics.summary.avgProtein} g` },
                { label: 'Avg fibre', value: `${nutAnalytics.summary.avgFibre} g` },
                { label: 'Consistency', value: `${nutAnalytics.summary.mealConsistencyPct}%` },
                { label: 'Outside meals', value: nutAnalytics.summary.outsideMealsCount },
                { label: 'Skipped meals', value: nutAnalytics.summary.skippedMealsCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/70 p-3"
                >
                  <p className="text-[11px] text-[var(--text-muted)]">{stat.label}</p>
                  <p className="mt-1 font-mono-num text-lg font-semibold text-[var(--heading-color)]">{stat.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--text-secondary)]">Estimated daily calories (kcal)</p>
                <EditorialBarChart
                  data={nutAnalytics.daily}
                  xKey="label"
                  series={[{ key: 'calories', label: 'Calories', color: chartTheme.primary }]}
                  unit=" kcal"
                  showLegend={false}
                  heightClass="h-48"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--text-secondary)]">Protein & fibre trend (g)</p>
                <EditorialLineChart
                  data={nutAnalytics.daily}
                  xKey="label"
                  series={[
                    { key: 'protein', label: 'Protein (g)', color: chartTheme.primary },
                    { key: 'fibre', label: 'Fibre (g)', color: chartTheme.sage },
                  ]}
                  unit=" g"
                  heightClass="h-48"
                />
              </div>
              <div className="lg:col-span-2 space-y-1.5">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Hydration (ml/day · avg <span className="font-mono-num">{nutAnalytics.summary.avgWaterMl}</span> ml)
                </p>
                <EditorialAreaChart
                  data={nutAnalytics.daily}
                  xKey="label"
                  series={[{ key: 'waterMl', label: 'Water (ml)', color: chartTheme.slate }]}
                  unit=" ml"
                  showLegend={false}
                  heightClass="h-44"
                />
              </div>
            </div>
          </div>
        )}
      </ChartCard>

      {/* Cross-Module, Mood/Energy & Private Cycle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section data-gsap-reveal className="surface-card rounded-2xl p-5 space-y-4">
          <SectionHeader
            title={`Cross-module progress (${range})`}
            meta={overview?.note ? undefined : 'Live data'}
          />
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/70 p-3.5">
              <p className="text-[var(--text-muted)]">Academics</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[var(--heading-color)]">
                {overview?.academics.assignmentsCompleted ?? 0}/{overview?.academics.assignmentsTotal ?? 0}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">assignments completed</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/70 p-3.5">
              <p className="text-[var(--text-muted)]">Career & DSA</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[var(--heading-color)]">
                {overview?.career.dsaSolved ?? 0}/{overview?.career.dsaTotal ?? 0}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                {overview?.career.practiceMinutesInRange ?? 0}m practice
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/70 p-3.5">
              <p className="text-[var(--text-muted)]">Projects</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[var(--heading-color)]">
                {overview?.projects.avgProgress ?? 0}%
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {overview?.projects.completed ?? 0}/{overview?.projects.total ?? 0} completed
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/70 p-3.5">
              <p className="text-[var(--text-muted)]">Habits ({range})</p>
              <p className="mt-1 font-mono-num text-xl font-semibold text-[var(--heading-color)]">
                {overview?.habits.consistencyPct ?? 0}%
              </p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                {overview?.habits.completionsInRange ?? 0} check-ins
              </p>
            </div>
          </div>
          {overview && overview.moodAndEnergy.energySeries.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Daily energy trend (1–5)</p>
              <EditorialLineChart
                data={overview.moodAndEnergy.energySeries}
                xKey="label"
                series={[{ key: 'energy', label: 'Energy', color: chartTheme.primary }]}
                yDomain={[1, 5]}
                showLegend={false}
                heightClass="h-44"
              />
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              Log energy check-ins on the Dashboard to view mood & energy trends.
            </p>
          )}
        </section>

        <section data-gsap-reveal className="surface-card editorial-blush rounded-2xl p-5 space-y-4">
          <SectionHeader title={`Private cycle & symptoms (${range})`} />
          <p className="text-xs text-[var(--text-secondary)]">
            {cycleAnalytics?.correlationNote || 'Informational only — no medical causation implied.'}
          </p>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-[var(--surface)]/75 border border-[var(--border-subtle)] p-3">
              <p className="text-[var(--text-muted)]">Avg cycle</p>
              <p className="mt-1 font-mono-num text-lg font-semibold text-[var(--heading-color)]">
                {cycleAnalytics?.insights.averageCycleLengthDays ? `${cycleAnalytics.insights.averageCycleLengthDays}d` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface)]/75 border border-[var(--border-subtle)] p-3">
              <p className="text-[var(--text-muted)]">Avg period</p>
              <p className="mt-1 font-mono-num text-lg font-semibold text-[var(--heading-color)]">
                {cycleAnalytics?.insights.averagePeriodDurationDays ? `${cycleAnalytics.insights.averagePeriodDurationDays}d` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface)]/75 border border-[var(--border-subtle)] p-3">
              <p className="text-[var(--text-muted)]">Variation</p>
              <p className="mt-1 font-mono-num text-lg font-semibold text-[var(--heading-color)]">
                {cycleAnalytics?.insights.cycleLengthVariationDays !== null && cycleAnalytics?.insights.cycleLengthVariationDays !== undefined
                  ? `${cycleAnalytics.insights.cycleLengthVariationDays}d`
                  : '—'}
              </p>
            </div>
          </div>
          {!cycleAnalytics?.symptomFrequency?.length ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              No symptoms logged in this timeframe. Record entries inside Health & Fitness → Cycle & Period.
            </p>
          ) : (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cycleAnalytics.symptomFrequency.slice(0, 6)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 4" horizontal={false} stroke={chartTheme.gridColor} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: chartTheme.tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="symptom" width={100} tick={{ fill: chartTheme.tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialTooltip unit=" d" />} />
                  <Bar dataKey="count" name="Days logged" fill={chartTheme.secondary} radius={[0, 6, 6, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="text-[11px] text-[var(--text-muted)]">
            {cycleAnalytics?.disclaimer || 'Cycle estimates are informational only, not medical advice, and never for contraception.'}
          </p>
        </section>
      </div>

      {/* Career Tracks & Focus Breakdown Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div data-gsap-reveal className="surface-card rounded-2xl p-5 space-y-4">
          <SectionHeader title="Career & skill track progress" meta={`${skillTracks.length}`} />
          {skillTracks.length === 0 ? (
            <EmptyState
              title="No skill tracks yet"
              description="Add career or personal learning tracks inside Career or Growth to follow mastery here."
              illustrated={false}
            />
          ) : (
            <div className="space-y-3">
              {skillTracks.map((track) => (
                <div key={track.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--heading-color)] font-medium truncate">{track.name}</span>
                    <span className="font-mono-num text-[var(--text-muted)]">{track.progressPercent}%</span>
                  </div>
                  <ProgressBar percent={track.progressPercent} tone={track.progressPercent >= 70 ? 'sage' : 'lavender'} />
                </div>
              ))}
            </div>
          )}
        </div>

        <ChartCard
          eyebrow="Allocation"
          title="Focus time by category"
          subtitle="Where your uninterrupted hours actually went"
          empty={categoryFocus.length === 0}
          emptyTitle="No focus categories yet"
          emptyDescription="Start a focus timer session to map how your time is distributed."
          heightClass="h-48"
        >
          <EditorialDonutChart
            data={categoryFocus.map((c) => ({ name: c.category, value: c.minutes }))}
            centerValue={`${(totalFocusMinutes / 60).toFixed(1)}h`}
            centerLabel="total focus"
            unit=" min"
            heightClass="h-48"
          />
        </ChartCard>
      </div>

      {/* Achievements & Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div data-gsap-reveal className="lg:col-span-5 surface-card editorial-lavender rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-medium text-[var(--heading-color)] flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--brand-primary)]" />
              Level & Milestones
            </h2>
            <span className="text-xs font-mono-num text-[var(--text-secondary)]">
              Lvl {profile?.level ?? 1} · {profile?.xp ?? 0} XP
            </span>
          </div>
          <ProgressBar percent={Math.round((xpProgress / 200) * 100)} tone="lavender" heightClass="h-2" />
          <p className="text-xs text-[var(--text-secondary)]">
            {200 - xpProgress} XP to Level {(profile?.level ?? 1) + 1} · Minimum-mode days earn steady XP too.
          </p>
          <div className="space-y-2 pt-1 max-h-64 overflow-y-auto pr-0.5">
            {achievements.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-4 text-center">
                Complete tasks, habits, or reflections to unlock gentle milestones.
              </p>
            ) : (
              achievements.map((ach) => (
                <div
                  key={ach.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface)]/80 border border-[var(--border-subtle)] p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--heading-color)] truncate">{ach.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{ach.description}</p>
                  </div>
                  <span className="text-xs font-mono-num font-semibold text-[var(--brand-primary)] shrink-0">
                    +{ach.xpAwarded} XP
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div data-gsap-reveal className="lg:col-span-7 surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-medium text-[var(--heading-color)] flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--brand-primary)]" />
              Long-term goals
            </h2>
            <span className="text-xs font-mono-num text-[var(--text-muted)]">{goals.length} tracked</span>
          </div>
          <form onSubmit={handleAddGoal} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="Add a goal (e.g. Solve 120 DSA problems)"
              className="life-input sm:col-span-5 !py-2 !text-xs"
            />
            <input
              value={newGoalCategory}
              onChange={(e) => setNewGoalCategory(e.target.value)}
              placeholder="Category"
              className="life-input sm:col-span-3 !py-2 !text-xs"
            />
            <DateInput
              value={newGoalDate}
              onChange={setNewGoalDate}
              className="life-input sm:col-span-2 !py-2 !text-xs font-mono-num w-full"
            />
            <button type="submit" className="life-btn-primary sm:col-span-2 !py-2 !text-xs justify-center">
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="space-y-3">
            {goals.length === 0 ? (
              <EmptyState
                title="No long-term goals yet"
                description="Add a goal above to track progress and link it to Your Year vision pillars."
              />
            ) : (
              goals.map((goal) => (
                <div
                  key={goal.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)]/45 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--heading-color)] truncate">{goal.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {goal.category}
                        {goal.targetDate ? ` · Target ${formatDate(goal.targetDate)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteGoal(goal.id)}
                      aria-label="Delete goal"
                      className="text-[var(--text-muted)] hover:text-[var(--accent-rose)] shrink-0"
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
                      className="flex-1 accent-[var(--brand-primary)]"
                    />
                    <span className="text-xs font-mono-num font-semibold text-[var(--heading-color)] w-9 text-right">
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
        <MetricCard
          tone="champagne"
          label="Money & Finance (This Month)"
          value={`${extSnap.finance?.currency === 'USD' ? '$' : '₹'}${Math.round(extSnap.finance?.expenses ?? 0).toLocaleString('en-IN')}`}
          detail={`Income ${extSnap.finance?.currency === 'USD' ? '$' : '₹'}${Math.round(extSnap.finance?.income ?? 0).toLocaleString('en-IN')}${
            extSnap.finance?.savingsRate !== null && extSnap.finance?.savingsRate !== undefined
              ? ` · ${extSnap.finance.savingsRate}% saved`
              : ''
          }`}
          onClick={() => setActiveNav('finance')}
        />
        <MetricCard
          tone="slate"
          label="Books & Reading"
          value={`${extSnap.reading?.completedYear ?? 0} / ${extSnap.reading?.annualTarget ?? 12}`}
          detail={`${extSnap.reading?.pages ?? 0} pages · ${extSnap.reading?.hours ?? 0}h · ${extSnap.reading?.streak ?? 0}d streak`}
          onClick={() => setActiveNav('reading')}
        />
        <MetricCard
          tone="sage"
          label="Skills & Growth (Two-Track)"
          value={`${extSnap.growth?.totalHours ?? 0}h`}
          detail={`${extSnap.growth?.completedTracks ?? 0}/24 tracks · ${extSnap.growth?.milestonesDone ?? 0} milestones · ${extSnap.growth?.streak ?? 0}d streak`}
          onClick={() => setActiveNav('growth')}
        />
      </div>
    </div>
  );
};
