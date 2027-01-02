import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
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
  LogOut,
  Menu,
  Moon,
  Plane,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  Unlock,
  Users,
  Wallet,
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
import { PageTransition, useDrawerMotion, usePopoverMotion } from './components/ui/MotionPrimitives';
import { MOTION_DUR, MOTION_EASE, gsap, prefersReducedMotion, useGSAP } from './lib/motion';
import type { AppNotification, NavSection } from './types';
import { AcademicsView } from './views/AcademicsView';
import { AiPlannerView } from './views/AiPlannerView';
import { AnalyticsView } from './views/AnalyticsView';
import { AnnualVisionView } from './views/AnnualVisionView';
import { BucketListView } from './views/BucketListView';
import { CalendarView } from './views/CalendarView';
import { CareerView } from './views/CareerView';
import { ChallengesView } from './views/ChallengesView';
import { DashboardView } from './views/DashboardView';
import { FinanceView } from './views/FinanceView';
import { GrowthView } from './views/GrowthView';
import { HabitsView } from './views/HabitsView';
import { HealthView } from './views/HealthView';
import { HouseholdView } from './views/HouseholdView';
import { JournalView } from './views/JournalView';
import { LanguagesView } from './views/LanguagesView';
import { LibraryView } from './views/LibraryView';
import { NotesView } from './views/NotesView';
import { PeopleView } from './views/PeopleView';
import { ProjectsView } from './views/ProjectsView';
import { ReadingView } from './views/ReadingView';
import { ResetView } from './views/ResetView';
import { SettingsView } from './views/SettingsView';
import { TasksView } from './views/TasksView';
import { TravelView } from './views/TravelView';
import { VisionBoardView } from './views/VisionBoardView';

type NavGroup =
  | 'Overview'
  | 'Productivity'
  | 'Vision & Growth'
  | 'Health & Self-care'
  | 'Lifestyle'
  | 'Academics & Career'
  | 'Insights';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  group: NavGroup;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'planner', label: 'AI Planner', group: 'Productivity', icon: Compass },
  { id: 'calendar', label: 'Calendar', group: 'Productivity', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', group: 'Productivity', icon: CheckSquare },
  { id: 'notes', label: 'Notes', group: 'Productivity', icon: FileText },
  { id: 'reset', label: 'Reset', group: 'Productivity', icon: RotateCcw },
  { id: 'vision_board', label: '2027 Vision Board', group: 'Vision & Growth', icon: Sparkles },
  { id: 'vision', label: 'Your Year', group: 'Vision & Growth', icon: Sparkles },
  { id: 'bucket_list', label: 'Bucket List', group: 'Vision & Growth', icon: Compass },
  { id: 'challenges', label: 'Challenges', group: 'Vision & Growth', icon: Flame },
  { id: 'library', label: 'Library', group: 'Vision & Growth', icon: Bookmark },
  { id: 'reading', label: 'Books & Reading', group: 'Vision & Growth', icon: Library },
  { id: 'journal', label: 'Journal', group: 'Vision & Growth', icon: BookOpen },
  { id: 'health', label: 'Health & Fitness', group: 'Health & Self-care', icon: Activity },
  { id: 'habits', label: 'Habits & Care', group: 'Health & Self-care', icon: Heart },
  { id: 'finance', label: 'Money & Finance', group: 'Lifestyle', icon: Wallet },
  { id: 'travel', label: 'Travel', group: 'Lifestyle', icon: Plane },
  { id: 'household', label: 'Household', group: 'Lifestyle', icon: Home },
  { id: 'people', label: 'People', group: 'Lifestyle', icon: Users },
  { id: 'academics', label: 'Academics', group: 'Academics & Career', icon: GraduationCap },
  { id: 'career', label: 'Career & Skills', group: 'Academics & Career', icon: Briefcase },
  { id: 'growth', label: 'Skills & Growth', group: 'Academics & Career', icon: TrendingUp },
  { id: 'projects', label: 'Projects', group: 'Academics & Career', icon: FolderKanban },
  { id: 'languages', label: 'Languages', group: 'Academics & Career', icon: Languages },
  { id: 'analytics', label: 'Analytics', group: 'Insights', icon: BarChart3 },
  { id: 'settings', label: 'Settings', group: 'Insights', icon: Settings },
];

const NAV_GROUPS: NavGroup[] = [
  'Overview',
  'Productivity',
  'Vision & Growth',
  'Health & Self-care',
  'Lifestyle',
  'Academics & Career',
  'Insights',
];

const NAV_GROUPS_STORAGE_KEY = 'lifeos_nav_groups_collapsed';

function loadCollapsedGroups(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(NAV_GROUPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

const MOBILE_TABS: NavSection[] = ['dashboard', 'planner', 'tasks', 'calendar'];

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [navFilter, setNavFilter] = useState('');
  // In-memory per-launch flag: resets to false on EVERY page load, reload, or new tab — even if already signed in!
  const [visionDismissedThisLaunch, setVisionDismissedThisLaunch] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() =>
    typeof window !== 'undefined' ? loadCollapsedGroups() : {},
  );
  const toggleGroup = (group: NavGroup) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [group]: !prev[group] };
      try {
        window.localStorage.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const notifPanelRef = useRef<HTMLDivElement>(null);
  const mobileBackdropRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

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
        setVisionDismissedThisLaunch(false);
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

  usePopoverMotion(notifOpen, notifPanelRef);
  useDrawerMotion(mobileDrawerOpen, mobileDrawerRef, mobileBackdropRef, 'right');

  const sidebarCollapsed = Boolean(preferences?.sidebarCollapsed);

  // Smooth GSAP sliding active navigation indicator in desktop sidebar
  useGSAP(
    () => {
      const nav = navRef.current;
      const indicator = indicatorRef.current;
      if (!nav || !indicator) return;
      const activeBtn = nav.querySelector<HTMLElement>(`[data-nav-id="${activeNav}"]`);
      if (!activeBtn) {
        gsap.set(indicator, { opacity: 0 });
        return;
      }
      const navRect = nav.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      const top = btnRect.top - navRect.top + nav.scrollTop;
      const left = btnRect.left - navRect.left;
      const width = btnRect.width;
      const height = btnRect.height;

      if (prefersReducedMotion()) {
        gsap.set(indicator, { y: top, x: left, width, height, opacity: 1 });
        return;
      }
      gsap.to(indicator, {
        y: top,
        x: left,
        width,
        height,
        opacity: 1,
        duration: MOTION_DUR.fast,
        ease: MOTION_EASE.primary,
      });
    },
    { scope: navRef, dependencies: [activeNav, sidebarCollapsed, collapsedGroups, authReady, authUser?.uid, loading] },
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--app-bg)] text-sm text-[var(--text-muted)]">
        Loading workspace...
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
      <div className="min-h-screen flex items-center justify-center bg-[var(--app-bg)] text-sm text-[var(--text-muted)]">
        Preparing your workspace...
      </div>
    );
  }

  if (bootError && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--app-bg)] p-6">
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

  const shouldShowLaunchVisionBoard =
    profile &&
    profile.onboardingCompleted &&
    preferences?.showVisionBoardOnLogin !== false &&
    !visionDismissedThisLaunch;

  const dismissVisionBoard = (targetNav?: NavSection) => {
    setVisionDismissedThisLaunch(true);
    setActiveNav(targetNav || 'dashboard');
  };

  if (shouldShowLaunchVisionBoard || activeNav === 'vision_board') {
    const isInternalVisit = !shouldShowLaunchVisionBoard && activeNav === 'vision_board';
    return (
      <>
        <VisionBoardView
          onEnterApp={dismissVisionBoard}
          playOpeningAnimation={!isInternalVisit}
          isInternalVisit={isInternalVisit}
        />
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
      case 'notes':
        return <NotesView />;
      case 'reset':
        return <ResetView />;
      case 'vision':
        return <AnnualVisionView />;
      case 'bucket_list':
        return <BucketListView />;
      case 'challenges':
        return <ChallengesView />;
      case 'library':
        return <LibraryView />;
      case 'travel':
        return <TravelView />;
      case 'household':
        return <HouseholdView />;
      case 'people':
        return <PeopleView />;
      case 'academics':
        return <AcademicsView />;
      case 'career':
        return <CareerView />;
      case 'growth':
        return <GrowthView />;
      case 'projects':
        return <ProjectsView />;
      case 'reading':
        return <ReadingView />;
      case 'finance':
        return <FinanceView />;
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
    <div className="min-h-screen flex bg-[var(--app-bg)] text-[var(--text-primary)]">
      {/* Desktop Signature Deep Burgundy Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] transition-[width] duration-200 ease-out shrink-0 sticky top-0 h-screen ${
          collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        <div className="h-14 flex items-center justify-between px-4 border-b border-[var(--sidebar-border)]">
          <button
            type="button"
            onClick={() => setActiveNav('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <div className="h-7 w-7 rounded-lg bg-[#651C2B] border border-[#E4CDAF]/35 text-[#F7F0E8] flex items-center justify-center font-display font-medium text-sm shrink-0">
              {logoGlyph}
            </div>
            {!collapsed && (
              <span className="font-display text-[18px] font-medium tracking-tight text-[#F7F0E8] truncate whitespace-nowrap">
                {productName}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => updatePreferences({ sidebarCollapsed: !collapsed })}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="text-[var(--sidebar-muted)] hover:text-[#F7F0E8] p-1 rounded-md hover:bg-[var(--sidebar-hover)] shrink-0 transition-colors"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {!collapsed && (
          <div className="px-3 pt-3 pb-1">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[var(--sidebar-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Jump to..."
                aria-label="Filter navigation"
                className="w-full rounded-xl bg-[var(--sidebar-surface)] border border-[var(--sidebar-border)] pl-8 pr-7 py-1.5 text-xs text-[#F7F0E8] placeholder:text-[var(--sidebar-muted)] focus:outline-none focus:border-[#E4CDAF]/40"
              />
              {navFilter && (
                <button
                  type="button"
                  onClick={() => setNavFilter('')}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sidebar-muted)] hover:text-[#F7F0E8]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        <nav ref={navRef} className="relative flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
          {/* Sliding active indicator driven by GSAP */}
          <div
            ref={indicatorRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 rounded-xl bg-[var(--sidebar-active)] border border-[var(--sidebar-active-border)] opacity-0"
          />
          {NAV_GROUPS.map((group) => {
            const q = navFilter.trim().toLowerCase();
            const items = NAV_ITEMS.filter(
              (i) => i.group === group && (!q || i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)),
            );
            if (items.length === 0) return null;
            const isGroupCollapsed = !collapsed && !q && Boolean(collapsedGroups[group]);
            return (
              <div key={group} className="relative z-10 space-y-0.5">
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group)}
                    aria-expanded={!isGroupCollapsed}
                    className="w-full flex items-center justify-between px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.02em] text-[var(--sidebar-muted)] hover:text-[var(--champagne)] transition-colors"
                  >
                    <span className="truncate">{group}</span>
                    {isGroupCollapsed ? (
                      <ChevronRight className="h-3 w-3 shrink-0 opacity-75" />
                    ) : (
                      <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                    )}
                  </button>
                )}
                {!isGroupCollapsed &&
                  items.map((item) => {
                    const Icon = item.icon;
                    const active = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        data-nav-id={item.id}
                        type="button"
                        onClick={() => setActiveNav(item.id)}
                        title={collapsed ? item.label : undefined}
                        className={`group w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap border border-transparent ${
                          active
                            ? 'text-[#F7F0E8] font-medium'
                            : 'text-[var(--sidebar-text-soft)] hover:bg-[var(--sidebar-hover)] hover:text-[#F7F0E8]'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-[1px] ${
                            active ? 'text-[#E4CDAF]' : 'text-[#D7A6AD]/75 group-hover:text-[#E4CDAF]'
                          }`}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-[var(--sidebar-border)] p-3 bg-[var(--sidebar-surface)]/45">
          {!collapsed && profile && (
            <div className="mb-2.5 px-2">
              <p className="text-xs font-medium text-[#F7F0E8] truncate">
                {profile.displayName}
              </p>
              <p className="text-[11px] text-[#E4CDAF]/75 font-mono-num">
                Level {profile.level} · {profile.xp} XP
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-[var(--sidebar-text-soft)] hover:bg-[var(--sidebar-hover)] hover:text-[#F7F0E8] whitespace-nowrap transition-colors"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0 text-[#D7A6AD]" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Calm single-row Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-subtle)] bg-[var(--app-bg)]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveNav('dashboard')}
              className="md:hidden h-7 w-7 rounded-lg bg-[#3B101B] border border-[#E4CDAF]/30 text-[#F7F0E8] flex items-center justify-center font-display font-medium text-xs shrink-0"
              aria-label="Go to Dashboard"
            >
              {logoGlyph}
            </button>
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline text-[var(--text-muted)] whitespace-nowrap">{currentMeta.group}</span>
              <span className="hidden sm:inline text-[var(--border-strong)]">/</span>
              <span className="font-display font-medium text-[var(--heading-color)] truncate whitespace-nowrap">
                {currentMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCommandPalette('search')}
              aria-label="Quick switch and search"
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--surface-sunken)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] whitespace-nowrap shrink-0 transition-colors"
            >
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span className="hidden lg:inline">Search</span>
              <span className="hidden lg:inline text-[10px] font-mono-num text-[var(--text-muted)] border border-[var(--border-subtle)] rounded px-1">
                ⌘K
              </span>
            </button>
            <button
              type="button"
              onClick={() => openCommandPalette('capture')}
              aria-label="Quick log"
              className="life-btn-primary !py-1.5 !px-3 !text-xs shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Log</span>
            </button>
            <div className="hidden sm:block h-4 w-px bg-[var(--border-subtle)] mx-0.5" />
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
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              >
                {sensitiveUnlocked ? <Unlock className="h-4 w-4 text-brand" /> : <Lock className="h-4 w-4" />}
              </button>
            )}
            <div className="hidden xl:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => openFocusTimer(null)}
              title="Focus timer"
              aria-label="Focus timer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] whitespace-nowrap shrink-0 transition-colors"
            >
              <Timer className="h-4 w-4" />
              <span className="hidden md:inline">Focus</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] rounded-full bg-brand px-1 text-[10px] font-medium flex items-center justify-center font-mono-num">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div
                  ref={notifPanelRef}
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-3.5 z-50 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 px-1 pb-2 border-b border-[var(--border-subtle)]">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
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
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              {preferences?.themeMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              title={profile?.displayName || 'Profile & Settings'}
              aria-label="Profile and settings"
              className="h-7 w-7 rounded-full bg-[#3B101B] dark:bg-[#D7A6AD] text-[#F7F0E8] dark:text-[#220B12] font-display text-xs font-medium flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity"
            >
              {(profile?.displayName || 'U').slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-7 pb-24 md:pb-12">
          <SyncConflictBanner />
          <PageTransition transitionKey={activeNav}>{renderView()}</PageTransition>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-15 border-t border-[var(--border-subtle)] bg-[var(--surface)]/95 backdrop-blur-md grid grid-cols-5 items-center px-1">
        {MOBILE_TABS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeNav === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveNav(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] transition-colors ${
                active ? 'text-brand font-medium' : 'text-[var(--text-muted)]'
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
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] text-[var(--text-muted)]"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div ref={mobileBackdropRef} className="fixed inset-0 bg-[#22080f]/60 backdrop-blur-[2px]" onClick={() => setMobileDrawerOpen(false)} />
          <div ref={mobileDrawerRef} className="relative ml-auto w-72 max-w-[86vw] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] h-full border-l border-[var(--sidebar-border)] flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--sidebar-border)]">
              <span className="font-display text-lg font-medium text-[#F7F0E8]">{productName}</span>
              <button type="button" onClick={() => setMobileDrawerOpen(false)} aria-label="Close menu" className="p-2 text-[var(--sidebar-muted)] hover:text-[#F7F0E8]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {NAV_GROUPS.map((group) => {
                const isGroupCollapsed = Boolean(collapsedGroups[group]);
                return (
                  <div key={group} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      aria-expanded={!isGroupCollapsed}
                      className="w-full flex items-center justify-between px-3 pb-1 text-[11px] font-medium text-[var(--sidebar-muted)]"
                    >
                      <span>{group}</span>
                      {isGroupCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                    {!isGroupCollapsed &&
                      NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                        const Icon = item.icon;
                        const active = activeNav === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveNav(item.id)}
                            className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2 text-sm border ${
                              active
                                ? 'bg-[var(--sidebar-active)] border-[var(--sidebar-active-border)] text-[#F7F0E8] font-medium'
                                : 'border-transparent text-[var(--sidebar-text-soft)] hover:bg-[var(--sidebar-hover)]'
                            }`}
                          >
                            <Icon className={`h-4 w-4 ${active ? 'text-[#E4CDAF]' : 'text-[#D7A6AD]/75'}`} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                  </div>
                );
              })}
            </div>
            <div className="p-3 border-t border-[var(--sidebar-border)] space-y-2 bg-[var(--sidebar-surface)]/45">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => logOut()}
                className="w-full min-h-[44px] flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-[var(--sidebar-text-soft)] hover:bg-[var(--sidebar-hover)] hover:text-[#F7F0E8]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#D7A6AD]" />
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
