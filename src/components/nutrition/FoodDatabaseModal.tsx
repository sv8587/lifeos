import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import { SOURCE_LABELS, type FoodItemWithMeta } from './utils';

interface Props {
  open: boolean;
  foods: FoodItemWithMeta[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onSelectFood?: (food: FoodItemWithMeta) => void;
}

export const FoodDatabaseModal: React.FC<Props> = ({ open, foods, onClose, onUpdated, onSelectFood }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('dish');
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [basisAmount, setBasisAmount] = useState('100');
  const [basisUnit, setBasisUnit] = useState<'g' | 'ml'>('g');
  const [caloriesKcal, setCaloriesKcal] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [fibreG, setFibreG] = useState('');
  const [defaultServingUnit, setDefaultServingUnit] = useState('bowl');
  const [defaultEqVal, setDefaultEqVal] = useState('150');
  const [saving, setSaving] = useState(false);

  const [servingTargetId, setServingTargetId] = useState<string | null>(null);
  const [newUnit, setNewUnit] = useState('katori');
  const [newEqVal, setNewEqVal] = useState('150');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return foods;
    return foods.filter((f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q));
  }, [foods, query]);

  if (!open) return null;

  const handleAddFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await authFetch('/api/nutrition/foods', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          isVegetarian,
          basisAmount: Number(basisAmount) || 100,
          basisUnit,
          caloriesKcal: Number(caloriesKcal) || 0,
          proteinG: Number(proteinG) || 0,
          carbsG: Number(carbsG) || 0,
          fatG: Number(fatG) || 0,
          fibreG: Number(fibreG) || 0,
          defaultServingSize: 1,
          defaultServingUnit: defaultServingUnit.trim() || 'serving',
          defaultEquivalentValue: Number(defaultEqVal) || 100,
          defaultEquivalentUnit: basisUnit,
          sourceLabel: 'user_entered',
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        pushToast(d.error || 'Could not add food.', 'error');
        return;
      }
      setName('');
      setCaloriesKcal('');
      setProteinG('');
      setCarbsG('');
      setFatG('');
      setFibreG('');
      setShowAdd(false);
      await onUpdated();
      pushToast('Custom food saved to your catalog.', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleAddServing = async (foodId: string, eqUnit: 'g' | 'ml') => {
    const res = await authFetch(`/api/nutrition/foods/${foodId}/servings`, {
      method: 'POST',
      body: JSON.stringify({
        unit: newUnit.trim() || 'bowl',
        equivalentValue: Number(newEqVal) || 100,
        equivalentUnit: eqUnit,
      }),
    });
    if (res.ok) {
      setServingTargetId(null);
      await onUpdated();
      pushToast('Custom serving conversion saved.', 'success');
    }
  };

  const handleDeleteFood = async (id: string) => {
    const res = await authFetch(`/api/nutrition/foods/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await onUpdated();
      pushToast('Custom food removed.', 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">Food database</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              IFCT-inspired reference items and your custom foods with serving conversions
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search foods (e.g. dal, chapati, poha, paneer)..."
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {showAdd ? 'Close form' : 'Add custom food'}
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-3">
          {showAdd && (
            <form onSubmit={handleAddFood} className="rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-4 space-y-3">
              <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">Add custom food or hostel dish</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Food name (e.g. Hostel Veg Pulao)" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs" />
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-2 text-xs">
                  <option value="dish">Dish / cooked meal</option>
                  <option value="grain">Grain / bread / rice</option>
                  <option value="protein">Protein / pulse / dairy</option>
                  <option value="snack">Snack</option>
                  <option value="beverage">Beverage</option>
                  <option value="fruit">Fruit / vegetable</option>
                </select>
                <div className="flex items-center gap-1.5">
                  <input type="number" min={1} value={basisAmount} onChange={(e) => setBasisAmount(e.target.value)} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-2 text-xs font-mono-num" placeholder="Basis" />
                  <select value={basisUnit} onChange={(e) => setBasisUnit(e.target.value as 'g' | 'ml')} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-2 text-xs">
                    <option value="g">g</option>
                    <option value="ml">ml</option>
                  </select>
                </div>
                <input value={defaultServingUnit} onChange={(e) => setDefaultServingUnit(e.target.value)} placeholder="Default unit (bowl/piece)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs" />
                <input type="number" min={1} value={defaultEqVal} onChange={(e) => setDefaultEqVal(e.target.value)} placeholder={`1 unit = ? ${basisUnit}`} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-mono-num" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <input required type="number" step="0.1" value={caloriesKcal} onChange={(e) => setCaloriesKcal(e.target.value)} placeholder="kcal" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
                <input type="number" step="0.1" value={proteinG} onChange={(e) => setProteinG(e.target.value)} placeholder="Protein g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
                <input type="number" step="0.1" value={carbsG} onChange={(e) => setCarbsG(e.target.value)} placeholder="Carbs g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
                <input type="number" step="0.1" value={fatG} onChange={(e) => setFatG(e.target.value)} placeholder="Fat g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
                <input type="number" step="0.1" value={fibreG} onChange={(e) => setFibreG(e.target.value)} placeholder="Fibre g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-mono-num" />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
                  <input type="checkbox" checked={isVegetarian} onChange={(e) => setIsVegetarian(e.target.checked)} className="accent-brand" />
                  Vegetarian
                </label>
                <button type="submit" disabled={saving} className="rounded-lg bg-brand px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save food'}
                </button>
              </div>
            </form>
          )}

          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-stone-500">No matching foods found. Try adding a custom entry.</p>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {filtered.map((food) => {
                const badge = SOURCE_LABELS[food.sourceLabel] ?? SOURCE_LABELS['recipe_estimate'];
                const nut = food.nutrients;
                return (
                  <div key={food.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-stone-900 dark:text-stone-100">{food.name}</span>
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400 font-mono-num">
                          Per {nut?.basisAmount ?? 100}{nut?.basisUnit ?? 'g'}: {nut?.caloriesKcal ?? 0} kcal · P {nut?.proteinG ?? 0}g · C {nut?.carbsG ?? 0}g · F {nut?.fatG ?? 0}g · Fib {nut?.fibreG ?? 0}g
                        </p>
                        <p className="text-[11px] text-stone-400">
                          {food.servingSizes.map((s) => s.label).join(' · ') || `1 ${food.defaultServingUnit} ≈ ${food.defaultEquivalentValue}${food.defaultEquivalentUnit}`}
                          {food.sourceCitation ? ` · ${food.sourceCitation}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onSelectFood && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectFood(food);
                              onClose();
                            }}
                            className="rounded-lg bg-brand px-2.5 py-1 text-xs font-medium text-white"
                          >
                            Use
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setServingTargetId(servingTargetId === food.id ? null : food.id)}
                          className="rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          + Serving
                        </button>
                        {!food.isGlobal && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFood(food.id)}
                            aria-label="Delete custom food"
                            className="p-1 text-stone-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {servingTargetId === food.id && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="Unit (e.g. katori)" className="w-32 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1 text-xs" />
                        <input type="number" min={1} value={newEqVal} onChange={(e) => setNewEqVal(e.target.value)} placeholder={food.defaultEquivalentUnit} className="w-24 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1 text-xs font-mono-num" />
                        <span className="text-[11px] text-stone-500">{food.defaultEquivalentUnit}</span>
                        <button type="button" onClick={() => handleAddServing(food.id, food.defaultEquivalentUnit)} className="rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-2.5 py-1 text-xs font-medium">
                          Save unit
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
