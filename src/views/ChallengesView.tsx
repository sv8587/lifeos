import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { addDaysIso } from '../lib/lifeExpansionHelpers';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, ModalShell, PageHeader, ProgressBar, SegmentedTabs, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import { DateInput } from '../components/ui/DateTimeInputs';

interface ChallengeLog {
  date: string;
  completed: boolean;
  note: string;
}

interface ChallengeItem {
  id: string;
  title: string;
  description: string;
  category: string;
  durationDays: number;
  startDate: string;
  endDate: string;
  status: 'active' | 'paused' | 'completed';
  rules: string[];
  dailyTarget: string;
  linkedHabitId: string | null;
  currentStreak: number;
  bestStreak: number;
  completedDaysCount: number;
  reward: string;
  logs: ChallengeLog[];
}

interface HabitRef {
  id: string;
  title: string;
  category: string;
}

const PRESETS = [7, 21, 30, 75];

export const ChallengesView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);

  const today = getTodayIsoIst();
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [habits, setHabits] = useState<HabitRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'active' | 'completed' | 'paused'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ChallengeItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChallengeItem | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Personal',
    durationDays: 30,
    startDate: today,
    dailyTarget: '',
    linkedHabitId: '',
    reward: '',
    rulesRaw: '',
    status: 'active' as 'active' | 'paused' | 'completed',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/life/challenges');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { challenges: ChallengeItem[]; habits: HabitRef[] };
      setChallenges(data.challenges || []);
      setHabits(data.habits || []);
    } catch {
      pushToast('Could not load challenges.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      category: 'Personal',
      durationDays: 30,
      startDate: today,
      dailyTarget: '',
      linkedHabitId: '',
      reward: '',
      rulesRaw: '',
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEdit = (ch: ChallengeItem) => {
    setEditing(ch);
    setForm({
      title: ch.title,
      description: ch.description,
      category: ch.category,
      durationDays: ch.durationDays,
      startDate: ch.startDate,
      dailyTarget: ch.dailyTarget,
      linkedHabitId: ch.linkedHabitId || '',
      reward: ch.reward,
      rulesRaw: (ch.rules || []).join('\n'),
      status: ch.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const payload = {
      title: form.title.trim(),
      description: form.description,
      category: form.category,
      durationDays: Number(form.durationDays) || 30,
      startDate: form.startDate || today,
      dailyTarget: form.dailyTarget,
      linkedHabitId: form.linkedHabitId || null,
      reward: form.reward,
      rules: form.rulesRaw.split('\n').map((r) => r.trim()).filter(Boolean),
      status: form.status,
    };
    const res = await authFetch(editing ? `/api/life/challenges/${editing.id}` : '/api/life/challenges', {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setModalOpen(false);
      await loadData();
      pushToast(editing ? 'Challenge updated.' : 'Challenge started!', 'success');
    } else {
      pushToast('Failed to save challenge.', 'error');
    }
  };

  const toggleDay = async (ch: ChallengeItem, date: string, currentlyDone: boolean) => {
    const res = await authFetch(`/api/life/challenges/${ch.id}/check-in`, {
      method: 'POST',
      body: JSON.stringify({ date, completed: !currentlyDone }),
    });
    if (res.ok) {
      await loadData();
    } else {
      pushToast('Could not update check-in.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/challenges/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setChallenges((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      pushToast('Challenge deleted.', 'success');
    }
    setDeleteTarget(null);
  };

  const visible = useMemo(() => challenges.filter((c) => c.status === tab), [challenges, tab]);
  const bestStreakAll = challenges.reduce((m, c) => Math.max(m, c.bestStreak || 0), 0);

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Vision & Growth"
        title="Challenges"
        subtitle="Run 7, 21, 30, 75, or custom-day sprints — optionally synced directly with an existing Habit."
        actions={
          <button type="button" onClick={openCreate} className="life-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            New challenge
          </button>
        }
      />

      <div className="surface-card rounded-xl p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatDatum label="Active" value={challenges.filter((c) => c.status === 'active').length} tone="lavender" />
        <StatDatum label="Completed" value={challenges.filter((c) => c.status === 'completed').length} tone="sage" />
        <StatDatum label="Best streak" value={`${bestStreakAll}d`} tone="amber" />
        <StatDatum label="Total check-ins" value={challenges.reduce((a, c) => a + c.completedDaysCount, 0)} />
      </div>

      <SegmentedTabs
        tabs={[
          { id: 'active', label: 'Active', badge: challenges.filter((c) => c.status === 'active').length },
          { id: 'completed', label: 'Completed', badge: challenges.filter((c) => c.status === 'completed').length },
          { id: 'paused', label: 'Paused', badge: challenges.filter((c) => c.status === 'paused').length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? (
        <p className="text-xs text-[var(--text-muted)] py-10 text-center">Loading challenges...</p>
      ) : visible.length === 0 ? (
        <div className="surface-card rounded-xl">
          <EmptyState
            icon={Flame}
            title={`No ${tab} challenges`}
            description="Launch a focused sprint and link it to any existing habit so completions stay in sync automatically."
            action={tab === 'active' ? <button type="button" onClick={openCreate} className="life-btn-secondary">Start a challenge</button> : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {visible.map((ch) => {
            const doneSet = new Set(ch.logs.filter((l) => l.completed).map((l) => l.date));
            const pct = ch.durationDays > 0 ? Math.min(100, Math.round((ch.completedDaysCount / ch.durationDays) * 100)) : 0;
            const linkedHabit = habits.find((h) => h.id === ch.linkedHabitId);
            const gridCount = Math.min(ch.durationDays, 75);
            const days = Array.from({ length: gridCount }, (_, i) => addDaysIso(ch.startDate, i));
            const todayDone = doneSet.has(today);

            return (
              <div key={ch.id} className="surface-card rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-base font-semibold text-[var(--text-primary)] truncate">{ch.title}</h3>
                    <p className="text-xs text-[var(--text-muted)] font-mono-num">
                      {formatDate(ch.startDate)} → {formatDate(ch.endDate)} · {ch.durationDays} days
                    </p>
                    {linkedHabit && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-sage)]">
                        <Link2 className="h-3 w-3" /> Synced with habit: {linkedHabit.title}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleDay(ch, today, todayDone)}
                      className={todayDone ? 'life-btn-secondary !py-1.5 text-[var(--accent-sage)]' : 'life-btn-primary !py-1.5'}
                    >
                      {todayDone ? 'Done today' : 'Check in'}
                    </button>
                    <button type="button" onClick={() => openEdit(ch)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(ch)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--accent-rose)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[var(--text-secondary)]">
                      {ch.completedDaysCount}/{ch.durationDays} days ({pct}%)
                    </span>
                    <span className="text-[var(--text-muted)]">
                      Streak: {ch.currentStreak}d · Best: {ch.bestStreak}d
                    </span>
                  </div>
                  <ProgressBar percent={pct} tone={ch.status === 'completed' ? 'sage' : 'lavender'} />
                </div>

                {ch.dailyTarget && (
                  <p className="text-xs text-[var(--text-secondary)]">Daily target: {ch.dailyTarget}</p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {days.map((d, idx) => {
                    const done = doneSet.has(d);
                    const isToday = d === today;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => void toggleDay(ch, d, done)}
                        title={`Day ${idx + 1} · ${formatDate(d)}`}
                        className={`h-7 w-7 rounded-md text-[10px] font-mono-num border transition-colors ${
                          done
                            ? 'bg-[var(--accent-sage)]/20 border-[var(--accent-sage)] text-[var(--accent-sage)] font-medium'
                            : isToday
                              ? 'border-[var(--brand-primary)] text-[var(--text-primary)] bg-[var(--surface-sunken)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {ch.reward && <p className="text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">Reward: {ch.reward}</p>}
              </div>
            );
          })}
        </div>
      )}

      <ModalShell open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit challenge' : 'Start new challenge'} maxWidth="lg">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Title *</span>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., 30 Days of Morning Yoga" className="life-input" />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setForm({ ...form, durationDays: days })}
                className={`px-2.5 py-1 rounded-md text-xs font-mono-num border ${
                  form.durationDays === days
                    ? 'border-[var(--brand-primary)] bg-[var(--accent-lavender-soft)] text-brand'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {days} days
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Duration (days)</span>
              <input type="number" min={1} max={365} value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) })} className="life-input font-mono-num" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Start date</span>
              <DateInput value={form.startDate} onChange={(v) => setForm({ ...form, startDate: v })} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Status</span>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ChallengeItem['status'] })} className="life-input">
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Daily target</span>
              <input value={form.dailyTarget} onChange={(e) => setForm({ ...form, dailyTarget: e.target.value })} placeholder="e.g., 20 mins before 08:30" className="life-input" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Sync with existing Habit (optional)</span>
              <select value={form.linkedHabitId} onChange={(e) => setForm({ ...form, linkedHabitId: e.target.value })} className="life-input">
                <option value="">Standalone challenge</option>
                {habits.map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Rules (one per line)</span>
            <textarea rows={2} value={form.rulesRaw} onChange={(e) => setForm({ ...form, rulesRaw: e.target.value })} className="life-input w-full" />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Reward</span>
            <input value={form.reward} onChange={(e) => setForm({ ...form, reward: e.target.value })} className="life-input" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="life-btn-secondary">Cancel</button>
            <button type="submit" className="life-btn-primary">Save</button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete challenge?"
        description={`"${deleteTarget?.title || ''}" and its check-in log will be removed.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
