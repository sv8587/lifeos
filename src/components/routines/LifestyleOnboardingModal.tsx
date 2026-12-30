import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Dumbbell,
  Music2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DEFAULT_LIFESTYLE_PROFILE,
  evaluateDermSafetyFlag,
  type LifestyleProfilePayload,
} from '../../lib/routineEngine';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import { TimeInput } from '../ui/DateTimeInputs';
import { WEEKDAY_LABELS_SHORT } from './routineTypes';

interface Props {
  open: boolean;
  initialProfile: LifestyleProfilePayload | null;
  hasExistingRoutine: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const STEPS = [
  { id: 'schedule', label: 'Daily Schedule', icon: CalendarClock },
  { id: 'skin', label: 'Skin Profile', icon: Sparkles },
  { id: 'hair', label: 'Hair & Scalp', icon: AlertTriangle },
  { id: 'fitness', label: 'Fitness', icon: Dumbbell },
  { id: 'hobbies', label: 'Hobbies & Review', icon: Music2 },
] as const;

const SKIN_CONCERN_OPTIONS = [
  'forehead bumps',
  'blackheads around nose',
  'cyst-like cheek acne',
  'acne marks & pigmentation',
  'dark circles',
  'tanning',
  'dryness & flakiness',
  'uneven texture',
];

const ACTIVITY_OPTIONS = [
  'Yoga',
  'Pilates',
  'Walking',
  'Strength training',
  'Dance workouts',
  'Stretching',
  'Home workouts',
];

const PRIORITY_OPTIONS = [
  { id: 'flexibility', label: 'Flexibility' },
  { id: 'strength', label: 'Strength' },
  { id: 'weight_management', label: 'Weight management' },
];

function cloneProfile(src: LifestyleProfilePayload): LifestyleProfilePayload {
  return JSON.parse(JSON.stringify(src)) as LifestyleProfilePayload;
}

export const LifestyleOnboardingModal: React.FC<Props> = ({
  open,
  initialProfile,
  hasExistingRoutine,
  onClose,
  onSaved,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<LifestyleProfilePayload>(() =>
    cloneProfile(initialProfile || DEFAULT_LIFESTYLE_PROFILE),
  );
  const [skinProductsText, setSkinProductsText] = useState('');
  const [hairProductsText, setHairProductsText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const base = cloneProfile(initialProfile || DEFAULT_LIFESTYLE_PROFILE);
    setDraft(base);
    setSkinProductsText(base.skinProfile.existingProducts.join('\n'));
    setHairProductsText(base.hairProfile.existingProducts.join('\n'));
    setStep(0);
  }, [open, initialProfile]);

  if (!open) return null;

  const dermFlag = evaluateDermSafetyFlag(draft.hairProfile);

  const toggleSkinConcern = (concern: string) => {
    setDraft((prev) => {
      const exists = prev.skinProfile.concerns.includes(concern);
      return {
        ...prev,
        skinProfile: {
          ...prev.skinProfile,
          concerns: exists
            ? prev.skinProfile.concerns.filter((c) => c !== concern)
            : [...prev.skinProfile.concerns, concern],
        },
      };
    });
  };

  const toggleActivity = (act: string) => {
    setDraft((prev) => {
      const exists = prev.fitnessProfile.enjoyedActivities.includes(act);
      return {
        ...prev,
        fitnessProfile: {
          ...prev.fitnessProfile,
          enjoyedActivities: exists
            ? prev.fitnessProfile.enjoyedActivities.filter((a) => a !== act)
            : [...prev.fitnessProfile.enjoyedActivities, act],
        },
      };
    });
  };

  const movePriority = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const next = [...prev.fitnessProfile.priorities];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, fitnessProfile: { ...prev.fitnessProfile, priorities: next } };
    });
  };

  const toggleKathakDay = (dow: number) => {
    setDraft((prev) => {
      const cur = prev.hobbiesProfile.kathakDays;
      const next = cur.includes(dow) ? cur.filter((d) => d !== dow) : [...cur, dow].sort();
      return {
        ...prev,
        hobbiesProfile: { ...prev.hobbiesProfile, kathakDays: next.length ? next : [3, 5] },
      };
    });
  };

  const saveProfile = async (regenerateRoutine: boolean) => {
    setSaving(true);
    try {
      const payload: LifestyleProfilePayload & { regenerateRoutine: boolean } = {
        ...draft,
        skinProfile: {
          ...draft.skinProfile,
          existingProducts: skinProductsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        hairProfile: {
          ...draft.hairProfile,
          existingProducts: hairProductsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        regenerateRoutine,
      };
      const res = await authFetch('/api/routine-engine/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushToast(err.error || 'Could not save personal profile.', 'error');
        return;
      }
      pushToast(
        regenerateRoutine
          ? 'Profile saved & personalized weekly routine generated.'
          : 'Personal profile updated (manual routine edits preserved).',
        'success',
      );
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-stone-200 dark:border-stone-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-brand" />
              Personal Routine Profile & Setup
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Pre-filled with your baseline preferences — edit anything anytime. Flexible windows, no rigid clock pressure.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            aria-label="Close setup wizard"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-1 overflow-x-auto px-5 py-2.5 border-b border-stone-100 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 shrink-0">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            const active = idx === step;
            const done = idx < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(idx)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-brand text-white'
                    : done
                      ? 'bg-brand/10 text-brand'
                      : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.label}
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">College wake-up (08:00 classes)</span>
                  <TimeInput
                    value={draft.scheduleProfile.collegeWakeEarly}
                    onChange={(v) =>
                      setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, collegeWakeEarly: v } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">College wake-up (later classes)</span>
                  <TimeInput
                    value={draft.scheduleProfile.collegeWakeLate}
                    onChange={(v) =>
                      setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, collegeWakeLate: v } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">College sleep start</span>
                  <TimeInput
                    value={draft.scheduleProfile.collegeSleepStart}
                    onChange={(v) =>
                      setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, collegeSleepStart: v } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">College sleep end</span>
                  <TimeInput
                    value={draft.scheduleProfile.collegeSleepEnd}
                    onChange={(v) =>
                      setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, collegeSleepEnd: v } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Weekend wake-up window start</span>
                  <TimeInput
                    value={draft.scheduleProfile.weekendWakeStart}
                    onChange={(v) =>
                      setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, weekendWakeStart: v } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Weekend wake-up window end</span>
                  <TimeInput
                    value={draft.scheduleProfile.weekendWakeEnd}
                    onChange={(v) =>
                      setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, weekendWakeEnd: v } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Commute (minutes, walking)</span>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={draft.scheduleProfile.commuteMinutes}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        scheduleProfile: { ...p.scheduleProfile, commuteMinutes: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Daily personal routine time (min–max)</span>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={draft.scheduleProfile.dailyPersonalMinutesMin}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          scheduleProfile: { ...p.scheduleProfile, dailyPersonalMinutesMin: Number(e.target.value) || 60 },
                        }))
                      }
                      className="w-1/2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={30}
                      max={360}
                      value={draft.scheduleProfile.dailyPersonalMinutesMax}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          scheduleProfile: { ...p.scheduleProfile, dailyPersonalMinutesMax: Number(e.target.value) || 120 },
                        }))
                      }
                      className="w-1/2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                    />
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Schedule style</span>
                  <select
                    value={draft.scheduleProfile.schedulePreference}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        scheduleProfile: {
                          ...p.scheduleProfile,
                          schedulePreference: e.target.value === 'fixed' ? 'fixed' : 'flexible',
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  >
                    <option value="flexible">Flexible windows & adaptive (recommended)</option>
                    <option value="fixed">More fixed schedule</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Timetable status</span>
                  <select
                    value={draft.scheduleProfile.timetableStatus}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        scheduleProfile: {
                          ...p.scheduleProfile,
                          timetableStatus: e.target.value as 'pending_upload' | 'uploaded' | 'manual',
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  >
                    <option value="pending_upload">Pending timetable upload</option>
                    <option value="manual">Entered manually in Calendar</option>
                    <option value="uploaded">Uploaded</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-stone-600 dark:text-stone-400 font-medium">Productive hours & energy pattern</span>
                <textarea
                  rows={2}
                  value={draft.scheduleProfile.productivePattern}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, productivePattern: e.target.value } }))
                  }
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={draft.scheduleProfile.gymAvailable}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, scheduleProfile: { ...p.scheduleProfile, gymAvailable: e.target.checked } }))
                  }
                />
                Hostel gym / exercise equipment available
              </label>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Age</span>
                  <input
                    type="number"
                    min={12}
                    max={100}
                    value={draft.skinProfile.age ?? ''}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, age: e.target.value ? Number(e.target.value) : null },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Skin type</span>
                  <select
                    value={draft.skinProfile.skinType}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, skinProfile: { ...p.skinProfile, skinType: e.target.value } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  >
                    <option value="dry">Dry</option>
                    <option value="combination">Combination</option>
                    <option value="oily">Oily</option>
                    <option value="normal">Normal</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Sensitivity</span>
                  <select
                    value={draft.skinProfile.sensitivity}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, skinProfile: { ...p.skinProfile, sensitivity: e.target.value } }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  >
                    <option value="high">High (sensitive)</option>
                    <option value="moderate">Moderate</option>
                    <option value="low">Low</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Budget (₹/month)</span>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={draft.skinProfile.monthlyBudgetInr ?? ''}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, monthlyBudgetInr: e.target.value ? Number(e.target.value) : null },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <p className="font-medium text-stone-700 dark:text-stone-300">Concerns</p>
                <div className="flex flex-wrap gap-1.5">
                  {SKIN_CONCERN_OPTIONS.map((c) => {
                    const active = draft.skinProfile.concerns.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleSkinConcern(c)}
                        className={`rounded-lg px-2.5 py-1.5 border capitalize transition-colors ${
                          active
                            ? 'bg-brand/10 border-brand text-brand font-medium'
                            : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">AM max (min)</span>
                  <input
                    type="number"
                    min={2}
                    max={90}
                    value={draft.skinProfile.morningMinutes}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, morningMinutes: Number(e.target.value) || 30 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">PM max (min)</span>
                  <input
                    type="number"
                    min={2}
                    max={90}
                    value={draft.skinProfile.nightMinutes}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, nightMinutes: Number(e.target.value) || 30 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Weekly extra (min)</span>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    value={draft.skinProfile.weeklyExtraMinutes}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, weeklyExtraMinutes: Number(e.target.value) || 60 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-stone-600 dark:text-stone-400 font-medium">Existing skincare products (one per line)</span>
                <textarea
                  rows={3}
                  value={skinProductsText}
                  onChange={(e) => setSkinProductsText(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                />
              </label>

              <div className="flex flex-wrap gap-4 text-stone-700 dark:text-stone-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.skinProfile.tightnessAfterWash}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, tightnessAfterWash: e.target.checked },
                      }))
                    }
                  />
                  Tightness after washing
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.skinProfile.preferSimpleHomeCare}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        skinProfile: { ...p.skinProfile, preferSimpleHomeCare: e.target.checked },
                      }))
                    }
                  />
                  Prefer simple home care
                </label>
              </div>

              <p className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-[11px] text-stone-500">
                LifeOS keeps your baseline gentle and never auto-changes products, active ingredients, or medications. Consider consulting a dermatologist for persistent cyst-like cheek acne.
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {dermFlag && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs">
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-amber-600 dark:text-amber-400">Dermatologist assessment suggested</p>
                    <p className="text-stone-700 dark:text-stone-300">
                      Because persistent dandruff/flaking, scalp itching, hair fall, or noticeable thinning are selected, we strongly flag this for a qualified dermatologist check. LifeOS does not diagnose medical conditions or promise hair regrowth.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Texture</span>
                  <select
                    value={draft.hairProfile.texture}
                    onChange={(e) => setDraft((p) => ({ ...p, hairProfile: { ...p.hairProfile, texture: e.target.value } }))}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  >
                    <option value="wavy">Wavy</option>
                    <option value="straight">Straight</option>
                    <option value="curly">Curly</option>
                    <option value="coily">Coily</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Washes / week</span>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={draft.hairProfile.washesPerWeek}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hairProfile: { ...p.hairProfile, washesPerWeek: Number(e.target.value) || 3 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Oiling / week</span>
                  <input
                    type="number"
                    min={0}
                    max={7}
                    value={draft.hairProfile.oilFrequencyPerWeek}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hairProfile: { ...p.hairProfile, oilFrequencyPerWeek: Number(e.target.value) || 0 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Budget (₹/month)</span>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={draft.hairProfile.monthlyBudgetInr ?? ''}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hairProfile: { ...p.hairProfile, monthlyBudgetInr: e.target.value ? Number(e.target.value) : null },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-700 dark:text-stone-300">
                {([
                  ['frizzAfterWash', 'Frizz after wash'],
                  ['regularDandruff', 'Regular dandruff'],
                  ['significantFlakes', 'Significant flakes'],
                  ['scalpItching', 'Scalp itching'],
                  ['hairFallThroughoutDay', 'Hair fall throughout day'],
                  ['noticeableThinning', 'Noticeable thinning'],
                  ['oilsOvernight', 'Usually oil overnight'],
                  ['heatOrChemicalTreatments', 'Heat / chemical treatments'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-2 rounded-lg border border-stone-200/70 dark:border-stone-800 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.hairProfile[key])}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, hairProfile: { ...p.hairProfile, [key]: e.target.checked } }))
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="text-stone-600 dark:text-stone-400 font-medium">Existing hair products (one per line)</span>
                <textarea
                  rows={4}
                  value={hairProductsText}
                  onChange={(e) => setHairProductsText(e.target.value)}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="font-medium text-stone-700 dark:text-stone-300">Priority order (top = #1 focus)</p>
                <div className="space-y-1.5">
                  {draft.fitnessProfile.priorities.map((pr, idx) => {
                    const meta = PRIORITY_OPTIONS.find((o) => o.id === pr);
                    return (
                      <div
                        key={pr}
                        className="flex items-center justify-between rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                      >
                        <span className="font-medium">
                          {idx + 1}. {meta?.label || pr}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePriority(idx, -1)}
                            className="px-2 py-0.5 rounded border border-stone-200 dark:border-stone-700 disabled:opacity-40"
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.fitnessProfile.priorities.length - 1}
                            onClick={() => movePriority(idx, 1)}
                            className="px-2 py-0.5 rounded border border-stone-200 dark:border-stone-700 disabled:opacity-40"
                          >
                            Down
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Level</span>
                  <select
                    value={draft.fitnessProfile.level}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fitnessProfile: {
                          ...p.fitnessProfile,
                          level: e.target.value as 'beginner' | 'intermediate' | 'gentle',
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="gentle">Gentle</option>
                    <option value="intermediate">Intermediate</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Days / week</span>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={draft.fitnessProfile.daysPerWeek}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fitnessProfile: { ...p.fitnessProfile, daysPerWeek: Number(e.target.value) || 6 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Session min</span>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={draft.fitnessProfile.sessionMinutesMin}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fitnessProfile: { ...p.fitnessProfile, sessionMinutesMin: Number(e.target.value) || 20 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Session max</span>
                  <input
                    type="number"
                    min={15}
                    max={120}
                    value={draft.fitnessProfile.sessionMinutesMax}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fitnessProfile: { ...p.fitnessProfile, sessionMinutesMax: Number(e.target.value) || 30 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <p className="font-medium text-stone-700 dark:text-stone-300">Enjoyed activities</p>
                <div className="flex flex-wrap gap-1.5">
                  {ACTIVITY_OPTIONS.map((a) => {
                    const active = draft.fitnessProfile.enjoyedActivities.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleActivity(a)}
                        className={`rounded-lg px-2.5 py-1.5 border ${
                          active
                            ? 'bg-brand/10 border-brand text-brand font-medium'
                            : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-stone-700 dark:text-stone-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.fitnessProfile.preferBeforeCollege}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fitnessProfile: { ...p.fitnessProfile, preferBeforeCollege: e.target.checked },
                      }))
                    }
                  />
                  Prefer workouts before college
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.fitnessProfile.dailyShortYogaOnGymDays}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fitnessProfile: { ...p.fitnessProfile, dailyShortYogaOnGymDays: e.target.checked },
                      }))
                    }
                  />
                  Keep short daily yoga even on gym days
                </label>
              </div>

              <p className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-[11px] text-stone-500">
                Generated weekly template: Mon Strength A · Tue Yoga & Pilates · Wed Kathak · Thu Strength B · Fri Kathak & mobility · Sat Walking/active recovery · Sun Rest & gentle stretching.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="font-medium text-stone-700 dark:text-stone-300">Kathak practice days</p>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_LABELS_SHORT.map((lbl, dow) => {
                    const active = draft.hobbiesProfile.kathakDays.includes(dow);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleKathakDay(dow)}
                        className={`px-3 py-1.5 rounded-lg border font-medium ${
                          active
                            ? 'bg-brand text-white border-brand'
                            : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Kathak hrs/week</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={20}
                    value={draft.hobbiesProfile.kathakHoursPerWeek}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hobbiesProfile: { ...p.hobbiesProfile, kathakHoursPerWeek: Number(e.target.value) || 3.5 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Choreo / wk</span>
                  <input
                    type="number"
                    min={0}
                    max={7}
                    value={draft.hobbiesProfile.kathakChoreoSessionsPerWeek}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hobbiesProfile: {
                          ...p.hobbiesProfile,
                          kathakChoreoSessionsPerWeek: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Video edit / wk</span>
                  <input
                    type="number"
                    min={0}
                    max={7}
                    value={draft.hobbiesProfile.videoEditingSessionsPerWeek}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hobbiesProfile: {
                          ...p.hobbiesProfile,
                          videoEditingSessionsPerWeek: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-stone-600 dark:text-stone-400 font-medium">Edit min/session</span>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    value={draft.hobbiesProfile.videoEditingMinutes}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        hobbiesProfile: { ...p.hobbiesProfile, videoEditingMinutes: Number(e.target.value) || 45 },
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-brand/25 bg-brand/5 p-3.5 space-y-2">
                <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-brand" /> Adaptation & Safety Mode
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, adaptationMode: 'hybrid' }))}
                    className={`rounded-lg px-3 py-1.5 border font-medium ${
                      draft.adaptationMode === 'hybrid'
                        ? 'bg-brand text-white border-brand'
                        : 'border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    Hybrid (recommended)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, adaptationMode: 'manual' }))}
                    className={`rounded-lg px-3 py-1.5 border font-medium ${
                      draft.adaptationMode === 'manual'
                        ? 'bg-brand text-white border-brand'
                        : 'border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    Manual only
                  </button>
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-300">
                  In Hybrid mode, flexible timings and windows can adapt smoothly, while substantive activity, duration, intensity, or product changes always require your explicit approval.
                </p>
                <label className="inline-flex items-center gap-2 text-[11px] text-stone-700 dark:text-stone-300 pt-1">
                  <input
                    type="checkbox"
                    checked={draft.hideSensitiveMetrics}
                    onChange={(e) => setDraft((p) => ({ ...p, hideSensitiveMetrics: e.target.checked }))}
                  />
                  Hide sensitive skin/scalp/weight metrics in analytics by default
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 shrink-0">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-brand px-4 py-1.5 text-xs font-medium text-white"
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                {hasExistingRoutine && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveProfile(false)}
                    className="rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
                  >
                    Save Profile (Keep Manual Edits)
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveProfile(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Saving...' : 'Save & Generate Routine'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
