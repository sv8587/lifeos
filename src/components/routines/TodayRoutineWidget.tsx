import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Feather,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { ROUTINE_DOMAIN_META } from '../../lib/routineEngine';
import { useAppStore } from '../../store/useAppStore';
import { DateInput, TimeInput } from '../ui/DateTimeInputs';
import { SKIP_REASON_PRESETS, WEEKDAY_LABELS_SHORT, type RoutineEngineState, type TodayRoutineItem } from './routineTypes';

interface Props {
  compact?: boolean;
  cardPad?: string;
}

export const TodayRoutineWidget: React.FC<Props> = ({ compact = true, cardPad = 'p-4' }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const openRoutineSection = useAppStore((s) => s.openRoutineSection);
  const hydrate = useAppStore((s) => s.hydrate);
  const [state, setState] = useState<RoutineEngineState | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [skipItem, setSkipItem] = useState<TodayRoutineItem | null>(null);
  const [skipReason, setSkipReason] = useState('Low energy');
  const [snoozeItem, setSnoozeItem] = useState<TodayRoutineItem | null>(null);
  const [snoozeTime, setSnoozeTime] = useState('19:00');
  const [rescheduleItem, setRescheduleItem] = useState<TodayRoutineItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(getTodayIsoIst());

  const loadState = useCallback(async () => {
    try {
      const res = await authFetch(`/api/routine-engine/state?date=${getTodayIsoIst()}`);
      if (res.ok) {
        setState((await res.json()) as RoutineEngineState);
      }
    } catch {
      // Quiet fallback if dev server momentarily restarts
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const act = async (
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
        isMinimumMode: Boolean(state?.isMinimumModeActive) || action === 'minimum',
        ...extra,
      }),
    });
    if (!res.ok) {
      pushToast('Could not update routine item.', 'error');
      return;
    }
    if (action === 'complete') pushToast('Routine completed!', 'success');
    else if (action === 'minimum') pushToast('Minimum win logged!', 'success');
    else if (action === 'skip') pushToast('Rest / skip logged.', 'info');
    loadState();
    if (action === 'complete' || action === 'minimum') hydrate();
  };

  const toggleMinMode = async () => {
    if (!state) return;
    const res = await authFetch('/api/routine-engine/minimum-mode', {
      method: 'POST',
      body: JSON.stringify({ date: state.today, enabled: !state.isMinimumModeActive }),
    });
    if (res.ok) {
      pushToast(
        !state.isMinimumModeActive ? 'Minimum Routine Mode enabled.' : 'Standard routine view restored.',
        'info',
      );
      loadState();
    }
  };

  if (!state || state.todayItems.length === 0) {
    return (
      <div className={`${cardPad} space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-brand" /> Today’s Routine
          </h2>
          <button
            type="button"
            onClick={() => openRoutineSection('profile')}
            className="text-xs text-brand hover:underline font-medium"
          >
            Set up profile
          </button>
        </div>
        <p className="text-xs text-stone-500">
          Generate your flexible weekly plan covering skincare, haircare, yoga, fitness, Kathak, creative hobbies, reading, journaling, and personal reset.
        </p>
        <div className="flex flex-wrap gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => openRoutineSection('profile')}
            className="rounded-lg bg-brand px-3 py-1.5 text-white font-medium"
          >
            Personal Profile Setup
          </button>
          <button
            type="button"
            onClick={() => openRoutineSection('today')}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 font-medium"
          >
            Open My Routine
          </button>
        </div>
      </div>
    );
  }

  const doneCount = state.todayItems.filter(
    (i) => i.todayStatus === 'completed' || i.todayStatus === 'minimum',
  ).length;
  const shownItems = state.todayItems.slice(0, compact ? 6 : 10);

  return (
    <div className={`${cardPad} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-brand" /> Today’s Routine
            <span className="font-mono-num text-[11px] font-normal text-stone-500">
              ({doneCount}/{state.todayItems.length} · {state.weeklySummary.pct}% wk)
            </span>
          </h2>
          {state.sundayPromptDue && (
            <p className="text-[11px] text-brand mt-0.5">Sunday weekly check-in is ready.</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMinMode}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium border ${
              state.isMinimumModeActive
                ? 'bg-amber-500 text-white border-amber-500'
                : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
            }`}
          >
            <Feather className="h-3 w-3" /> {state.isMinimumModeActive ? 'Min ON' : 'Minimum'}
          </button>
          <button
            type="button"
            onClick={() => openRoutineSection('today')}
            className="text-xs text-brand hover:underline"
          >
            My Routine
          </button>
        </div>
      </div>

      {/* Compact item rows */}
      <ul className="divide-y divide-stone-100 dark:divide-stone-800">
        {shownItems.map((item) => {
          const isDone = item.todayStatus === 'completed';
          const isMin = item.todayStatus === 'minimum';
          const isExpanded = expandedId === item.id;
          return (
            <li key={item.id} className="py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-xs font-medium truncate ${isDone || isMin ? 'text-stone-400 line-through' : 'text-stone-900 dark:text-stone-100'}`}>
                    {item.title}
                  </p>
                  <p className="text-[10px] text-stone-500 truncate">
                    {ROUTINE_DOMAIN_META[item.domain]?.shortLabel || item.domain} ·{' '}
                    <span className="font-mono-num">
                      {state.isMinimumModeActive ? `${item.minimumDurationMinutes}m` : `${item.durationMinutes}m`}
                    </span>
                    {item.todayStatus === 'snoozed' && item.todayInstance?.snoozedUntil ? ` · Snoozed ${item.todayInstance.snoozedUntil}` : ''}
                    {item.todayStatus === 'skipped' ? ' · Rested/skipped' : ''}
                    {item.todayStatus === 'rescheduled' && item.todayInstance?.rescheduledTo ? ` · Moved to ${formatDate(item.todayInstance.rescheduledTo)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => act(item.id, isDone ? 'reset' : 'complete')}
                    className={`p-1 rounded ${isDone ? 'bg-emerald-600 text-white' : 'bg-brand text-white'}`}
                    title="Complete"
                    aria-label="Complete routine"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => act(item.id, isMin ? 'reset' : 'minimum')}
                    className={`px-1.5 py-1 rounded text-[10px] font-medium ${
                      isMin ? 'bg-amber-500 text-white' : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                    }`}
                    title="Log minimum version"
                  >
                    Min
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSkipItem(item); setSkipReason('Low energy'); }}
                    className="p-1 rounded border border-stone-200 dark:border-stone-700 text-stone-500"
                    title="Skip / Rest"
                    aria-label="Skip routine"
                  >
                    <SkipForward className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSnoozeItem(item); setSnoozeTime('19:00'); }}
                    className="p-1 rounded border border-stone-200 dark:border-stone-700 text-stone-500"
                    title="Snooze"
                    aria-label="Snooze routine"
                  >
                    <Clock className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRescheduleItem(item); setRescheduleDate(state.today); }}
                    className="p-1 rounded border border-stone-200 dark:border-stone-700 text-stone-500"
                    title="Reschedule"
                    aria-label="Reschedule routine"
                  >
                    <CalendarClock className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="p-1 rounded text-stone-400 hover:text-stone-700"
                    title="Instructions"
                    aria-label="Toggle instructions"
                  >
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              {isExpanded && (
                <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200/70 dark:border-stone-800 p-2.5 text-[11px] space-y-1 text-stone-600 dark:text-stone-300">
                  <p className="font-medium text-stone-800 dark:text-stone-100">{item.effectiveWindowLabel}</p>
                  {item.kathakFocus && <p className="text-brand">Kathak focus: {item.kathakFocus}</p>}
                  {(state.isMinimumModeActive ? item.minimumSteps : item.instructions).slice(0, 3).map((step, i) => (
                    <p key={i}>• {step}</p>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* 7-day compact overview preview */}
      <div className="grid grid-cols-7 gap-1 pt-1">
        {state.weeklyOverview.map((day) => (
          <button
            key={day.date}
            type="button"
            onClick={() => openRoutineSection('domains')}
            className={`rounded-lg py-1.5 px-1 text-center text-[10px] border transition-colors ${
              day.isToday
                ? 'border-brand bg-brand/10 text-brand font-semibold'
                : 'border-stone-200/70 dark:border-stone-800 text-stone-500'
            }`}
            title={`${day.label}: ${day.completedCount}/${day.scheduledCount}`}
          >
            <p>{WEEKDAY_LABELS_SHORT[day.weekday]}</p>
            <p className="font-mono-num text-[9px] mt-0.5">{day.completedCount}/{day.scheduledCount}</p>
          </button>
        ))}
      </div>

      {/* Quick links */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5 border-t border-stone-100 dark:border-stone-800 text-[11px]">
        <button type="button" onClick={() => openRoutineSection('today')} className="text-brand hover:underline font-medium">My Routine</button>
        <button type="button" onClick={() => openRoutineSection('weekly_review')} className="text-stone-600 dark:text-stone-300 hover:text-brand">Weekly Check-in</button>
        <button type="button" onClick={() => openRoutineSection('progress')} className="text-stone-600 dark:text-stone-300 hover:text-brand">Progress</button>
        <button type="button" onClick={toggleMinMode} className="text-stone-600 dark:text-stone-300 hover:text-brand">Minimum Routine</button>
        <button type="button" onClick={() => openRoutineSection('profile')} className="text-stone-600 dark:text-stone-300 hover:text-brand">Personal Profile</button>
      </div>

      {/* Mini Skip Modal */}
      {skipItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Skip / rest “{skipItem.title}”</h3>
              <button type="button" onClick={() => setSkipItem(null)}><X className="h-4 w-4 text-stone-400" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SKIP_REASON_PRESETS.slice(0, 5).map((r) => (
                <button key={r} type="button" onClick={() => setSkipReason(r)} className={`px-2 py-1 rounded border ${skipReason === r ? 'bg-brand text-white border-brand' : 'border-stone-200 dark:border-stone-700'}`}>{r}</button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSkipItem(null)} className="px-3 py-1 rounded border border-stone-200 dark:border-stone-700">Cancel</button>
              <button type="button" onClick={async () => { await act(skipItem.id, 'skip', { skipReason }); setSkipItem(null); }} className="px-3 py-1 rounded bg-brand text-white font-medium">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Mini Snooze Modal */}
      {snoozeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xs rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Snooze “{snoozeItem.title}”</h3>
              <button type="button" onClick={() => setSnoozeItem(null)}><X className="h-4 w-4 text-stone-400" /></button>
            </div>
            <TimeInput value={snoozeTime} onChange={setSnoozeTime} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSnoozeItem(null)} className="px-3 py-1 rounded border border-stone-200 dark:border-stone-700">Cancel</button>
              <button type="button" onClick={async () => { await act(snoozeItem.id, 'snooze', { snoozedUntil: snoozeTime }); setSnoozeItem(null); }} className="px-3 py-1 rounded bg-brand text-white font-medium">Snooze</button>
            </div>
          </div>
        </div>
      )}

      {/* Mini Reschedule Modal */}
      {rescheduleItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xs rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Move “{rescheduleItem.title}”</h3>
              <button type="button" onClick={() => setRescheduleItem(null)}><X className="h-4 w-4 text-stone-400" /></button>
            </div>
            <DateInput value={rescheduleDate} onChange={setRescheduleDate} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRescheduleItem(null)} className="px-3 py-1 rounded border border-stone-200 dark:border-stone-700">Cancel</button>
              <button type="button" onClick={async () => { await act(rescheduleItem.id, 'reschedule', { rescheduledTo: rescheduleDate }); setRescheduleItem(null); }} className="px-3 py-1 rounded bg-brand text-white font-medium">Move</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
