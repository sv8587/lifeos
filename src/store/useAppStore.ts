import { create } from 'zustand';
import { authFetch } from '../lib/firebase';
import {
  enqueueSyncOp,
  getConflicts,
  getPendingSyncOps,
  readCache,
  removeConflict,
  removeSyncOp,
  saveCache,
  saveConflict,
  type SyncConflict,
} from '../lib/offlineDb';
import type {
  Achievement,
  AppNotification,
  BootstrapPayload,
  CalendarEvent,
  FitnessLog,
  FocusSession,
  Goal,
  Habit,
  HabitCompletion,
  JournalEntry,
  LanguageTrack,
  NavSection,
  NotificationPreferences,
  Profile,
  Project,
  SkillTrack,
  SleepLog,
  Task,
  UserPreferences,
  WeightLog,
} from '../types';

export interface ToastItem {
  id: string;
  message: string;
  kind: 'info' | 'success' | 'error';
}

interface AppState {
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  healthInitialTab: 'overview' | 'nutrition' | 'weight' | 'sleep' | 'activity' | 'cycle' | null;
  setHealthInitialTab: (tab: 'overview' | 'nutrition' | 'weight' | 'sleep' | 'activity' | 'cycle' | null) => void;
  openHealthTab: (tab: 'overview' | 'nutrition' | 'weight' | 'sleep' | 'activity' | 'cycle') => void;
  routineIntent: 'today' | 'domains' | 'weekly_review' | 'progress' | 'profile' | null;
  setRoutineIntent: (intent: 'today' | 'domains' | 'weekly_review' | 'progress' | 'profile' | null) => void;
  openRoutineSection: (intent: 'today' | 'domains' | 'weekly_review' | 'progress' | 'profile') => void;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
  focusTimerOpen: boolean;
  focusTimerTaskId: string | null;
  openFocusTimer: (taskId?: string | null) => void;
  closeFocusTimer: () => void;

  // Quick Switch & Quick Capture Command Palette
  commandPaletteOpen: boolean;
  commandPaletteMode: 'search' | 'capture';
  openCommandPalette: (mode?: 'search' | 'capture') => void;
  closeCommandPalette: () => void;

  // Discreet privacy lock for Cycle & Journal (unlocked state lives in memory only)
  privacyLockLoaded: boolean;
  privacyLockEnabled: boolean;
  privacyLockHasPin: boolean;
  privacyAutoLockMinutes: number;
  privacyMaskNotifications: boolean;
  sensitiveUnlocked: boolean;
  unlockModalOpen: boolean;
  openUnlockModal: () => void;
  closeUnlockModal: () => void;
  loadPrivacyLockStatus: () => Promise<void>;
  setPrivacyLockMeta: (meta: {
    lockEnabled: boolean;
    hasPin: boolean;
    autoLockMinutes: number;
    maskNotificationsWhenLocked: boolean;
  }) => void;
  unlockSensitiveWithPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  lockSensitive: () => void;
  setNotifications: (items: AppNotification[]) => void;
  setNotificationPreferences: (prefs: NotificationPreferences | null) => void;

  loading: boolean;
  bootError: string | null;
  pendingSyncCount: number;
  conflicts: SyncConflict[];
  isSyncing: boolean;
  toasts: ToastItem[];
  pushToast: (message: string, kind?: ToastItem['kind']) => void;
  dismissToast: (id: string) => void;

  profile: Profile | null;
  preferences: UserPreferences | null;
  goals: Goal[];
  tasks: Task[];
  calendarEvents: CalendarEvent[];
  habits: Habit[];
  habitCompletions: HabitCompletion[];
  projects: Project[];
  skillTracks: SkillTrack[];
  languageTracks: LanguageTrack[];
  journalEntries: JournalEntry[];
  focusSessions: FocusSession[];
  weightLogs: WeightLog[];
  sleepLogs: SleepLog[];
  fitnessLogs: FitnessLog[];
  achievements: Achievement[];
  notifications: AppNotification[];
  notificationPreferences: NotificationPreferences | null;

  hydrate: () => Promise<void>;
  flushSyncQueue: () => Promise<void>;
  resolveConflict: (opId: string, resolution: 'keep_local' | 'keep_server') => Promise<void>;
  refreshSyncMeta: () => Promise<void>;

  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  createTask: (input: Partial<Task> & { title: string }) => Promise<Task | null>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  createEvent: (input: Partial<CalendarEvent> & { title: string; date: string; startTime: string; endTime: string }) => Promise<void>;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  logHabit: (habitId: string, mode: 'full' | 'minimum' | 'skipped', date?: string) => Promise<void>;
  saveGoal: (input: Partial<Goal> & { title: string }) => Promise<void>;
  updateGoal: (id: string, patch: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  resetWorkspace: () => void;
}

const CACHE_KEY = 'lifeos_workspace_snapshot';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function makeClientId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

function applyThemeToDom(pref: UserPreferences | null) {
  if (!pref || typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = pref.themeMode === 'dark';
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const savedPrimary = pref.primaryColor?.trim().toLowerCase();
  const isLegacyDefault =
    !savedPrimary ||
    savedPrimary === '#0f766e' ||
    savedPrimary === '#6d52c7' ||
    savedPrimary === '#a78bfa';
  const resolvedPrimary = isLegacyDefault
    ? (isDark ? '#D7A6AD' : '#651C2B')
    : pref.primaryColor!.trim();
  root.style.setProperty('--brand-primary', resolvedPrimary);
  root.style.setProperty('--brand-secondary', pref.secondaryColor && pref.secondaryColor !== '#2e2e3d' ? pref.secondaryColor : (isDark ? '#E4CDAF' : '#3B101B'));
  root.style.setProperty('--brand-accent', pref.accentColor || '#C58A56');

  const savedBg = pref.backgroundColor?.trim().toLowerCase();
  const isLegacyBg = !savedBg || savedBg === '#fafaf9' || savedBg === '#f5f5f8' || savedBg === '#fbf9f5' || savedBg === '#f8fafc';
  root.style.setProperty(
    '--app-bg',
    isDark ? '#16080C' : isLegacyBg ? '#F7F0E8' : pref.backgroundColor!.trim(),
  );

  const savedFont = pref.fontFamily?.trim();
  const useDefaultFont = !savedFont || savedFont === 'Plus Jakarta Sans' || savedFont === 'Manrope';
  root.style.setProperty(
    '--app-font',
    useDefaultFont
      ? `'DM Sans', 'Inter', system-ui, -apple-system, sans-serif`
      : `'${savedFont}', 'DM Sans', 'Inter', system-ui, sans-serif`,
  );
  root.setAttribute('data-card-style', pref.cardStyle || 'bordered');
}

export const useAppStore = create<AppState>((set, get) => ({
  activeNav: 'dashboard',
  setActiveNav: (nav) => set({ activeNav: nav, mobileDrawerOpen: false }),
  healthInitialTab: null,
  setHealthInitialTab: (tab) => set({ healthInitialTab: tab }),
  openHealthTab: (tab) => set({ activeNav: 'health', healthInitialTab: tab, mobileDrawerOpen: false }),
  routineIntent: null,
  setRoutineIntent: (intent) => set({ routineIntent: intent }),
  openRoutineSection: (intent) => set({ activeNav: 'habits', routineIntent: intent, mobileDrawerOpen: false }),
  mobileDrawerOpen: false,
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  focusTimerOpen: false,
  focusTimerTaskId: null,
  openFocusTimer: (taskId = null) => set({ focusTimerOpen: true, focusTimerTaskId: taskId }),
  closeFocusTimer: () => set({ focusTimerOpen: false, focusTimerTaskId: null }),

  commandPaletteOpen: false,
  commandPaletteMode: 'search',
  openCommandPalette: (mode = 'search') => set({ commandPaletteOpen: true, commandPaletteMode: mode }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),

  privacyLockLoaded: false,
  privacyLockEnabled: false,
  privacyLockHasPin: false,
  privacyAutoLockMinutes: 15,
  privacyMaskNotifications: true,
  sensitiveUnlocked: false,
  unlockModalOpen: false,
  openUnlockModal: () => set({ unlockModalOpen: true }),
  closeUnlockModal: () => set({ unlockModalOpen: false }),
  loadPrivacyLockStatus: async () => {
    try {
      const res = await authFetch('/api/privacy-lock/status');
      if (!res.ok) return;
      const data = (await res.json()) as {
        lockEnabled: boolean;
        hasPin: boolean;
        autoLockMinutes: number;
        maskNotificationsWhenLocked: boolean;
      };
      set({
        privacyLockLoaded: true,
        privacyLockEnabled: Boolean(data.lockEnabled),
        privacyLockHasPin: Boolean(data.hasPin),
        privacyAutoLockMinutes: data.autoLockMinutes ?? 15,
        privacyMaskNotifications: data.maskNotificationsWhenLocked ?? true,
        // Keep sensitiveUnlocked false if lock is enabled unless user already unlocked in this session
        sensitiveUnlocked: data.lockEnabled ? get().sensitiveUnlocked : true,
      });
    } catch {
      // Fail quietly; treat as loaded with previous state
      set({ privacyLockLoaded: true });
    }
  },
  setPrivacyLockMeta: (meta) =>
    set({
      privacyLockLoaded: true,
      privacyLockEnabled: meta.lockEnabled,
      privacyLockHasPin: meta.hasPin,
      privacyAutoLockMinutes: meta.autoLockMinutes,
      privacyMaskNotifications: meta.maskNotificationsWhenLocked,
      sensitiveUnlocked: meta.lockEnabled ? get().sensitiveUnlocked : true,
    }),
  unlockSensitiveWithPin: async (pin) => {
    try {
      const res = await authFetch('/api/privacy-lock/verify', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.error || 'Incorrect PIN.' };
      }
      set({ sensitiveUnlocked: true, unlockModalOpen: false });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not verify PIN right now.' };
    }
  },
  lockSensitive: () => set({ sensitiveUnlocked: false }),
  setNotifications: (items) => set({ notifications: items }),
  setNotificationPreferences: (prefs) => set({ notificationPreferences: prefs }),

  loading: false,
  bootError: null,
  pendingSyncCount: 0,
  conflicts: [],
  isSyncing: false,
  toasts: [],
  pushToast: (message, kind = 'info') => {
    const id = makeClientId('tst');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3800);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  profile: null,
  preferences: null,
  goals: [],
  tasks: [],
  calendarEvents: [],
  habits: [],
  habitCompletions: [],
  projects: [],
  skillTracks: [],
  languageTracks: [],
  journalEntries: [],
  focusSessions: [],
  weightLogs: [],
  sleepLogs: [],
  fitnessLogs: [],
  achievements: [],
  notifications: [],
  notificationPreferences: null,

  hydrate: async () => {
    set({ loading: true, bootError: null });
    // First load cached snapshot immediately for offline / fast boot
    const cached = await readCache<BootstrapPayload>(CACHE_KEY);
    if (cached && cached.profile) {
      set({ ...cached });
      applyThemeToDom(cached.preferences);
    }
    try {
      await get().flushSyncQueue();
      const res = await authFetch('/api/bootstrap');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not load your workspace.');
      }
      const data = (await res.json()) as BootstrapPayload;
      set({ ...data, loading: false, bootError: null });
      applyThemeToDom(data.preferences);
      await saveCache(CACHE_KEY, data);
      await get().refreshSyncMeta();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach the server.';
      if (cached && cached.profile) {
        set({ loading: false, bootError: null });
        get().pushToast('Showing offline saved workspace until connection resumes.', 'info');
      } else {
        set({ loading: false, bootError: msg });
      }
    }
  },

  refreshSyncMeta: async () => {
    const [ops, conflicts] = await Promise.all([getPendingSyncOps(), getConflicts()]);
    set({ pendingSyncCount: ops.length, conflicts });
  },

  flushSyncQueue: async () => {
    if (!navigator.onLine) return;
    const ops = await getPendingSyncOps();
    if (ops.length === 0) return;
    set({ isSyncing: true });
    try {
      const res = await authFetch('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ operations: ops }),
      });
      if (!res.ok) return;
      const { results } = (await res.json()) as {
        results: Array<{ opId: string; status: 'applied' | 'conflict' | 'error'; serverRecord?: Record<string, unknown>; reason?: string }>;
      };
      for (const r of results || []) {
        const orig = ops.find((o) => o.opId === r.opId);
        if (r.status === 'applied') {
          await removeSyncOp(r.opId);
        } else if (r.status === 'conflict' && orig) {
          await removeSyncOp(r.opId);
          await saveConflict({
            opId: r.opId,
            entityType: orig.entityType,
            entityId: orig.entityId,
            reason: r.reason || 'Conflict detected with newer server change.',
            localPayload: orig.payload,
            serverRecord: r.serverRecord,
          });
        }
      }
      await get().refreshSyncMeta();
      const conflictCount = (await getConflicts()).length;
      if (conflictCount > 0) {
        get().pushToast(`${conflictCount} sync conflict(s) need your review.`, 'info');
      } else {
        get().pushToast('Offline changes synced.', 'success');
      }
    } finally {
      set({ isSyncing: false });
    }
  },

  resolveConflict: async (opId, resolution) => {
    const conflicts = await getConflicts();
    const conflict = conflicts.find((c) => c.opId === opId);
    if (!conflict) return;
    if (resolution === 'keep_local' && conflict.localPayload) {
      await authFetch(`/api/tasks/${conflict.entityId}`, {
        method: 'PATCH',
        body: JSON.stringify(conflict.localPayload),
      });
    }
    await removeConflict(opId);
    await get().hydrate();
    get().pushToast('Conflict resolved.', 'success');
  },

  updateProfile: async (patch) => {
    const prev = get().profile;
    if (prev) set({ profile: { ...prev, ...patch } });
    const res = await authFetch('/api/profile', { method: 'PATCH', body: JSON.stringify(patch) });
    if (!res.ok) {
      if (prev) set({ profile: prev });
      get().pushToast('Could not save profile changes.', 'error');
      return;
    }
    const { profile } = await res.json();
    set({ profile });
  },

  updatePreferences: async (patch) => {
    const prev = get().preferences;
    const next = prev ? { ...prev, ...patch } : null;
    if (next) {
      set({ preferences: next });
      applyThemeToDom(next);
    }
    const res = await authFetch('/api/preferences', { method: 'PATCH', body: JSON.stringify(patch) });
    if (!res.ok) {
      if (prev) {
        set({ preferences: prev });
        applyThemeToDom(prev);
      }
      get().pushToast('Could not save preferences.', 'error');
      return;
    }
    const { preferences } = await res.json();
    set({ preferences });
    applyThemeToDom(preferences);
  },

  createTask: async (input) => {
    const tempId = input.id || makeClientId('tsk');
    const nowIso = new Date().toISOString();
    const optimistic: Task = {
      id: tempId,
      title: input.title,
      description: input.description || '',
      category: input.category || 'Personal Projects',
      subcategory: input.subcategory || '',
      priority: input.priority || 'medium',
      status: input.status || 'not_started',
      deadline: input.deadline || null,
      startDate: input.startDate || null,
      scheduledStart: input.scheduledStart || null,
      scheduledEnd: input.scheduledEnd || null,
      estimatedMinutes: input.estimatedMinutes ?? 30,
      isEstimate: Boolean(input.isEstimate),
      actualMinutes: input.actualMinutes ?? 0,
      isTopPriority: Boolean(input.isTopPriority),
      recurrenceLabel: input.recurrenceLabel || 'none',
      notes: input.notes || '',
      tags: input.tags || [],
      projectId: input.projectId || null,
      goalId: input.goalId || null,
      completedAt: null,
      carryForwardCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    set((s) => ({ tasks: [optimistic, ...s.tasks] }));

    if (!navigator.onLine) {
      await enqueueSyncOp({
        opId: makeClientId('op'),
        entityType: 'task',
        entityId: tempId,
        method: 'UPSERT',
        payload: optimistic as unknown as Record<string, unknown>,
        clientUpdatedAt: nowIso,
      });
      await get().refreshSyncMeta();
      get().pushToast('Saved offline — will sync when online.', 'info');
      return optimistic;
    }

    try {
      const res = await authFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ ...input, id: tempId }),
      });
      if (!res.ok) throw new Error('Save failed');
      const { task } = await res.json();
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === tempId ? task : t)) }));
      return task;
    } catch {
      await enqueueSyncOp({
        opId: makeClientId('op'),
        entityType: 'task',
        entityId: tempId,
        method: 'UPSERT',
        payload: optimistic as unknown as Record<string, unknown>,
        clientUpdatedAt: nowIso,
      });
      await get().refreshSyncMeta();
      get().pushToast('Queued offline — will retry syncing.', 'info');
      return optimistic;
    }
  },

  updateTask: async (id, patch) => {
    const prev = get().tasks;
    const nowIso = new Date().toISOString();
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: nowIso, completedAt: patch.status === 'completed' ? nowIso : t.completedAt } : t,
      ),
    }));
    const updatedTask = get().tasks.find((t) => t.id === id);
    if (!navigator.onLine && updatedTask) {
      await enqueueSyncOp({
        opId: makeClientId('op'),
        entityType: 'task',
        entityId: id,
        method: 'UPSERT',
        payload: updatedTask as unknown as Record<string, unknown>,
        clientUpdatedAt: nowIso,
      });
      await get().refreshSyncMeta();
      get().pushToast('Updated offline.', 'info');
      return;
    }
    try {
      const res = await authFetch(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      if (!res.ok) throw new Error('Update failed');
      const { task } = await res.json();
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? task : t)) }));
    } catch {
      set({ tasks: prev });
      get().pushToast('Could not update task.', 'error');
    }
  },

  deleteTask: async (id) => {
    const prev = get().tasks;
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    if (!navigator.onLine) {
      await enqueueSyncOp({
        opId: makeClientId('op'),
        entityType: 'task',
        entityId: id,
        method: 'DELETE',
        clientUpdatedAt: new Date().toISOString(),
      });
      await get().refreshSyncMeta();
      return;
    }
    const res = await authFetch(`/api/tasks/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      set({ tasks: prev });
      get().pushToast('Could not delete task.', 'error');
    }
  },

  createEvent: async (input) => {
    const res = await authFetch('/api/calendar', { method: 'POST', body: JSON.stringify(input) });
    if (!res.ok) {
      get().pushToast('Could not add calendar event.', 'error');
      return;
    }
    const { event } = await res.json();
    set((s) => ({ calendarEvents: [...s.calendarEvents, event] }));
    get().pushToast('Event scheduled.', 'success');
  },

  updateEvent: async (id, patch) => {
    const res = await authFetch(`/api/calendar/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    if (!res.ok) {
      get().pushToast('Could not update event.', 'error');
      return;
    }
    const { event } = await res.json();
    set((s) => ({ calendarEvents: s.calendarEvents.map((e) => (e.id === id ? event : e)) }));
  },

  deleteEvent: async (id) => {
    const res = await authFetch(`/api/calendar/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      get().pushToast('Could not remove event.', 'error');
      return;
    }
    set((s) => ({ calendarEvents: s.calendarEvents.filter((e) => e.id !== id) }));
  },

  logHabit: async (habitId, mode, date = todayStr()) => {
    const res = await authFetch(`/api/habits/${habitId}/log`, {
      method: 'POST',
      body: JSON.stringify({ mode, date }),
    });
    if (!res.ok) {
      get().pushToast('Could not log habit.', 'error');
      return;
    }
    const { completion } = await res.json();
    set((s) => {
      const others = s.habitCompletions.filter((c) => !(c.habitId === habitId && c.date === date));
      return { habitCompletions: [completion, ...others] };
    });
    get().pushToast(
      mode === 'minimum' ? 'Minimum version logged — consistency counts.' : mode === 'full' ? 'Habit completed.' : 'Marked skipped.',
      'success',
    );
    // Refresh streaks softly
    const boot = await authFetch('/api/habits').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (boot?.habits) set({ habits: boot.habits, habitCompletions: boot.completions });
  },

  saveGoal: async (input) => {
    const res = await authFetch('/api/goals', { method: 'POST', body: JSON.stringify(input) });
    if (!res.ok) {
      get().pushToast('Could not save goal.', 'error');
      return;
    }
    const { goal } = await res.json();
    set((s) => ({ goals: [...s.goals, goal] }));
  },

  updateGoal: async (id, patch) => {
    const res = await authFetch(`/api/goals/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    if (!res.ok) {
      get().pushToast('Could not update goal.', 'error');
      return;
    }
    const { goal } = await res.json();
    set((s) => ({ goals: s.goals.map((g) => (g.id === id ? goal : g)) }));
  },

  deleteGoal: async (id) => {
    const res = await authFetch(`/api/goals/${id}`, { method: 'DELETE' });
    if (!res.ok) return;
    set((s) => ({ goals: s.goals.filter((g) => g.id !== id) }));
  },

  resetWorkspace: () =>
    set({
      profile: null,
      preferences: null,
      goals: [],
      tasks: [],
      calendarEvents: [],
      habits: [],
      habitCompletions: [],
      projects: [],
      skillTracks: [],
      languageTracks: [],
      journalEntries: [],
      focusSessions: [],
      weightLogs: [],
      sleepLogs: [],
      fitnessLogs: [],
      achievements: [],
      notifications: [],
      notificationPreferences: null,
      activeNav: 'dashboard',
      commandPaletteOpen: false,
      privacyLockLoaded: false,
      privacyLockEnabled: false,
      privacyLockHasPin: false,
      sensitiveUnlocked: false,
      unlockModalOpen: false,
    }),
}));
