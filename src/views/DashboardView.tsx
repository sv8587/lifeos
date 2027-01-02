import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CalendarPlus,
  Check,
  Clock,
  Droplets,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Maximize2,
  Plane,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import heroStillLifeImg from '../assets/images/hero_editorial_stilllife_1798877236916.jpg';
import { PrivacyLockCard } from '../components/PrivacyLockGate';
import { TodayRoutineWidget } from '../components/routines/TodayRoutineWidget';
import {
  ChartCard,
  ChartEmptyState,
  EditorialAreaChart,
  EditorialDonutChart,
  EditorialHeatmap,
  EditorialLineChart,
  EditorialMiniCalendar,
  EditorialRadarChart,
  EditorialStackedBarChart,
  EditorialTimeline,
  SparklineMini,
  useEditorialChartTheme,
} from '../components/ui/LifeCharts';
import { MetricCard, ProgressBar, ProgressRing } from '../components/ui/LifePrimitives';
import {
  AnimatedNumber,
  useModalMotion,
  usePopoverMotion,
  useSectionMotion,
} from '../components/ui/MotionPrimitives';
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
  { id: 'overview', label: 'Daily Executive Metrics', visible: true, size: 'full', order: 0 },
  { id: 'productivity_chart', label: 'Weekly Productivity & Focus Chart', visible: true, size: 'lg', order: 1 },
  { id: 'schedule', label: 'Mini Calendar & Schedule', visible: true, size: 'sm', order: 2 },
  { id: 'priorities', label: "Today's Priorities", visible: true, size: 'sm', order: 3 },
  { id: 'category_mix', label: 'Activity Category Mix', visible: true, size: 'sm', order: 4 },
  { id: 'habits', label: 'Habit Heatmap & Anchors', visible: true, size: 'sm', order: 5 },
  { id: 'goals', label: 'Goals, Projects & Balance Radar', visible: true, size: 'lg', order: 6 },
  { id: 'health', label: 'Health, Sleep & Cycle Summary', visible: true, size: 'sm', order: 7 },
  { id: 'today_routine', label: "Today's Routine", visible: true, size: 'full', order: 8 },
  { id: 'finance_summary', label: 'Monthly Finance Snapshot', visible: true, size: 'sm', order: 9 },
  { id: 'deadlines', label: 'Deadlines, Challenges & Upcoming', visible: true, size: 'sm', order: 10 },
  { id: 'journal', label: 'Recent Journal & Reflection', visible: true, size: 'sm', order: 11 },
  { id: 'cycle', label: 'Cycle Overview Card', visible: true, size: 'sm', order: 12 },
];

const QUICK_MOODS = ['Calm', 'Focused', 'Balanced', 'Tired', 'Low', 'Energized'];

function mergeWithDefaults(saved?: DashboardWidgetConfig[] | null): DashboardWidgetConfig[] {
  if (!saved || saved.length === 0) return DEFAULT_WIDGETS;
  const validIds = new Set(DEFAULT_WIDGETS.map((d) => d.id));
  const seen = new Set<string>();
  const merged: DashboardWidgetConfig[] = [];
  for (const w of saved) {
    if (validIds.has(w.id) && !seen.has(w.id)) {
      seen.add(w.id);
      merged.push({ ...w });
    }
  }
  let nextOrder = merged.length;
  for (const def of DEFAULT_WIDGETS) {
    if (!seen.has(def.id)) {
      merged.push({ ...def, order: nextOrder++ });
    }
  }
  return merged.sort((a, b) => a.order - b.order);
}

function addDaysIso(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta));
  return dt.toISOString().slice(0, 10);
}

function shortDateLabel(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}-${m}`;
}

export const DashboardView: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const tasks = useAppStore((s) => s.tasks);
  const calendarEvents = useAppStore((s) => s.calendarEvents);
  const habits = useAppStore((s) => s.habits);
  const habitCompletions = useAppStore((s) => s.habitCompletions);
  const goals = useAppStore((s) => s.goals);
  const projects = useAppStore((s) => s.projects);
  const skillTracks = useAppStore((s) => s.skillTracks);
  const languageTracks = useAppStore((s) => s.languageTracks);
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

  const chartTheme = useEditorialChartTheme();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [quickTask, setQuickTask] = useState('');
  const [intention, setIntention] = useState('');
  const [checkInMood, setCheckInMood] = useState('');
  const [checkInEnergy, setCheckInEnergy] = useState<number | null>(null);
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const [chartRange, setChartRange] = useState<'7d' | '14d' | '30d'>('7d');
  const [chartMode, setChartMode] = useState<'stacked' | 'area' | 'habits'>('stacked');

  const now = new Date();
  const today = getTodayIsoIst(now);
  const [selectedCalDate, setSelectedCalDate] = useState(today);

  const [lifeSnap, setLifeSnap] = useState<{
    finance?: {
      currency: string;
      expenses: number;
      income: number;
      allowance: number;
      savingsTarget: number;
      remaining: number | null;
      budgetPct: number | null;
    };
    reading?: { completedYear: number; annualTarget: number; currentBook: string | null; currentPct: number };
    growth?: {
      monthName: string;
      academicTitle: string;
      academicPct: number;
      nonAcadTitle: string;
      nonAcadPct: number;
      totalHours: number;
      upcomingMilestone: string | null;
    };
    expansion?: {
      challenges: Array<{ id: string; title: string; durationDays: number; currentStreak: number; completedDaysCount: number }>;
      vision: { year: number; wordOfYear: string; theme: string; avgPillarProgress: number; milestonesDone: number; milestonesTotal: number; hasVision: boolean };
      reminders: {
        upcomingBirthdays: Array<{ id: string; name: string; birthday: string; daysUntil: number }>;
        overdueContacts: Array<{ id: string; name: string; relationship: string }>;
        householdDue: Array<{ id: string; title: string; itemType: string; status: string; dueDate: string | null }>;
      };
      travel: Array<{ id: string; title: string; destination: string; startDate: string | null; status: string }>;
      learning: {
        languages: Array<{ id: string; language: string; currentLevel: string; streakDays: number }>;
        booksReading: number;
        booksCompleted: number;
        libraryTotal: number;
        libraryInProgress: number;
      };
    };
  }>({});

  const [aiNote, setAiNote] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [customizing, setCustomizing] = useState(false);

  // Compact Cycle Quick Log Modal
  const [quickCycleOpen, setQuickCycleOpen] = useState(false);
  const [qcFlow, setQcFlow] = useState<'none' | 'spotting' | 'light' | 'medium' | 'heavy'>('none');
  const [qcMood, setQcMood] = useState('');
  const [qcEnergy, setQcEnergy] = useState<number | null>(null);
  const [savingQc, setSavingQc] = useState(false);

  const dashRef = useRef<HTMLDivElement>(null);
  const customizerRef = useRef<HTMLDivElement>(null);
  const qcBackdropRef = useRef<HTMLDivElement>(null);
  const qcPanelRef = useRef<HTMLDivElement>(null);

  useSectionMotion(dashRef, [], { animateCardsFallback: false });
  usePopoverMotion(customizing, customizerRef);
  useModalMotion(quickCycleOpen, qcPanelRef, qcBackdropRef);

  const greeting = getGreeting(now.getHours());
  const dateLabel = formatWeekdayDate(today);
  const layoutMode = preferences?.dashboardLayoutMode || 'expanded';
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
      // Quiet fallback keeps hydrated state visible
    }
  }, [today]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    let active = true;
    const monthKey = today.slice(0, 7);
    const yearNum = Number(today.slice(0, 4)) || 2027;
    const monthNum = Number(today.slice(5, 7)) || 1;
    Promise.allSettled([
      authFetch(`/api/finance/overview?month=${monthKey}`).then((r) => (r.ok ? r.json() : null)),
      authFetch(`/api/reading/overview?year=${yearNum}`).then((r) => (r.ok ? r.json() : null)),
      authFetch(`/api/growth/overview?year=2027&month=${monthNum}`).then((r) => (r.ok ? r.json() : null)),
      authFetch('/api/life/dashboard-summary').then((r) => (r.ok ? r.json() : null)),
    ]).then(([finR, readR, growR, expR]) => {
      if (!active) return;
      const fin = finR.status === 'fulfilled' ? finR.value : null;
      const read = readR.status === 'fulfilled' ? readR.value : null;
      const grow = growR.status === 'fulfilled' ? growR.value : null;
      const exp = expR.status === 'fulfilled' ? expR.value : null;
      const curBook = read?.books?.find((b: { status: string }) => b.status === 'currently_reading') || null;
      setLifeSnap({
        finance: fin
          ? {
              currency: fin.preferences?.defaultCurrency || 'INR',
              expenses: Number(fin.summary?.expense ?? 0),
              income: Number(fin.summary?.income ?? 0),
              allowance: Number(fin.budgetUtilization?.overall?.limit ?? fin.preferences?.monthlyBudgetLimit ?? 5000),
              savingsTarget: 750,
              remaining: fin.budgetUtilization?.overall?.remaining ?? null,
              budgetPct: fin.budgetUtilization?.overall?.pct ?? null,
            }
          : undefined,
        reading: read
          ? {
              completedYear: read.insights?.completedThisYearCount ?? 0,
              annualTarget: read.goals?.annualBookTarget ?? 12,
              currentBook: curBook?.title || null,
              currentPct: curBook?.progressPct ?? 0,
            }
          : undefined,
        growth: grow
          ? {
              monthName: grow.activeMonth?.monthName || '',
              academicTitle: grow.activeMonth?.academic?.title || '—',
              academicPct: grow.activeMonth?.academic?.progressPercent ?? 0,
              nonAcadTitle: grow.activeMonth?.nonAcademic?.title || '—',
              nonAcadPct: grow.activeMonth?.nonAcademic?.progressPercent ?? 0,
              totalHours: grow.kpis?.totalLearningHours ?? 0,
              upcomingMilestone: grow.upcomingMilestones?.[0]?.title || null,
            }
          : undefined,
        expansion: exp || undefined,
      });
    });
    return () => {
      active = false;
    };
  }, [today]);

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
      if (overrides === undefined) pushToast('Daily check-in saved.', 'success');
    } finally {
      setSavingCheckIn(false);
    }
  };

  const saveQuickCycleLog = async () => {
    setSavingQc(true);
    try {
      const res = await authFetch(`/api/cycle/daily/${today}`, {
        method: 'PUT',
        body: JSON.stringify({ bleedingFlow: qcFlow, mood: qcMood, energyLevel: qcEnergy }),
      });
      if (!res.ok) {
        pushToast('Could not save cycle log.', 'error');
        return;
      }
      setQuickCycleOpen(false);
      pushToast('Quick cycle check-in saved privately.', 'success');
      void loadSummary();
    } finally {
      setSavingQc(false);
    }
  };

  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== 'cancelled'), [tasks]);
  const completedTasks = useMemo(() => activeTasks.filter((t) => t.status === 'completed'), [activeTasks]);
  const remainingTasks = useMemo(
    () => activeTasks.filter((t) => ['inbox', 'not_started', 'in_progress', 'deferred'].includes(t.status)),
    [activeTasks],
  );
  const overdueTasks = useMemo(
    () => remainingTasks.filter((t) => t.deadline && t.deadline < today),
    [remainingTasks, today],
  );

  const topPriorities = useMemo(() => {
    const flagged = remainingTasks.filter((t) => t.isTopPriority);
    if (flagged.length >= 4) return flagged.slice(0, 4);
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    const rest = remainingTasks
      .filter((t) => !t.isTopPriority)
      .sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
    return [...flagged, ...rest].slice(0, 4);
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

  const actualFocusMinutesToday = useMemo(
    () => focusSessions.filter((f) => f.date === today).reduce((s, f) => s + f.durationMinutes, 0),
    [focusSessions, today],
  );
  const actualFocusHours = +(actualFocusMinutesToday / 60).toFixed(1);
  const focusCapHours = Number(preferences?.productiveHoursPerDay || 5.5);

  const taskPct = activeTasks.length ? Math.round((completedTasks.length / activeTasks.length) * 100) : 0;
  const habitPct = habits.length ? Math.round((todayHabitsDone.size / habits.length) * 100) : 0;
  const dailyScore = Math.round(taskPct * 0.45 + habitPct * 0.55);

  // Real time-series dataset for the main Productivity Command Deck Chart
  const productivitySeries = useMemo(() => {
    const numDays = chartRange === '7d' ? 7 : chartRange === '14d' ? 14 : 30;
    const rows: Array<Record<string, string | number>> = [];
    for (let i = numDays - 1; i >= 0; i--) {
      const iso = addDaysIso(today, -i);
      const focusMins = focusSessions.filter((s) => s.date === iso).reduce((sum, s) => sum + s.durationMinutes, 0);
      const tasksDone = tasks.filter((t) => {
        if (t.status !== 'completed') return false;
        const stamp = (t.completedAt || t.updatedAt || '').slice(0, 10);
        return stamp === iso;
      }).length;
      const habitsLogged = new Set(
        habitCompletions.filter((c) => c.date === iso && c.mode !== 'skipped').map((c) => c.habitId),
      ).size;
      const hPct = habits.length ? Math.round((habitsLogged / habits.length) * 100) : 0;
      rows.push({
        iso,
        label: numDays === 7 ? formatWeekdayShort(iso) : shortDateLabel(iso),
        focusHours: +(focusMins / 60).toFixed(2),
        focusMins,
        tasksDone,
        habitsLogged,
        habitPct: hPct,
        activityScore: Math.round(focusMins / 10 + tasksDone * 6 + habitsLogged * 4),
      });
    }
    return rows;
  }, [chartRange, today, focusSessions, tasks, habitCompletions, habits.length]);

  const hasProductivityData = productivitySeries.some(
    (r) => Number(r.focusMins) > 0 || Number(r.tasksDone) > 0 || Number(r.habitsLogged) > 0,
  );

  const focusSparkline = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDaysIso(today, -(6 - i));
        const mins = focusSessions.filter((s) => s.date === iso).reduce((s, f) => s + f.durationMinutes, 0);
        return { value: mins };
      }),
    [focusSessions, today],
  );

  // Marked dates for Mini Calendar (events + task deadlines)
  const markedDates = useMemo(() => {
    const s = new Set<string>();
    calendarEvents.filter((e) => !e.isCancelled).forEach((e) => s.add(e.date));
    remainingTasks.forEach((t) => {
      if (t.deadline) s.add(t.deadline);
    });
    return s;
  }, [calendarEvents, remainingTasks]);

  const selectedDayEvents = useMemo(
    () =>
      calendarEvents
        .filter((e) => e.date === selectedCalDate && !e.isCancelled)
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
        .map((e) => ({
          id: e.id,
          time: e.startTime,
          endTime: e.endTime,
          title: e.title,
          meta: [e.category, e.location].filter(Boolean).join(' · '),
          completed: e.completed,
          tone:
            e.eventType === 'class'
              ? ('slate' as const)
              : e.eventType === 'habit'
                ? ('sage' as const)
                : e.eventType === 'fixed'
                  ? ('rose' as const)
                  : ('brand' as const),
        })),
    [calendarEvents, selectedCalDate],
  );

  // Category Mix Donut (real focus minutes first, falling back to active task counts by category)
  const categoryMix = useMemo(() => {
    const focusByCat = new Map<string, number>();
    focusSessions.forEach((s) => {
      const cat = s.category || 'General';
      focusByCat.set(cat, (focusByCat.get(cat) || 0) + s.durationMinutes);
    });
    const useFocus = focusByCat.size > 0;
    const source = new Map<string, number>();
    if (useFocus) {
      focusByCat.forEach((v, k) => source.set(k, v));
    } else {
      activeTasks.forEach((t) => {
        const cat = t.category || 'General';
        source.set(cat, (source.get(cat) || 0) + 1);
      });
    }
    const items = Array.from(source.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    const total = items.reduce((a, b) => a + b.value, 0);
    return {
      items,
      total,
      mode: useFocus ? ('minutes' as const) : ('tasks' as const),
    };
  }, [focusSessions, activeTasks]);

  // 28-day Habit Consistency Heatmap (real habitCompletions)
  const habitHeatmapCells = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const iso = addDaysIso(today, -(27 - i));
      const count = new Set(
        habitCompletions.filter((c) => c.date === iso && c.mode !== 'skipped').map((c) => c.habitId),
      ).size;
      return {
        date: iso,
        count,
        label: `${formatDate(iso)}: ${count}/${habits.length || 0} anchors`,
      };
    });
  }, [habitCompletions, habits.length, today]);

  // Domain Balance Radar (real percentages from Goals, Projects, Habits, Academics, Languages, Growth)
  const balanceRadarData = useMemo(() => {
    const goalsAvg = goals.length
      ? Math.round(goals.reduce((s, g) => s + (g.progressPercent || 0), 0) / goals.length)
      : 0;
    const projectsAvg = projects.length
      ? Math.round(projects.reduce((s, p) => s + (p.progressPercent || 0), 0) / projects.length)
      : 0;
    const skillsAvg = skillTracks.length
      ? Math.round(skillTracks.reduce((s, t) => s + (t.progressPercent || 0), 0) / skillTracks.length)
      : 0;
    const langsAvg = summary?.languages.length
      ? Math.min(
          100,
          Math.round(
            (summary.languages.reduce((s, l) => s + l.weeklyMinutes, 0) /
              Math.max(1, summary.languages.reduce((s, l) => s + (l.targetMinutesPerWeek || 60), 0))) *
              100,
          ),
        )
      : 0;
    const growthAvg = lifeSnap.growth
      ? Math.round(((lifeSnap.growth.academicPct || 0) + (lifeSnap.growth.nonAcadPct || 0)) / 2)
      : 0;

    return [
      { subject: 'Tasks', value: taskPct },
      { subject: 'Habits', value: habitPct },
      { subject: 'Goals', value: goalsAvg },
      { subject: 'Projects', value: projectsAvg },
      { subject: 'Skills', value: skillsAvg },
      { subject: 'Growth', value: growthAvg || langsAvg },
    ];
  }, [goals, projects, skillTracks, summary?.languages, lifeSnap.growth, taskPct, habitPct]);

  // Real 7-day Sleep chart data
  const sleepChartData = useMemo(() => {
    return sleepLogs.slice(-7).map((s) => ({
      day: shortDateLabel(s.date),
      hours: Number(Number(s.durationHours).toFixed(1)),
    }));
  }, [sleepLogs]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTask.trim()) return;
    await createTask({ title: quickTask.trim(), startDate: today, status: 'not_started' });
    setQuickTask('');
    pushToast('Task added to your workspace.', 'success');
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
      pushToast(err instanceof Error ? err.message : 'AI check-in unavailable right now.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const widgets = useMemo(() => mergeWithDefaults(preferences?.dashboardWidgets), [preferences?.dashboardWidgets]);
  const isVisible = (id: string) => widgets.find((w) => w.id === id)?.visible !== false;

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
  const hideSensitiveHealth = () => {
    saveWidgets(widgets.map((w) => (w.id === 'cycle' || w.id === 'health' ? { ...w, visible: false } : w)));
    pushToast('Sensitive health widgets hidden (data preserved).', 'info');
  };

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

  const fin = lifeSnap.finance;
  const finCurrency = fin?.currency === 'USD' ? '$' : fin?.currency === 'EUR' ? '€' : fin?.currency === 'GBP' ? '£' : '₹';
  const finLimit = fin?.allowance || 5000;
  const finSpent = fin?.expenses || 0;
  const finRemaining = Math.max(0, fin?.remaining ?? finLimit - finSpent);
  const finDonutData = [
    { name: 'Spent', value: Math.max(0, finSpent), color: chartTheme.primary },
    { name: 'Remaining', value: finRemaining, color: chartTheme.isDark ? '#3a2c22' : '#E4CDAF' },
  ];

  const gapClass = compact ? 'gap-4' : 'gap-5';

  return (
    <div ref={dashRef} className={compact ? 'space-y-4' : 'space-y-6'}>
      {/* HERO MASTHEAD & DAILY CHECK-IN BAND */}
      <section className={`grid grid-cols-1 xl:grid-cols-12 ${gapClass} items-stretch`}>
        {/* Art-directed Hero Welcome Card */}
        <div
          data-gsap-header
          className="xl:col-span-8 relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] min-h-[208px] flex flex-col justify-between"
        >
          <img
            src={heroStillLifeImg}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-right opacity-90 dark:opacity-28 pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#FBF6F0]/95 via-[#FBF6F0]/86 to-[#FBF6F0]/35 dark:from-[#1f0b11]/96 dark:via-[#230c13]/90 dark:to-[#230c13]/55"
          />

          <div className="relative z-10 p-6 sm:p-7 flex flex-col justify-between h-full gap-5">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-[var(--dusty-rose)] dark:text-[var(--champagne)] font-mono-num">
                {dateLabel}
                <span className="mx-2 opacity-45" aria-hidden="true">·</span>
                <span className="font-sans">Semester 4 begins {formatDate(preferences?.collegeStartDate || '2027-01-07')}</span>
              </p>
              <h1 className="font-display text-3xl sm:text-[2.35rem] font-medium tracking-tight text-[var(--heading-color)] leading-[1.12]">
                {greeting}, {profile?.displayName || 'Student'}
              </h1>
              <p className="text-[13px] sm:text-sm leading-relaxed text-[var(--text-secondary)] max-w-lg">
                {aiNote || 'Move through today with calm clarity. Focus on meaningful progress while protecting your rest.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveNav('planner')}
                className="life-btn-primary !px-4 !py-2 !text-xs whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Plan with AI
              </button>
              <button
                type="button"
                onClick={handleGenerateGreeting}
                disabled={loadingAi}
                className="life-btn-secondary !px-3.5 !py-2 !text-xs whitespace-nowrap bg-[var(--surface)]/85 backdrop-blur-sm"
              >
                {loadingAi ? 'Checking in...' : 'Daily reflection prompt'}
              </button>
              <button
                type="button"
                onClick={() => setCustomizing((c) => !c)}
                className="life-btn-secondary !px-3 !py-2 !text-xs whitespace-nowrap bg-[var(--surface)]/85 backdrop-blur-sm"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Customize
              </button>
            </div>
          </div>
        </div>

        {/* Daily Check-In + Quick Capture Deck */}
        <div
          data-gsap-stagger
          className="xl:col-span-4 surface-card rounded-2xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-medium text-[var(--heading-color)]">Daily Check-In</h2>
              <button
                type="button"
                disabled={savingCheckIn}
                onClick={() => void saveDailyCheckIn()}
                className="text-xs font-medium text-brand hover:underline"
              >
                {savingCheckIn ? 'Saving...' : 'Save'}
              </button>
            </div>
            <input
              type="text"
              value={intention}
              onChange={(e) => setIntention(e.target.value)}
              onBlur={() => void saveDailyCheckIn()}
              placeholder="What is your single intention today?"
              className="life-input !py-2 !text-xs"
            />
            <div className="flex flex-wrap items-center gap-1">
              {QUICK_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const next = checkInMood === m ? '' : m;
                    setCheckInMood(next);
                    void saveDailyCheckIn({ mood: next });
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    checkInMood === m
                      ? 'bg-brand'
                      : 'bg-[var(--surface-sunken)] text-[var(--text-secondary)] hover:text-[var(--heading-color)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-[var(--text-muted)]">Energy level</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      const next = checkInEnergy === n ? null : n;
                      setCheckInEnergy(next);
                      void saveDailyCheckIn({ energyLevel: next });
                    }}
                    className={`h-6 w-6 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
                      checkInEnergy === n
                        ? 'bg-brand'
                        : 'bg-[var(--surface-sunken)] text-[var(--text-muted)] hover:text-[var(--heading-color)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <form onSubmit={handleQuickAdd} className="pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2">
            <input
              type="text"
              value={quickTask}
              onChange={(e) => setQuickTask(e.target.value)}
              placeholder="Quick capture a task..."
              className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button type="submit" className="life-btn-secondary !py-1.5 !px-3 !text-xs shrink-0">
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>
      </section>

      {/* Widget customizer panel */}
      {customizing && (
        <div ref={customizerRef} className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-medium text-[var(--heading-color)]">Customize Dashboard</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Toggle sections or switch density. Hiding a widget never deletes your saved data.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-0.5 text-[11px]">
                {(['compact', 'expanded'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updatePreferences({ dashboardLayoutMode: mode })}
                    className={`rounded-lg px-2.5 py-1 capitalize font-medium ${
                      layoutMode === mode ? 'bg-[var(--surface)] text-[var(--heading-color)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <button type="button" onClick={hideSensitiveHealth} className="life-btn-secondary !py-1.5 !px-3 !text-[11px]">
                <Shield className="h-3.5 w-3.5" /> Hide health widgets
              </button>
              <button type="button" onClick={() => saveWidgets(DEFAULT_WIDGETS)} className="life-btn-quiet !py-1.5 !px-2.5 !text-[11px]">
                <RotateCcw className="h-3.5 w-3.5" /> Reset default
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {widgets.map((w, i) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
              >
                <span className="font-medium text-[var(--text-primary)] truncate">{w.label}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button type="button" onClick={() => moveWidget(w.id, -1)} disabled={i === 0} className="p-1 disabled:opacity-30" aria-label={`Move ${w.label} up`}>
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => moveWidget(w.id, 1)} disabled={i === widgets.length - 1} className="p-1 disabled:opacity-30" aria-label={`Move ${w.label} down`}>
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => toggleWidget(w.id)} className="p-1" aria-label={`Toggle ${w.label}`}>
                    {w.visible ? <Eye className="h-3.5 w-3.5 text-brand" /> : <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ROW 1 — EXECUTIVE DAILY KPI STRIP (5 balanced metrics) */}
      {isVisible('overview') && (
        <section className={`grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 ${gapClass}`}>
          <MetricCard
            label="Task Completion"
            value={<AnimatedNumber value={completedTasks.length} suffix={`/${activeTasks.length}`} />}
            detail={overdueTasks.length ? `${overdueTasks.length} overdue` : `${remainingTasks.length} remaining`}
            visual={<ProgressRing percent={taskPct} size={50} tone="brand" label={`${taskPct}%`} />}
            onClick={() => setActiveNav('tasks')}
          />
          <MetricCard
            label="Focus Today"
            value={<AnimatedNumber value={actualFocusHours} decimals={1} suffix="h" />}
            detail={`Daily cap ${focusCapHours}h`}
            tone="slate"
            visual={
              <div className="w-16">
                <SparklineMini data={focusSparkline} color={chartTheme.slate} height={36} />
              </div>
            }
            onClick={() => setActiveNav('analytics')}
          />
          <MetricCard
            label="Habits Logged"
            value={<AnimatedNumber value={todayHabitsDone.size} suffix={`/${habits.length}`} />}
            detail="Full or minimum wins"
            tone="sage"
            visual={<ProgressRing percent={habitPct} size={50} tone="sage" label={`${habitPct}%`} />}
            onClick={() => setActiveNav('habits')}
          />
          <MetricCard
            label="Mood & Energy"
            value={checkInMood || 'Check in'}
            detail={checkInEnergy ? `Energy ${checkInEnergy} / 5` : 'Set in Daily Check-In'}
            tone="blush"
            visual={
              <div className="flex items-end gap-1 h-9 px-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span
                    key={n}
                    className={`w-1.5 rounded-full transition-all ${
                      checkInEnergy && n <= checkInEnergy
                        ? 'bg-[var(--accent-rose)]'
                        : 'bg-[var(--border-subtle)]'
                    }`}
                    style={{ height: `${8 + n * 5}px` }}
                  />
                ))}
              </div>
            }
          />
          <MetricCard
            label="Daily Score"
            value={<AnimatedNumber value={dailyScore} suffix="%" />}
            detail={`Level ${profile?.level || 1} · ${profile?.xp || 0} XP`}
            tone="champagne"
            visual={<ProgressRing percent={dailyScore} size={50} tone="amber" label={`${dailyScore}`} />}
            onClick={() => setActiveNav('analytics')}
          />
        </section>
      )}

      {/* ROW 2 — PRODUCTIVITY COMMAND DECK (8 + 4) */}
      {(isVisible('productivity_chart') || isVisible('schedule')) && (
        <section className={`grid grid-cols-1 xl:grid-cols-12 ${gapClass} items-stretch`}>
          {isVisible('productivity_chart') && (
            <div className={isVisible('schedule') ? 'xl:col-span-8 flex' : 'xl:col-span-12 flex'}>
              <ChartCard
                className="w-full"
                eyebrow="Productivity Analytics"
                title="Focus, Tasks & Consistency"
                subtitle="Live output computed from your recorded focus sessions, completed tasks, and daily anchors"
                controls={
                  <>
                    <div className="inline-flex rounded-lg bg-[var(--surface-sunken)] p-0.5 border border-[var(--border-subtle)] text-[11px]">
                      {(
                        [
                          { id: 'stacked', label: 'Stacked' },
                          { id: 'area', label: 'Trend' },
                          { id: 'habits', label: 'Habits %' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setChartMode(m.id)}
                          className={`rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                            chartMode === m.id
                              ? 'bg-[var(--surface)] text-[var(--heading-color)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--heading-color)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <div className="inline-flex rounded-lg bg-[var(--surface-sunken)] p-0.5 border border-[var(--border-subtle)] text-[11px]">
                      {(['7d', '14d', '30d'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setChartRange(r)}
                          className={`rounded-md px-2 py-1 font-mono-num font-medium transition-colors ${
                            chartRange === r
                              ? 'bg-[var(--surface)] text-[var(--heading-color)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--heading-color)]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </>
                }
                empty={!hasProductivityData}
                emptyTitle="Your productivity curve begins with one session"
                emptyDescription="Start a focus timer, complete a task, or log a habit anchor to visualize your daily momentum."
                emptyActionLabel="Start focus timer"
                onEmptyAction={() => openFocusTimer(null)}
                heightClass="h-72"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-num">
                      {productivitySeries.reduce((a, b) => a + Number(b.focusMins), 0)} min focused ·{' '}
                      {productivitySeries.reduce((a, b) => a + Number(b.tasksDone), 0)} tasks completed
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveNav('analytics')}
                      className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                    >
                      Open full analytics <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                }
              >
                {chartMode === 'stacked' ? (
                  <EditorialStackedBarChart
                    data={productivitySeries}
                    xKey="label"
                    heightClass="h-72"
                    series={[
                      { key: 'tasksDone', label: 'Tasks done', color: chartTheme.primary },
                      { key: 'habitsLogged', label: 'Habits logged', color: chartTheme.sage },
                      { key: 'focusHours', label: 'Focus (h)', color: chartTheme.slate },
                    ]}
                  />
                ) : chartMode === 'area' ? (
                  <EditorialAreaChart
                    data={productivitySeries}
                    xKey="label"
                    heightClass="h-72"
                    series={[
                      { key: 'activityScore', label: 'Activity index', color: chartTheme.primary },
                      { key: 'focusMins', label: 'Focus minutes', color: chartTheme.terracotta },
                    ]}
                  />
                ) : (
                  <EditorialLineChart
                    data={productivitySeries}
                    xKey="label"
                    heightClass="h-72"
                    unit="%"
                    yDomain={[0, 100]}
                    series={[{ key: 'habitPct', label: 'Habit consistency', color: chartTheme.sage }]}
                  />
                )}
              </ChartCard>
            </div>
          )}

          {isVisible('schedule') && (
            <section className={`${isVisible('productivity_chart') ? 'xl:col-span-4' : 'xl:col-span-12'} surface-card rounded-2xl p-5 flex flex-col gap-4`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Schedule</h2>
                  <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{formatDate(selectedCalDate)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNav('calendar')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> Calendar
                </button>
              </div>

              <EditorialMiniCalendar
                selectedDate={selectedCalDate}
                onSelectDate={setSelectedCalDate}
                markedDates={markedDates}
              />

              <div className="border-t border-[var(--border-subtle)] pt-3 flex-1 overflow-y-auto max-h-[210px]">
                <EditorialTimeline
                  items={selectedDayEvents}
                  onToggle={(item) => updateEvent(item.id, { completed: !item.completed })}
                  emptyText="No blocks scheduled on this date."
                />
              </div>
            </section>
          )}
        </section>
      )}

      {/* ROW 3 — PRIORITIES, CATEGORY DONUT & HABIT HEATMAP (4 + 4 + 4) */}
      {(isVisible('priorities') || isVisible('category_mix') || isVisible('habits')) && (
        <section className={`grid grid-cols-1 lg:grid-cols-12 ${gapClass} items-stretch`}>
          {isVisible('priorities') && (
            <section className="lg:col-span-4 surface-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Today&apos;s Priorities</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">Top focus items to move forward</p>
                  </div>
                  <button type="button" onClick={() => setActiveNav('tasks')} className="text-xs font-medium text-brand hover:underline">
                    All ({remainingTasks.length})
                  </button>
                </div>

                {topPriorities.length === 0 ? (
                  <ChartEmptyState
                    compact
                    title="All priorities cleared"
                    description="Capture a new task above or enjoy protected rest time."
                    actionLabel="Open Tasks"
                    onAction={() => setActiveNav('tasks')}
                  />
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {topPriorities.map((t, i) => (
                      <li key={t.id} className="py-2.5 flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => updateTask(t.id, { status: 'completed' })}
                            aria-label={`Complete ${t.title}`}
                            className="mt-0.5 h-4.5 w-4.5 rounded-full border border-[var(--border-strong)] flex items-center justify-center text-transparent hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] shrink-0 transition-colors"
                          >
                            <Check className="h-2.5 w-2.5" />
                          </button>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-[var(--heading-color)] truncate">
                              <span className="font-mono-num text-[var(--text-muted)] mr-1">{i + 1}.</span>
                              {t.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] capitalize">
                              {t.priority}
                              {t.deadline ? ` · Due ${formatDate(t.deadline)}` : ''}
                              {t.estimatedMinutes ? ` · ${t.estimatedMinutes}m` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openFocusTimer(t.id)}
                          aria-label={`Focus on ${t.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-brand shrink-0"
                        >
                          <Timer className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="button"
                onClick={() => openFocusTimer(topPriorities[0]?.id || null)}
                className="life-btn-secondary w-full !py-2 !text-xs"
              >
                <Clock className="h-3.5 w-3.5" /> Start focused session
              </button>
            </section>
          )}

          {isVisible('category_mix') && (
            <ChartCard
              className="lg:col-span-4"
              title="Activity Mix"
              subtitle={categoryMix.mode === 'minutes' ? 'Focus minutes by category' : 'Active tasks by category'}
              empty={categoryMix.items.length === 0}
              emptyTitle="No category activity yet"
              emptyDescription="Add tasks or run a focus session to see where your attention goes."
              emptyActionLabel="Add task"
              onEmptyAction={() => setActiveNav('tasks')}
            >
              <EditorialDonutChart
                data={categoryMix.items}
                centerValue={categoryMix.mode === 'minutes' ? `${Math.round(categoryMix.total / 60 * 10) / 10}h` : categoryMix.total}
                centerLabel={categoryMix.mode === 'minutes' ? 'focused' : 'tasks'}
                unit={categoryMix.mode === 'minutes' ? 'm' : ''}
                horizontalLegend
                heightClass="h-44"
              />
            </ChartCard>
          )}

          {isVisible('habits') && (
            <section className="lg:col-span-4 surface-card editorial-sage rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Habit Consistency</h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">Last 28 days of daily anchors</p>
                </div>
                <button type="button" onClick={() => setActiveNav('habits')} className="text-xs font-medium text-brand hover:underline">
                  Routines
                </button>
              </div>

              <EditorialHeatmap
                cells={habitHeatmapCells}
                maxCount={Math.max(1, habits.length)}
                columnsClass="grid-cols-7"
              />

              <ul className="divide-y divide-[var(--border-subtle)] pt-1 border-t border-[var(--border-subtle)]">
                {habits.slice(0, 3).map((h) => {
                  const mode = habitCompletionMode.get(h.id);
                  return (
                    <li key={h.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--heading-color)] truncate">{h.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => logHabit(h.id, 'skipped')}
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            mode === 'skipped' ? 'bg-[var(--surface)] font-medium' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          Rest
                        </button>
                        <button
                          type="button"
                          onClick={() => logHabit(h.id, 'minimum')}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                            mode === 'minimum' ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]' : 'bg-[var(--surface)]/70 text-[var(--text-secondary)]'
                          }`}
                        >
                          Min
                        </button>
                        <button
                          type="button"
                          onClick={() => logHabit(h.id, 'full')}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                            mode === 'full' ? 'bg-brand' : 'border border-[var(--border-strong)] bg-[var(--surface)]/65 text-[var(--heading-color)]'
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
          )}
        </section>
      )}

      {/* ROW 4 — GOALS, PROJECTS, RADAR & HEALTH / SLEEP / CYCLE (7 + 5) */}
      {(isVisible('goals') || isVisible('health')) && (
        <section className={`grid grid-cols-1 xl:grid-cols-12 ${gapClass} items-stretch`}>
          {isVisible('goals') && (
            <section className={`${isVisible('health') ? 'xl:col-span-7' : 'xl:col-span-12'} surface-card rounded-2xl p-5 flex flex-col gap-5`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="life-kicker">Vision & Execution</p>
                  <h2 className="font-display text-lg font-medium text-[var(--heading-color)]">
                    Goals, Active Projects & Life Balance
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <button type="button" onClick={() => setActiveNav('projects')} className="text-[var(--text-secondary)] hover:text-brand">Projects</button>
                  <button type="button" onClick={() => setActiveNav('growth')} className="text-brand font-medium hover:underline">Growth</button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center flex-1">
                <div className="md:col-span-5">
                  <EditorialRadarChart data={balanceRadarData} primaryLabel="Progress" heightClass="h-56" />
                </div>

                <div className="md:col-span-7 space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--heading-color)]">Active Goals</span>
                      <span className="font-mono-num text-[var(--text-muted)]">{goals.length}</span>
                    </div>
                    {goals.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">Add goals in Your Year or Analytics to track progress.</p>
                    ) : (
                      goals.slice(0, 3).map((g) => (
                        <div key={g.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="truncate text-[var(--text-primary)]">{g.title}</span>
                            <span className="font-mono-num text-[var(--text-muted)] shrink-0">{g.progressPercent}%</span>
                          </div>
                          <ProgressBar percent={g.progressPercent} tone="lavender" />
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveNav('projects')}
                      className="rounded-xl p-3 bg-[var(--card-slate)] border border-[var(--card-slate-border)] text-left hover:border-[var(--editorial-slate)] transition-colors"
                    >
                      <p className="text-[11px] text-[var(--text-muted)]">Active Projects</p>
                      <p className="font-mono-num text-lg font-semibold text-[var(--heading-color)] mt-0.5">{projects.length}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {projects[0]?.name || `${summary?.github.trackedReposCount ?? 0} GitHub repos`}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveNav('reading')}
                      className="rounded-xl p-3 bg-[var(--card-lavender)] border border-[var(--card-lavender-border)] text-left hover:border-[var(--editorial-lavender)] transition-colors"
                    >
                      <p className="text-[11px] text-[var(--text-muted)]">Books & Languages</p>
                      <p className="font-mono-num text-lg font-semibold text-[var(--heading-color)] mt-0.5">
                        {lifeSnap.reading?.completedYear ?? 0}/{lifeSnap.reading?.annualTarget ?? 12} books
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {languageTracks.length} languages · {lifeSnap.growth?.totalHours ?? 0}h growth
                      </p>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {isVisible('health') && (
            <section className={`${isVisible('goals') ? 'xl:col-span-5' : 'xl:col-span-12'} flex flex-col ${gapClass}`}>
              <div className="surface-card rounded-2xl p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Health & Sleep</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">7-day recovery trend & today&apos;s intake</p>
                  </div>
                  <button type="button" onClick={() => openHealthTab('overview')} className="text-xs font-medium text-brand hover:underline">
                    Open Health
                  </button>
                </div>

                {sleepChartData.length > 0 ? (
                  <EditorialLineChart
                    data={sleepChartData}
                    xKey="day"
                    heightClass="h-32"
                    unit="h"
                    showLegend={false}
                    series={[{ key: 'hours', label: 'Sleep', color: chartTheme.sage }]}
                  />
                ) : (
                  <p className="text-xs text-[var(--text-muted)] py-3">Log sleep hours in Health to reveal your 7-day trend.</p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">Calories</p>
                    <p className="font-mono-num font-semibold text-sm text-[var(--heading-color)]">{summary?.nutrition.consumedCalories ?? 0}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">{summary?.nutrition.waterMl ?? 0} ml</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">Sleep avg</p>
                    <p className="font-mono-num font-semibold text-sm text-[var(--heading-color)]">{avgSleep ? `${avgSleep}h` : '—'}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">Bed {preferences?.bedTime || '23:00'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">Weight</p>
                    <p className="font-mono-num font-semibold text-sm text-[var(--heading-color)]">{latestWeight ? `${latestWeight.weightKg} kg` : '—'}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">Private</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">Activity</p>
                    <p className="font-mono-num font-semibold text-sm text-[var(--heading-color)]">{latestWorkout ? `${latestWorkout.durationMinutes}m` : '—'}</p>
                    <p className="text-[10px] text-[var(--text-muted)] truncate">{latestWorkout?.exerciseType || 'None logged'}</p>
                  </div>
                </div>
              </div>

              {isVisible('cycle') && cycle?.showDashboardWidget !== false && (
                <div className="surface-card editorial-blush rounded-2xl p-4">
                  {sensitiveLocked ? (
                    <PrivacyLockCard title="Personal check-in" compact />
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Droplets className="h-4 w-4 text-[var(--accent-rose)] shrink-0" />
                          <span className="font-display text-sm font-medium text-[var(--heading-color)]">Cycle Overview</span>
                        </div>
                        <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono-num text-lg font-semibold text-[var(--heading-color)]">
                          {cycle?.currentCycleDay ? `Day ${cycle.currentCycleDay}` : 'Not set'}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {cycle?.predictedNextPeriodStart
                            ? `Next est. ${formatDate(cycle.predictedNextPeriodStart)}`
                            : 'Private tracking'}
                        </span>
                      </div>
                      <ProgressBar percent={cycleProgressPct} tone="rose" />
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setQuickCycleOpen(true)}
                          className="flex-1 rounded-lg bg-brand/12 border border-brand/25 py-1.5 text-[11px] font-medium text-brand hover:bg-brand/18"
                        >
                          Quick log
                        </button>
                        <button
                          type="button"
                          onClick={() => openHealthTab('cycle')}
                          className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)]/70 py-1.5 text-[11px] font-medium text-[var(--heading-color)] hover:bg-[var(--surface)]"
                        >
                          Open tracker
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </section>
      )}

      {/* TODAY'S ROUTINE (full editorial width when enabled) */}
      {isVisible('today_routine') && (
        <section className="surface-card editorial-sage rounded-2xl overflow-hidden">
          <TodayRoutineWidget compact={compact} cardPad="p-5" />
        </section>
      )}

      {/* ROW 5 — FINANCE, DEADLINES / CHALLENGES & JOURNAL REFLECTION (4 + 4 + 4) */}
      {(isVisible('finance_summary') || isVisible('deadlines') || isVisible('journal')) && (
        <section className={`grid grid-cols-1 lg:grid-cols-12 ${gapClass} items-stretch`}>
          {isVisible('finance_summary') && (
            <section className="lg:col-span-4 surface-card editorial-champagne rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[var(--accent-amber)]" />
                  <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Monthly Finance</h2>
                </div>
                <button type="button" onClick={() => setActiveNav('finance')} className="text-xs font-medium text-brand hover:underline">
                  Open
                </button>
              </div>

              <EditorialDonutChart
                data={finDonutData}
                centerValue={`${finCurrency}${Math.round(finSpent).toLocaleString('en-IN')}`}
                centerLabel={`of ${finCurrency}${Math.round(finLimit).toLocaleString('en-IN')}`}
                valueFormatter={(v) => `${finCurrency}${Math.round(v).toLocaleString('en-IN')}`}
                heightClass="h-40"
              />

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Remaining</p>
                  <p className="font-mono-num font-semibold text-sm text-[var(--heading-color)]">
                    {finCurrency}{Math.round(finRemaining).toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">Savings target</p>
                  <p className="font-mono-num font-semibold text-sm text-[var(--heading-color)]">
                    {finCurrency}{fin?.savingsTarget ?? 750}
                  </p>
                </div>
              </div>
            </section>
          )}

          {isVisible('deadlines') && (
            <section className="lg:col-span-4 surface-card editorial-slate rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Deadlines & Sprints</h2>
                  <button type="button" onClick={() => setActiveNav('challenges')} className="text-xs font-medium text-brand hover:underline">
                    Challenges
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  {summary?.academics.upcomingExams.slice(0, 2).map((ex) => (
                    <div key={ex.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--heading-color)]">{ex.title}</span>
                      <span className="font-mono-num text-[var(--accent-amber)] shrink-0">{formatDate(ex.examDate)}</span>
                    </div>
                  ))}
                  {summary?.academics.dueSoonAssignments.slice(0, 2).map((asgn) => (
                    <div key={asgn.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[var(--text-primary)]">{asgn.title}</span>
                      <span className="font-mono-num text-[var(--text-muted)] shrink-0">
                        {asgn.dueDate ? formatDate(asgn.dueDate) : 'Open'}
                      </span>
                    </div>
                  ))}
                  {lifeSnap.expansion?.challenges.slice(0, 2).map((ch) => {
                    const pct = ch.durationDays > 0 ? Math.min(100, Math.round((ch.completedDaysCount / ch.durationDays) * 100)) : 0;
                    return (
                      <div key={ch.id} className="space-y-1 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate flex items-center gap-1.5 text-[var(--heading-color)] font-medium">
                            <Flame className="h-3.5 w-3.5 text-[var(--accent-amber)] shrink-0" />
                            {ch.title}
                          </span>
                          <span className="font-mono-num text-[var(--text-muted)] shrink-0">{ch.currentStreak}d</span>
                        </div>
                        <ProgressBar percent={pct} tone="terracotta" />
                      </div>
                    );
                  })}
                  {!summary?.academics.upcomingExams.length &&
                    !summary?.academics.dueSoonAssignments.length &&
                    !lifeSnap.expansion?.challenges.length && (
                      <p className="text-xs text-[var(--text-muted)] py-3">
                        No urgent deadlines or active challenges right now.
                      </p>
                    )}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <button type="button" onClick={() => setActiveNav('people')} className="inline-flex items-center gap-1 hover:text-brand">
                  <Users className="h-3.5 w-3.5" /> People ({lifeSnap.expansion?.reminders.upcomingBirthdays.length ?? 0})
                </button>
                <button type="button" onClick={() => setActiveNav('travel')} className="inline-flex items-center gap-1 hover:text-brand">
                  <Plane className="h-3.5 w-3.5" /> Travel ({lifeSnap.expansion?.travel.length ?? 0})
                </button>
              </div>
            </section>
          )}

          {isVisible('journal') && (
            <section className="lg:col-span-4 surface-card editorial-lavender rounded-2xl p-5 flex flex-col justify-between gap-4">
              {sensitiveLocked ? (
                <PrivacyLockCard title="Private reflection" compact />
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[var(--dusty-rose)] dark:text-[var(--blush-pink)]" />
                      <h2 className="font-display text-[17px] font-medium text-[var(--heading-color)]">Journal & Reflection</h2>
                    </div>
                    <button type="button" onClick={() => setActiveNav('journal')} className="text-xs font-medium text-brand hover:underline">
                      Write
                    </button>
                  </div>

                  {latestJournal ? (
                    <blockquote className="space-y-2 flex-1">
                      <p className="font-display text-[15px] leading-relaxed text-[var(--heading-color)] line-clamp-4">
                        &ldquo;{latestJournal.highlights || latestJournal.content || 'Private reflection saved.'}&rdquo;
                      </p>
                      <footer className="text-[11px] text-[var(--text-muted)] font-mono-num">
                        {formatDate(latestJournal.date)} · {latestJournal.mood || 'Reflection'}
                      </footer>
                    </blockquote>
                  ) : (
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] flex-1">
                      Take two quiet minutes at day&apos;s end to record what went well, what felt heavy, and what can wait until tomorrow.
                    </p>
                  )}

                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                    <button type="button" onClick={() => setActiveNav('vision')} className="text-[var(--text-secondary)] hover:text-brand">
                      {lifeSnap.expansion?.vision.wordOfYear
                        ? `2027 Word: ${lifeSnap.expansion.vision.wordOfYear}`
                        : 'Set annual vision'}
                    </button>
                    <button type="button" onClick={() => setActiveNav('reset')} className="text-brand font-medium hover:underline">
                      Weekly reset
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
        </section>
      )}

      {/* Inline Compact Cycle Quick Log Modal */}
      {quickCycleOpen && (
        <div ref={qcBackdropRef} className="fixed inset-0 z-50 flex items-center justify-center bg-[#22080f]/55 backdrop-blur-[2px] p-4">
          <div ref={qcPanelRef} className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-medium text-[var(--heading-color)]">Quick cycle check-in</h3>
                <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{formatDate(today)}</p>
              </div>
              <button type="button" onClick={() => setQuickCycleOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--heading-color)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Bleeding flow</p>
              <div className="flex flex-wrap gap-1.5">
                {(['none', 'spotting', 'light', 'medium', 'heavy'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setQcFlow(f)}
                    className={`rounded-lg px-2.5 py-1 text-xs capitalize border ${
                      qcFlow === f
                        ? 'bg-[var(--accent-rose-soft)] border-[var(--accent-rose)] text-[var(--accent-rose)] font-medium'
                        : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Mood</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQcMood(qcMood === m ? '' : m)}
                    className={`rounded-lg px-2.5 py-1 text-xs border ${
                      qcMood === m ? 'bg-brand border-transparent' : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Energy (1–5)</p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQcEnergy(qcEnergy === n ? null : n)}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-mono-num border ${
                      qcEnergy === n ? 'bg-brand border-transparent' : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setQuickCycleOpen(false)} className="life-btn-secondary !py-1.5 !px-3 !text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={savingQc}
                onClick={() => void saveQuickCycleLog()}
                className="life-btn-primary !py-1.5 !px-4 !text-xs disabled:opacity-60"
              >
                {savingQc ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
