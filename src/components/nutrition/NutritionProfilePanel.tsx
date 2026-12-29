import React, { useEffect, useState } from 'react';
import { Calculator, Info, ShieldCheck } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import type { NutritionProfile, NutritionalTarget } from './utils';

interface Props {
  profile: NutritionProfile | null;
  target: NutritionalTarget | null;
  latestWeightKg: number | null;
  onUpdated: () => Promise<void>;
  onGoToWeightTab: () => void;
}

const parseList = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

export const NutritionProfilePanel: React.FC<Props> = ({
  profile,
  target,
  latestWeightKg,
  onUpdated,
  onGoToWeightTab,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);

  const [age, setAge] = useState(profile?.age ? String(profile.age) : '');
  const [sex, setSex] = useState(profile?.sex || '');
  const [heightCm, setHeightCm] = useState(profile?.heightCm || '');
  const [targetWeightKg, setTargetWeightKg] = useState(profile?.targetWeightKg || '');
  const [dietaryPreference, setDietaryPreference] = useState(profile?.dietaryPreference || 'unspecified');
  const [activityLevel, setActivityLevel] = useState(profile?.activityLevel || 'unspecified');
  const [exerciseFrequency, setExerciseFrequency] = useState(profile?.exerciseFrequency || '');
  const [goalPace, setGoalPace] = useState<'maintenance' | 'gentle' | 'steady'>(profile?.goalPace || 'gentle');
  const [allergies, setAllergies] = useState((profile?.allergies || []).join(', '));
  const [intolerances, setIntolerances] = useState((profile?.intolerances || []).join(', '));
  const [restrictions, setRestrictions] = useState((profile?.restrictions || []).join(', '));

  const [manualOpen, setManualOpen] = useState(false);
  const [mCal, setMCal] = useState(target?.caloriesKcal ? String(target.caloriesKcal) : '');
  const [mPro, setMPro] = useState(target?.proteinG ? String(target.proteinG) : '');
  const [mCarb, setMCarb] = useState(target?.carbsG ? String(target.carbsG) : '');
  const [mFat, setMFat] = useState(target?.fatG ? String(target.fatG) : '');
  const [mFib, setMFib] = useState(target?.fibreG ? String(target.fibreG) : '');
  const [mWater, setMWater] = useState(target?.waterMl ? String(target.waterMl) : '2500');

  const [saving, setSaving] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [missingMsg, setMissingMsg] = useState<string | null>(null);

  useEffect(() => {
    setAge(profile?.age ? String(profile.age) : '');
    setSex(profile?.sex || '');
    setHeightCm(profile?.heightCm || '');
    setTargetWeightKg(profile?.targetWeightKg || '');
    setDietaryPreference(profile?.dietaryPreference || 'unspecified');
    setActivityLevel(profile?.activityLevel || 'unspecified');
    setExerciseFrequency(profile?.exerciseFrequency || '');
    setGoalPace(profile?.goalPace || 'gentle');
    setAllergies((profile?.allergies || []).join(', '));
    setIntolerances((profile?.intolerances || []).join(', '));
    setRestrictions((profile?.restrictions || []).join(', '));
  }, [profile]);

  useEffect(() => {
    setMCal(target?.caloriesKcal ? String(target.caloriesKcal) : '');
    setMPro(target?.proteinG ? String(target.proteinG) : '');
    setMCarb(target?.carbsG ? String(target.carbsG) : '');
    setMFat(target?.fatG ? String(target.fatG) : '');
    setMFib(target?.fibreG ? String(target.fibreG) : '');
    setMWater(target?.waterMl ? String(target.waterMl) : '2500');
  }, [target]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMissingMsg(null);
    try {
      const res = await authFetch('/api/nutrition/profile', {
        method: 'PUT',
        body: JSON.stringify({
          age: age ? Number(age) : null,
          sex: sex || null,
          heightCm: heightCm ? Number(heightCm) : null,
          targetWeightKg: targetWeightKg ? Number(targetWeightKg) : null,
          dietaryPreference,
          activityLevel,
          exerciseFrequency,
          goalPace,
          allergies: parseList(allergies),
          intolerances: parseList(intolerances),
          restrictions: parseList(restrictions),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushToast(err.error || 'Could not save nutrition profile.', 'error');
        return;
      }
      await onUpdated();
      pushToast('Nutrition profile saved.', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleCalculate = async () => {
    setCalculating(true);
    setMissingMsg(null);
    try {
      // Save current form values first so calculation always reflects what the user sees
      await authFetch('/api/nutrition/profile', {
        method: 'PUT',
        body: JSON.stringify({
          age: age ? Number(age) : null,
          sex: sex || null,
          heightCm: heightCm ? Number(heightCm) : null,
          targetWeightKg: targetWeightKg ? Number(targetWeightKg) : null,
          dietaryPreference,
          activityLevel,
          exerciseFrequency,
          goalPace,
          allergies: parseList(allergies),
          intolerances: parseList(intolerances),
          restrictions: parseList(restrictions),
        }),
      });
      const res = await authFetch('/api/nutrition/targets/calculate', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMissingMsg(data.error || 'Complete the missing profile fields to calculate estimates.');
        return;
      }
      await onUpdated();
      pushToast('Safe personalized estimates generated.', 'success');
    } finally {
      setCalculating(false);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/nutrition/targets', {
      method: 'PUT',
      body: JSON.stringify({
        caloriesKcal: mCal ? Number(mCal) : null,
        proteinG: mPro ? Number(mPro) : null,
        carbsG: mCarb ? Number(mCarb) : null,
        fatG: mFat ? Number(mFat) : null,
        fibreG: mFib ? Number(mFib) : null,
        waterMl: mWater ? Number(mWater) : 2500,
      }),
    });
    if (!res.ok) {
      pushToast('Could not save custom targets.', 'error');
      return;
    }
    setManualOpen(false);
    await onUpdated();
    pushToast('Custom nutrition targets saved.', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Nutrition profile & safe estimates
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              LifeOS never invents calorie targets. Estimates are calculated only after you supply your details and pull your latest weight from the existing Weight tracker.
            </p>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs">
            <span className="text-stone-500 dark:text-stone-400">Current weight: </span>
            {latestWeightKg ? (
              <span className="font-mono-num font-semibold text-stone-900 dark:text-stone-100">{latestWeightKg} kg</span>
            ) : (
              <button type="button" onClick={onGoToWeightTab} className="font-medium text-brand hover:underline">
                Log in Weight tab
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Age (years)</span>
            <input
              type="number"
              min={13}
              max={100}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="e.g. 20"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Sex (for BMR formula)</span>
            <select
              value={sex}
              onChange={(e) => setSex(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            >
              <option value="">Not specified</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other / prefer neutral</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Height (cm)</span>
            <input
              type="number"
              step="0.5"
              min={100}
              max={240}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="e.g. 165"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Target weight (kg, optional)</span>
            <input
              type="number"
              step="0.1"
              value={targetWeightKg}
              onChange={(e) => setTargetWeightKg(e.target.value)}
              placeholder="From your goal"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Dietary preference</span>
            <select
              value={dietaryPreference}
              onChange={(e) => setDietaryPreference(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            >
              <option value="unspecified">Unspecified</option>
              <option value="vegetarian">Vegetarian</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="non_vegetarian">Non-vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="jain">Jain</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Activity level</span>
            <select
              value={activityLevel}
              onChange={(e) => setActivityLevel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            >
              <option value="unspecified">Select activity level</option>
              <option value="sedentary">Sedentary (mostly desk/classes)</option>
              <option value="lightly_active">Lightly active (1–3 days/wk)</option>
              <option value="moderately_active">Moderately active (3–5 days/wk)</option>
              <option value="very_active">Very active (daily training)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Exercise frequency</span>
            <input
              value={exerciseFrequency}
              onChange={(e) => setExerciseFrequency(e.target.value)}
              placeholder="e.g. 30 min walk 4x/week"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Goal pace</span>
            <select
              value={goalPace}
              onChange={(e) => setGoalPace(e.target.value as 'maintenance' | 'gentle' | 'steady')}
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            >
              <option value="maintenance">Maintenance</option>
              <option value="gentle">Gentle (~0.25–0.35 kg/week)</option>
              <option value="steady">Steady (~0.45–0.5 kg/week)</option>
            </select>
          </label>
          <label className="block sm:col-span-2 lg:col-span-1">
            <span className="text-xs text-stone-600 dark:text-stone-400">Allergies (comma separated)</span>
            <input
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g. peanuts, shellfish"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-stone-600 dark:text-stone-400">Intolerances</span>
            <input
              value={intolerances}
              onChange={(e) => setIntolerances(e.target.value)}
              placeholder="e.g. lactose"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs text-stone-600 dark:text-stone-400">Other dietary restrictions</span>
            <input
              value={restrictions}
              onChange={(e) => setRestrictions(e.target.value)}
              placeholder="e.g. no onion/garlic, low spice"
              className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save profile'}
              </button>
              <button
                type="button"
                disabled={calculating}
                onClick={handleCalculate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
              >
                <Calculator className="h-3.5 w-3.5" />
                {calculating ? 'Calculating...' : 'Generate safe targets'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setManualOpen((o) => !o)}
              className="text-xs font-medium text-brand hover:underline"
            >
              {manualOpen ? 'Hide custom override' : 'Enter custom targets manually'}
            </button>
          </div>
        </form>

        {missingMsg && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{missingMsg}</span>
          </div>
        )}

        {target && (
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                Active daily estimates ({target.source === 'calculated' ? 'Mifflin-St Jeor estimate' : 'Custom user entry'})
              </p>
              <span className="text-[11px] font-mono-num text-stone-500">From {target.effectiveFrom}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
              <div><span className="text-stone-500">Calories</span><p className="font-mono-num font-semibold">{target.caloriesKcal ?? '—'} kcal</p></div>
              <div><span className="text-stone-500">Protein</span><p className="font-mono-num font-semibold">{target.proteinG ?? '—'} g</p></div>
              <div><span className="text-stone-500">Carbs</span><p className="font-mono-num font-semibold">{target.carbsG ?? '—'} g</p></div>
              <div><span className="text-stone-500">Fat</span><p className="font-mono-num font-semibold">{target.fatG ?? '—'} g</p></div>
              <div><span className="text-stone-500">Fibre</span><p className="font-mono-num font-semibold">{target.fibreG ?? '—'} g</p></div>
              <div><span className="text-stone-500">Hydration</span><p className="font-mono-num font-semibold">{target.waterMl ?? '—'} ml</p></div>
            </div>
            {target.rationale && <p className="text-xs text-stone-500 dark:text-stone-400">{target.rationale}</p>}
          </div>
        )}

        {manualOpen && (
          <form onSubmit={handleSaveManual} className="rounded-lg border border-stone-200 dark:border-stone-700 p-4 space-y-3">
            <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">Custom daily targets (e.g. from a dietitian)</p>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <input type="number" min={1200} max={5000} value={mCal} onChange={(e) => setMCal(e.target.value)} placeholder="kcal" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-mono-num" />
              <input type="number" min={20} max={350} value={mPro} onChange={(e) => setMPro(e.target.value)} placeholder="Protein g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-mono-num" />
              <input type="number" min={30} max={600} value={mCarb} onChange={(e) => setMCarb(e.target.value)} placeholder="Carbs g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-mono-num" />
              <input type="number" min={20} max={200} value={mFat} onChange={(e) => setMFat(e.target.value)} placeholder="Fat g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-mono-num" />
              <input type="number" min={10} max={100} value={mFib} onChange={(e) => setMFib(e.target.value)} placeholder="Fibre g" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-mono-num" />
              <input type="number" min={1000} max={6000} value={mWater} onChange={(e) => setMWater(e.target.value)} placeholder="Water ml" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-mono-num" />
            </div>
            <div className="flex justify-end">
              <button type="submit" className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-medium text-white">Save custom targets</button>
            </div>
          </form>
        )}

        <p className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-stone-400" />
          Estimates are general lifestyle guidance, not medical advice. Consult a qualified doctor or registered dietitian for clinical conditions, severe deficiencies, or individualized nutrition therapy.
        </p>
      </div>
    </div>
  );
};
