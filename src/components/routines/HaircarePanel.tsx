import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Props {
  profile: Record<string, unknown> | null;
  products: Array<{ id: string; brand: string; name: string; category: string; status: string }>;
  steps: Array<{ id: string; weekday: number; stepName: string; activityType: string; isMinimumStep: boolean; notes: string }>;
  onReload: () => void;
}

export const HaircarePanel: React.FC<Props> = ({ profile, products, steps, onReload }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [hairType, setHairType] = useState('wavy');
  const [scalpType, setScalpType] = useState('normal');
  const [washFreq, setWashFreq] = useState('2');

  const [sDay, setSDay] = useState('0');
  const [sName, setSName] = useState('');
  const [sType, setSType] = useState('wash');

  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCat, setPCat] = useState('shampoo');

  const saveOnboarding = async (skip: boolean) => {
    const res = await authFetch('/api/routines/onboarding/haircare', {
      method: 'POST',
      body: JSON.stringify({ skip, hairType, scalpType, washFrequencyPerWeek: Number(washFreq || 2) }),
    });
    if (res.ok) {
      pushToast(skip ? 'Flexible haircare starter created.' : 'Haircare schedule saved.', 'success');
      onReload();
    }
  };

  const logHair = async (status: string, notes: string) => {
    const res = await authFetch('/api/routines/log', {
      method: 'POST',
      body: JSON.stringify({ domain: 'haircare', slot: 'weekly', status, notes }),
    });
    if (res.ok) {
      pushToast(`Logged haircare (${status}).`, 'success');
      onReload();
    }
  };

  if (!profile) {
    return (
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Set up your Haircare schedule</h2>
          <p className="text-xs text-stone-500 mt-1">
            Pick your own wash cadence — LifeOS adapts reminders when it changes and never prescribes medicated scalp treatments.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <select value={hairType} onChange={(e) => setHairType(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
            <option value="straight">Straight</option><option value="wavy">Wavy</option><option value="curly">Curly</option><option value="coily">Coily</option><option value="unsure">Unsure</option>
          </select>
          <select value={scalpType} onChange={(e) => setScalpType(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
            <option value="oily">Oily scalp</option><option value="dry">Dry scalp</option><option value="normal">Balanced scalp</option><option value="sensitive">Sensitive scalp</option>
          </select>
          <select value={washFreq} onChange={(e) => setWashFreq(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
            <option value="1">1× per week</option><option value="2">2× per week</option><option value="3">3× per week</option><option value="4">4× per week</option><option value="5">5× per week</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => saveOnboarding(false)} className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Create weekly plan</button>
          <button type="button" onClick={() => saveOnboarding(true)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs">Skip — gentle starter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {DAYS.map((day, idx) => {
          const daySteps = steps.filter((s) => s.weekday === idx);
          return (
            <div key={day} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 space-y-2 text-xs">
              <p className="font-semibold text-stone-700 dark:text-stone-300">{day}</p>
              {daySteps.length === 0 ? (
                <p className="text-[11px] text-stone-400">Rest day</p>
              ) : (
                daySteps.map((s) => (
                  <div key={s.id} className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{s.stepName}</p>
                      <p className="text-[10px] text-stone-500 capitalize">{s.activityType.replace('_', ' ')}</p>
                    </div>
                    <button type="button" onClick={async () => { await authFetch(`/api/routines/haircare/steps/${s.id}`, { method: 'DELETE' }); onReload(); }} className="text-stone-400 hover:text-red-500">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onClick={() => logHair('completed', 'Completed wash/care session')} className="rounded-lg bg-brand px-3 py-1.5 font-medium text-white">Log care completed</button>
        <button type="button" onClick={() => logHair('minimum', 'Gentle brush / low-friction style')} className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white">Minimum care</button>
        <button type="button" onClick={() => logHair('irritated', 'Scalp felt irritated')} className="rounded-lg border border-red-500/40 text-red-500 px-3 py-1.5">Flag scalp irritation</button>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await authFetch('/api/routines/haircare/steps', {
            method: 'POST',
            body: JSON.stringify({ weekday: Number(sDay), stepName: sName.trim(), activityType: sType }),
          });
          if (res.ok) { setSName(''); onReload(); }
        }}
        className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-wrap gap-2 text-xs"
      >
        <select value={sDay} onChange={(e) => setSDay(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2">
          {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
        <select value={sType} onChange={(e) => setSType(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2">
          <option value="wash">Wash</option><option value="condition">Condition</option><option value="oil">Oiling</option><option value="mask">Mask</option><option value="scalp_care">Scalp care</option><option value="rest">Rest</option>
        </select>
        <input required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Add haircare step" className="flex-1 min-w-[160px] rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
        <button type="submit" className="rounded-lg bg-brand px-3.5 py-2 font-medium text-white">Add step</button>
      </form>

      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3 text-xs">
        <h3 className="text-sm font-semibold">Haircare products ({products.length})</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await authFetch('/api/routines/haircare/products', {
              method: 'POST',
              body: JSON.stringify({ brand: pBrand.trim(), name: pName.trim(), category: pCat }),
            });
            if (res.ok) { setPBrand(''); setPName(''); onReload(); }
          }}
          className="flex flex-wrap gap-2"
        >
          <input value={pBrand} onChange={(e) => setPBrand(e.target.value)} placeholder="Brand" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2" />
          <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product name" className="flex-1 min-w-[160px] rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2" />
          <select value={pCat} onChange={(e) => setPCat(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2">
            <option value="shampoo">Shampoo</option><option value="conditioner">Conditioner</option><option value="mask">Mask</option><option value="oil">Oil</option><option value="serum">Serum</option><option value="leave_in">Leave-in</option>
          </select>
          <button type="submit" className="rounded-lg bg-brand px-3.5 py-2 font-medium text-white">Add</button>
        </form>
        {products.length > 0 && (
          <ul className="divide-y divide-stone-100 dark:divide-stone-800">
            {products.map((p) => (
              <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                <span>{p.brand ? `${p.brand} ` : ''}{p.name} <span className="text-stone-400">· {p.category}</span></span>
                <button type="button" onClick={async () => { await authFetch(`/api/routines/haircare/products/${p.id}`, { method: 'DELETE' }); onReload(); }} className="text-stone-400 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
