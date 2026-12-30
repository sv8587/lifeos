import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GraduationCap,
  Heart,
  Languages,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Unlock,
  X,
} from 'lucide-react';
import {
  AuthScreen,
  FocusTimerModal,
  OfflineBanner,
  OnboardingFlow,
  PWAInstallButton,
  SyncConflictBanner,
  ToastHost,
} from './components/ShellComponents';
import { CommandPalette } from './components/CommandPalette';
import { PrivacyUnlockModal } from './components/PrivacyLockGate';
import { ReminderEngine, runReminderEvaluationNow } from './components/ReminderEngine';
import { auth, authFetch, logOut } from './lib/firebase';
import { maskNotificationForDisplay } from './lib/reminderMath';
import { sendLocalNotification } from './lib/pwa';
import { useAppStore } from './store/useAppStore';
import type { AppNotification, NavSection } from './types';
import { AcademicsView } from './views/AcademicsView';
import { AiPlannerView } from './views/AiPlannerView';
import { AnalyticsView } from './views/AnalyticsView';
import { CalendarView } from './views/CalendarView';
import { CareerView } from './views/CareerView';
import { DashboardView } from './views/DashboardView';
import { HabitsView } from './views/HabitsView';
import { HealthView } from './views/HealthView';
import { JournalView } from './views/JournalView';
import { LanguagesView } from './views/LanguagesView';
import { ProjectsView } from './views/ProjectsView';
import { SettingsView } from './views/SettingsView';
import { TasksView } from './views/TasksView';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'planner', label: 'AI Planner', icon: Sparkles },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'academics', label: 'Academics', icon: GraduationCap },
  { id: 'career', label: 'Career & Skills', icon: Briefcase },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'health', label: 'Health & Fitness', icon: Activity },
  { id: 'habits', label: 'Habits & Care', icon: Heart },
  { id: 'languages', label: 'Languages', icon: Languages },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_TABS: NavSection[] = ['dashboard', 'planner', 'tasks', 'calendar'];

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openHealthTab = useAppStore((s) => s.openHealthTab);
  const mobileDrawerOpen = useAppStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = useAppStore((s) => s.setMobileDrawerOpen);
  const openFocusTimer = useAppStore((s) => s.openFocusTimer);
  const loading = useAppStore((s) => s.loading);
  const bootError = useAppStore((s) => s.bootError);
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const notifications = useAppStore((s) => s.notifications);
  const notificationPreferences = useAppStore((s) => s.notificationPreferences);
  const setNotifications = useAppStore((s) => s.setNotifications);
  const openCommandPalette = useAppStore((s) => s.openCommandPalette);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const sensitiveUnlocked = useAppStore((s) => s.sensitiveUnlocked);
  const privacyMaskNotifications = useAppStore((s) => s.privacyMaskNotifications);
  const openUnlockModal = useAppStore((s) => s.openUnlockModal);
  const lockSensitive = useAppStore((s) => s.lockSensitive);
  const pushToast = useAppStore((s) => s.pushToast);
  const hydrate = useAppStore((s) => s.hydrate);
  const flushSyncQueue = useAppStore((s) => s.flushSyncQueue);
  const updatePreferences = useAppStore((s) => s.updatePreferences);
  const resetWorkspace = useAppStore((s) => s.resetWorkspace);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        hydrate();
      } else {
        resetWorkspace();
      }
    });
    return () => unsub();
  }, [hydrate, resetWorkspace]);

  useEffect(() => {
    const handleOnline = () => {
      if (auth.currentUser) flushSyncQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [flushSyncQueue]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 text-sm text-stone-500">
        Loading...
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        <AuthScreen />
        <ToastHost />
      </>
    );
  }

  if (loading && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 text-sm text-stone-500">
        Preparing your workspace...
      </div>
    );
  }

  if (bootError && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 p-6">
        <div className="surface-card rounded-xl p-6 max-w-md w-full text-center space-y-4">
          <p className="text-sm font-medium text-stone-900 dark:text-stone-100">Could not load workspace</p>
          <p className="text-xs text-stone-600 dark:text-stone-400">{bootError}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => hydrate()}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => logOut()}
              className="rounded-lg border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs text-stone-700 dark:text-stone-200"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (profile && !profile.onboardingCompleted) {
    return (
      <>
        <OnboardingFlow />
        <ToastHost />
      </>
    );
  }

  const collapsed = Boolean(preferences?.sidebarCollapsed);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const currentMeta = NAV_ITEMS.find((item) => item.id === activeNav) || NAV_ITEMS[0];
  const productName = profile?.productName || 'LifeOS';
  const logoGlyph = profile?.logoGlyph || 'L';

  const sensitiveLocked = privacyLockEnabled && !sensitiveUnlocked;
  const shouldMaskNotifs = sensitiveLocked && privacyMaskNotifications;

  const markNotificationRead = async (id: string) => {
    const res = await authFetch(`/api/notifications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ read: true }),
    });
    if (res.ok) {
      setNotifications(notifications.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
  };

  const markAllNotificationsRead = async () => {
    const res = await authFetch('/api/notifications/mark-all-read', { method: 'POST' });
    if (res.ok) {
      setNotifications(notifications.map((n) => ({ ...n, read: true })));
      pushToast('All notifications marked read.', 'success');
    }
  };

  const snoozeNotification = async (id: string) => {
    const mins = notificationPreferences?.snoozeMinutes ?? 15;
    const res = await authFetch(`/api/notifications/${id}/snooze`, {
      method: 'POST',
      body: JSON.stringify({ minutes: mins }),
    });
    if (res.ok) {
      setNotifications(notifications.filter((n) => n.id !== id));
      pushToast(`Snoozed for ${mins} minutes.`, 'info');
    }
  };

  const dismissNotification = async (id: string) => {
    const res = await authFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setNotifications(notifications.filter((n) => n.id !== id));
    }
  };

  const sendTestNotification = async () => {
    const res = await authFetch('/api/notifications/test', { method: 'POST' });
    if (!res.ok) {
      pushToast('Could not send test reminder.', 'error');
      return;
    }
    const data = (await res.json()) as { notification: AppNotification };
    if (data.notification) {
      setNotifications([data.notification, ...notifications]);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        sendLocalNotification(data.notification.title, data.notification.body, data.notification.id);
      }
      pushToast('Test reminder delivered.', 'success');
    }
  };

  const handleOpenNotification = (n: AppNotification) => {
    void markNotificationRead(n.id);
    setNotifOpen(false);
    const cat = (n.category || '').toLowerCase();
    if (cat.startsWith('cycle')) {
      openHealthTab('cycle');
      if (sensitiveLocked) openUnlockModal();
    } else if (cat.includes('journal')) {
      setActiveNav('journal');
      if (sensitiveLocked) openUnlockModal();
    } else if (cat === 'class') {
      setActiveNav('calendar');
    } else if (cat === 'habit') {
      setActiveNav('habits');
    } else if (cat === 'reminder' || cat === 'task') {
      setActiveNav('tasks');
    } else if (cat === 'wellness') {
      setActiveNav('dashboard');
    } else {
      setActiveNav('health');
    }
  };

  const renderView = () => {
    switch (activeNav) {
      case 'dashboard':
        return <DashboardView />;
      case 'planner':
        return <AiPlannerView />;
      case 'calendar':
        return <CalendarView />;
      case 'tasks':
        return <TasksView />;
      case 'academics':
        return <AcademicsView />;
      case 'career':
        return <CareerView />;
      case 'projects':
        return <ProjectsView />;
      case 'health':
        return <HealthView />;
      case 'habits':
        return <HabitsView />;
      case 'languages':
        return <LanguagesView />;
      case 'journal':
        return <JournalView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[var(--app-bg)] text-stone-900 dark:text-stone-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 transition-all duration-200 shrink-0 sticky top-0 h-screen ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="h-14 flex items-center justify-between px-4 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-lg bg-brand text-white flex items-center justify-center font-semibold text-xs shrink-0">
              {logoGlyph}
            </div>
            {!collapsed && (
              <span className="text-sm font-semibold tracking-tight truncate">{productName}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => updatePreferences({ sidebarCollapsed: !collapsed })}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 p-1 shrink-0"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-stone-100 dark:bg-stone-800/80 text-stone-900 dark:text-stone-50 font-medium'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-900 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-brand' : ''}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-stone-200 dark:border-stone-800 p-3">
          {!collapsed && profile && (
            <div className="mb-2 px-1">
              <p className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">
                {profile.displayName}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono-num">
                Level {profile.level} · {profile.xp} XP
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-stone-200 dark:border-stone-800 bg-[var(--app-bg)]/90 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden h-7 w-7 rounded-lg bg-brand text-white flex items-center justify-center font-semibold text-xs shrink-0">
              {logoGlyph}
            </div>
            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
              {currentMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCommandPalette('search')}
              aria-label="Quick switch and search"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 sm:px-2.5 py-1.5 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5 text-stone-400" />
              <span className="hidden lg:inline">Jump...</span>
              <span className="hidden lg:inline text-[10px] font-mono-num text-stone-400 border border-stone-200 dark:border-stone-700 rounded px-1">
                ⌘K
              </span>
            </button>
            <button
              type="button"
              onClick={() => openCommandPalette('capture')}
              aria-label="Quick log"
              className="inline-flex items-center gap-1 rounded-lg bg-brand px-2 sm:px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Log</span>
            </button>
            {privacyLockEnabled && (
              <button
                type="button"
                onClick={() => {
                  if (sensitiveUnlocked) {
                    lockSensitive();
                    pushToast('Private modules locked.', 'info');
                  } else {
                    openUnlockModal();
                  }
                }}
                aria-label={sensitiveUnlocked ? 'Lock private modules' : 'Unlock private modules'}
                title={sensitiveUnlocked ? 'Lock private modules' : 'Unlock private modules'}
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-1.5 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                {sensitiveUnlocked ? <Unlock className="h-4 w-4 text-brand" /> : <Lock className="h-4 w-4 text-stone-500" />}
              </button>
            )}
            <div className="hidden xl:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => openFocusTimer(null)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              <Timer className="h-3.5 w-3.5 text-brand" />
              <span className="hidden md:inline">Focus</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-1.5 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] rounded-full bg-brand px-1 text-[10px] font-medium text-white flex items-center justify-center font-mono-num">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-lg p-3 z-50 space-y-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void runReminderEvaluationNow({ silent: false })}
                        className="text-[11px] text-stone-500 hover:text-brand whitespace-nowrap"
                      >
                        Check now
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendTestNotification()}
                        className="text-[11px] text-stone-500 hover:text-brand whitespace-nowrap"
                      >
                        Test
                      </button>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllNotificationsRead()}
                          className="text-[11px] text-brand hover:underline whitespace-nowrap"
                        >
                          Read all
                        </button>
                      )}
                      <button type="button" onClick={() => setNotifOpen(false)} className="text-stone-400 hover:text-stone-700">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-stone-500 px-1 py-6 text-center">All caught up.</p>
                  ) : (
                    <div className="max-h-80 overflow-y-auto space-y-1.5">
                      {notifications.slice(0, 15).map((raw) => {
                        const n = maskNotificationForDisplay(raw, shouldMaskNotifs);
                        return (
                          <div
                            key={n.id}
                            className={`rounded-lg p-2.5 text-xs space-y-1.5 ${
                              n.read
                                ? 'bg-stone-50 dark:bg-stone-950/60 text-stone-500'
                                : 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenNotification(raw)}
                              className="w-full text-left"
                            >
                              <p className="font-medium flex items-center gap-1.5">
                                {n.isMasked && <Lock className="h-3 w-3 text-stone-400 shrink-0" />}
                                <span className="truncate">{n.title}</span>
                              </p>
                              {n.body && <p className="mt-0.5 text-stone-600 dark:text-stone-400 line-clamp-2">{n.body}</p>}
                            </button>
                            <div className="flex items-center justify-end gap-2.5 text-[10px]">
                              {!n.read && (
                                <button
                                  type="button"
                                  onClick={() => void markNotificationRead(n.id)}
                                  className="text-brand hover:underline"
                                >
                                  Mark read
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void snoozeNotification(n.id)}
                                className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                              >
                                Snooze {notificationPreferences?.snoozeMinutes ?? 15}m
                              </button>
                              <button
                                type="button"
                                onClick={() => void dismissNotification(n.id)}
                                className="text-stone-400 hover:text-red-600"
                              >
                                Dismiss
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                updatePreferences({
                  themeMode: preferences?.themeMode === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label="Toggle light and dark theme"
              className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-1.5 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              {preferences?.themeMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-8">
          <SyncConflictBanner />
          {renderView()}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-stone-950/95 backdrop-blur-sm grid grid-cols-5 items-center px-1">
        {MOBILE_TABS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeNav === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveNav(id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] ${
                active ? 'text-brand font-medium' : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] text-stone-500 dark:text-stone-400"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileDrawerOpen(false)} />
          <div className="relative ml-auto w-72 max-w-[85vw] bg-white dark:bg-stone-950 h-full border-l border-stone-200 dark:border-stone-800 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-stone-200 dark:border-stone-800">
              <span className="text-sm font-semibold">{productName}</span>
              <button type="button" onClick={() => setMobileDrawerOpen(false)} aria-label="Close menu">
                <X className="h-4 w-4 text-stone-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                      active
                        ? 'bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-50 font-medium'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-brand' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="p-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => logOut()}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      <ReminderEngine />
      <CommandPalette />
      <PrivacyUnlockModal />
      <FocusTimerModal />
      <OfflineBanner />
      <ToastHost />
    </div>
  );
}
