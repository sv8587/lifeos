import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Feather,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { ROUTINE_DOMAIN_META, type RoutineDomain } from '../../lib/routineEngine';
import { useAppStore } from '../../store/useAppStore';
import { DateInput, TimeInput } from '../ui/DateTimeInputs';
import { RoutineSuggestionsBar } from './RoutineSuggestionsBar';
import { RoutineAnalyticsPanel } from './RoutineAnalyticsPanel';
import { SundayReviewPanel } from './SundayReviewPanel';
import {
  SKIP_REASON_PRESETS,
  WEEKDAY_LABELS_SHORT,
  type RoutineBlueprintItem,
  type RoutineEngineState,
  type TodayRoutineItem,
} from './routineTypes';

interface Props {
  state: RoutineEngineState | null;
  loading: boolean;
  initialSubTab?: 'today' | 'domains' | 'weekly_review' | 'progress';
  onReload: () => void;
  onOpenOnboarding: () => void;
}

const DOMAIN_KEYS = Object.keys(ROUTINE_DOMAIN_META) as RoutineDomain[];

export const RoutineEngineHub: React.FC<Props> = ({
  state,
  loading,
  initialSubTab = 'today',
  onReload,
  onOpenOnboarding,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const hydrate = useAppStore((s) => s.hydrate);
  const [subTab, setSubTab] = useState<'today' | 'domains' | 'weekly_review' | 'progress'>(initialSubTab);
  const [domainFilter, setDomainFilter] = useState<'all' | RoutineDomain>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Skip / Reschedule / Snooze modal state
  const [skipItem, setSkipItem] = useState<TodayRoutineItem | null>(null);
  const [skipReason, setSkipReason] = useState('Low energy');
  const [rescheduleItem, setRescheduleItem] = useState<TodayRoutineItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(getTodayIsoIst());
  const [rescheduleWindow, setRescheduleWindow] = useState('Flexible evening window');
  const [snoozeItem, setSnoozeItem] = useState<TodayRoutineItem | null>(null);
  const [snoozeTime, setSnoozeTime] = useState('19:00');

  // Edit/Add Blueprint Item Modal
  const [editingItem, setEditingItem] = useState<RoutineBlueprintItem | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDomain, setFormDomain] = useState<RoutineDomain>('skincare');
  const [formSlot, setFormSlot] = useState<'morning' | 'midday' | 'evening' | 'night' | 'flexible' | 'weekly'>('flexible');
  const [formWindow, setFormWindow] = useState('');
  const [formDuration, setFormDuration] = useState('15');
  const [formMinDuration, setFormMinDuration] = useState('5');
  const [formWeekdays, setFormWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [formNotes, setFormNotes] = useState('');
  const [formReminderEnabled, setFormReminderEnabled] = useState(false);
  const [formReminderTime, setFormReminderTime] = useState('07:30');
  const [formInstructions, setFormInstructions] = useState('');

  // Quick Daily Feedback Check-in
  const [fbOpen, setFbOpen] = useState(false);
  const [fbMood, setFbMood] = useState('');
  const [fbEnergy, setFbEnergy] = useState<number | null>(null);
  const [fbSleep, setFbSleep] = useState<number | null>(null);
  const [fbStress, setFbStress] = useState<number | null>(null);
  const [fbSoreness, setFbSoreness] = useState<number | null>(null);
  const [fbSkin, setFbSkin] = useState('');
  const [fbScalp, setFbScalp] = useState('');
  const [fbHairFall, setFbHairFall] = useState('');
  const [fbRating, setFbRating] = useState('');
  const [fbNotes, setFbNotes] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    const fb = state?.todayFeedback;
    if (!fb) return;
    setFbMood(fb.mood || '');
    setFbEnergy(fb.energy ?? null);
    setFbSleep(fb.sleepQuality ?? null);
    setFbStress(fb.stress ?? null);
    setFbSoreness(fb.soreness ?? null);
    setFbSkin(fb.skinCondition || '');
    setFbScalp(fb.scalpCondition || '');
    setFbHairFall(fb.hairFallPerception || '');
    setFbRating(fb.routineCompletionSelfRating || '');
    setFbNotes(fb.notes || '');
  }, [state?.todayFeedback]);

  const performAction = useCallback(
    async (
      itemId: string,
      action: 'complete' | 'minimum' | 'skip' | 'snooze' | 'reschedule' | 'reset',
      extra?: Record<string, unknown>,
    ) => {
      const res = await authFetch('/api/routine-engine/instances/action', {
        method: 'POST',
        body: JSON.stringify({
          itemId,
          date: state?.today || getTodayIsoIst(),
          action,
          isMinimumMode: state?.isMinimumModeActive || action === 'minimum',
          ...extra,
        }),
      });
      if (!res.ok) {
        pushToast('Could not update routine item.', 'error');
        return;
      }
      if (action === 'complete') pushToast('Completed — great consistency!', 'success');
      else if (action === 'minimum') pushToast('Minimum win logged — counts in full!', 'success');
      else if (action === 'skip') pushToast('Logged as rest/skip without penalty.', 'info');
      else if (action === 'snooze') pushToast(`Snoozed until ${String(extra?.['snoozedUntil'] || '')}.`, 'info');
      else if (action === 'reschedule') pushToast('Rescheduled to flexible window.', 'info');
      onReload();
      if (action === 'complete' || action === 'minimum') hydrate();
    },
    [state?.today, state?.isMinimumModeActive, pushToast, onReload, hydrate],
  );

  const toggleMinimumMode = async (enabled: boolean) => {
    const res = await authFetch('/api/routine-engine/minimum-mode', {
      method: 'POST',
      body: JSON.stringify({ date: state?.today || getTodayIsoIst(), enabled }),
    });
    if (res.ok) {
      pushToast(
        enabled ? 'Minimum Routine Mode active — essentials only today.' : 'Switched back to standard routine view.',
        'info',
      );
      onReload();
    }
  };

  const toggleHideSensitive = async (next: boolean) => {
    const res = await authFetch('/api/routine-engine/profile', {
      method: 'PUT',
      body: JSON.stringify({ hideSensitiveMetrics: next, regenerateRoutine: false }),
    });
    if (res.ok) {
      pushToast(next ? 'Sensitive metrics hidden.' : 'Sensitive metrics visible.', 'info');
      onReload();
    }
  };

  const saveDailyFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFb(true);
    try {
      const res = await authFetch('/api/routine-engine/daily-feedback', {
        method: 'PUT',
        body: JSON.stringify({
          date: state?.today || getTodayIsoIst(),
          mood: fbMood,
          energy: fbEnergy,
          sleepQuality: fbSleep,
          stress: fbStress,
          soreness: fbSoreness,
          skinCondition: fbSkin,
          scalpCondition: fbScalp,
          hairFallPerception: fbHairFall,
          routineCompletionSelfRating: fbRating,
          minimumModeUsed: Boolean(state?.isMinimumModeActive),
          notes: fbNotes,
        }),
      });
      if (res.ok) {
        pushToast('Daily check-in saved.', 'success');
        setFbOpen(false);
        onReload();
      } else {
        pushToast('Could not save daily check-in.', 'error');
      }
    } finally {
      setSavingFb(false);
    }
  };

  const openEditItem = (item: RoutineBlueprintItem) => {
    setEditingItem(item);
    setAddingItem(false);
    setFormTitle(item.title);
    setFormDomain(item.domain);
    setFormSlot(item.slot);
    setFormWindow(item.windowLabel);
    setFormDuration(String(item.durationMinutes));
    setFormMinDuration(String(item.minimumDurationMinutes));
    setFormWeekdays(item.weekdays);
    setFormNotes(item.notes || '');
    setFormReminderEnabled(Boolean(item.reminderEnabled));
    setFormReminderTime(item.reminderTime || '07:30');
    setFormInstructions((item.instructions || []).join('\n'));
  };

  const openAddItem = () => {
    setEditingItem(null);
    setAddingItem(true);
    setFormTitle('');
    setFormDomain(domainFilter === 'all' ? 'grooming' : domainFilter);
    setFormSlot('flexible');
    setFormWindow('Flexible window');
    setFormDuration('15');
    setFormMinDuration('5');
    setFormWeekdays([0, 1, 2, 3, 4, 5, 6]);
    setFormNotes('');
    setFormReminderEnabled(false);
    setFormReminderTime('07:30');
    setFormInstructions('');
  };

  const submitBlueprintForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: formTitle.trim(),
      domain: formDomain,
      slot: formSlot,
      windowLabel: formWindow.trim() || 'Flexible window',
      durationMinutes: Number(formDuration) || 15,
      minimumDurationMinutes: Number(formMinDuration) || 5,
      weekdays: formWeekdays.length ? formWeekdays : [0, 1, 2, 3, 4, 5, 6],
      notes: formNotes.trim(),
      reminderEnabled: formReminderEnabled,
      reminderTime: formReminderEnabled ? formReminderTime : null,
      instructions: formInstructions
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const res = editingItem
      ? await authFetch(`/api/routine-engine/items/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      : await authFetch('/api/routine-engine/items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
    if (res.ok) {
      pushToast(editingItem ? 'Routine item updated.' : 'Custom routine item added.', 'success');
      setEditingItem(null);
      setAddingItem(false);
      onReload();
    } else {
      pushToast('Could not save routine item.', 'error');
    }
  };

  if (loading && !state) {
    return (
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-xs text-stone-500">
        Loading your personalized routine...
      </div>
    );
  }

  if (!state || (!state.onboardingCompleted && state.items.length === 0)) {
    return (
      <div className="surface-card rounded-2xl border border-brand/25 bg-white dark:bg-stone-900 p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto h-11 w-11 rounded-xl bg-brand/10 flex items-center justify-center text-brand">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="max-w-lg mx-auto space-y-1.5">
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">Set up your Personalized Routine Engine</h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
            Tailored around your college days, skincare, haircare, daily yoga, hostel gym, Kathak (Wed & Fri), creative hobbies, reading, journaling, and weekly reset — with flexible windows and minimum-day support.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white"
          >
            Review Pre-Filled Profile & Generate
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await authFetch('/api/routine-engine/generate', { method: 'POST' });
              if (res.ok) {
                pushToast('Personalized weekly routine generated.', 'success');
                onReload();
              }
            }}
            className="rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-medium"
          >
            Quick-Generate from Baseline
          </button>
        </div>
      </div>
    );
  }

  const todayDoneCount = state.todayItems.filter(
    (i) => i.todayStatus === 'completed' || i.todayStatus === 'minimum',
  ).length;
  const filteredDomainItems = state.items.filter((i) => domainFilter === 'all' || i.domain === domainFilter);

  return (
    <div className="space-y-4">
      {/* Top action & sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
          {([
            ['today', `Today's Routine (${todayDoneCount}/${state.todayItems.length})`],
            ['domains', 'All 9 Domains'],
            ['weekly_review', state.sundayPromptDue ? 'Sunday Review •' : 'Sunday Review'],
            ['progress', 'Progress & Charts'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                subTab === id
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleMinimumMode(!state.isMinimumModeActive)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
              state.isMinimumModeActive
                ? 'bg-amber-500 text-white border-amber-500'
                : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200'
            }`}
          >
            <Feather className="h-3.5 w-3.5" />
            {state.isMinimumModeActive ? 'Minimum Mode: ON' : 'Minimum Mode'}
          </button>
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200"
          >
            <Settings2 className="h-3.5 w-3.5" /> Personal Profile
          </button>
        </div>
      </div>

      {/* Dermatologist flag & Hybrid pending suggestions */}
      {state.dermFlagActive && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-stone-700 dark:text-stone-200">
            <span className="font-semibold text-amber-600 dark:text-amber-400">Dermatologist check recommended:</span> Persistent dandruff, itching, flaking, or noticeable hair thinning is flagged in your profile. LifeOS does not diagnose or promise regrowth and never alters your products automatically.
          </p>
        </div>
      )}

      {state.pendingSuggestions.length > 0 && (
        <RoutineSuggestionsBar suggestions={state.pendingSuggestions} onReload={onReload} />
      )}

      {state.suggestMinimumMode && (
        <div className="rounded-xl border border-brand/30 bg-brand/5 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <p className="text-stone-700 dark:text-stone-200">
            You logged lower energy, higher stress, or soreness today. Want to switch to <span className="font-semibold">Minimum Routine Mode</span> (essentials only, counted as real wins)?
          </p>
          <button
            type="button"
            onClick={() => toggleMinimumMode(true)}
            className="rounded-lg bg-brand px-3 py-1.5 text-white font-medium"
          >
            Enable Minimum Mode
          </button>
        </div>
      )}

      {/* SUB-TAB: TODAY'S ROUTINE */}
      {subTab === 'today' && (
        <div className="space-y-4">
          {/* Quick Daily Feedback Toggle & Form */}
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Today’s quick check-in ({formatDate(state.today)})</h3>
                <p className="text-[11px] text-stone-500">
                  {state.todayFeedback
                    ? `Logged: Energy ${state.todayFeedback.energy ?? '—'}/5 · Stress ${state.todayFeedback.stress ?? '—'}/5 · Sleep ${state.todayFeedback.sleepQuality ?? '—'}/5${state.todayFeedback.mood ? ` · ${state.todayFeedback.mood}` : ''}`
                    : 'Share how you feel in 30 seconds — helps suggest lighter days automatically.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFbOpen((o) => !o)}
                className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium"
              >
                {fbOpen ? 'Close' : state.todayFeedback ? 'Update check-in' : 'Log check-in'}
              </button>
            </div>

            {fbOpen && (
              <form onSubmit={saveDailyFeedback} className="space-y-3 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {([
                    ['Energy (1–5)', fbEnergy, setFbEnergy],
                    ['Sleep quality (1–5)', fbSleep, setFbSleep],
                    ['Stress (1–5)', fbStress, setFbStress],
                    ['Soreness (1–5)', fbSoreness, setFbSoreness],
                  ] as const).map(([lbl, val, setter]) => (
                    <div key={lbl} className="space-y-1">
                      <span className="text-stone-600 dark:text-stone-400 font-medium">{lbl}</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setter(val === n ? null : n)}
                            className={`flex-1 py-1 rounded border font-mono-num ${
                              val === n ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input value={fbMood} onChange={(e) => setFbMood(e.target.value)} placeholder="Mood (e.g. Calm, Tired)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
                  <input value={fbSkin} onChange={(e) => setFbSkin(e.target.value)} placeholder="Skin condition (e.g. soft, tight)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
                  <input value={fbScalp} onChange={(e) => setFbScalp(e.target.value)} placeholder="Scalp (e.g. calm, itchy, flakes)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
                  <input value={fbHairFall} onChange={(e) => setFbHairFall(e.target.value)} placeholder="Hair fall perception" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
                  <select value={fbRating} onChange={(e) => setFbRating(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
                    <option value="">Completion feeling...</option>
                    <option value="full">Felt full & steady</option>
                    <option value="minimum">Minimum wins worked well</option>
                    <option value="partial">Partial / flexible day</option>
                    <option value="rest">Intentional rest day</option>
                  </select>
                  <input value={fbNotes} onChange={(e) => setFbNotes(e.target.value)} placeholder="Optional notes" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={savingFb} className="rounded-lg bg-brand px-4 py-1.5 text-white font-medium disabled:opacity-60">
                    {savingFb ? 'Saving...' : 'Save daily feedback'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Today's Routine Cards */}
          <div className="space-y-2.5">
            {state.todayItems.map((item) => {
              const expanded = expandedId === item.id;
              const isDone = item.todayStatus === 'completed';
              const isMin = item.todayStatus === 'minimum';
              const isSkipped = item.todayStatus === 'skipped';
              const isSnoozed = item.todayStatus === 'snoozed';
              const isRescheduled = item.todayStatus === 'rescheduled';
              const meta = ROUTINE_DOMAIN_META[item.domain];

              return (
                <div
                  key={item.id}
                  className={`surface-card rounded-xl border bg-white dark:bg-stone-900 p-4 space-y-3 transition-colors ${
                    isDone
                      ? 'border-emerald-500/40'
                      : isMin
                        ? 'border-amber-500/40'
                        : 'border-stone-200 dark:border-stone-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                        <span className="font-medium text-brand">{meta?.shortLabel || item.domain}</span>
                        <span>·</span>
                        <span className="capitalize">{item.slot}</span>
                        <span>·</span>
                        <span className="font-mono-num">
                          {state.isMinimumModeActive ? `${item.minimumDurationMinutes}m min` : `${item.durationMinutes}m`}
                        </span>
                        {item.reminderEnabled && item.reminderTime && (
                          <>
                            <span>·</span>
                            <span className="font-mono-num">Reminder {item.reminderTime}</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{item.title}</h4>
                      <p className="text-xs text-stone-500">{item.effectiveWindowLabel}</p>
                      {item.kathakFocus && (
                        <p className="text-xs text-brand font-medium">Today’s Kathak focus rotation: {item.kathakFocus}</p>
                      )}
                      {isSnoozed && item.todayInstance?.snoozedUntil && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400">Snoozed until {item.todayInstance.snoozedUntil}</p>
                      )}
                      {isRescheduled && item.todayInstance?.rescheduledTo && (
                        <p className="text-[11px] text-stone-500">Rescheduled to {formatDate(item.todayInstance.rescheduledTo)}</p>
                      )}
                      {isSkipped && item.todayInstance?.skipReason && (
                        <p className="text-[11px] text-stone-500">Rest/skip reason: {item.todayInstance.skipReason}</p>
                      )}
                      {state.isMinimumModeActive && item.minimumSteps.length > 0 && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          Essential step: {item.minimumSteps[0]}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => performAction(item.id, isDone ? 'reset' : 'complete')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                          isDone
                            ? 'bg-emerald-600 text-white'
                            : 'bg-brand text-white'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" /> {isDone ? 'Done' : 'Complete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => performAction(item.id, isMin ? 'reset' : 'minimum')}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                          isMin
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        {isMin ? 'Min done' : 'Minimum'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setSkipItem(item); setSkipReason('Low energy'); }}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1.5 text-xs text-stone-600 dark:text-stone-300"
                        title="Skip or take rest without penalty"
                      >
                        <SkipForward className="h-3 w-3" /> Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => { setSnoozeItem(item); setSnoozeTime('19:00'); }}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1.5 text-xs text-stone-600 dark:text-stone-300"
                        title="Snooze"
                      >
                        <Clock className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setRescheduleItem(item); setRescheduleDate(state.today); setRescheduleWindow(item.windowLabel); }}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1.5 text-xs text-stone-600 dark:text-stone-300"
                        title="Reschedule"
                      >
                        <CalendarClock className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1.5 text-xs text-stone-600 dark:text-stone-300"
                        title="View instructions"
                      >
                        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-3 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <p className="font-semibold text-stone-800 dark:text-stone-200">Full instructions</p>
                          <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-stone-300">
                            {item.instructions.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-1">
                          <p className="font-semibold text-amber-700 dark:text-amber-300">Minimum-day steps ({item.minimumDurationMinutes} min)</p>
                          <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-stone-300">
                            {item.minimumSteps.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                          {item.productsUsed.length > 0 && (
                            <p className="text-[11px] text-stone-500 pt-1">
                              Products: {item.productsUsed.join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>

                      {item.beginnerExercises.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="font-semibold text-stone-800 dark:text-stone-200">Beginner strength guide</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {item.beginnerExercises.map((ex) => (
                              <div key={ex.name} className="rounded-lg border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 p-2.5 space-y-0.5">
                                <p className="font-medium text-stone-900 dark:text-stone-100">{ex.name}</p>
                                <p className="font-mono-num text-[11px] text-brand">{ex.sets} sets × {ex.reps} · Rest {ex.restSeconds}s</p>
                                <p className="text-[11px] text-stone-600 dark:text-stone-300">{ex.cues}</p>
                                <p className="text-[11px] text-stone-500">Progression: {ex.progression}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.notes && <p className="text-[11px] text-stone-500">{item.notes}</p>}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => openEditItem(item)}
                          className="inline-flex items-center gap-1 text-brand hover:underline font-medium"
                        >
                          <Pencil className="h-3 w-3" /> Edit this routine
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB: ALL 9 DOMAINS */}
      {subTab === 'domains' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDomainFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                  domainFilter === 'all' ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'
                }`}
              >
                All ({state.items.length})
              </button>
              {DOMAIN_KEYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDomainFilter(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                    domainFilter === d ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'
                  }`}
                >
                  {ROUTINE_DOMAIN_META[d].shortLabel}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openAddItem}
                className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add item
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await authFetch('/api/routine-engine/generate', { method: 'POST' });
                  if (res.ok) {
                    pushToast('Blueprint regenerated from your profile.', 'success');
                    onReload();
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium"
                title="Regenerate weekly blueprint from saved profile"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Regenerate
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredDomainItems.map((item) => (
              <div key={item.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-col justify-between gap-3 text-xs">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-brand font-medium">
                        {ROUTINE_DOMAIN_META[item.domain]?.label || item.domain} · {item.slot}
                      </p>
                      <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{item.title}</h4>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => openEditItem(item)} className="text-stone-400 hover:text-brand" aria-label="Edit item">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/routine-engine/items/${item.id}`, { method: 'DELETE' });
                          pushToast('Routine item removed.', 'info');
                          onReload();
                        }}
                        className="text-stone-400 hover:text-red-500"
                        aria-label="Delete item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-stone-500">{item.windowLabel}</p>
                  <p className="font-mono-num text-[11px] text-stone-600 dark:text-stone-300">
                    {item.durationMinutes} min full · {item.minimumDurationMinutes} min minimum ·{' '}
                    {item.weekdays.map((d) => WEEKDAY_LABELS_SHORT[d]).join(', ')}
                  </p>
                  {item.reminderEnabled && item.reminderTime && (
                    <p className="text-[11px] text-stone-500">Reminder at <span className="font-mono-num">{item.reminderTime}</span></p>
                  )}
                  {item.notes && <p className="text-[11px] text-stone-500 line-clamp-2">{item.notes}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: SUNDAY WEEKLY REVIEW */}
      {subTab === 'weekly_review' && (
        <SundayReviewPanel
          weekStart={state.weekStart}
          sundayPromptDue={state.sundayPromptDue}
          reviews={state.reviews}
          versionHistory={state.versionHistory}
          onReload={onReload}
        />
      )}

      {/* SUB-TAB: PROGRESS & ANALYTICS */}
      {subTab === 'progress' && (
        <RoutineAnalyticsPanel
          hideSensitiveMetrics={Boolean(state.profile?.hideSensitiveMetrics)}
          onToggleHideSensitive={toggleHideSensitive}
        />
      )}

      {/* Skip Reason Modal */}
      {skipItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Take rest / skip “{skipItem.title}”</h3>
              <button type="button" onClick={() => setSkipItem(null)} className="text-stone-400"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-stone-500">Rest is respected and never penalized. Optionally note why so weekly insights stay helpful.</p>
            <div className="flex flex-wrap gap-1.5">
              {SKIP_REASON_PRESETS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSkipReason(r)}
                  className={`rounded-lg px-2.5 py-1 border ${skipReason === r ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'}`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input value={skipReason} onChange={(e) => setSkipReason(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSkipItem(null)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  await performAction(skipItem.id, 'skip', { skipReason });
                  setSkipItem(null);
                }}
                className="rounded-lg bg-brand px-3.5 py-1.5 text-white font-medium"
              >
                Confirm rest / skip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snooze Modal */}
      {snoozeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xs rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Snooze “{snoozeItem.title}”</h3>
              <button type="button" onClick={() => setSnoozeItem(null)} className="text-stone-400"><X className="h-4 w-4" /></button>
            </div>
            <TimeInput
              value={snoozeTime}
              onChange={setSnoozeTime}
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSnoozeItem(null)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  await performAction(snoozeItem.id, 'snooze', { snoozedUntil: snoozeTime });
                  setSnoozeItem(null);
                }}
                className="rounded-lg bg-brand px-3.5 py-1.5 text-white font-medium"
              >
                Snooze
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Reschedule “{rescheduleItem.title}”</h3>
              <button type="button" onClick={() => setRescheduleItem(null)} className="text-stone-400"><X className="h-4 w-4" /></button>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-stone-600 dark:text-stone-400">Move to date (DD-MM-YYYY)</span>
              <DateInput
                value={rescheduleDate}
                onChange={setRescheduleDate}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-stone-600 dark:text-stone-400">Preferred window</span>
              <input value={rescheduleWindow} onChange={(e) => setRescheduleWindow(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRescheduleItem(null)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  await performAction(rescheduleItem.id, 'reschedule', { rescheduledTo: rescheduleDate, rescheduledWindow: rescheduleWindow });
                  setRescheduleItem(null);
                }}
                className="rounded-lg bg-brand px-3.5 py-1.5 text-white font-medium"
              >
                Move session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Add Blueprint Modal */}
      {(editingItem || addingItem) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form onSubmit={submitBlueprintForm} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{editingItem ? 'Edit routine item' : 'Add custom routine item'}</h3>
              <button type="button" onClick={() => { setEditingItem(null); setAddingItem(false); }} className="text-stone-400"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium text-stone-600 dark:text-stone-400">Title</span>
                <input required value={formTitle} onChange={(e) => setFormTitle(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-600 dark:text-stone-400">Domain</span>
                <select value={formDomain} onChange={(e) => setFormDomain(e.target.value as RoutineDomain)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
                  {DOMAIN_KEYS.map((d) => <option key={d} value={d}>{ROUTINE_DOMAIN_META[d].label}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-600 dark:text-stone-400">Slot</span>
                <select value={formSlot} onChange={(e) => setFormSlot(e.target.value as typeof formSlot)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
                  {['morning', 'midday', 'evening', 'night', 'flexible', 'weekly'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-600 dark:text-stone-400">Duration (min)</span>
                <input type="number" min={2} max={240} value={formDuration} onChange={(e) => setFormDuration(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num" />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-stone-600 dark:text-stone-400">Minimum (min)</span>
                <input type="number" min={1} max={60} value={formMinDuration} onChange={(e) => setFormMinDuration(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num" />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium text-stone-600 dark:text-stone-400">Flexible window description</span>
                <input value={formWindow} onChange={(e) => setFormWindow(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
              </label>
            </div>
            <div className="space-y-1">
              <span className="font-medium text-stone-600 dark:text-stone-400">Scheduled days</span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS_SHORT.map((lbl, dow) => {
                  const active = formWeekdays.includes(dow);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setFormWeekdays((cur) =>
                          cur.includes(dow) ? cur.filter((x) => x !== dow) : [...cur, dow].sort(),
                        )
                      }
                      className={`px-2.5 py-1 rounded border font-medium ${active ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'}`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-stone-600 dark:text-stone-400">Instructions (one step per line)</span>
              <textarea rows={3} value={formInstructions} onChange={(e) => setFormInstructions(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-stone-600 dark:text-stone-400">Notes</span>
              <textarea rows={2} value={formNotes} onChange={(e) => setFormNotes(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={formReminderEnabled} onChange={(e) => setFormReminderEnabled(e.target.checked)} />
                Optional reminder (24h HH:mm)
              </label>
              {formReminderEnabled && (
                <TimeInput
                  value={formReminderTime}
                  onChange={setFormReminderTime}
                  className="w-28 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => { setEditingItem(null); setAddingItem(false); }} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5">Cancel</button>
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-brand px-4 py-1.5 text-white font-medium">
                <RotateCcw className="h-3 w-3 hidden" /> Save changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
