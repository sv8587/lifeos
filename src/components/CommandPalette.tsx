import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckSquare,
  Compass,
  Download,
  Droplets,
  FileText,
  Flame,
  FolderKanban,
  GraduationCap,
  Heart,
  Home,
  Languages,
  LayoutDashboard,
  Library,
  Lock,
  Moon,
  Plane,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Unlock,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import type { NavSection } from '../types';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput, TimeInput } from './ui/DateTimeInputs';
import { runReminderEvaluationNow } from './ReminderEngine';
import { useModalMotion } from './ui/MotionPrimitives';

type PaletteTab = 'search' | 'capture';
type CaptureKind = 'task' | 'event' | 'habit' | 'water' | 'checkin' | 'note';

interface ActionItem {
  id: string;
  group: string;
  label: string;
  sublabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  run: () => void | Promise<void>;
}

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const initialMode = useAppStore((s) => s.commandPaletteMode);
  const close = useAppStore((s) => s.closeCommandPalette);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openHealthTab = useAppStore((s) => s.openHealthTab);
  const openFocusTimer = useAppStore((s) => s.openFocusTimer);
  const updatePreferences = useAppStore((s) => s.updatePreferences);
  const preferences = useAppStore((s) => s.preferences);
  const tasks = useAppStore((s) => s.tasks);
  const goals = useAppStore((s) => s.goals);
  const projects = useAppStore((s) => s.projects);
  const habits = useAppStore((s) => s.habits);
  const journalEntries = useAppStore((s) => s.journalEntries);
  const createTask = useAppStore((s) => s.createTask);
  const createEvent = useAppStore((s) => s.createEvent);
  const logHabit = useAppStore((s) => s.logHabit);
  const pushToast = useAppStore((s) => s.pushToast);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const sensitiveUnlocked = useAppStore((s) => s.sensitiveUnlocked);
  const openUnlockModal = useAppStore((s) => s.openUnlockModal);
  const lockSensitive = useAppStore((s) => s.lockSensitive);

  const [tab, setTab] = useState<PaletteTab>(initialMode);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [captureKind, setCaptureKind] = useState<CaptureKind>('task');
  const [saving, setSaving] = useState(false);

  // Quick capture states
  const today = getTodayIsoIst();
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [taskDue, setTaskDue] = useState(today);

  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(today);
  const [evStart, setEvStart] = useState('18:00');
  const [evEnd, setEvEnd] = useState('19:00');

  const [habitId, setHabitId] = useState('');
  const [waterMl, setWaterMl] = useState(250);

  const [checkinIntention, setCheckinIntention] = useState('');
  const [checkinMood, setCheckinMood] = useState('calm');
  const [checkinEnergy, setCheckinEnergy] = useState(3);

  const [noteText, setNoteText] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useModalMotion(open, panelRef, backdropRef);
  const sensitiveVisible = !privacyLockEnabled || sensitiveUnlocked;

  useEffect(() => {
    if (open) {
      setTab(initialMode);
      setQuery('');
      setSelectedIndex(0);
      if (!habitId && habits[0]?.id) setHabitId(habits[0].id);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open, initialMode, habits, habitId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const items = useMemo<ActionItem[]>(() => {
    const go = (nav: NavSection) => () => {
      setActiveNav(nav);
      close();
    };

    const navItems: ActionItem[] = [
      { id: 'nav-dashboard', group: 'Modules', label: 'Dashboard', icon: LayoutDashboard, run: go('dashboard') },
      { id: 'nav-planner', group: 'Modules', label: 'AI Planner', icon: Compass, run: go('planner') },
      { id: 'nav-calendar', group: 'Modules', label: 'Calendar', icon: CalendarDays, run: go('calendar') },
      { id: 'nav-tasks', group: 'Modules', label: 'Tasks', icon: CheckSquare, run: go('tasks') },
      { id: 'nav-notes', group: 'Modules', label: 'Notes', keywords: 'docs ideas drafts folders', icon: FileText, run: go('notes') },
      { id: 'nav-reset', group: 'Modules', label: 'Reset', keywords: 'weekly monthly seasonal emergency review', icon: RotateCcw, run: go('reset') },
      { id: 'nav-vision', group: 'Modules', label: 'Your Year', keywords: 'annual vision pillars milestones word of year', icon: Sparkles, run: go('vision') },
      { id: 'nav-bucket-list', group: 'Modules', label: 'Bucket List', keywords: 'dreams experiences adventures', icon: Compass, run: go('bucket_list') },
      { id: 'nav-challenges', group: 'Modules', label: 'Challenges', keywords: '30 day 75 streak habits', icon: Flame, run: go('challenges') },
      { id: 'nav-library', group: 'Modules', label: 'Library', keywords: 'articles videos courses papers podcasts pdf', icon: Bookmark, run: go('library') },
      { id: 'nav-academics', group: 'Modules', label: 'Academics', icon: GraduationCap, run: go('academics') },
      { id: 'nav-career', group: 'Modules', label: 'Career & Skills', keywords: 'dsa practice interview', icon: Briefcase, run: go('career') },
      { id: 'nav-growth', group: 'Modules', label: 'Skills & Growth', keywords: 'monthly tracks 2027 enrichment curriculum', icon: TrendingUp, run: go('growth') },
      { id: 'nav-projects', group: 'Modules', label: 'Projects', keywords: 'github commits pr', icon: FolderKanban, run: go('projects') },
      { id: 'nav-reading', group: 'Modules', label: 'Books & Reading', keywords: 'library bookshelf quotes open library', icon: Library, run: go('reading') },
      { id: 'nav-finance', group: 'Modules', label: 'Money & Finance', keywords: 'budget expenses income savings inr', icon: Wallet, run: go('finance') },
      { id: 'nav-travel', group: 'Modules', label: 'Travel', keywords: 'trips itinerary packing flights', icon: Plane, run: go('travel') },
      { id: 'nav-household', group: 'Modules', label: 'Household', keywords: 'chores supplies bills maintenance appliances', icon: Home, run: go('household') },
      { id: 'nav-people', group: 'Modules', label: 'People', keywords: 'crm contacts birthdays friends family gifts', icon: Users, run: go('people') },
      { id: 'nav-health', group: 'Modules', label: 'Health & Fitness', icon: Activity, run: go('health') },
      { id: 'nav-nutrition', group: 'Modules', label: 'Nutrition & Meals', keywords: 'calories protein water mess', icon: Droplets, run: () => { openHealthTab('nutrition'); close(); } },
      { id: 'nav-cycle', group: 'Modules', label: sensitiveVisible ? 'Cycle & Period' : 'Personal check-in', keywords: 'period tracker cycle private', icon: sensitiveVisible ? Heart : Lock, run: () => { openHealthTab('cycle'); close(); } },
      { id: 'nav-habits', group: 'Modules', label: 'Habits & Care', keywords: 'skincare haircare yoga routine', icon: Heart, run: go('habits') },
      { id: 'nav-languages', group: 'Modules', label: 'Languages', keywords: 'french tamil sanskrit german spanish', icon: Languages, run: go('languages') },
      { id: 'nav-journal', group: 'Modules', label: sensitiveVisible ? 'Journal' : 'Private journal (Locked)', keywords: 'reflection diary', icon: sensitiveVisible ? BookOpen : Lock, run: go('journal') },
      { id: 'nav-analytics', group: 'Modules', label: 'Analytics', keywords: 'trends charts insights', icon: BarChart3, run: go('analytics') },
      { id: 'nav-settings', group: 'Modules', label: 'Settings', keywords: 'theme privacy lock notifications backup', icon: Settings, run: go('settings') },
    ];

    const quickActions: ActionItem[] = [
      { id: 'act-capture', group: 'Quick actions', label: 'Quick log item...', keywords: 'add task event water habit', icon: Plus, run: () => setTab('capture') },
      { id: 'act-focus', group: 'Quick actions', label: 'Start Focus Timer', icon: Timer, run: () => { openFocusTimer(null); close(); } },
      { id: 'act-reminders', group: 'Quick actions', label: 'Check reminders now', icon: Bell, run: async () => { close(); await runReminderEvaluationNow({ silent: false }); } },
      {
        id: 'act-theme',
        group: 'Quick actions',
        label: preferences?.themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        icon: preferences?.themeMode === 'dark' ? Sun : Moon,
        run: () => {
          void updatePreferences({ themeMode: preferences?.themeMode === 'dark' ? 'light' : 'dark' });
          close();
        },
      },
      ...(privacyLockEnabled
        ? [
            sensitiveUnlocked
              ? { id: 'act-lock', group: 'Quick actions', label: 'Lock private modules', icon: Lock, run: () => { lockSensitive(); pushToast('Private modules locked.', 'info'); close(); } }
              : { id: 'act-unlock', group: 'Quick actions', label: 'Unlock private modules (PIN)', icon: Unlock, run: () => { close(); openUnlockModal(); } },
          ]
        : []),
      {
        id: 'act-export',
        group: 'Quick actions',
        label: 'Export full workspace backup',
        icon: Download,
        run: async () => {
          close();
          const res = await authFetch('/api/export?scope=all');
          if (!res.ok) {
            pushToast('Could not export backup.', 'error');
            return;
          }
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `lifeos-backup-${today}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          pushToast('Backup downloaded.', 'success');
        },
      },
    ];

    const q = query.trim().toLowerCase();
    const recordItems: ActionItem[] = [];

    if (q.length > 0) {
      tasks
        .filter((t) => t.title.toLowerCase().includes(q))
        .slice(0, 5)
        .forEach((t) =>
          recordItems.push({
            id: `task-${t.id}`,
            group: 'Tasks',
            label: t.title,
            sublabel: `${t.status.replace('_', ' ')}${t.deadline ? ` · due ${formatDate(t.deadline)}` : ''}`,
            icon: CheckSquare,
            run: go('tasks'),
          }),
        );

      goals
        .filter((g) => g.title.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((g) =>
          recordItems.push({
            id: `goal-${g.id}`,
            group: 'Goals',
            label: g.title,
            sublabel: `${g.progressPercent}% complete`,
            icon: Target,
            run: go('dashboard'),
          }),
        );

      projects
        .filter((p) => p.name.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((p) =>
          recordItems.push({
            id: `proj-${p.id}`,
            group: 'Projects',
            label: p.name,
            sublabel: p.status,
            icon: FolderKanban,
            run: go('projects'),
          }),
        );

      habits
        .filter((h) => h.title.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((h) =>
          recordItems.push({
            id: `hab-${h.id}`,
            group: 'Habits',
            label: `Log habit: ${h.title}`,
            sublabel: 'Marks completed today',
            icon: Heart,
            run: async () => {
              await logHabit(h.id, 'full', today);
              pushToast(`Logged ${h.title}.`, 'success');
              close();
            },
          }),
        );

      // Strictly respect privacy lock: NEVER surface journal entries in search while locked
      if (sensitiveVisible) {
        journalEntries
          .filter(
            (j) =>
              (j.highlights || '').toLowerCase().includes(q) ||
              (j.content || '').toLowerCase().includes(q) ||
              (j.date || '').includes(q),
          )
          .slice(0, 3)
          .forEach((j) =>
            recordItems.push({
              id: `jrn-${j.id}`,
              group: 'Journal',
              label: j.highlights || j.content.slice(0, 60) || `Reflection (${formatDate(j.date)})`,
              sublabel: formatDate(j.date),
              icon: BookOpen,
              run: go('journal'),
            }),
          );
      }
    }

    const base = [...quickActions, ...navItems];
    if (!q) return base;

    const filteredBase = base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.keywords || '').toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
    return [...recordItems, ...filteredBase];
  }, [
    query,
    tasks,
    goals,
    projects,
    habits,
    journalEntries,
    preferences?.themeMode,
    privacyLockEnabled,
    sensitiveUnlocked,
    sensitiveVisible,
    today,
    setActiveNav,
    openHealthTab,
    openFocusTimer,
    updatePreferences,
    logHabit,
    lockSensitive,
    openUnlockModal,
    pushToast,
    close,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, tab]);

  if (!open) return null;

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      void items[selectedIndex].run();
    }
  };

  const handleQuickCaptureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (captureKind === 'task') {
        if (!taskTitle.trim()) return;
        await createTask({ title: taskTitle.trim(), priority: taskPriority, deadline: taskDue || null });
        pushToast('Task added.', 'success');
        setTaskTitle('');
        close();
      } else if (captureKind === 'event') {
        if (!evTitle.trim()) return;
        await createEvent({ title: evTitle.trim(), date: evDate, startTime: evStart, endTime: evEnd });
        pushToast('Event scheduled.', 'success');
        setEvTitle('');
        close();
      } else if (captureKind === 'habit') {
        if (!habitId) return;
        await logHabit(habitId, 'full', today);
        pushToast('Habit logged for today.', 'success');
        close();
      } else if (captureKind === 'water') {
        const res = await authFetch('/api/nutrition/hydration', {
          method: 'POST',
          body: JSON.stringify({ amountMl: waterMl, date: today, containerLabel: 'Quick log' }),
        });
        if (!res.ok) throw new Error();
        pushToast(`Logged ${waterMl} ml water.`, 'success');
        close();
      } else if (captureKind === 'checkin') {
        const res = await authFetch('/api/daily-checkin', {
          method: 'PUT',
          body: JSON.stringify({
            date: today,
            intention: checkinIntention.trim(),
            mood: checkinMood,
            energyLevel: checkinEnergy,
          }),
        });
        if (!res.ok) throw new Error();
        pushToast('Daily check-in saved.', 'success');
        setCheckinIntention('');
        close();
      } else if (captureKind === 'note') {
        if (!sensitiveVisible) {
          close();
          openUnlockModal();
          return;
        }
        if (!noteText.trim()) return;
        const res = await authFetch('/api/journal', {
          method: 'POST',
          body: JSON.stringify({
            date: today,
            entryType: 'daily',
            mood: checkinMood,
            energyLevel: checkinEnergy,
            content: noteText.trim(),
          }),
        });
        if (!res.ok) throw new Error();
        pushToast('Private note saved to journal.', 'success');
        setNoteText('');
        close();
      }
    } catch {
      pushToast('Could not save item right now.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={backdropRef} className="fixed inset-0 z-[60] flex items-start justify-center pt-[10vh] px-4 bg-black/45 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={close} />
      <div ref={panelRef} className="relative w-full max-w-xl rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden">
        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2 gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[var(--surface-sunken)] p-0.5">
            <button
              type="button"
              onClick={() => setTab('search')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === 'search' ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              Jump & search
            </button>
            <button
              type="button"
              onClick={() => setTab('capture')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === 'capture' ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Quick capture
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[10px] font-mono-num text-[var(--text-muted)]">Esc to close</span>
            <button type="button" onClick={close} aria-label="Close palette" className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-md">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {tab === 'search' ? (
          <div>
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-stone-100 dark:border-stone-800/80">
              <Search className="h-4 w-4 text-stone-400 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleListKeyDown}
                placeholder="Jump to a module, task, habit, or action..."
                className="w-full bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
              />
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {items.length === 0 ? (
                <p className="py-8 text-center text-xs text-stone-500">No matches found.</p>
              ) : (
                items.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => void item.run()}
                      className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-50'
                          : 'text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 text-brand shrink-0" />
                        <span className="min-w-0">
                          <span className="block font-medium truncate">{item.label}</span>
                          {item.sublabel && (
                            <span className="block text-[11px] text-stone-500 truncate">{item.sublabel}</span>
                          )}
                        </span>
                      </span>
                      <span className="text-[10px] text-stone-400 shrink-0">{item.group}</span>
                    </button>
                  );
                })
              )}
            </div>
            {!sensitiveVisible && (
              <div className="border-t border-stone-100 dark:border-stone-800 px-4 py-2 flex items-center justify-between text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3 w-3" /> Private cycle and journal results are hidden while locked.
                </span>
                <button type="button" onClick={() => { close(); openUnlockModal(); }} className="text-brand font-medium hover:underline">
                  Unlock
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleQuickCaptureSubmit} className="p-4 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'task', label: 'Task' },
                  { id: 'event', label: 'Event' },
                  { id: 'habit', label: 'Habit' },
                  { id: 'water', label: 'Water' },
                  { id: 'checkin', label: 'Check-in' },
                  { id: 'note', label: sensitiveVisible ? 'Journal note' : 'Locked note' },
                ] as Array<{ id: CaptureKind; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCaptureKind(opt.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    captureKind === opt.id
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {captureKind === 'task' && (
              <div className="space-y-3">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="What needs to get done?"
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as 'high' | 'medium' | 'low')}
                    className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                  >
                    <option value="high">High priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="low">Low priority</option>
                  </select>
                  <DateInput
                    value={taskDue}
                    onChange={setTaskDue}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            )}

            {captureKind === 'event' && (
              <div className="space-y-3">
                <input
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event title"
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
                />
                <div className="grid grid-cols-3 gap-2">
                  <DateInput
                    value={evDate}
                    onChange={setEvDate}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                  />
                  <TimeInput
                    value={evStart}
                    onChange={setEvStart}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                  />
                  <TimeInput
                    value={evEnd}
                    onChange={setEvEnd}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            )}

            {captureKind === 'habit' && (
              <div className="space-y-2">
                {habits.length === 0 ? (
                  <p className="text-xs text-stone-500">No habits configured yet. Add one in Habits & Care.</p>
                ) : (
                  <select
                    value={habitId}
                    onChange={(e) => setHabitId(e.target.value)}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
                  >
                    {habits.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {captureKind === 'water' && (
              <div className="flex flex-wrap gap-2">
                {[200, 250, 350, 500, 750].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setWaterMl(amt)}
                    className={`rounded-lg border px-3 py-2 text-xs font-mono-num ${
                      waterMl === amt
                        ? 'border-brand bg-brand/10 text-brand font-medium'
                        : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    +{amt} ml
                  </button>
                ))}
              </div>
            )}

            {captureKind === 'checkin' && (
              <div className="space-y-3">
                <input
                  value={checkinIntention}
                  onChange={(e) => setCheckinIntention(e.target.value)}
                  placeholder="Today's main intention"
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={checkinMood}
                    onChange={(e) => setCheckinMood(e.target.value)}
                    className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                  >
                    <option value="calm">Calm</option>
                    <option value="focused">Focused</option>
                    <option value="energized">Energized</option>
                    <option value="tired">Tired</option>
                    <option value="stressed">Stressed</option>
                  </select>
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs text-stone-600 dark:text-stone-300">
                    <span>Energy</span>
                    <select
                      value={checkinEnergy}
                      onChange={(e) => setCheckinEnergy(Number(e.target.value))}
                      className="bg-transparent font-mono-num"
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}/5
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {captureKind === 'note' &&
              (sensitiveVisible ? (
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Quick private reflection for today's journal..."
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 resize-none"
                />
              ) : (
                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-stone-600 dark:text-stone-400 flex items-center gap-2">
                    <Lock className="h-4 w-4" /> Unlock private modules to save a journal note.
                  </span>
                  <button
                    type="button"
                    onClick={() => { close(); openUnlockModal(); }}
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Unlock
                  </button>
                </div>
              ))}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs text-stone-600 dark:text-stone-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || (captureKind === 'note' && !sensitiveVisible)}
                className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-40"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
