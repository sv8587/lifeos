import React, { useState } from 'react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface YogaPose {
  id: string;
  name: string;
  durationSeconds: number;
  instructions: string;
  beginnerMod: string;
  safetyNote: string;
  skipped?: boolean;
}

interface YogaSession {
  id: string;
  weekday: number;
  title: string;
  focus: string;
  durationMinutes: number;
  minimumDurationMinutes: number;
  intensity: string;
  poses: YogaPose[];
}

interface Props {
  programme: { name: string; experienceLevel: string; availableMinutesPerDay: number } | null;
  sessions: YogaSession[];
  onReload: () => void;
}

export const YogaPanel: React.FC<Props> = ({ programme, sessions, onReload }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const hydrate = useAppStore((s) => s.hydrate);
  const [level, setLevel] = useState<'beginner' | 'gentle' | 'intermediate'>('beginner');
  const [minutes, setMinutes] = useState('20');
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDay());

  const saveOnboarding = async (skip: boolean) => {
    const res = await authFetch('/api/routines/onboarding/yoga', {
      method: 'POST',
      body: JSON.stringify({ skip, experienceLevel: level, availableMinutesPerDay: Number(minutes || 20) }),
    });
    if (res.ok) {
      pushToast('7-day yoga programme ready.', 'success');
      onReload();
    }
  };

  if (!programme) {
    return (
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Set up your 7-Day Yoga Programme</h2>
          <p className="text-xs text-stone-500 mt-1">
            Structured daily rotation with beginner modifications, safety notes, and minimum-day flows.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <select value={level} onChange={(e) => setLevel(e.target.value as 'beginner' | 'gentle' | 'intermediate')} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
            <option value="beginner">Beginner</option><option value="gentle">Gentle / recovery focus</option><option value="intermediate">Intermediate</option>
          </select>
          <input type="number" min="5" max="60" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="Daily minutes available" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num" />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => saveOnboarding(false)} className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Create programme</button>
          <button type="button" onClick={() => saveOnboarding(true)} className="rounded-lg border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs">Skip — balanced starter</button>
        </div>
      </div>
    );
  }

  const active = sessions.find((s) => s.weekday === selectedDay) || sessions[0];

  const logYoga = async (status: 'completed' | 'minimum' | 'skipped') => {
    if (!active) return;
    const duration = status === 'minimum' ? active.minimumDurationMinutes : active.durationMinutes;
    const res = await authFetch('/api/routines/log', {
      method: 'POST',
      body: JSON.stringify({
        domain: 'yoga',
        slot: 'daily',
        status,
        durationMinutes: duration,
        focus: active.title,
      }),
    });
    if (res.ok) {
      pushToast(
        status === 'skipped'
          ? 'Session skipped (no guilt — tomorrow is fresh).'
          : `Logged ${active.title} (${duration} min, synced to Health & Fitness).`,
        'success',
      );
      onReload();
      hydrate();
    }
  };

  const toggleSkipPose = async (poseId: string) => {
    if (!active) return;
    const updatedPoses = active.poses.map((p) => (p.id === poseId ? { ...p, skipped: !p.skipped } : p));
    const res = await authFetch(`/api/routines/yoga/sessions/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ poses: updatedPoses }),
    });
    if (res.ok) onReload();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {DAY_NAMES.map((name, idx) => (
          <button
            key={name}
            type="button"
            onClick={() => setSelectedDay(idx)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              selectedDay === idx
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-stone-200 dark:border-stone-700 text-stone-500'
            }`}
          >
            {name.slice(0, 3)}
          </button>
        ))}
      </div>

      {active && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-brand">{DAY_NAMES[active.weekday]} · {active.intensity}</p>
              <h3 className="text-base font-semibold mt-0.5">{active.title}</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                {active.focus} · Full {active.durationMinutes} min · Minimum {active.minimumDurationMinutes} min
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => logYoga('completed')} className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-medium text-white">Complete full</button>
              <button type="button" onClick={() => logYoga('minimum')} className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white">Log {active.minimumDurationMinutes}m min</button>
              <button type="button" onClick={() => logYoga('skipped')} className="rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs">Skip</button>
            </div>
          </div>

          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {active.poses.map((p) => (
              <div key={p.id} className={`py-3 space-y-1 text-xs ${p.skipped ? 'opacity-50' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className={`font-semibold ${p.skipped ? 'line-through' : ''}`}>
                    {p.name} <span className="font-mono-num text-stone-400 font-normal">· {Math.round(p.durationSeconds / 60)} min</span>
                  </p>
                  <button type="button" onClick={() => toggleSkipPose(p.id)} className="text-[11px] text-brand hover:underline">
                    {p.skipped ? 'Restore pose' : 'Skip pose'}
                  </button>
                </div>
                <p className="text-stone-600 dark:text-stone-300">{p.instructions}</p>
                <p className="text-[11px] text-stone-500"><span className="font-medium">Beginner mod:</span> {p.beginnerMod}</p>
                <p className="text-[11px] text-amber-500/90"><span className="font-medium">Safety:</span> {p.safetyNote}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
