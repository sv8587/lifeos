import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';
import { useAppStore } from '../../store/useAppStore';

interface Props {
  profile: Record<string, unknown> | null;
  products: Array<{
    id: string;
    brand: string;
    name: string;
    category: string;
    keyIngredients: string;
    slot: string;
    frequency: string;
    expiryDate: string | null;
    status: string;
  }>;
  steps: Array<{
    id: string;
    slot: string;
    stepOrder: number;
    stepName: string;
    isMinimumStep: boolean;
    notes: string;
    isActive: boolean;
  }>;
  onReload: () => void;
}

export const SkincarePanel: React.FC<Props> = ({ profile, products, steps, onReload }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [skinType, setSkinType] = useState('combination');
  const [sensitivity, setSensitivity] = useState('normal');
  const [goals, setGoals] = useState('');

  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCat, setPCat] = useState('cleanser');
  const [pIng, setPIng] = useState('');
  const [pSlot, setPSlot] = useState<'morning' | 'evening' | 'both'>('both');
  const [pExp, setPExp] = useState('');

  const [sName, setSName] = useState('');
  const [sSlot, setSSlot] = useState<'morning' | 'evening'>('morning');
  const [sMin, setSMin] = useState(false);

  const [logStatus, setLogStatus] = useState<string>('completed');
  const [logNote, setLogNote] = useState('');

  const saveOnboarding = async (skip: boolean) => {
    const res = await authFetch('/api/routines/onboarding/skincare', {
      method: 'POST',
      body: JSON.stringify({ skip, skinType, sensitivity, goals }),
    });
    if (res.ok) {
      pushToast(skip ? 'Starter gentle skincare routine ready.' : 'Skincare profile saved.', 'success');
      onReload();
    }
  };

  const logSlot = async (slot: 'morning' | 'evening', status: string) => {
    const res = await authFetch('/api/routines/log', {
      method: 'POST',
      body: JSON.stringify({ domain: 'skincare', slot, status, notes: logNote.trim() }),
    });
    if (res.ok) {
      setLogNote('');
      pushToast(`Logged ${slot} skincare (${status.replace('_', ' ')}).`, status === 'irritated' ? 'info' : 'success');
      onReload();
    }
  };

  if (!profile) {
    return (
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Set up your Skincare routine</h2>
          <p className="text-xs text-stone-500 mt-1">
            LifeOS never prescribes active medications or treatments. Answer briefly or skip for a safe, gentle cleanser + moisturizer + sunscreen starter routine.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <select value={skinType} onChange={(e) => setSkinType(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
            <option value="oily">Oily</option><option value="dry">Dry</option><option value="combination">Combination</option><option value="normal">Normal</option><option value="unsure">Unsure</option>
          </select>
          <select value={sensitivity} onChange={(e) => setSensitivity(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
            <option value="low">Low sensitivity</option><option value="normal">Moderate sensitivity</option><option value="high">Sensitive / reactive</option>
          </select>
          <input value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="Goals (e.g. consistency, sun care)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => saveOnboarding(false)} className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Save & create routine</button>
          <button type="button" onClick={() => saveOnboarding(true)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs">Skip — use safe starter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(['morning', 'evening'] as const).map((slot) => {
          const slotSteps = steps.filter((s) => s.slot === slot && s.isActive);
          return (
            <div key={slot} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold capitalize">{slot} skincare</h3>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {slotSteps.map((s) => (
                  <li key={s.id} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {s.stepName}{' '}
                        {s.isMinimumStep && <span className="text-[10px] text-amber-500 ml-1">Min mode</span>}
                      </p>
                      {s.notes && <p className="text-[11px] text-stone-500">{s.notes}</p>}
                    </div>
                    <button type="button" onClick={async () => { await authFetch(`/api/routines/skincare/steps/${s.id}`, { method: 'DELETE' }); onReload(); }} className="text-stone-400 hover:text-red-500">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                <button type="button" onClick={() => logSlot(slot, 'completed')} className="rounded-lg bg-brand px-3 py-1.5 text-[11px] font-medium text-white">Full done</button>
                <button type="button" onClick={() => logSlot(slot, 'minimum')} className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-medium text-white">Minimum</button>
                <select value={logStatus} onChange={(e) => setLogStatus(e.target.value)} className="rounded border border-stone-200 dark:border-stone-700 bg-transparent px-2 py-1 text-[11px]">
                  <option value="skipped">Skipped</option>
                  <option value="product_unavailable">Product unavailable</option>
                  <option value="irritated">Skin felt irritated</option>
                  <option value="adjusted">Routine adjusted</option>
                </select>
                <button type="button" onClick={() => logSlot(slot, logStatus)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px]">Log status</button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-stone-500">
        Safety note: LifeOS tracks your personal products and consistency without prescribing active ingredients. If irritation persists, pause new products and consult a dermatologist.
      </p>

      {/* Add Step */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await authFetch('/api/routines/skincare/steps', {
            method: 'POST',
            body: JSON.stringify({ stepName: sName.trim(), slot: sSlot, isMinimumStep: sMin, stepOrder: steps.length + 1 }),
          });
          if (res.ok) { setSName(''); setSMin(false); onReload(); }
        }}
        className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-wrap items-center gap-2 text-xs"
      >
        <select value={sSlot} onChange={(e) => setSSlot(e.target.value as 'morning' | 'evening')} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2">
          <option value="morning">Morning</option><option value="evening">Evening</option>
        </select>
        <input required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Add skincare step" className="flex-1 min-w-[180px] rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
        <label className="inline-flex items-center gap-1.5 text-stone-500"><input type="checkbox" checked={sMin} onChange={(e) => setSMin(e.target.checked)} /> Min step</label>
        <button type="submit" className="rounded-lg bg-brand px-3.5 py-2 font-medium text-white">Add step</button>
      </form>

      {/* Product inventory */}
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
        <h3 className="text-sm font-semibold">Product inventory</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await authFetch('/api/routines/skincare/products', {
              method: 'POST',
              body: JSON.stringify({ brand: pBrand.trim(), name: pName.trim(), category: pCat, keyIngredients: pIng.trim(), slot: pSlot, expiryDate: pExp || null }),
            });
            if (res.ok) { setPBrand(''); setPName(''); setPIng(''); setPExp(''); pushToast('Product added.', 'success'); onReload(); }
          }}
          className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
        >
          <input value={pBrand} onChange={(e) => setPBrand(e.target.value)} placeholder="Brand" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2" />
          <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product name" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2" />
          <select value={pCat} onChange={(e) => setPCat(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2">
            <option value="cleanser">Cleanser</option><option value="moisturizer">Moisturizer</option><option value="sunscreen">Sunscreen</option><option value="treatment">Treatment</option><option value="lip_care">Lip care</option><option value="other">Other</option>
          </select>
          <input value={pIng} onChange={(e) => setPIng(e.target.value)} placeholder="Key ingredients" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2" />
          <DateInput value={pExp} onChange={setPExp} title="Expiry date" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 font-mono-num" />
          <div className="flex gap-1.5">
            <select value={pSlot} onChange={(e) => setPSlot(e.target.value as 'morning' | 'evening' | 'both')} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2">
              <option value="both">Morning &amp; Evening</option><option value="morning">Morning</option><option value="evening">Evening</option>
            </select>
            <button type="submit" className="flex-1 rounded-lg bg-brand px-2.5 py-2 font-medium text-white">Add</button>
          </div>
        </form>
        {products.length > 0 && (
          <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
            {products.map((p) => (
              <li key={p.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{p.brand ? `${p.brand} ` : ''}{p.name} <span className="text-stone-400 font-normal">· {p.category} ({p.slot})</span></p>
                  {p.keyIngredients && <p className="text-[11px] text-stone-500">{p.keyIngredients}{p.expiryDate ? ` · Exp ${formatDate(p.expiryDate)}` : ''}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={p.status}
                    onChange={async (e) => {
                      await authFetch(`/api/routines/skincare/products/${p.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: e.target.value }),
                      });
                      onReload();
                    }}
                    className={`rounded border px-2 py-0.5 text-[11px] bg-transparent ${p.status === 'irritating' ? 'border-red-500/50 text-red-500' : 'border-stone-200 dark:border-stone-700'}`}
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="finished">Finished</option>
                    <option value="irritating">Irritating</option>
                  </select>
                  <button type="button" onClick={async () => { await authFetch(`/api/routines/skincare/products/${p.id}`, { method: 'DELETE' }); onReload(); }} className="text-stone-400 hover:text-red-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
