import React, { useEffect, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';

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

export const HealthView: React.FC = () => {
  const preferences = useAppStore((s) => s.preferences);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);

  const [weightLogs, setWeightLogs] = useState<WeightRow[]>([]);
  const [fitnessLogs, setFitnessLogs] = useState<FitnessRow[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepRow[]>([]);

  const [wVal, setWVal] = useState('');
  const [wTarget, setWTarget] = useState('');
  const [wDate, setWDate] = useState(new Date().toISOString().slice(0, 10));

  const [exType, setExType] = useState('Brisk walking');
  const [exMins, setExMins] = useState('30');
  const [exSteps, setExSteps] = useState('');

  const [bedTime, setBedTime] = useState(preferences?.bedTime || '23:00');
  const [wakeTime, setWakeTime] = useState(preferences?.wakeUpTime || '06:00');
  const [sleepDate, setSleepDate] = useState(new Date().toISOString().slice(0, 10));
  const [sleepQuality, setSleepQuality] = useState('4');

  const load = async () => {
    const res = await authFetch('/api/health');
    if (!res.ok) return;
    const data = await res.json();
    setWeightLogs(data.weightLogs || []);
    setFitnessLogs(data.fitnessLogs || []);
    setSleepLogs(data.sleepLogs || []);
  };

  useEffect(() => {
    load();
  }, []);

  const weightChart = weightLogs.map((w) => ({ date: w.date.slice(5), kg: Number(w.weightKg) }));
  const sleepChart = sleepLogs.slice(-14).map((s) => ({ date: s.date.slice(5), hours: Number(s.durationHours) }));

  const firstW = weightLogs[0] ? Number(weightLogs[0].weightKg) : null;
  const lastW = weightLogs.length ? Number(weightLogs[weightLogs.length - 1].weightKg) : null;
  const change = firstW !== null && lastW !== null ? +(lastW - firstW).toFixed(1) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">Health & Fitness</h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Private, sustainable lifestyle tracking toward your 10 kg goal and {preferences?.bedTime || '23:00'}–{preferences?.wakeUpTime || '06:00'} sleep rhythm. Not a medical tool.
        </p>
      </div>

      {/* Weight Tracking */}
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
              await load();
              await hydrate();
            } else {
              pushToast('Please enter a valid weight in kg.', 'error');
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
        >
          <input required type="date" value={wDate} onChange={(e) => setWDate(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
          <input required type="number" step="0.1" value={wVal} onChange={(e) => setWVal(e.target.value)} placeholder="Current weight (kg)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
          <input type="number" step="0.1" value={wTarget} onChange={(e) => setWTarget(e.target.value)} placeholder="Target weight (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
          <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Log weight</button>
        </form>
        {weightChart.length > 0 && (
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChart}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#78716c' }} axisLine={false} tickLine={false} />
                <YAxis domain={['dataMin - 1', 'dataMax + 1']} tick={{ fontSize: 11, fill: '#78716c' }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="kg" stroke={preferences?.primaryColor || '#0f766e'} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {weightLogs.length > 0 && (
          <div className="max-h-36 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 text-xs">
            {[...weightLogs].reverse().map((w) => (
              <div key={w.id} className="py-1.5 flex items-center justify-between">
                <span className="font-mono-num text-stone-500">{w.date}</span>
                <span className="font-mono-num font-medium">{w.weightKg} kg</span>
                <button type="button" onClick={async () => { await authFetch(`/api/health/weight/${w.id}`, { method: 'DELETE' }); load(); }} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Sleep Tracking */}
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
                await load();
                await hydrate();
              }
            }}
            className="grid grid-cols-2 gap-2.5"
          >
            <input required type="date" value={sleepDate} onChange={(e) => setSleepDate(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num" />
            <select value={sleepQuality} onChange={(e) => setSleepQuality(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
              <option value="5">Quality: 5/5 Rested</option>
              <option value="4">Quality: 4/5 Good</option>
              <option value="3">Quality: 3/5 Okay</option>
              <option value="2">Quality: 2/5 Tired</option>
              <option value="1">Quality: 1/5 Poor</option>
            </select>
            <label className="text-xs text-stone-500">
              Bedtime
              <input type="time" value={bedTime} onChange={(e) => setBedTime(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num text-xs text-stone-900 dark:text-stone-100" />
            </label>
            <label className="text-xs text-stone-500">
              Wake-up
              <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num text-xs text-stone-900 dark:text-stone-100" />
            </label>
            <button type="submit" className="col-span-2 rounded-lg bg-brand py-2 text-xs font-medium text-white">Log sleep</button>
          </form>
          {sleepChart.length > 0 && (
            <div className="h-36">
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

        {/* Activity Tracking */}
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
                await load();
                await hydrate();
              }
            }}
            className="grid grid-cols-2 gap-2.5"
          >
            <input required value={exType} onChange={(e) => setExType(e.target.value)} placeholder="Exercise type" className="col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <input required type="number" min="5" value={exMins} onChange={(e) => setExMins(e.target.value)} placeholder="Minutes" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <input type="number" min="0" value={exSteps} onChange={(e) => setExSteps(e.target.value)} placeholder="Steps (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            <button type="submit" className="col-span-2 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 py-2 text-xs font-medium">Log activity</button>
          </form>
          <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs max-h-40 overflow-y-auto">
            {fitnessLogs.length === 0 ? <p className="text-stone-400 py-3">No workouts logged yet.</p> : fitnessLogs.map((f) => (
              <li key={f.id} className="py-2 flex items-center justify-between">
                <span><strong className="font-medium">{f.exerciseType}</strong> · {f.durationMinutes} min{f.steps ? ` · ${f.steps} steps` : ''}</span>
                <span className="font-mono-num text-stone-400">{f.date}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
