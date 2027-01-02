import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Trash2 } from 'lucide-react';
import { NutritionDashboard } from '../components/nutrition/NutritionDashboard';
import { CycleTracker } from '../components/cycle/CycleTracker';
import { PrivacyLockCard } from '../components/PrivacyLockGate';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput, TimeInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface WeightRow {
  id: string;
  date: string;
  weightKg: string;
  targetWeightKg: string | null;
  notes: string;
}
interface FitnessRow {
  id: string;
  date: string;
  exerciseType: string;
  durationMinutes: number;
  steps: number | null;
  intensity: string;
}
interface SleepRow {
  id: string;
  date: string;
  bedTime: string;
  wakeTime: string;
  durationHours: string;
  quality: number | null;
}
interface NutritionSummary {
  date: string;
  caloriesConsumed: number;
  proteinConsumed: number;
  waterMl: number;
  mealsLoggedCount: number;
  skippedCount: number;
  target: {
    caloriesKcal: number | null;
    proteinG: string | null;
    waterMl: number | null;
  } | null;
}

interface CycleSummaryLite {
  currentCycleDay: number | null;
  periodStatus: 'period_logged' | 'predicted_period' | 'no_prediction';
  predictedNextPeriodStart: string | null;
  daysUntilNextPeriod: number | null;
  predictionNote: string;
}

type HealthTab = 'overview' | 'nutrition' | 'cycle' | 'weight' | 'sleep' | 'activity';

const HEALTH_TABS: Array<{ key: HealthTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'nutrition', label: 'Nutrition & Meals' },
  { key: 'cycle', label: 'Cycle & Period' },
  { key: 'weight', label: 'Weight' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'activity', label: 'Activity & Workouts' },
];

export const HealthView: React.FC = () => {
  const preferences = useAppStore((s) => s.preferences);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);
  const healthInitialTab = useAppStore((s) => s.healthInitialTab);
  const setHealthInitialTab = useAppStore((s) => s.setHealthInitialTab);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const sensitiveUnlocked = useAppStore((s) => s.sensitiveUnlocked);
  const sensitiveLocked = privacyLockEnabled && !sensitiveUnlocked;

  const rootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<HealthTab>(healthInitialTab || 'overview');
  useSectionMotion(rootRef, [tab]);
  const [weightLogs, setWeightLogs] = useState<WeightRow[]>([]);
  const [fitnessLogs, setFitnessLogs] = useState<FitnessRow[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepRow[]>([]);
  const [nutSummary, setNutSummary] = useState<NutritionSummary | null>(null);
  const [cycleSummary, setCycleSummary] = useState<CycleSummaryLite | null>(null);

  const [wVal, setWVal] = useState('');
  const [wTarget, setWTarget] = useState('');
  const [wDate, setWDate] = useState(getTodayIsoIst());

  const [exType, setExType] = useState('Brisk walking');
  const [exMins, setExMins] = useState('30');
  const [exSteps, setExSteps] = useState('');

  const [bedTime, setBedTime] = useState(preferences?.bedTime || '23:00');
  const [wakeTime, setWakeTime] = useState(preferences?.wakeUpTime || '06:00');
  const [sleepDate, setSleepDate] = useState(getTodayIsoIst());
  const [sleepQuality, setSleepQuality] = useState('4');

  const loadHealth = useCallback(async () => {
    const res = await authFetch('/api/health');
    if (!res.ok) return;
    const data = await res.json();
    setWeightLogs(data.weightLogs || []);
    setFitnessLogs(data.fitnessLogs || []);
    setSleepLogs(data.sleepLogs || []);
  }, []);

  const loadNutritionSummary = useCallback(async () => {
    const today = getTodayIsoIst();
    const res = await authFetch(`/api/nutrition/summary?date=${today}`);
    if (!res.ok) return;
    const data = (await res.json()) as NutritionSummary;
    setNutSummary(data);
  }, []);

  const loadCycleSummary = useCallback(async () => {
    if (sensitiveLocked) {
      setCycleSummary(null);
      return;
    }
    const today = getTodayIsoIst();
    const res = await authFetch(`/api/cycle/summary?date=${today}`);
    if (!res.ok) return;
    setCycleSummary(await res.json());
  }, [sensitiveLocked]);

  useEffect(() => {
    if (healthInitialTab) {
      setTab(healthInitialTab);
      setHealthInitialTab(null);
    }
  }, [healthInitialTab, setHealthInitialTab]);

  useEffect(() => {
    loadHealth();
    loadNutritionSummary();
    loadCycleSummary();
  }, [loadHealth, loadNutritionSummary, loadCycleSummary]);

  const weightChart = weightLogs.map((w) => ({ date: formatDate(w.date), kg: Number(w.weightKg) }));
  const sleepChart = sleepLogs.slice(-14).map((s) => ({ date: formatDate(s.date), hours: Number(s.durationHours) }));

  const firstW = weightLogs[0] ? Number(weightLogs[0].weightKg) : null;
  const lastW = weightLogs.length ? Number(weightLogs[weightLogs.length - 1].weightKg) : null;
  const change = firstW !== null && lastW !== null ? +(lastW - firstW).toFixed(1) : null;
  const lastSleep = sleepLogs.length ? sleepLogs[sleepLogs.length - 1] : null;
  const lastWorkout = fitnessLogs.length ? fitnessLogs[0] : null;

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header>
        <h1 className="life-title text-[var(--text-primary)]">Health & Fitness</h1>
        <p className="life-subtitle mt-1.5">
          Private, sustainable lifestyle tracking toward your goals and {preferences?.bedTime || '23:00'}–{preferences?.wakeUpTime || '06:00'} sleep rhythm. Not a medical tool.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-3">
        {HEALTH_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === t.key
                ? 'bg-brand text-white'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Nutrition Summary Card */}
          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Today&apos;s nutrition</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">Estimated intake based on logged meals and hydration</p>
              </div>
              <button
                type="button"
                onClick={() => setTab('nutrition')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline whitespace-nowrap"
              >
                Open Nutrition & Meals
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5">
                <p className="text-xs text-stone-500 dark:text-stone-400">Calories</p>
                <p className="mt-1 text-xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                  {nutSummary?.caloriesConsumed ?? 0}
                  {nutSummary?.target?.caloriesKcal ? (
                    <span className="text-xs font-normal text-stone-400"> / {nutSummary.target.caloriesKcal}</span>
                  ) : null}
                </p>
                <p className="text-[11px] text-stone-400">
                  {nutSummary?.target?.caloriesKcal ? 'kcal logged today' : 'kcal · no target set'}
                </p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5">
                <p className="text-xs text-stone-500 dark:text-stone-400">Protein</p>
                <p className="mt-1 text-xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                  {nutSummary?.proteinConsumed ?? 0}g
                  {nutSummary?.target?.proteinG ? (
                    <span className="text-xs font-normal text-stone-400"> / {nutSummary.target.proteinG}g</span>
                  ) : null}
                </p>
                <p className="text-[11px] text-stone-400">estimated today</p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5">
                <p className="text-xs text-stone-500 dark:text-stone-400">Water</p>
                <p className="mt-1 text-xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                  {nutSummary?.waterMl ?? 0} ml
                </p>
                <p className="text-[11px] text-stone-400">
                  {nutSummary?.target?.waterMl ? `of ${nutSummary.target.waterMl} ml target` : 'logged today'}
                </p>
              </div>
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5">
                <p className="text-xs text-stone-500 dark:text-stone-400">Meals logged</p>
                <p className="mt-1 text-xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                  {nutSummary?.mealsLoggedCount ?? 0} / 4
                </p>
                <p className="text-[11px] text-stone-400">
                  {nutSummary?.skippedCount ? `${nutSummary.skippedCount} skipped` : 'today'}
                </p>
              </div>
            </div>
          </section>

          {/* Existing Health Snapshots */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setTab('cycle')}
              className="text-left surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-brand/40 transition-colors space-y-1.5"
            >
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {sensitiveLocked ? 'Personal check-in' : 'Cycle & Period'}
              </p>
              <p className="text-2xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                {sensitiveLocked
                  ? 'Locked'
                  : cycleSummary?.currentCycleDay
                    ? `Day ${cycleSummary.currentCycleDay}`
                    : 'Not set'}
              </p>
              <p className="text-xs text-stone-500 line-clamp-1">
                {sensitiveLocked
                  ? 'Unlock with your PIN to view'
                  : cycleSummary?.predictedNextPeriodStart
                    ? `Next est. ${formatDate(cycleSummary.predictedNextPeriodStart)}`
                    : 'Private tracking · Tap to open'}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('weight')}
              className="text-left surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-brand/40 transition-colors space-y-1.5"
            >
              <p className="text-xs text-stone-500 dark:text-stone-400">Weight</p>
              <p className="text-2xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                {lastW !== null ? `${lastW} kg` : 'Not logged'}
              </p>
              <p className="text-xs text-stone-500">
                {change !== null ? `Change since start: ${change > 0 ? '+' : ''}${change} kg` : 'Tap to log your first entry'}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('sleep')}
              className="text-left surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-brand/40 transition-colors space-y-1.5"
            >
              <p className="text-xs text-stone-500 dark:text-stone-400">Sleep</p>
              <p className="text-2xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                {lastSleep ? `${lastSleep.durationHours} hrs` : 'Not logged'}
              </p>
              <p className="text-xs text-stone-500">
                {lastSleep ? `Last logged ${formatDate(lastSleep.date)} · Quality ${lastSleep.quality ?? '—'}/5` : 'Tap to track rest consistency'}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('activity')}
              className="text-left surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 hover:border-brand/40 transition-colors space-y-1.5"
            >
              <p className="text-xs text-stone-500 dark:text-stone-400">Activity & workouts</p>
              <p className="text-2xl font-semibold font-mono-num text-stone-900 dark:text-stone-50">
                {lastWorkout ? `${lastWorkout.durationMinutes} min` : 'Not logged'}
              </p>
              <p className="text-xs text-stone-500">
                {lastWorkout ? `${lastWorkout.exerciseType} · ${formatDate(lastWorkout.date)}` : 'Tap to log movement'}
              </p>
            </button>
          </div>
        </div>
      )}

      {tab === 'nutrition' && (
        <NutritionDashboard
          onGoToWeightTab={() => setTab('weight')}
          onDataChanged={loadNutritionSummary}
        />
      )}

      {tab === 'cycle' &&
        (sensitiveLocked ? (
          <PrivacyLockCard
            title="Private cycle tracker"
            description="Your cycle logs, dates, and symptom notes are hidden until you unlock with your privacy PIN."
          />
        ) : (
          <CycleTracker onDataChanged={loadCycleSummary} />
        ))}

      {tab === 'weight' && (
        <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Private weight tracker</h2>
              <p className="text-xs text-stone-500">
                {lastW ? `Latest: ${lastW} kg` : 'Log your starting weight to begin'}
                {change !== null ? ` · Change since start: ${change > 0 ? '+' : ''}${change} kg` : ''}
              </p>
            </div>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/health/weight', {
                method: 'POST',
                body: JSON.stringify({
                  date: wDate,
                  weightKg: Number(wVal),
                  targetWeightKg: wTarget ? Number(wTarget) : null,
                }),
              });
              if (res.ok) {
                setWVal('');
                pushToast('Weight entry saved privately.', 'success');
                await loadHealth();
                await hydrate();
              } else {
                pushToast('Please enter a valid weight in kg.', 'error');
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <DateInput required value={wDate} onChange={setWDate} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <input required type="number" step="0.1" value={wVal} onChange={(e) => setWVal(e.target.value)} placeholder="Current weight (kg)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <input type="number" step="0.1" value={wTarget} onChange={(e) => setWTarget(e.target.value)} placeholder="Target weight (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Log weight</button>
          </form>
          {weightChart.length > 0 && (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightChart}>
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis domain={['dataMin - 1', 'dataMax + 1']} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      fontSize: 12,
                      backgroundColor: 'var(--surface-elevated)',
                      border: '1px solid var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="kg"
                    stroke={
                      preferences?.primaryColor && preferences.primaryColor.toLowerCase() !== '#0f766e'
                        ? preferences.primaryColor
                        : preferences?.themeMode === 'light'
                          ? '#6d52c7'
                          : '#a78bfa'
                    }
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          {weightLogs.length > 0 && (
            <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 text-xs">
              {[...weightLogs].reverse().map((w) => (
                <div key={w.id} className="py-1.5 flex items-center justify-between">
                  <span className="font-mono-num text-stone-500">{formatDate(w.date)}</span>
                  <span className="font-mono-num font-medium">{w.weightKg} kg</span>
                  <button type="button" onClick={async () => { await authFetch(`/api/health/weight/${w.id}`, { method: 'DELETE' }); loadHealth(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'sleep' && (
        <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold">Sleep consistency</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/health/sleep', {
                method: 'POST',
                body: JSON.stringify({ date: sleepDate, bedTime, wakeTime, quality: Number(sleepQuality) }),
              });
              if (res.ok) {
                pushToast('Sleep logged.', 'success');
                await loadHealth();
                await hydrate();
              }
            }}
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
          >
            <DateInput required value={sleepDate} onChange={setSleepDate} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num" />
            <select value={sleepQuality} onChange={(e) => setSleepQuality(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
              <option value="5">Quality: 5/5 Rested</option>
              <option value="4">Quality: 4/5 Good</option>
              <option value="3">Quality: 3/5 Okay</option>
              <option value="2">Quality: 2/5 Tired</option>
              <option value="1">Quality: 1/5 Poor</option>
            </select>
            <label className="text-xs text-stone-500">
              Bedtime
              <TimeInput value={bedTime} onChange={setBedTime} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num text-xs text-stone-900 dark:text-stone-100" />
            </label>
            <label className="text-xs text-stone-500">
              Wake-up
              <TimeInput value={wakeTime} onChange={setWakeTime} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num text-xs text-stone-900 dark:text-stone-100" />
            </label>
            <button type="submit" className="col-span-2 sm:col-span-4 rounded-lg bg-brand py-2 text-xs font-medium text-white">Log sleep</button>
          </form>
          {sleepChart.length > 0 && (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sleepChart}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#78716c' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[3, 10]} tick={{ fontSize: 10, fill: '#78716c' }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Line type="monotone" dataKey="hours" stroke="#d97706" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {tab === 'activity' && (
        <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold">Activity & workouts</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await authFetch('/api/health/fitness', {
                method: 'POST',
                body: JSON.stringify({
                  exerciseType: exType.trim(),
                  durationMinutes: Number(exMins),
                  steps: exSteps ? Number(exSteps) : null,
                }),
              });
              if (res.ok) {
                setExSteps('');
                pushToast('Workout logged.', 'success');
                await loadHealth();
                await hydrate();
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <input required value={exType} onChange={(e) => setExType(e.target.value)} placeholder="Exercise type" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input required type="number" min="5" value={exMins} onChange={(e) => setExMins(e.target.value)} placeholder="Minutes" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <input type="number" min="0" value={exSteps} onChange={(e) => setExSteps(e.target.value)} placeholder="Steps (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <button type="submit" className="sm:col-span-4 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 py-2 text-xs font-medium">Log activity</button>
          </form>
          <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs max-h-60 overflow-y-auto">
            {fitnessLogs.length === 0 ? <p className="text-stone-400 py-3">No workouts logged yet.</p> : fitnessLogs.map((f) => (
              <li key={f.id} className="py-2 flex items-center justify-between">
                <span><strong className="font-medium">{f.exerciseType}</strong> · {f.durationMinutes} min{f.steps ? ` · ${f.steps} steps` : ''}</span>
                <span className="font-mono-num text-stone-400">{formatDate(f.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
