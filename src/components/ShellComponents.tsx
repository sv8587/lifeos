import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pause,
  Play,
  RotateCcw,
  Timer,
  WifiOff,
  X,
  AlertTriangle,
} from 'lucide-react';
import { authFetch, signInWithGoogle } from '../lib/firebase';
import { useOnlineStatus, usePWAInstall } from '../lib/pwa';
import { useAppStore } from '../store/useAppStore';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        {compact ? 'Install' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Install on iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6">
              <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">Install on iPhone or iPad</h3>
              <p className="mt-2 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-brand py-2 text-sm font-medium text-white"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }
  return null;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);
  const flushSyncQueue = useAppStore((s) => s.flushSyncQueue);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      flushSyncQueue();
    }
  }, [isOnline, pendingSyncCount, flushSyncQueue]);

  if (isOnline && pendingSyncCount === 0) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 z-40 flex items-center gap-2.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/90 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-100 shadow-sm">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {!isOnline
          ? `Offline mode — ${pendingSyncCount} change(s) queued locally`
          : `Syncing ${pendingSyncCount} queued change(s)...`}
      </span>
      {isOnline && pendingSyncCount > 0 && (
        <button type="button" onClick={flushSyncQueue} className="underline ml-1 whitespace-nowrap">
          Retry now
        </button>
      )}
    </div>
  );
};

export const ToastHost: React.FC = () => {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm shadow-sm ${
            t.kind === 'error'
              ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950 text-red-900 dark:text-red-100'
              : t.kind === 'success'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-100'
                : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100'
          }`}
        >
          <span>{t.message}</span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5 opacity-60 hover:opacity-100" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const SyncConflictBanner: React.FC = () => {
  const conflicts = useAppStore((s) => s.conflicts);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  if (conflicts.length === 0) return null;

  return (
    <div className="mb-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
            Sync conflict requires your review ({conflicts.length})
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-200 mt-0.5">
            Changes made offline collided with newer server edits. Choose which version to keep.
          </p>
          <div className="mt-3 space-y-2">
            {conflicts.map((c) => (
              <div
                key={c.opId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-800 p-2.5 text-xs"
              >
                <span className="text-stone-800 dark:text-stone-200 truncate">
                  {String(c.localPayload?.['title'] || c.entityId)}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => resolveConflict(c.opId, 'keep_local')}
                    className="px-2.5 py-1 rounded bg-brand text-white font-medium"
                  >
                    Keep my edit
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveConflict(c.opId, 'keep_server')}
                    className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200"
                  >
                    Use server version
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const FocusTimerModal: React.FC = () => {
  const open = useAppStore((s) => s.focusTimerOpen);
  const taskId = useAppStore((s) => s.focusTimerTaskId);
  const close = useAppStore((s) => s.closeFocusTimer);
  const tasks = useAppStore((s) => s.tasks);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);

  const [durationMins, setDurationMins] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [category, setCategory] = useState('Deep Work');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const linkedTask = tasks.find((t) => t.id === taskId);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (secondsLeft === 0 && running) {
      setRunning(false);
      pushToast('Focus session complete. Take a short break.', 'success');
    }
  }, [secondsLeft, running, pushToast]);

  if (!open) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const handleSave = async () => {
    const elapsedMins = Math.max(1, Math.round((durationMins * 60 - secondsLeft) / 60) || durationMins);
    setSaving(true);
    try {
      const res = await authFetch('/api/focus-sessions', {
        method: 'POST',
        body: JSON.stringify({
          taskId,
          category: linkedTask?.category || category,
          date: new Date().toISOString().slice(0, 10),
          durationMinutes: elapsedMins,
          notes,
        }),
      });
      if (!res.ok) throw new Error();
      pushToast(`Logged ${elapsedMins} minutes of focus.`, 'success');
      await hydrate();
      close();
    } catch {
      pushToast('Could not save focus session.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-brand" />
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">Focus session</h2>
          </div>
          <button type="button" onClick={close} aria-label="Close focus timer" className="p-1 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        {linkedTask && (
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
            Focusing on: <span className="font-medium text-stone-800 dark:text-stone-200">{linkedTask.title}</span>
          </p>
        )}

        <div className="my-6 text-center">
          <div className="font-mono-num text-5xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
          <div className="mt-4 flex items-center justify-center gap-2">
            {[15, 25, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setRunning(false);
                  setDurationMins(m);
                  setSecondsLeft(m * 60);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  durationMins === m
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(durationMins * 60);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2.5 text-sm text-stone-700 dark:text-stone-200"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (e.g. DSA, Personal Project)"
            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Short reflection or what you finished"
            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
          />
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="w-full rounded-lg border border-stone-300 dark:border-stone-700 py-2 text-sm font-medium text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
          >
            {saving ? 'Saving session...' : 'Log focus session'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AuthScreen: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex flex-col lg:flex-row">
      <div className="flex-1 flex flex-col justify-between p-8 lg:p-16 max-w-2xl">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-brand text-white flex items-center justify-center font-semibold text-sm">
            L
          </div>
          <span className="text-base font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            LifeOS
          </span>
        </div>

        <div className="my-12">
          <h1
            className="text-3xl sm:text-5xl font-semibold tracking-tight text-stone-900 dark:text-stone-50 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            One calm workspace for your entire life.
          </h1>
          <p className="mt-5 text-base text-stone-600 dark:text-stone-400 leading-relaxed max-w-lg">
            Plan realistic days with an adaptive AI assistant, track Semester 4 academics, build CSE skills and freelance projects, care for your health and habits, learn Tamil and French, and reflect privately — synced across devices and available offline.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={busy}
              className="inline-flex items-center gap-3 rounded-lg bg-brand px-6 py-3 text-sm font-medium text-white transition-opacity disabled:opacity-60"
            >
              {busy ? 'Opening Google Sign-In...' : 'Continue with Google'}
            </button>
            <PWAInstallButton />
          </div>

          {error && (
            <p className="mt-4 text-sm text-red-700 dark:text-red-400">{error}</p>
          )}
        </div>

        <p className="text-xs text-stone-500 dark:text-stone-500">
          Consistency over perfection · Progress over planning · Sustainable productivity over burnout
        </p>
      </div>

      <div className="hidden lg:flex flex-1 bg-stone-900 text-stone-100 p-16 flex-col justify-center">
        <div className="max-w-md space-y-8">
          <div>
            <p className="text-xs text-stone-400 mb-2">01. Realistic Daily Planning</p>
            <p className="text-lg font-medium text-stone-100 leading-snug">
              Caps focused work to your real daily capacity and respects your 11 PM bedtime target.
            </p>
          </div>
          <div className="border-t border-stone-800 pt-8">
            <p className="text-xs text-stone-400 mb-2">02. Minimum-Day Habit Anchors</p>
            <p className="text-lg font-medium text-stone-100 leading-snug">
              7-minute yoga, 5-minute skincare, 2-minute haircare. Showing up counts even on low-energy days.
            </p>
          </div>
          <div className="border-t border-stone-800 pt-8">
            <p className="text-xs text-stone-400 mb-2">03. Private, Synced, Offline-Ready</p>
            <p className="text-lg font-medium text-stone-100 leading-snug">
              Backed by relational PostgreSQL with account-scoped privacy and local IndexedDB offline queuing.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OnboardingFlow: React.FC = () => {
  const profile = useAppStore((s) => s.profile);
  const preferences = useAppStore((s) => s.preferences);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const updatePreferences = useAppStore((s) => s.updatePreferences);
  const pushToast = useAppStore((s) => s.pushToast);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [productName, setProductName] = useState(profile?.productName || 'LifeOS');
  const [wakeUpTime, setWakeUpTime] = useState(preferences?.wakeUpTime || '06:00');
  const [bedTime, setBedTime] = useState(preferences?.bedTime || '23:00');
  const [productiveHours, setProductiveHours] = useState(preferences?.productiveHoursPerDay || '5.5');
  const [personalCareHours, setPersonalCareHours] = useState(preferences?.personalCareHoursPerDay || '2.5');
  const [workStyle, setWorkStyle] = useState(preferences?.preferredWorkStyle || 'night_owl');
  const [collegeStartDate, setCollegeStartDate] = useState(preferences?.collegeStartDate || '2027-01-07');
  const [timezone, setTimezone] = useState(preferences?.timezone || 'Asia/Kolkata');
  const [saving, setSaving] = useState(false);

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updatePreferences({
        wakeUpTime,
        bedTime,
        productiveHoursPerDay: productiveHours,
        personalCareHoursPerDay: personalCareHours,
        preferredWorkStyle: workStyle as 'morning' | 'balanced' | 'night_owl',
        collegeStartDate,
        timezone,
      });
      await updateProfile({
        displayName: displayName.trim() || 'Student',
        productName: productName.trim() || 'LifeOS',
        onboardingCompleted: true,
      });
      pushToast('Workspace ready. Welcome aboard.', 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-4 sm:p-8">
      <form
        onSubmit={handleComplete}
        className="w-full max-w-2xl rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-10 space-y-6"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
            Personalize your operating system
          </h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400">
            Confirm your baseline rhythm. All responsibilities, goals, and branding stay editable anytime in Settings.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Your name</span>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Workspace name</span>
            <input
              required
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Target wake-up</span>
            <input
              type="time"
              value={wakeUpTime}
              onChange={(e) => setWakeUpTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Target bedtime</span>
            <input
              type="time"
              value={bedTime}
              onChange={(e) => setBedTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Daily focused work capacity (hours)</span>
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
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Personal care, hobbies & rest (hours)</span>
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
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Preferred work rhythm</span>
            <select
              value={workStyle}
              onChange={(e) => setWorkStyle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            >
              <option value="night_owl">Night owl (evening focus, protecting bedtime)</option>
              <option value="balanced">Balanced across day</option>
              <option value="morning">Early bird (morning focus)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Semester 4 start date</span>
            <input
              type="date"
              value={collegeStartDate}
              onChange={(e) => setCollegeStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">Time zone</span>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
          </label>
        </div>

        <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4 text-xs text-stone-600 dark:text-stone-400 space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-stone-800 dark:text-stone-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-brand" />
            Ready with your active life areas
          </div>
          <p>
            College & Semester 4 (subjects kept blank until you add or import them) · SIH & Hackathons · Club Responsibilities · Kathak · Internships · Personal Projects · DSA · Freelancing · Interview Prep.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-6 py-2.5 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Enter workspace'}
          </button>
        </div>
      </form>
    </div>
  );
};
