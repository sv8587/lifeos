import React, { useEffect, useState } from 'react';
import { CalendarPlus, Save } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../lib/languageCurriculum';
import { useAppStore } from '../../store/useAppStore';
import type { LanguagePreferencesData } from './types';
import { getTodayIsoIst } from '../../lib/dateTimeFormat';
import { DateInput, TimeInput } from '../ui/DateTimeInputs';

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

export const LanguageWeeklyPlanner: React.FC<{ onUpdated?: () => void }> = ({ onUpdated }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [priority, setPriority] = useState<SupportedLanguage[]>([]);
  const [scheduleDays, setScheduleDays] = useState<Record<string, number[]>>({
    French: [1, 3, 5],
    Tamil: [2, 4, 6],
    Sanskrit: [0],
    German: [2, 5],
    Spanish: [3, 6],
  });
  const [minutesMap, setMinutesMap] = useState<Record<string, number>>({
    French: 20,
    Tamil: 20,
    Sanskrit: 20,
    German: 15,
    Spanish: 15,
  });
  const [reminderTime, setReminderTime] = useState('19:30');
  const [weekStart, setWeekStart] = useState(getTodayIsoIst());
  const [saving, setSaving] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  useEffect(() => {
    authFetch('/api/language-hub/preferences')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { preferences?: LanguagePreferencesData } | null) => {
        if (!json?.preferences) return;
        const p = json.preferences;
        if (Array.isArray(p.priorityLanguages)) setPriority(p.priorityLanguages);
        if (p.scheduleDays && Object.keys(p.scheduleDays).length > 0) {
          setScheduleDays((prev) => ({ ...prev, ...p.scheduleDays }));
        }
        if (p.preferredMinutesByLanguage && Object.keys(p.preferredMinutesByLanguage).length > 0) {
          setMinutesMap((prev) => ({ ...prev, ...p.preferredMinutesByLanguage }));
        }
        if (p.reminderTime) setReminderTime(p.reminderTime);
      })
      .catch(() => {
        // Keep defaults if offline or transiently unavailable
      });
  }, []);

  const togglePriority = (lang: SupportedLanguage) => {
    setPriority((prev) => (prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]));
  };

  const toggleDay = (lang: SupportedLanguage, dayId: number) => {
    setScheduleDays((prev) => {
      const current = prev[lang] ?? [];
      const next = current.includes(dayId) ? current.filter((d) => d !== dayId) : [...current, dayId];
      return { ...prev, [lang]: next };
    });
  };

  const savePrefs = async () => {
    setSaving(true);
    try {
      const res = await authFetch('/api/language-hub/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          priorityLanguages: priority,
          scheduleDays,
          preferredMinutesByLanguage: minutesMap,
          reminderTime,
          tutorDefaultLanguage: 'English',
        }),
      });
      if (!res.ok) throw new Error('Could not save preferences');
      pushToast('Language planner preferences saved.', 'success');
      onUpdated?.();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleWeek = async () => {
    if (priority.length === 0) {
      pushToast('Select at least one priority language first.', 'error');
      return;
    }
    setScheduling(true);
    try {
      const res = await authFetch('/api/language-hub/planner/schedule-week', {
        method: 'POST',
        body: JSON.stringify({
          weekStart,
          priorityLanguages: priority,
          scheduleDays,
          preferredMinutesByLanguage: minutesMap,
          startTime: reminderTime,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not schedule week');
      pushToast(
        json.createdCount > 0
          ? `Added ${json.createdCount} language session(s) to your Calendar.`
          : 'Those sessions are already scheduled on your Calendar.',
        'success',
      );
      onUpdated?.();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Scheduling failed', 'error');
    } finally {
      setScheduling(false);
    }
  };

  const weeklyMinutesTotal = priority.reduce((sum, lang) => {
    const daysCount = (scheduleDays[lang] ?? []).length;
    return sum + daysCount * (minutesMap[lang] ?? 20);
  }, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">Weekly Language Planner</h2>
          <p className="text-xs text-stone-500">
            Focus on your chosen priority languages rather than overloading all five equally every week.
          </p>
        </div>
        <div className="text-right text-xs text-stone-500 font-mono-num">
          Planned load: <span className="text-stone-900 dark:text-stone-100 font-semibold">{weeklyMinutesTotal} min/week</span>
        </div>
      </div>

      {/* Step 1: Priority Selection */}
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
        <h3 className="text-sm font-semibold">1. Pick your active priority languages</h3>
        <div className="flex flex-wrap gap-2">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = priority.includes(lang);
            return (
              <button
                key={lang}
                type="button"
                onClick={() => togglePriority(lang)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                  active
                    ? 'bg-brand text-white border-brand'
                    : 'bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Schedule Grid */}
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <h3 className="text-sm font-semibold">2. Assign realistic study days & session length</h3>
        {priority.length === 0 ? (
          <p className="text-xs text-stone-500">Select one or more languages above to configure your weekly cadence.</p>
        ) : (
          <div className="space-y-3">
            {priority.map((lang) => {
              const days = scheduleDays[lang] ?? [];
              return (
                <div
                  key={lang}
                  className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                >
                  <div className="font-semibold text-stone-900 dark:text-stone-100 w-24 shrink-0">{lang}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((d) => {
                      const on = days.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => toggleDay(lang, d.id)}
                          className={`px-2.5 py-1 rounded border font-medium transition-colors ${
                            on
                              ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900 dark:border-stone-100'
                              : 'bg-white dark:bg-stone-900 text-stone-500 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                  <label className="inline-flex items-center gap-1.5 shrink-0 text-stone-600 dark:text-stone-400">
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={minutesMap[lang] ?? 20}
                      onChange={(e) => setMinutesMap((prev) => ({ ...prev, [lang]: Number(e.target.value || 20) }))}
                      className="w-16 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1 font-mono-num"
                    />
                    min
                  </label>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-end gap-3 text-xs">
          <label className="block">
            <span className="text-stone-500">Week start date</span>
            <DateInput
              value={weekStart}
              onChange={setWeekStart}
              className="mt-1 w-36 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num"
            />
          </label>
          <label className="block">
            <span className="text-stone-500">Preferred start time</span>
            <TimeInput
              value={reminderTime}
              onChange={setReminderTime}
              className="mt-1 w-28 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num"
            />
          </label>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={savePrefs}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 font-medium hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save plan'}
            </button>
            <button
              type="button"
              onClick={handleScheduleWeek}
              disabled={scheduling || priority.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 font-medium text-white disabled:opacity-60"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              {scheduling ? 'Adding...' : 'Add week to Calendar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
