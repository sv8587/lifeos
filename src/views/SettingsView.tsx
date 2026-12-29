import React, { useState } from 'react';
import {
  Bell,
  Download,
  Moon,
  Palette,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { PWAInstallButton } from '../components/ShellComponents';
import { authFetch, logOut } from '../lib/firebase';
import { requestBrowserNotificationPermission } from '../lib/pwa';
import { useAppStore } from '../store/useAppStore';

const PALETTES = [
  { name: 'Calm Teal', primary: '#0f766e', secondary: '#334155', accent: '#d97706', bg: '#fafaf9' },
  { name: 'Botanical Forest', primary: '#15803d', secondary: '#3f3f46', accent: '#ca8a04', bg: '#f8faf8' },
  { name: 'Warm Terracotta', primary: '#b45309', secondary: '#44403c', accent: '#0f766e', bg: '#fbf9f5' },
  { name: 'Deep Slate', primary: '#1d4ed8', secondary: '#334155', accent: '#d97706', bg: '#f8fafc' },
  { name: 'Plum Dusk', primary: '#7e22ce', secondary: '#3f3f46', accent: '#db2777', bg: '#faf8fc' },
];

const FONTS = [
  { name: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Crisp geometric)' },
  { name: 'DM Sans', label: 'DM Sans (Clean humanist)' },
  { name: 'Manrope', label: 'Manrope (Structured modern)' },
  { name: 'Fraunces', label: 'Fraunces (Editorial serif)' },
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
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>(preferences?.timeFormat || '12h');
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
      timeFormat,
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

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
          Settings & Personalization
        </h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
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
              value={preferences?.primaryColor || '#0f766e'}
              onChange={(e) => updatePreferences({ primaryColor: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Secondary</span>
            <input
              type="color"
              value={preferences?.secondaryColor || '#334155'}
              onChange={(e) => updatePreferences({ secondaryColor: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Accent</span>
            <input
              type="color"
              value={preferences?.accentColor || '#d97706'}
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
      <form onSubmit={handleSaveRoutine} className="surface-card rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
          Daily Rhythm & AI Planning Baseline
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Wake-up target</span>
            <input
              type="time"
              value={wakeUpTime}
              onChange={(e) => setWakeUpTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Bedtime target</span>
            <input
              type="time"
              value={bedTime}
              onChange={(e) => setBedTime(e.target.value)}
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
            <input
              type="date"
              value={collegeStartDate}
              onChange={(e) => setCollegeStartDate(e.target.value)}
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
            <label className="block">
              <span className="text-xs text-stone-600 dark:text-stone-400">Clock</span>
              <select
                value={timeFormat}
                onChange={(e) => setTimeFormat(e.target.value === '24h' ? '24h' : '12h')}
                className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-sm text-stone-900 dark:text-stone-100"
              >
                <option value="12h">12-hour</option>
                <option value="24h">24-hour</option>
              </select>
            </label>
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
      <form onSubmit={handleSaveNotifications} className="surface-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
            <Bell className="h-4 w-4 text-brand" />
            Notifications & Quiet Hours
          </div>
          <button
            type="button"
            onClick={handleEnableBrowserPush}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            Enable browser reminders
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Quiet start</span>
            <input
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Quiet end</span>
            <input
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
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

      {/* Nutrition Profile Shortcut */}
      <div className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Nutrition profile & mess menus
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            Manage dietary preferences, allergies, safe calorie/protein estimates, and active mess menus inside Health & Fitness.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('health')}
          className="rounded-lg border border-brand/40 bg-brand/5 px-3.5 py-2 text-xs font-medium text-brand hover:bg-brand/10 whitespace-nowrap"
        >
          Open Health & Nutrition
        </button>
      </div>

      {/* Connected Modules Shortcut */}
      <div className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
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
      <div className="surface-card rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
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
