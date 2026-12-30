import React, { useMemo, useState } from 'react';
import { Bookmark, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { useAppStore } from '../../store/useAppStore';
import {
  MEAL_META,
  SKIP_REASONS,
  SOURCE_LABELS,
  makeClientId,
  matchDishToFood,
  queueOfflineMealLog,
  queueOfflineSkippedMeal,
  round1,
  scaleNutrients,
  type FoodItemWithMeta,
  type MealLogItem,
  type MealType,
  type MessMenuItem,
  type SavedMeal,
  type SkipReason,
} from './utils';

interface DraftLogItem extends MealLogItem {
  localId: string;
}

interface Props {
  open: boolean;
  date: string;
  initialMealType: MealType;
  initialItems?: MealLogItem[];
  activeMenuId: string | null;
  todayMenuItems: MessMenuItem[];
  foods: FoodItemWithMeta[];
  savedMeals: SavedMeal[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onOpenFoodDb: () => void;
}

export const MealLogModal: React.FC<Props> = ({
  open,
  date,
  initialMealType,
  initialItems,
  activeMenuId,
  todayMenuItems,
  foods,
  savedMeals,
  onClose,
  onSaved,
  onOpenFoodDb,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const refreshSyncMeta = useAppStore((s) => s.refreshSyncMeta);

  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [mode, setMode] = useState<'mess' | 'outside' | 'skipped'>(
    initialItems && initialItems.length > 0 ? 'outside' : (todayMenuItems.some((i) => i.mealType === initialMealType) ? 'mess' : 'outside'),
  );

  // Selected items to log (shared by Option A & Option B)
  const [items, setItems] = useState<DraftLogItem[]>(() =>
    (initialItems || []).map((it) => ({ ...it, localId: makeClientId('it') })),
  );
  const [notes, setNotes] = useState('');
  const [saveAsFavorite, setSaveAsFavorite] = useState(false);
  const [favoriteName, setFavoriteName] = useState('');

  // Option B helpers
  const [searchQ, setSearchQ] = useState('');
  const [nlText, setNlText] = useState('');
  const [parsingNl, setParsingNl] = useState(false);
  const [nlDisclaimer, setNlDisclaimer] = useState<string | null>(null);

  // Manual quick item
  const [mName, setMName] = useState('');
  const [mQty, setMQty] = useState('1');
  const [mUnit, setMUnit] = useState('serving');
  const [mCal, setMCal] = useState('');
  const [mPro, setMPro] = useState('');
  const [mCarb, setMCarb] = useState('');
  const [mFat, setMFat] = useState('');
  const [mFib, setMFib] = useState('');

  // Option C: Skipped meal
  const [skipReason, setSkipReason] = useState<SkipReason>('busy');
  const [skipNotes, setSkipNotes] = useState('');

  const [saving, setSaving] = useState(false);

  const slotMenuDishes = useMemo(
    () => todayMenuItems.filter((i) => i.mealType === mealType && i.isAvailable),
    [todayMenuItems, mealType],
  );

  const matchedFoods = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return foods.slice(0, 8);
    return foods.filter((f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)).slice(0, 12);
  }, [foods, searchQ]);

  const totals = useMemo(
    () => ({
      calories: round1(items.reduce((a, i) => a + (Number(i.caloriesKcal) || 0), 0)),
      protein: round1(items.reduce((a, i) => a + (Number(i.proteinG) || 0), 0)),
      carbs: round1(items.reduce((a, i) => a + (Number(i.carbsG) || 0), 0)),
      fat: round1(items.reduce((a, i) => a + (Number(i.fatG) || 0), 0)),
      fibre: round1(items.reduce((a, i) => a + (Number(i.fibreG) || 0), 0)),
    }),
    [items],
  );

  if (!open) return null;

  const addFromCatalog = (food: FoodItemWithMeta, customName?: string) => {
    const unit = food.defaultServingUnit || 'serving';
    const qty = Number(food.defaultServingSize) || 1;
    const scaled = scaleNutrients(food, qty, unit);
    setItems((prev) => [
      ...prev,
      {
        localId: makeClientId('it'),
        foodItemId: food.id,
        itemName: customName || food.name,
        quantity: qty,
        unit,
        gramsOrMl: scaled.gramsOrMl,
        caloriesKcal: scaled.caloriesKcal,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        fibreG: scaled.fibreG,
        sugarG: scaled.sugarG,
        sodiumMg: scaled.sodiumMg,
        sourceLabel: food.sourceLabel,
        confidence: food.confidence,
      },
    ]);
  };

  const addFromMessDish = (dishName: string, foodItemId?: string | null) => {
    const matched = matchDishToFood(dishName, foods, foodItemId);
    if (matched) {
      addFromCatalog(matched, dishName);
    } else {
      setItems((prev) => [
        ...prev,
        {
          localId: makeClientId('it'),
          foodItemId: null,
          itemName: dishName,
          quantity: 1,
          unit: 'serving',
          gramsOrMl: null,
          caloriesKcal: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          fibreG: 0,
          sourceLabel: 'user_entered',
          confidence: 'low',
        },
      ]);
      pushToast(`Added "${dishName}". Adjust estimated macros if known or link it in Food DB.`, 'info');
    }
  };

  const updateItemQty = (localId: string, nextQty: number, nextUnit?: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.localId !== localId) return it;
        const unit = nextUnit ?? it.unit;
        const qty = Math.max(0.25, nextQty);
        const linked = it.foodItemId ? foods.find((f) => f.id === it.foodItemId) : null;
        if (linked) {
          const s = scaleNutrients(linked, qty, unit);
          return {
            ...it,
            quantity: qty,
            unit,
            gramsOrMl: s.gramsOrMl,
            caloriesKcal: s.caloriesKcal,
            proteinG: s.proteinG,
            carbsG: s.carbsG,
            fatG: s.fatG,
            fibreG: s.fibreG,
            sugarG: s.sugarG,
            sodiumMg: s.sodiumMg,
          };
        }
        const ratio = qty / Math.max(0.25, Number(it.quantity) || 1);
        return {
          ...it,
          quantity: qty,
          unit,
          caloriesKcal: round1((Number(it.caloriesKcal) || 0) * ratio),
          proteinG: round1((Number(it.proteinG) || 0) * ratio),
          carbsG: round1((Number(it.carbsG) || 0) * ratio),
          fatG: round1((Number(it.fatG) || 0) * ratio),
          fibreG: round1((Number(it.fibreG) || 0) * ratio),
        };
      }),
    );
  };

  const updateItemMacro = (localId: string, field: 'caloriesKcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fibreG', value: string) => {
    setItems((prev) =>
      prev.map((it) => (it.localId === localId ? { ...it, [field]: Math.max(0, Number(value) || 0), sourceLabel: 'user_entered' } : it)),
    );
  };

  const handleAddManual = () => {
    if (!mName.trim()) return;
    setItems((prev) => [
      ...prev,
      {
        localId: makeClientId('it'),
        foodItemId: null,
        itemName: mName.trim(),
        quantity: Math.max(0.25, Number(mQty) || 1),
        unit: mUnit.trim() || 'serving',
        caloriesKcal: Math.max(0, Number(mCal) || 0),
        proteinG: Math.max(0, Number(mPro) || 0),
        carbsG: Math.max(0, Number(mCarb) || 0),
        fatG: Math.max(0, Number(mFat) || 0),
        fibreG: Math.max(0, Number(mFib) || 0),
        sourceLabel: 'user_entered',
        confidence: 'medium',
      },
    ]);
    setMName('');
    setMQty('1');
    setMCal('');
    setMPro('');
    setMCarb('');
    setMFat('');
    setMFib('');
  };

  const handleParseNatural = async () => {
    if (!nlText.trim() || parsingNl) return;
    setParsingNl(true);
    setNlDisclaimer(null);
    try {
      const res = await authFetch('/api/nutrition/parse-meal', {
        method: 'POST',
        body: JSON.stringify({ text: nlText.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Could not parse that meal description.', 'error');
        return;
      }
      const parsedItems = (data.parsed?.items || []).map((it: MealLogItem) => ({
        ...it,
        localId: makeClientId('it'),
        sourceLabel: 'ai_estimate',
      }));
      setItems((prev) => [...prev, ...parsedItems]);
      setNlDisclaimer(data.parsed?.disclaimer || 'AI estimates added below. Please review quantities and confirm before saving.');
      setNlText('');
    } finally {
      setParsingNl(false);
    }
  };

  const handleApplySavedMeal = (sm: SavedMeal) => {
    setItems((prev) => [
      ...prev,
      ...sm.items.map((it) => ({ ...it, localId: makeClientId('it') })),
    ]);
    pushToast(`Loaded "${sm.name}". Adjust portions if needed.`, 'info');
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      if (mode === 'skipped') {
        const id = makeClientId('skp');
        const payload = { id, date, mealType, reason: skipReason, notes: skipNotes.trim() };
        if (!navigator.onLine) {
          await queueOfflineSkippedMeal(payload, id);
          await refreshSyncMeta();
          pushToast('Saved offline — will sync when connected.', 'info');
          onClose();
          return;
        }
        const res = await authFetch('/api/nutrition/skipped-meals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          pushToast('Could not save skipped meal.', 'error');
          return;
        }
        await onSaved();
        pushToast('Meal noted as skipped.', 'info');
        onClose();
        return;
      }

      if (items.length === 0) {
        pushToast('Add at least one food item to log this meal.', 'error');
        return;
      }

      const id = makeClientId('ml');
      const payload = {
        id,
        date,
        mealType,
        source: mode === 'mess' ? 'mess' : 'outside',
        messMenuId: mode === 'mess' ? activeMenuId : null,
        notes: notes.trim(),
        items: items.map(({ localId: _discard, ...rest }) => rest),
      };

      if (!navigator.onLine) {
        await queueOfflineMealLog(payload, id);
        await refreshSyncMeta();
        pushToast('Meal saved offline — will sync when online.', 'info');
        onClose();
        return;
      }

      const res = await authFetch('/api/nutrition/meals', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        pushToast(d.error || 'Could not log meal.', 'error');
        return;
      }

      if (saveAsFavorite && favoriteName.trim()) {
        await authFetch('/api/nutrition/saved-meals', {
          method: 'POST',
          body: JSON.stringify({
            name: favoriteName.trim(),
            defaultMealType: mealType,
            items: items.map(({ localId: _discard, ...rest }) => rest),
          }),
        });
      }

      await onSaved();
      pushToast('Meal logged.', 'success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">Log meal</h2>
            <p className="text-xs text-stone-500 font-mono-num">{formatDate(date)}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {/* Meal slot + 3 Options */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {MEAL_META.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMealType(m.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    mealType === m.key
                      ? 'bg-brand text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 p-0.5 text-xs">
              <button type="button" onClick={() => setMode('mess')} className={`rounded-md px-2.5 py-1 font-medium ${mode === 'mess' ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900' : 'text-stone-600 dark:text-stone-400'}`}>
                Ate mess food
              </button>
              <button type="button" onClick={() => setMode('outside')} className={`rounded-md px-2.5 py-1 font-medium ${mode === 'outside' ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900' : 'text-stone-600 dark:text-stone-400'}`}>
                Outside / home
              </button>
              <button type="button" onClick={() => setMode('skipped')} className={`rounded-md px-2.5 py-1 font-medium ${mode === 'skipped' ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900' : 'text-stone-600 dark:text-stone-400'}`}>
                Skipped meal
              </button>
            </div>
          </div>

          {mode === 'mess' && (
            <div className="space-y-3">
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Select the dishes you had from today&apos;s active mess menu, then adjust portions below.
              </p>
              {slotMenuDishes.length === 0 ? (
                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 text-xs text-stone-500">
                  No active mess menu dishes found for this meal today. Upload your menu in the Mess Menu tab or switch to &ldquo;Outside / home&rdquo; to log manually.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slotMenuDishes.map((d) => (
                    <React.Fragment key={d.id}>
                      <button
                        type="button"
                        onClick={() => addFromMessDish(d.dishName, d.foodItemId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-medium text-stone-800 dark:text-stone-200 hover:border-brand"
                      >
                        <Plus className="h-3.5 w-3.5 text-brand" />
                        {d.dishName}
                        {d.servingInfo ? <span className="text-[10px] text-stone-400">({d.servingInfo})</span> : null}
                      </button>
                      {(d.alternatives || []).map((alt) => (
                        <button
                          key={`${d.id}_${alt}`}
                          type="button"
                          onClick={() => addFromMessDish(alt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-stone-300 dark:border-stone-700 px-2.5 py-2 text-xs text-stone-600 dark:text-stone-300 hover:border-brand"
                        >
                          <Plus className="h-3 w-3" />
                          {alt} (alt)
                        </button>
                      ))}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'outside' && (
            <div className="space-y-4">
              {/* Natural language AI parse */}
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5 space-y-2">
                <p className="text-xs font-medium text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-brand" />
                  Describe your meal in natural language
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={nlText}
                    onChange={(e) => setNlText(e.target.value)}
                    placeholder='e.g. "I had a paneer roll and a glass of cold coffee."'
                    className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={parsingNl || !nlText.trim()}
                    onClick={handleParseNatural}
                    className="rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50 whitespace-nowrap"
                  >
                    {parsingNl ? 'Estimating...' : 'Estimate items'}
                  </button>
                </div>
                {nlDisclaimer && <p className="text-[11px] text-amber-700 dark:text-amber-300">{nlDisclaimer}</p>}
              </div>

              {/* Saved favorite meals */}
              {savedMeals.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-stone-600 dark:text-stone-400 flex items-center gap-1">
                    <Bookmark className="h-3 w-3" /> Saved meals
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {savedMeals.map((sm) => (
                      <button
                        key={sm.id}
                        type="button"
                        onClick={() => handleApplySavedMeal(sm)}
                        className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs text-stone-700 dark:text-stone-300 hover:border-brand"
                      >
                        {sm.name} · <span className="font-mono-num text-stone-500">{Math.round(Number(sm.totalCaloriesKcal))} kcal</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Search food DB */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="h-3.5 w-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder="Search food database..."
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-8 pr-3 py-2 text-xs"
                    />
                  </div>
                  <button type="button" onClick={onOpenFoodDb} className="text-xs font-medium text-brand hover:underline whitespace-nowrap">
                    Manage foods
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {matchedFoods.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => addFromCatalog(f)}
                      className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs text-stone-700 dark:text-stone-300 hover:border-brand"
                    >
                      + {f.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Manual quick add */}
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 p-3 space-y-2">
                <p className="text-xs font-medium text-stone-700 dark:text-stone-300">Add an item manually</p>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <input value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Item name" className="col-span-2 sm:col-span-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs" />
                  <input type="number" step="0.25" value={mQty} onChange={(e) => setMQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num" />
                  <input value={mUnit} onChange={(e) => setMUnit(e.target.value)} placeholder="Unit" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs" />
                  <button type="button" onClick={handleAddManual} className="rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-2.5 py-1.5 text-xs font-medium">Add</button>
                  <input type="number" value={mCal} onChange={(e) => setMCal(e.target.value)} placeholder="kcal" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num" />
                  <input type="number" step="0.1" value={mPro} onChange={(e) => setMPro(e.target.value)} placeholder="Prot g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num" />
                  <input type="number" step="0.1" value={mCarb} onChange={(e) => setMCarb(e.target.value)} placeholder="Carb g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num" />
                  <input type="number" step="0.1" value={mFat} onChange={(e) => setMFat(e.target.value)} placeholder="Fat g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num" />
                  <input type="number" step="0.1" value={mFib} onChange={(e) => setMFib(e.target.value)} placeholder="Fibre g" className="col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num" />
                </div>
              </div>
            </div>
          )}

          {mode === 'skipped' && (
            <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 space-y-3">
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Skipping happens sometimes — log it plainly so your weekly summary stays accurate. Skipping meals is never rewarded as progress.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-stone-500">Reason (optional)</span>
                  <select value={skipReason} onChange={(e) => setSkipReason(e.target.value as SkipReason)} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs">
                    {SKIP_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-stone-500">Notes (optional)</span>
                  <input value={skipNotes} onChange={(e) => setSkipNotes(e.target.value)} placeholder="e.g. had late lab" className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs" />
                </label>
              </div>
            </div>
          )}

          {/* Selected items list (Option A & B) */}
          {mode !== 'skipped' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                  Items to log ({items.length})
                </h3>
                {items.length > 0 && (
                  <span className="text-xs font-mono-num text-stone-600 dark:text-stone-300">
                    {totals.calories} kcal · P {totals.protein}g · C {totals.carbs}g · F {totals.fat}g · Fib {totals.fibre}g
                  </span>
                )}
              </div>

              {items.length === 0 ? (
                <p className="rounded-lg border border-dashed border-stone-300 dark:border-stone-700 py-5 text-center text-xs text-stone-400">
                  Select mess dishes, search foods, or describe what you ate above.
                </p>
              ) : (
                <div className="space-y-2">
                  {items.map((it) => {
                    const linked = it.foodItemId ? foods.find((f) => f.id === it.foodItemId) : null;
                    const unitOptions = linked
                      ? Array.from(new Set([linked.defaultServingUnit, ...linked.servingSizes.map((s) => s.unit), linked.defaultEquivalentUnit]))
                      : [it.unit];
                    const badge = SOURCE_LABELS[String(it.sourceLabel)] ?? SOURCE_LABELS['recipe_estimate'];

                    return (
                      <div key={it.localId} className="rounded-lg border border-stone-200 dark:border-stone-800 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">{it.itemName}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[10px] ${badge.className}`}>{badge.label}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              step="0.25"
                              min="0.25"
                              value={it.quantity}
                              onChange={(e) => updateItemQty(it.localId, Number(e.target.value))}
                              className="w-16 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 text-xs font-mono-num"
                            />
                            {unitOptions.length > 1 ? (
                              <select
                                value={it.unit}
                                onChange={(e) => updateItemQty(it.localId, Number(it.quantity), e.target.value)}
                                className="rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-1 text-xs"
                              >
                                {unitOptions.map((u) => <option key={u} value={u}>{u}</option>)}
                              </select>
                            ) : (
                              <span className="text-xs text-stone-500">{it.unit}</span>
                            )}
                            <button type="button" onClick={() => setItems((prev) => prev.filter((row) => row.localId !== it.localId))} className="text-stone-400 hover:text-red-500 pl-1">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5 text-[11px]">
                          <label className="text-stone-500">kcal
                            <input type="number" value={it.caloriesKcal} onChange={(e) => updateItemMacro(it.localId, 'caloriesKcal', e.target.value)} className="mt-0.5 w-full rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-0.5 font-mono-num text-stone-900 dark:text-stone-100" />
                          </label>
                          <label className="text-stone-500">Prot (g)
                            <input type="number" step="0.1" value={it.proteinG} onChange={(e) => updateItemMacro(it.localId, 'proteinG', e.target.value)} className="mt-0.5 w-full rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-0.5 font-mono-num text-stone-900 dark:text-stone-100" />
                          </label>
                          <label className="text-stone-500">Carb (g)
                            <input type="number" step="0.1" value={it.carbsG} onChange={(e) => updateItemMacro(it.localId, 'carbsG', e.target.value)} className="mt-0.5 w-full rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-0.5 font-mono-num text-stone-900 dark:text-stone-100" />
                          </label>
                          <label className="text-stone-500">Fat (g)
                            <input type="number" step="0.1" value={it.fatG} onChange={(e) => updateItemMacro(it.localId, 'fatG', e.target.value)} className="mt-0.5 w-full rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-0.5 font-mono-num text-stone-900 dark:text-stone-100" />
                          </label>
                          <label className="text-stone-500">Fibre (g)
                            <input type="number" step="0.1" value={it.fibreG} onChange={(e) => updateItemMacro(it.localId, 'fibreG', e.target.value)} className="mt-0.5 w-full rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-1.5 py-0.5 font-mono-num text-stone-900 dark:text-stone-100" />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Meal notes (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400">
                    <input type="checkbox" checked={saveAsFavorite} onChange={(e) => setSaveAsFavorite(e.target.checked)} className="accent-brand" />
                    Save favorite
                  </label>
                  {saveAsFavorite && (
                    <input value={favoriteName} onChange={(e) => setFavoriteName(e.target.value)} placeholder="Preset name" className="flex-1 min-w-[120px] rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs" />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-stone-200 dark:border-stone-800 px-5 py-3.5 flex items-center justify-between gap-3">
          <p className="text-[11px] text-stone-500">All nutritional values are labeled estimates and can be edited before saving.</p>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className="rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-700 dark:text-stone-300">Cancel</button>
            <button
              type="button"
              disabled={saving || (mode !== 'skipped' && items.length === 0)}
              onClick={handleSubmit}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : mode === 'skipped' ? 'Record skipped meal' : 'Confirm & log meal'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
