import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Database,
  Download,
  Droplets,
  Plus,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, formatTime } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';
import { useAppStore } from '../../store/useAppStore';
import { FoodDatabaseModal } from './FoodDatabaseModal';
import { MealLogModal } from './MealLogModal';
import { MessMenuManager } from './MessMenuManager';
import { NutritionProfilePanel } from './NutritionProfilePanel';
import {
  MEAL_META,
  SOURCE_LABELS,
  cacheNutritionSnapshot,
  makeClientId,
  queueOfflineHydration,
  readNutritionSnapshot,
  round1,
  skipReasonLabel,
  todayIso,
  type MealLogItem,
  type MealType,
  type NutritionBootstrap,
} from './utils';

interface WeeklyStats {
  loggedDaysCount: number;
  avgCalories: number;
  avgProtein: number;
  avgFibre: number;
  avgWaterMl: number;
  totalMealsLogged: number;
  outsideMealsCount: number;
  skippedMealsCount: number;
  mealConsistencyPct: number;
}

interface Props {
  onGoToWeightTab: () => void;
  onDataChanged?: () => void;
}

export const NutritionDashboard: React.FC<Props> = ({ onGoToWeightTab, onDataChanged }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const refreshSyncMeta = useAppStore((s) => s.refreshSyncMeta);

  const [subTab, setSubTab] = useState<'today' | 'menu' | 'profile'>('today');
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [data, setData] = useState<NutritionBootstrap | null>(null);
  const [weekly, setWeekly] = useState<WeeklyStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logMealType, setLogMealType] = useState<MealType>('breakfast');
  const [logInitialItems, setLogInitialItems] = useState<MealLogItem[] | undefined>(undefined);
  const [foodDbOpen, setFoodDbOpen] = useState(false);

  const [customWater, setCustomWater] = useState('350');
  const [addingWater, setAddingWater] = useState(false);
  const [generatingPlan, setGeneratingPlan] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const cached = await readNutritionSnapshot();
    if (cached) setData(cached);

    try {
      const [bootRes, weekRes] = await Promise.all([
        authFetch(`/api/nutrition/bootstrap?date=${encodeURIComponent(selectedDate)}`),
        authFetch('/api/nutrition/analytics?days=7'),
      ]);
      if (bootRes.ok) {
        const boot = (await bootRes.json()) as NutritionBootstrap;
        setData(boot);
        await cacheNutritionSnapshot(boot);
      }
      if (weekRes.ok) {
        const w = await weekRes.json();
        setWeekly(w.summary || null);
      }
      onDataChanged?.();
    } catch {
      if (!cached) pushToast('Could not load nutrition data right now.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, onDataChanged, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const todayLogs = useMemo(
    () => (data?.mealLogs || []).filter((l) => l.date === selectedDate),
    [data, selectedDate],
  );
  const todaySkips = useMemo(
    () => (data?.skippedMeals || []).filter((s) => s.date === selectedDate),
    [data, selectedDate],
  );
  const todayWaterLogs = useMemo(
    () => (data?.hydrationLogs || []).filter((h) => h.date === selectedDate),
    [data, selectedDate],
  );

  const totals = useMemo(() => {
    const calories = round1(todayLogs.reduce((a, l) => a + Number(l.totalCaloriesKcal), 0));
    const protein = round1(todayLogs.reduce((a, l) => a + Number(l.totalProteinG), 0));
    const carbs = round1(todayLogs.reduce((a, l) => a + Number(l.totalCarbsG), 0));
    const fat = round1(todayLogs.reduce((a, l) => a + Number(l.totalFatG), 0));
    const fibre = round1(todayLogs.reduce((a, l) => a + Number(l.totalFibreG), 0));
    const waterMl = todayWaterLogs.reduce((a, h) => a + h.amountMl, 0);
    return { calories, protein, carbs, fat, fibre, waterMl };
  }, [todayLogs, todayWaterLogs]);

  const target = data?.target ?? null;

  const openLogModal = (meal: MealType, prefill?: MealLogItem[]) => {
    setLogMealType(meal);
    setLogInitialItems(prefill);
    setLogModalOpen(true);
  };

  const handleDeleteMeal = async (id: string) => {
    const res = await authFetch(`/api/nutrition/meals/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await load();
      pushToast('Meal entry removed.', 'info');
    }
  };

  const handleDeleteSkip = async (id: string) => {
    const res = await authFetch(`/api/nutrition/skipped-meals/${id}`, { method: 'DELETE' });
    if (res.ok) await load();
  };

  const handleAddWater = async (amountMl: number, label: string) => {
    if (!Number.isFinite(amountMl) || amountMl < 25) return;
    setAddingWater(true);
    const id = makeClientId('hyd');
    const payload = { id, date: selectedDate, amountMl: Math.round(amountMl), containerLabel: label };
    try {
      if (!navigator.onLine) {
        await queueOfflineHydration(payload, id);
        await refreshSyncMeta();
        pushToast('Water logged offline — will sync when online.', 'info');
        return;
      }
      const res = await authFetch('/api/nutrition/hydration', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        pushToast('Enter water between 25 ml and 3000 ml.', 'error');
        return;
      }
      await load();
      pushToast(`Added ${Math.round(amountMl)} ml water.`, 'success');
    } finally {
      setAddingWater(false);
    }
  };

  const handleDeleteWater = async (id: string) => {
    const res = await authFetch(`/api/nutrition/hydration/${id}`, { method: 'DELETE' });
    if (res.ok) await load();
  };

  const handleGeneratePlan = async () => {
    setGeneratingPlan(true);
    try {
      const res = await authFetch('/api/nutrition/recommendations', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(body.error || 'Complete your nutrition profile first.', 'error');
        if (!target) setSubTab('profile');
        return;
      }
      await load();
      pushToast('Flexible portion suggestions updated.', 'success');
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleExport = async () => {
    try {
      const res = await authFetch('/api/nutrition/export');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-nutrition-${selectedDate}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Nutrition export downloaded.', 'success');
    } catch {
      pushToast('Could not export nutrition records.', 'error');
    }
  };

  const progressRow = (label: string, value: number, targetVal: number | null, unit: string) => {
    const hasTarget = targetVal !== null && targetVal > 0;
    const pct = hasTarget ? Math.min(100, Math.round((value / targetVal) * 100)) : 0;
    return (
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-stone-600 dark:text-stone-400">{label}</span>
          <span className="font-mono-num font-medium text-stone-900 dark:text-stone-100">
            {value} {unit}
            {hasTarget ? <span className="text-stone-400"> / {targetVal} {unit}</span> : null}
          </span>
        </div>
        {hasTarget ? (
          <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
            <div data-gsap-bar className="h-full origin-left rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
          </div>
        ) : (
          <p className="text-[10px] text-stone-400">No target set</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation & primary actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-1">
          {(
            [
              { key: 'today', label: 'Daily log' },
              { key: 'menu', label: 'Mess menu' },
              { key: 'profile', label: 'Profile & targets' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === tab.key
                  ? 'bg-brand text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DateInput
            value={selectedDate}
            onChange={setSelectedDate}
            className="w-36 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num text-stone-900 dark:text-stone-100"
          />
          <button
            type="button"
            onClick={() => setFoodDbOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Database className="h-3.5 w-3.5" />
            Foods
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={() => openLogModal('lunch')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Log meal
          </button>
        </div>
      </div>

      {subTab === 'menu' && (
        <MessMenuManager
          menus={data?.messMenus || []}
          menuItems={data?.messMenuItems || []}
          activeMenuId={data?.activeMenuId ?? null}
          onUpdated={load}
        />
      )}

      {subTab === 'profile' && (
        <NutritionProfilePanel
          profile={data?.profile ?? null}
          target={target}
          latestWeightKg={data?.latestWeightKg ?? null}
          onUpdated={load}
          onGoToWeightTab={onGoToWeightTab}
        />
      )}

      {subTab === 'today' && (
        <div className="space-y-5">
          {/* Missing targets gentle notice */}
          {!loading && !target && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">No personalized nutritional targets yet</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  We never display invented targets. Set up your profile (age, height, activity level) to generate safe estimates or enter your own.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('profile')}
                className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap"
              >
                Set up targets
              </button>
            </div>
          )}

          {/* Daily Nutrition Summary */}
          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Daily nutrition summary</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Estimated intake for <span className="font-mono-num">{formatDate(selectedDate)}</span> · Values vary by recipe and serving size
                </p>
              </div>
              <button
                type="button"
                disabled={generatingPlan}
                onClick={handleGeneratePlan}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/5 px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand/10 disabled:opacity-50"
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                {generatingPlan ? 'Planning portions...' : 'Suggest portions from menu'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
              {progressRow('Calories', totals.calories, target?.caloriesKcal ?? null, 'kcal')}
              {progressRow('Protein', totals.protein, target?.proteinG ? Number(target.proteinG) : null, 'g')}
              {progressRow('Carbohydrates', totals.carbs, target?.carbsG ? Number(target.carbsG) : null, 'g')}
              {progressRow('Fat', totals.fat, target?.fatG ? Number(target.fatG) : null, 'g')}
              {progressRow('Fibre', totals.fibre, target?.fibreG ? Number(target.fibreG) : null, 'g')}
              {progressRow('Hydration', totals.waterMl, target?.waterMl ?? null, 'ml')}
            </div>

            {data?.todayPlan?.notes && (
              <p className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs text-stone-600 dark:text-stone-400">
                {data.todayPlan.notes}
              </p>
            )}
          </section>

          {/* Four Meal Sections */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {MEAL_META.map((meal) => {
              const mealEntries = todayLogs.filter((l) => l.mealType === meal.key);
              const skipEntry = todaySkips.find((s) => s.mealType === meal.key);
              const plannedItems = (data?.todayPlan?.items || []).filter((p) => p.mealType === meal.key);
              const messSuggestions = (data?.activeMenuTodayItems || []).filter((m) => m.mealType === meal.key);

              const slotTotals = {
                cal: Math.round(mealEntries.reduce((a, e) => a + Number(e.totalCaloriesKcal), 0)),
                pro: round1(mealEntries.reduce((a, e) => a + Number(e.totalProteinG), 0)),
                carb: round1(mealEntries.reduce((a, e) => a + Number(e.totalCarbsG), 0)),
                fat: round1(mealEntries.reduce((a, e) => a + Number(e.totalFatG), 0)),
                fib: round1(mealEntries.reduce((a, e) => a + Number(e.totalFibreG), 0)),
              };

              const statusLabel = mealEntries.length > 0
                ? 'Logged'
                : skipEntry
                  ? 'Skipped'
                  : 'Not logged';

              return (
                <div key={meal.key} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{meal.label}</h3>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                            mealEntries.length > 0
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : skipEntry
                                ? 'border-stone-300 bg-stone-100 text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300'
                                : 'border-stone-200 text-stone-500 dark:border-stone-700 dark:text-stone-400'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      {mealEntries.length > 0 && (
                        <p className="mt-0.5 text-[11px] font-mono-num text-stone-500">
                          {slotTotals.cal} kcal · P {slotTotals.pro}g · C {slotTotals.carb}g · F {slotTotals.fat}g · Fib {slotTotals.fib}g
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openLogModal(meal.key)}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-brand hover:text-brand whitespace-nowrap"
                    >
                      + Log
                    </button>
                  </div>

                  {/* Planned / Active mess menu preview */}
                  {plannedItems.length > 0 ? (
                    <div className="rounded-lg border border-brand/20 bg-brand/5 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-brand">Suggested portions (editable)</span>
                        <button
                          type="button"
                          onClick={() =>
                            openLogModal(
                              meal.key,
                              plannedItems.map((p) => ({
                                itemName: p.itemName,
                                quantity: Number(p.quantity),
                                unit: p.unit,
                                caloriesKcal: Number(p.caloriesKcal),
                                proteinG: Number(p.proteinG),
                                carbsG: Number(p.carbsG),
                                fatG: Number(p.fatG),
                                fibreG: Number(p.fibreG),
                                sourceLabel: 'ai_estimate',
                                confidence: 'medium',
                              })),
                            )
                          }
                          className="text-[11px] font-medium text-brand hover:underline"
                        >
                          Log with edits
                        </button>
                      </div>
                      <p className="text-xs text-stone-700 dark:text-stone-300">
                        {plannedItems.map((p) => `${p.quantity} ${p.unit} ${p.itemName}`).join(' · ')}
                      </p>
                    </div>
                  ) : messSuggestions.length > 0 ? (
                    <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs text-stone-600 dark:text-stone-400">
                      <span className="font-medium text-stone-700 dark:text-stone-300">Mess menu: </span>
                      {messSuggestions.map((m) => m.dishName).join(', ')}
                    </div>
                  ) : null}

                  {/* Actual logged meals */}
                  {mealEntries.length > 0 && (
                    <div className="space-y-2">
                      {mealEntries.map((entry) => (
                        <div key={entry.id} className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950 p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-stone-500 capitalize">
                              {entry.source === 'mess' ? 'Mess food' : entry.source === 'outside' ? 'Outside food' : 'Home food'} · <span className="font-mono-num">{formatTime(entry.loggedAt)}</span>
                            </span>
                            <button type="button" onClick={() => handleDeleteMeal(entry.id)} aria-label="Remove meal" className="text-stone-400 hover:text-red-500">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <ul className="space-y-1 text-xs">
                            {(entry.items || []).map((it, idx) => {
                              const badge = SOURCE_LABELS[String(it.sourceLabel)] ?? SOURCE_LABELS['recipe_estimate'];
                              return (
                                <li key={it.id ?? idx} className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="text-stone-800 dark:text-stone-200">
                                    <span className="font-mono-num text-stone-500">{Number(it.quantity)} {it.unit}</span> {it.itemName}
                                    <span className={`ml-1.5 rounded border px-1 py-0 text-[9px] ${badge.className}`}>{badge.label}</span>
                                  </span>
                                  <span className="font-mono-num text-[11px] text-stone-500">
                                    {Math.round(Number(it.caloriesKcal))} kcal · {Number(it.proteinG)}g P
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {skipEntry && mealEntries.length === 0 && (
                    <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 flex items-center justify-between gap-2 text-xs text-stone-500">
                      <span>Marked skipped · {skipReasonLabel(skipEntry.reason)}{skipEntry.notes ? ` (${skipEntry.notes})` : ''}</span>
                      <button type="button" onClick={() => handleDeleteSkip(skipEntry.id)} className="text-stone-400 hover:text-red-500">Undo</button>
                    </div>
                  )}

                  {mealEntries.length === 0 && !skipEntry && messSuggestions.length === 0 && plannedItems.length === 0 && (
                    <p className="text-xs text-stone-400 py-1">Nothing logged yet for {meal.label.toLowerCase()}.</p>
                  )}
                </div>
              );
            })}
          </section>

          {/* Hydration & Weekly Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-5 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-brand" />
                  Hydration
                </h2>
                <span className="text-xs font-mono-num text-stone-600 dark:text-stone-300">
                  {totals.waterMl} ml{target?.waterMl ? ` / ${target.waterMl} ml` : ''}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={addingWater} onClick={() => handleAddWater(250, 'Glass')} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-brand">
                  +250 ml
                </button>
                <button type="button" disabled={addingWater} onClick={() => handleAddWater(500, 'Bottle')} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-brand">
                  +500 ml
                </button>
                <button type="button" disabled={addingWater} onClick={() => handleAddWater(750, 'Large bottle')} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-brand">
                  +750 ml
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddWater(Number(customWater), 'Custom');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="number"
                  min={25}
                  max={3000}
                  value={customWater}
                  onChange={(e) => setCustomWater(e.target.value)}
                  className="w-28 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-xs font-mono-num"
                />
                <span className="text-xs text-stone-500">ml</span>
                <button type="submit" disabled={addingWater} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white">
                  Add water
                </button>
              </form>

              <div className="max-h-36 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {todayWaterLogs.length === 0 ? (
                  <p className="py-2 text-stone-400">No water logged for {formatDate(selectedDate)} yet.</p>
                ) : (
                  todayWaterLogs.map((h) => (
                    <div key={h.id} className="py-1.5 flex items-center justify-between">
                      <span>
                        <span className="font-mono-num font-medium text-stone-800 dark:text-stone-200">{h.amountMl} ml</span>
                        <span className="text-stone-400 ml-1.5">{h.containerLabel} · {formatTime(h.loggedAt)}</span>
                      </span>
                      <button type="button" onClick={() => handleDeleteWater(h.id)} className="text-stone-400 hover:text-red-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Last 7 days summary</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Real logged averages only — days without logs are excluded from calorie/protein averages
                </p>
              </div>
              {!weekly || weekly.loggedDaysCount === 0 ? (
                <p className="text-xs text-stone-400 py-4">Log meals to build your weekly nutrition summary.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                    <p className="text-[11px] text-stone-500">Avg. calories / logged day</p>
                    <p className="mt-1 text-lg font-semibold font-mono-num">{weekly.avgCalories} kcal</p>
                  </div>
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                    <p className="text-[11px] text-stone-500">Avg. protein</p>
                    <p className="mt-1 text-lg font-semibold font-mono-num">{weekly.avgProtein} g</p>
                  </div>
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                    <p className="text-[11px] text-stone-500">Meal logging consistency</p>
                    <p className="mt-1 text-lg font-semibold font-mono-num">{weekly.mealConsistencyPct}%</p>
                  </div>
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                    <p className="text-[11px] text-stone-500">Outside meals</p>
                    <p className="mt-1 text-lg font-semibold font-mono-num">{weekly.outsideMealsCount}</p>
                  </div>
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                    <p className="text-[11px] text-stone-500">Skipped meals</p>
                    <p className="mt-1 text-lg font-semibold font-mono-num">{weekly.skippedMealsCount}</p>
                  </div>
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3">
                    <p className="text-[11px] text-stone-500">Avg. hydration</p>
                    <p className="mt-1 text-lg font-semibold font-mono-num">{weekly.avgWaterMl} ml</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {logModalOpen && (
        <MealLogModal
          open={logModalOpen}
          date={selectedDate}
          initialMealType={logMealType}
          initialItems={logInitialItems}
          activeMenuId={data?.activeMenuId ?? null}
          todayMenuItems={data?.activeMenuTodayItems || []}
          foods={data?.foods || []}
          savedMeals={data?.savedMeals || []}
          onClose={() => setLogModalOpen(false)}
          onSaved={load}
          onOpenFoodDb={() => {
            setLogModalOpen(false);
            setFoodDbOpen(true);
          }}
        />
      )}

      <FoodDatabaseModal
        open={foodDbOpen}
        foods={data?.foods || []}
        onClose={() => setFoodDbOpen(false)}
        onUpdated={load}
      />
    </div>
  );
};
