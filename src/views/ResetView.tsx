import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { RESET_TEMPLATES } from '../lib/lifeExpansionHelpers';
import { useAppStore } from '../store/useAppStore';
import { ConfirmDialog, EmptyState, PageHeader, ProgressBar, SectionHeader, StatDatum } from '../components/ui/LifePrimitives';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface ResetChecklistItem {
  id: string;
  label: string;
  category: string;
  done: boolean;
}

interface ResetSession {
  id: string;
  resetType: 'weekly' | 'monthly' | 'seasonal' | 'emergency';
  title: string;
  date: string;
  status: 'in_progress' | 'completed';
  checklist: ResetChecklistItem[];
  wins: string;
  blockers: string;
  nextFocus: string;
}

interface LiveSnapshot {
  capturedOn: string;
  activeHabits: number;
  completedHabits7d: number;
  routineTotalToday: number;
  routineDoneToday: number;
  openTasks: number;
  overdueTasks: number;
  upcomingEvents7d: number;
}

export const ResetView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);

  const [sessions, setSessions] = useState<ResetSession[]>([]);
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ResetSession | null>(null);
  const [newItemLabel, setNewItemLabel] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, snapRes] = await Promise.all([
        authFetch('/api/life/reset'),
        authFetch('/api/life/reset/live-snapshot'),
      ]);
      if (sRes.ok) {
        const sData = (await sRes.json()) as { sessions: ResetSession[] };
        setSessions(sData.sessions || []);
        setActiveId((prev) => prev || sData.sessions?.[0]?.id || null);
      }
      if (snapRes.ok) {
        const snapData = (await snapRes.json()) as { snapshot: LiveSnapshot };
        setSnapshot(snapData.snapshot);
      }
    } catch {
      pushToast('Could not load reset sessions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const active = sessions.find((s) => s.id === activeId) || null;

  const startReset = async (resetType: 'weekly' | 'monthly' | 'seasonal' | 'emergency') => {
    setSaving(true);
    try {
      const tpl = RESET_TEMPLATES[resetType];
      const res = await authFetch('/api/life/reset', {
        method: 'POST',
        body: JSON.stringify({
          resetType,
          title: `${tpl.label} — ${formatDate(getTodayIsoIst())}`,
          date: getTodayIsoIst(),
        }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { session: ResetSession };
      setSessions((prev) => [data.session, ...prev]);
      setActiveId(data.session.id);
      pushToast(`${tpl.label} started.`, 'success');
    } catch {
      pushToast('Could not start reset session.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateLocal = (updater: (s: ResetSession) => ResetSession) => {
    if (!active) return;
    setSessions((prev) => prev.map((s) => (s.id === active.id ? updater(s) : s)));
  };

  const saveSession = async (override?: Partial<ResetSession>) => {
    if (!active) return;
    setSaving(true);
    try {
      const payload = {
        title: override?.title ?? active.title,
        status: override?.status ?? active.status,
        checklist: override?.checklist ?? active.checklist,
        wins: override?.wins ?? active.wins,
        blockers: override?.blockers ?? active.blockers,
        nextFocus: override?.nextFocus ?? active.nextFocus,
      };
      const res = await authFetch(`/api/life/reset/${active.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { session: ResetSession };
      setSessions((prev) => prev.map((s) => (s.id === data.session.id ? data.session : s)));
      pushToast(override?.status === 'completed' ? 'Reset completed.' : 'Reset saved.', 'success');
    } catch {
      pushToast('Could not save reset session.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addCustomCheckItem = () => {
    if (!active || !newItemLabel.trim()) return;
    const item: ResetChecklistItem = {
      id: `chk_${Date.now()}`,
      label: newItemLabel.trim(),
      category: 'Custom',
      done: false,
    };
    updateLocal((s) => ({ ...s, checklist: [...s.checklist, item] }));
    setNewItemLabel('');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await authFetch(`/api/life/reset/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (activeId === deleteTarget.id) setActiveId(null);
      pushToast('Reset session deleted.', 'success');
    }
    setDeleteTarget(null);
  };

  const doneCount = active ? active.checklist.filter((c) => c.done).length : 0;
  const pct = active && active.checklist.length > 0 ? Math.round((doneCount / active.checklist.length) * 100) : 0;

  return (
    <div ref={containerRef} className="space-y-6">
      <PageHeader
        eyebrow="Productivity"
        title="Reset"
        subtitle="Structured weekly, monthly, seasonal, and emergency resets grounded in your live tasks, habits, routines, and calendar."
      />

      {snapshot && (
        <div className="surface-card rounded-xl p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatDatum label="Open tasks" value={snapshot.openTasks} detail={`${snapshot.overdueTasks} overdue`} tone={snapshot.overdueTasks > 0 ? 'rose' : 'default'} />
          <StatDatum label="Habits (7d)" value={snapshot.completedHabits7d} detail={`${snapshot.activeHabits} active habits`} tone="sage" />
          <StatDatum label="Routine today" value={`${snapshot.routineDoneToday}/${snapshot.routineTotalToday}`} detail="Completed or minimum" tone="lavender" />
          <StatDatum label="Next 7 days" value={snapshot.upcomingEvents7d} detail="Calendar events" />
          <StatDatum label="Snapshot date" value={formatDate(snapshot.capturedOn)} detail="Live IST data" />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(['weekly', 'monthly', 'seasonal', 'emergency'] as const).map((type) => {
          const tpl = RESET_TEMPLATES[type];
          return (
            <button
              key={type}
              type="button"
              disabled={saving}
              onClick={() => void startReset(type)}
              className="surface-card rounded-xl p-4 text-left hover:border-[var(--border-strong)] transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[var(--text-primary)]">{tpl.label}</span>
                <Plus className="h-3.5 w-3.5 text-brand shrink-0" />
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{tpl.description}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 surface-card rounded-xl p-4 space-y-2.5 max-h-[600px] overflow-y-auto">
          <SectionHeader title="Reset history" meta={`${sessions.length}`} />
          {loading ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading...</p>
          ) : sessions.length === 0 ? (
            <EmptyState icon={RotateCcw} title="No resets yet" description="Choose a reset template above to start your first review." />
          ) : (
            sessions.map((s) => {
              const cDone = s.checklist.filter((c) => c.done).length;
              const isSelected = s.id === activeId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveId(s.id)}
                  className={`w-full text-left rounded-lg p-3 border transition-colors ${
                    isSelected
                      ? 'bg-[var(--surface-sunken)] border-[var(--border-strong)]'
                      : 'border-transparent hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-primary)] truncate">{s.title}</span>
                    <span className={`text-[10px] font-medium shrink-0 ${s.status === 'completed' ? 'text-[var(--accent-sage)]' : 'text-[var(--accent-amber)]'}`}>
                      {s.status === 'completed' ? 'Done' : 'Active'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-[var(--text-muted)] font-mono-num">
                    <span>{formatDate(s.date)}</span>
                    <span>{cDone}/{s.checklist.length}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8 surface-card rounded-xl p-5">
          {!active ? (
            <EmptyState icon={RotateCcw} title="No session selected" description="Pick a past reset or launch a new template above." />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div className="space-y-1 flex-1 min-w-[200px]">
                  <input
                    type="text"
                    value={active.title}
                    onChange={(e) => updateLocal((s) => ({ ...s, title: e.target.value }))}
                    className="bg-transparent text-base font-semibold text-[var(--text-primary)] outline-none w-full"
                  />
                  <p className="text-xs text-[var(--text-muted)] font-mono-num">
                    {RESET_TEMPLATES[active.resetType]?.label || active.resetType} · {formatDate(active.date)} · {doneCount}/{active.checklist.length} completed
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setDeleteTarget(active)} className="life-btn-secondary !px-2.5 text-[var(--accent-rose)]">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => void saveSession()} disabled={saving} className="life-btn-secondary">
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                  {active.status !== 'completed' && (
                    <button type="button" onClick={() => void saveSession({ status: 'completed' })} disabled={saving} className="life-btn-primary">
                      Complete reset
                    </button>
                  )}
                </div>
              </div>

              <ProgressBar percent={pct} tone={active.status === 'completed' ? 'sage' : 'lavender'} />

              <div className="space-y-2">
                {active.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      updateLocal((s) => ({
                        ...s,
                        checklist: s.checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c)),
                      }))
                    }
                    className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--accent-sage)] shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span className={`text-sm flex-1 ${item.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                      {item.label}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">{item.category}</span>
                  </button>
                ))}
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    value={newItemLabel}
                    onChange={(e) => setNewItemLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addCustomCheckItem();
                    }}
                    placeholder="Add custom checklist item..."
                    className="life-input flex-1"
                  />
                  <button type="button" onClick={addCustomCheckItem} className="life-btn-secondary">Add</button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Wins & gratitude</span>
                  <textarea
                    rows={4}
                    value={active.wins}
                    onChange={(e) => updateLocal((s) => ({ ...s, wins: e.target.value }))}
                    className="life-input w-full"
                    placeholder="What went well?"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Friction & blockers</span>
                  <textarea
                    rows={4}
                    value={active.blockers}
                    onChange={(e) => updateLocal((s) => ({ ...s, blockers: e.target.value }))}
                    className="life-input w-full"
                    placeholder="What drained energy?"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--text-muted)]">Next focus</span>
                  <textarea
                    rows={4}
                    value={active.nextFocus}
                    onChange={(e) => updateLocal((s) => ({ ...s, nextFocus: e.target.value }))}
                    className="life-input w-full"
                    placeholder="Top priorities ahead..."
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete reset session?"
        description={`"${deleteTarget?.title || ''}" will be permanently deleted.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
