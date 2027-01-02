import React, { useRef, useState } from 'react';
import {
  Bell,
  Download,
  Lock,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { runReminderEvaluationNow } from '../components/ReminderEngine';
import { PWAInstallButton } from '../components/ShellComponents';
import { authFetch, logOut } from '../lib/firebase';
import { requestBrowserNotificationPermission, sendLocalNotification } from '../lib/pwa';
import { useAppStore } from '../store/useAppStore';
import { DateInput, TimeInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

const PALETTES = [
  { name: 'Luxury Burgundy', primary: '#651C2B', secondary: '#3B101B', accent: '#C58A56', bg: '#F7F0E8' },
  { name: 'Rosewood & Cream', primary: '#8E4655', secondary: '#3B101B', accent: '#A5A77C', bg: '#F7F0E8' },
  { name: 'Champagne Editorial', primary: '#7A4E2D', secondary: '#3B101B', accent: '#C58A56', bg: '#F6EDE0' },
  { name: 'Botanical Sage', primary: '#555E3A', secondary: '#3B101B', accent: '#8E4655', bg: '#F3F2EA' },
  { name: 'Slate Academic', primary: '#445C72', secondary: '#3B101B', accent: '#C58A56', bg: '#F1F3F5' },
  { name: 'Plum Dusk', primary: '#6A476E', secondary: '#3B101B', accent: '#D7A6AD', bg: '#F7F2F8' },
];

const FONTS = [
  { name: 'DM Sans', label: 'DM Sans (Official editorial body)' },
  { name: 'Inter', label: 'Inter (Clean modern sans)' },
  { name: 'Playfair Display', label: 'Playfair Display (Luxury serif)' },
  { name: 'DM Serif Display', label: 'DM Serif Display (Refined serif)' },
];

const NOTIF_CATEGORIES = [
  { key: 'reminder', label: 'Task reminders' },
  { key: 'habit', label: 'Daily habit anchors' },
  { key: 'class', label: 'College classes & deadlines' },
  { key: 'wellness', label: 'Wind-down & bedtime' },
  { key: 'review', label: 'Weekly reflection check-in' },
  { key: 'Breakfast', label: 'Breakfast reminder' },
  { key: 'Lunch', label: 'Lunch reminder' },
  { key: 'Evening snacks', label: 'Evening snacks reminder' },
  { key: 'Dinner', label: 'Dinner reminder' },
  { key: 'Hydration', label: 'Hydration check-ins' },
  { key: 'Morning skincare', label: 'Morning skincare' },
  { key: 'Evening skincare', label: 'Evening skincare' },
  { key: 'Hair wash', label: 'Hair wash' },
  { key: 'Haircare', label: 'Haircare' },
  { key: 'Yoga', label: 'Yoga' },
  { key: 'Wind-down', label: 'Wind-down' },
  { key: 'cycle_discreet', label: 'Personal cycle check-in (discreet preview)' },
];

export const SettingsView: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const notificationPreferences = useAppStore((s) => s.notificationPreferences);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const updatePreferences = useAppStore((s) => s.updatePreferences);
  const pushToast = useAppStore((s) => s.pushToast);
  const resetWorkspace = useAppStore((s) => s.resetWorkspace);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openHealthTab = useAppStore((s) => s.openHealthTab);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const privacyLockHasPin = useAppStore((s) => s.privacyLockHasPin);
  const privacyAutoLockMinutes = useAppStore((s) => s.privacyAutoLockMinutes);
  const privacyMaskNotifications = useAppStore((s) => s.privacyMaskNotifications);
  const setPrivacyLockMeta = useAppStore((s) => s.setPrivacyLockMeta);
  const lockSensitive = useAppStore((s) => s.lockSensitive);
  const notifications = useAppStore((s) => s.notifications);
  const setNotifications = useAppStore((s) => s.setNotifications);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [productName, setProductName] = useState(profile?.productName || 'LifeOS');
  const [logoGlyph, setLogoGlyph] = useState(profile?.logoGlyph || 'L');
  const [bio, setBio] = useState(profile?.bio || '');

  const [wakeUpTime, setWakeUpTime] = useState(preferences?.wakeUpTime || '06:00');
  const [bedTime, setBedTime] = useState(preferences?.bedTime || '23:00');
  const [productiveHours, setProductiveHours] = useState(preferences?.productiveHoursPerDay || '5.5');
  const [personalCareHours, setPersonalCareHours] = useState(preferences?.personalCareHoursPerDay || '2.5');
  const [workStyle, setWorkStyle] = useState(preferences?.preferredWorkStyle || 'night_owl');
  const [collegeStartDate, setCollegeStartDate] = useState(preferences?.collegeStartDate || '2027-01-07');
  const [timezone, setTimezone] = useState(preferences?.timezone || 'Asia/Kolkata');
  const [weekStart, setWeekStart] = useState<'monday' | 'sunday'>(preferences?.weekStart || 'monday');
  const [aiMode, setAiMode] = useState<'adaptive' | 'supportive' | 'direct'>(preferences?.aiPersonalityMode || 'adaptive');

  const [quietStart, setQuietStart] = useState(notificationPreferences?.quietHoursStart || '23:00');
  const [quietEnd, setQuietEnd] = useState(notificationPreferences?.quietHoursEnd || '06:00');
  const [maxDaily, setMaxDaily] = useState(notificationPreferences?.maxDailyReminders ?? 6);
  const [snoozeMinutes, setSnoozeMinutes] = useState(notificationPreferences?.snoozeMinutes ?? 15);
  const [enabledCats, setEnabledCats] = useState<string[]>(
    notificationPreferences?.enabledCategories || ['reminder', 'habit', 'class', 'wellness'],
  );

  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [pinNew, setPinNew] = useState('');
  const [pinCurrent, setPinCurrent] = useState('');
  const [autoLockMins, setAutoLockMins] = useState(privacyAutoLockMinutes || 15);
  const [maskNotifs, setMaskNotifs] = useState(privacyMaskNotifications ?? true);
  const [resetLockText, setResetLockText] = useState('');
  const [savingLock, setSavingLock] = useState(false);
  const [pushStatus, setPushStatus] = useState<string>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      displayName: displayName.trim() || 'Student',
      productName: productName.trim() || 'LifeOS',
      logoGlyph: (logoGlyph.trim() || 'L').slice(0, 2),
      bio: bio.trim(),
    });
    pushToast('Profile and branding saved.', 'success');
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePreferences({
      wakeUpTime,
      bedTime,
      productiveHoursPerDay: productiveHours,
      personalCareHoursPerDay: personalCareHours,
      preferredWorkStyle: workStyle,
      collegeStartDate,
      timezone: timezone.trim() || 'Asia/Kolkata',
      timeFormat: '24h',
      weekStart,
      aiPersonalityMode: aiMode,
    });
    pushToast('Routine & regional settings saved.', 'success');
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/notification-preferences', {
      method: 'PATCH',
      body: JSON.stringify({
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
        enabledCategories: enabledCats,
        maxDailyReminders: Number(maxDaily),
        snoozeMinutes: Number(snoozeMinutes),
      }),
    });
    if (!res.ok) {
      pushToast('Could not save notification preferences.', 'error');
      return;
    }
    pushToast('Notification preferences saved.', 'success');
  };

  const handleEnableBrowserPush = async () => {
    const status = await requestBrowserNotificationPermission();
    setPushStatus(status);
    if (status === 'granted') {
      await authFetch('/api/notification-preferences', {
        method: 'PATCH',
        body: JSON.stringify({ browserPushEnabled: true }),
      });
      pushToast('Browser reminders enabled.', 'success');
    } else if (status === 'unsupported') {
      pushToast('Browser notifications are not supported on this device.', 'info');
    } else {
      pushToast('Notifications permission was declined.', 'info');
    }
  };

  const handleTestReminder = async () => {
    const res = await authFetch('/api/notifications/test', { method: 'POST' });
    if (!res.ok) {
      pushToast('Could not send test reminder.', 'error');
      return;
    }
    const data = await res.json();
    if (data.notification) {
      setNotifications([data.notification, ...notifications]);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        sendLocalNotification(data.notification.title, data.notification.body, data.notification.id);
      }
      pushToast('Test reminder delivered.', 'success');
    }
  };

  const handleSetPrivacyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pinNew)) {
      pushToast('PIN must be 4 to 6 digits.', 'error');
      return;
    }
    setSavingLock(true);
    try {
      const res = await authFetch('/api/privacy-lock/set', {
        method: 'POST',
        body: JSON.stringify({
          pin: pinNew,
          currentPin: privacyLockHasPin ? pinCurrent : undefined,
          autoLockMinutes: autoLockMins,
          maskNotificationsWhenLocked: maskNotifs,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(body.error || 'Could not save privacy PIN.', 'error');
        return;
      }
      setPrivacyLockMeta(body);
      lockSensitive();
      setPinNew('');
      setPinCurrent('');
      pushToast('Privacy lock saved and armed.', 'success');
    } finally {
      setSavingLock(false);
    }
  };

  const handleUpdateLockPrefs = async () => {
    setSavingLock(true);
    try {
      const res = await authFetch('/api/privacy-lock/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          autoLockMinutes: autoLockMins,
          maskNotificationsWhenLocked: maskNotifs,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(body.error || 'Could not update privacy lock preferences.', 'error');
        return;
      }
      setPrivacyLockMeta(body);
      pushToast('Privacy lock options updated.', 'success');
    } finally {
      setSavingLock(false);
    }
  };

  const handleDisableLock = async () => {
    setSavingLock(true);
    try {
      const res = await authFetch('/api/privacy-lock/settings', {
        method: 'PATCH',
        body: JSON.stringify({ lockEnabled: false, currentPin: pinCurrent }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(body.error || 'Enter your current PIN to disable lock.', 'error');
        return;
      }
      setPrivacyLockMeta(body);
      setPinCurrent('');
      pushToast('Privacy lock disabled.', 'info');
    } finally {
      setSavingLock(false);
    }
  };

  const handleResetLock = async () => {
    if (resetLockText !== 'RESET') return;
    setSavingLock(true);
    try {
      const res = await authFetch('/api/privacy-lock/reset', {
        method: 'POST',
        body: JSON.stringify({ confirm: 'RESET' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(body.error || 'Could not reset privacy lock.', 'error');
        return;
      }
      setPrivacyLockMeta(body);
      setResetLockText('');
      setPinCurrent('');
      setPinNew('');
      pushToast('Privacy PIN cleared.', 'info');
    } finally {
      setSavingLock(false);
    }
  };

  const handleExportAll = async () => {
    try {
      const res = await authFetch('/api/export?scope=all');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Full workspace backup downloaded.', 'success');
    } catch {
      pushToast('Could not export workspace data.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') return;
    setDeleting(true);
    try {
      const res = await authFetch('/api/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      if (!res.ok) throw new Error();
      resetWorkspace();
      await logOut();
    } catch {
      pushToast('Could not delete account.', 'error');
      setDeleting(false);
    }
  };

  const toggleCat = (key: string) => {
    setEnabledCats((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, []);

  return (
    <div ref={rootRef} className="space-y-6 max-w-4xl">
      <div data-gsap-header>
        <h1 className="life-title text-[var(--text-primary)]">
          Settings & Personalization
        </h1>
        <p className="life-subtitle mt-1.5">
          Customize your identity, daily rhythm, appearance, notifications, and data
        </p>
      </div>

      {/* Profile & Branding */}
      <form onSubmit={handleSaveProfile} className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
          <User className="h-4 w-4 text-brand" />
          Profile & Branding
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Your name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">App name</span>
            <input
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Logo monogram (1–2 chars)</span>
            <input
              maxLength={2}
              value={logoGlyph}
              onChange={(e) => setLogoGlyph(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
        </div>
        <label className="block">
          <span className="text-xs text-stone-600 dark:text-stone-400">Short personal note / philosophy</span>
          <input
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Consistency over perfection."
            className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
          />
        </label>
        <div className="flex justify-end">
          <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white whitespace-nowrap">
            Save profile
          </button>
        </div>
      </form>

      {/* Theme & Appearance */}
      <div className="surface-card rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Palette className="h-4 w-4 text-brand" />
            Appearance & Theme
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 p-1">
            <button
              type="button"
              onClick={() => updatePreferences({ themeMode: 'light' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                preferences?.themeMode !== 'dark'
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ themeMode: 'dark' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                preferences?.themeMode === 'dark'
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mb-2">Color presets</p>
          <div className="flex flex-wrap gap-2">
            {PALETTES.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() =>
                  updatePreferences({
                    primaryColor: p.primary,
                    secondaryColor: p.secondary,
                    accentColor: p.accent,
                    backgroundColor: p.bg,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
              >
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.primary }} />
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Primary</span>
            <input
              type="color"
              value={preferences?.primaryColor || '#651C2B'}
              onChange={(e) => updatePreferences({ primaryColor: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Secondary</span>
            <input
              type="color"
              value={preferences?.secondaryColor || '#3B101B'}
              onChange={(e) => updatePreferences({ secondaryColor: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Accent</span>
            <input
              type="color"
              value={preferences?.accentColor || '#C58A56'}
              onChange={(e) => updatePreferences({ accentColor: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Light canvas</span>
            <input
              type="color"
              value={preferences?.backgroundColor || '#fafaf9'}
              onChange={(e) => updatePreferences({ backgroundColor: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent p-0.5 cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Font pairing</span>
            <select
              value={preferences?.fontFamily || 'Plus Jakarta Sans'}
              onChange={(e) => updatePreferences({ fontFamily: e.target.value })}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            >
              {FONTS.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Card style</span>
            <select
              value={preferences?.cardStyle || 'bordered'}
              onChange={(e) => updatePreferences({ cardStyle: e.target.value as 'bordered' | 'soft' | 'flat' })}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            >
              <option value="bordered">Bordered (hairline clarity)</option>
              <option value="soft">Soft (gentle elevation)</option>
              <option value="flat">Flat (minimal tonal)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Routine & Regional */}
      <form data-gsap-reveal onSubmit={handleSaveRoutine} className="surface-card rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
          Daily Rhythm & AI Planning Baseline
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Wake-up target</span>
            <TimeInput
              value={wakeUpTime}
              onChange={setWakeUpTime}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Bedtime target</span>
            <TimeInput
              value={bedTime}
              onChange={setBedTime}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Focus capacity (hrs/day)</span>
            <input
              type="number"
              step="0.5"
              min="2"
              max="10"
              value={productiveHours}
              onChange={(e) => setProductiveHours(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Self-care & hobbies (hrs/day)</span>
            <input
              type="number"
              step="0.5"
              min="1"
              max="8"
              value={personalCareHours}
              onChange={(e) => setPersonalCareHours(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Work rhythm</span>
            <select
              value={workStyle}
              onChange={(e) => setWorkStyle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            >
              <option value="night_owl">Night owl</option>
              <option value="balanced">Balanced</option>
              <option value="morning">Early bird</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">AI planner tone</span>
            <select
              value={aiMode}
              onChange={(e) => setAiMode(e.target.value as 'adaptive' | 'supportive' | 'direct')}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            >
              <option value="adaptive">Adaptive</option>
              <option value="supportive">Gentle & supportive</option>
              <option value="direct">Concise & direct</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Semester 4 start date</span>
            <DateInput
              value={collegeStartDate}
              onChange={setCollegeStartDate}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Time zone</span>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <div className="block">
              <span className="text-xs text-stone-600 dark:text-stone-400">Clock</span>
              <div className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-900 px-2.5 py-2 text-sm font-mono-num text-stone-700 dark:text-stone-300">
                24-hour (HH:mm)
              </div>
            </div>
            <label className="block">
              <span className="text-xs text-stone-600 dark:text-stone-400">Week start</span>
              <select
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value === 'sunday' ? 'sunday' : 'monday')}
                className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-sm text-stone-900 dark:text-stone-100"
              >
                <option value="monday">Mon</option>
                <option value="sunday">Sun</option>
              </select>
            </label>
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white whitespace-nowrap">
            Save rhythm
          </button>
        </div>
      </form>

      {/* Notifications */}
      <form data-gsap-reveal onSubmit={handleSaveNotifications} className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Bell className="h-4 w-4 text-brand" />
            Notifications & Quiet Hours
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-stone-500">
              Browser:{' '}
              <strong className="text-stone-700 dark:text-stone-200">
                {pushStatus === 'granted'
                  ? 'Allowed'
                  : pushStatus === 'denied'
                    ? 'Blocked'
                    : pushStatus === 'unsupported'
                      ? 'Unsupported'
                      : 'Not enabled'}
              </strong>
            </span>
            <button
              type="button"
              onClick={handleEnableBrowserPush}
              className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
            >
              Enable browser reminders
            </button>
            <button
              type="button"
              onClick={() => void runReminderEvaluationNow({ silent: false })}
              className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
            >
              Check now
            </button>
            <button
              type="button"
              onClick={() => void handleTestReminder()}
              className="rounded-lg border border-brand/40 bg-brand/5 px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand/10 whitespace-nowrap"
            >
              Send test
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Quiet start</span>
            <TimeInput
              value={quietStart}
              onChange={setQuietStart}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Quiet end</span>
            <TimeInput
              value={quietEnd}
              onChange={setQuietEnd}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Max/day</span>
            <input
              type="number"
              min={1}
              max={20}
              value={maxDaily}
              onChange={(e) => setMaxDaily(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Snooze (min)</span>
            <input
              type="number"
              min={5}
              max={120}
              value={snoozeMinutes}
              onChange={(e) => setSnoozeMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          {NOTIF_CATEGORIES.map((c) => (
            <label key={c.key} className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={enabledCats.includes(c.key)}
                onChange={() => toggleCat(c.key)}
                className="accent-brand"
              />
              {c.label}
            </label>
          ))}
        </div>
        <div className="flex justify-end">
          <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white whitespace-nowrap">
            Save notifications
          </button>
        </div>
      </form>

      {/* Privacy Lock (Cycle & Journal) */}
      <section data-gsap-reveal className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Lock className="h-4 w-4 text-brand" />
            Privacy Lock (Cycle & Journal)
          </div>
          <span className="text-[11px] font-medium text-stone-500">
            {privacyLockEnabled ? 'Enabled · Protected by PIN' : 'Off'}
          </span>
        </div>
        <p className="text-xs text-stone-500 dark:text-stone-400">
          When enabled, cycle data, journal entries, search results, and sensitive notification previews stay discreetly hidden until you unlock with your PIN (hashed securely on the server).
        </p>

        <form onSubmit={handleSetPrivacyPin} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          {privacyLockHasPin && (
            <label className="block">
              <span className="text-xs text-stone-600 dark:text-stone-400">Current PIN</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinCurrent}
                onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="4–6 digits"
                className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
              />
            </label>
          )}
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">
              {privacyLockHasPin ? 'New PIN' : 'Set 4–6 digit PIN'}
            </span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinNew}
              onChange={(e) => setPinNew(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="4–6 digits"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={savingLock || pinNew.length < 4}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap"
            >
              {privacyLockHasPin ? 'Update PIN' : 'Enable lock'}
            </button>
            {privacyLockEnabled && (
              <button
                type="button"
                disabled={savingLock || pinCurrent.length < 4}
                onClick={() => void handleDisableLock()}
                className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs text-stone-700 dark:text-stone-300 disabled:opacity-40 whitespace-nowrap"
              >
                Disable
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-stone-100 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
              <input
                type="checkbox"
                checked={maskNotifs}
                onChange={(e) => setMaskNotifs(e.target.checked)}
                className="accent-brand"
              />
              Discreet notification previews while locked
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
              <span>Auto-lock after</span>
              <select
                value={autoLockMins}
                onChange={(e) => setAutoLockMins(Number(e.target.value))}
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-xs font-mono-num text-stone-900 dark:text-stone-100"
              >
                <option value={5}>5 min</option>
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            disabled={savingLock}
            onClick={() => void handleUpdateLockPrefs()}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            Save lock options
          </button>
        </div>

        {privacyLockHasPin && (
          <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone-500">Forgot PIN? Type <strong>RESET</strong> to clear lock (account signed in):</span>
            <input
              value={resetLockText}
              onChange={(e) => setResetLockText(e.target.value)}
              placeholder="RESET"
              className="w-24 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              disabled={resetLockText !== 'RESET' || savingLock}
              onClick={() => void handleResetLock()}
              className="rounded-lg border border-red-300 dark:border-red-800 px-2.5 py-1 text-xs text-red-700 dark:text-red-300 disabled:opacity-40"
            >
              Reset PIN
            </button>
          </div>
        )}
      </section>

      {/* 2027 Vision Board Startup Preference */}
      <div data-gsap-reveal className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Sparkles className="h-4 w-4 text-brand" />
            2027 Personal Vision Board
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Show your full-screen 2027 Vision Board every time you open LifeOS (even when already signed in), and choose whether to play the opening animation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-200 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences?.showVisionBoardOnLogin !== false}
              onChange={(e) => {
                void updatePreferences({ showVisionBoardOnLogin: e.target.checked });
                pushToast(
                  e.target.checked
                    ? 'Vision Board will open on every app launch.'
                    : 'App will open straight to your Dashboard.',
                  'info',
                );
              }}
              className="accent-brand"
            />
            Show on every open
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-200 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences?.visionBoardAnimations !== false}
              onChange={(e) => {
                void updatePreferences({ visionBoardAnimations: e.target.checked });
                pushToast(
                  e.target.checked
                    ? 'Opening animation enabled.'
                    : 'Opening animation disabled.',
                  'info',
                );
              }}
              className="accent-brand"
            />
            Opening animation
          </label>
          <button
            type="button"
            onClick={() => setActiveNav('vision_board')}
            className="rounded-lg border border-brand/40 bg-brand/5 px-3.5 py-2 text-xs font-medium text-brand hover:bg-brand/10 whitespace-nowrap"
          >
            Open Vision Board
          </button>
        </div>
      </div>

      {/* Nutrition Profile Shortcut */}
      <div data-gsap-reveal className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Nutrition profile & mess menus
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            Manage dietary preferences, allergies, safe calorie/protein estimates, and active mess menus inside Health & Fitness.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openHealthTab('cycle')}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            Cycle privacy & export
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('health')}
            className="rounded-lg border border-brand/40 bg-brand/5 px-3.5 py-2 text-xs font-medium text-brand hover:bg-brand/10 whitespace-nowrap"
          >
            Open Health & Nutrition
          </button>
        </div>
      </div>

      {/* Connected Modules Shortcut */}
      <div data-gsap-reveal className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Integrations & personal routines
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            Manage GitHub repository tracking, Duolingo profile linking, and skincare, haircare, and yoga routines.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveNav('projects')}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            Projects (GitHub)
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('languages')}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            Languages (Duolingo)
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('habits')}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            Habits & Care
          </button>
        </div>
      </div>

      {/* Install & Backup */}
      <div data-gsap-reveal className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            App install & data portability
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            Install {profile?.productName || 'LifeOS'} for offline access or download a complete JSON backup anytime.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export all data
          </button>
        </div>
      </div>

      {/* Delete Account */}
      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-red-900 dark:text-red-200">
          <Trash2 className="h-4 w-4" />
          Delete account & all saved records
        </div>
        <p className="text-xs text-red-800 dark:text-red-300">
          This permanently removes your profile, tasks, academics, habits, health logs, and private journal entries. Type <strong>DELETE</strong> to confirm.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="Type DELETE"
            className="w-48 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-stone-900 px-3 py-1.5 text-sm text-stone-900 dark:text-stone-100"
          />
          <button
            type="button"
            disabled={deleteConfirm !== 'DELETE' || deleting}
            onClick={handleDeleteAccount}
            className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap"
          >
            {deleting ? 'Deleting...' : 'Delete permanently'}
          </button>
        </div>
      </div>
    </div>
  );
};
