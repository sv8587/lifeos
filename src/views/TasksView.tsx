import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Columns3,
  List,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput } from '../components/ui/DateTimeInputs';
import { useAppStore } from '../store/useAppStore';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import type { Task } from '../types';

const STATUSES: Array<{ value: Task['status']; label: string }> = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PRIORITIES: Task['priority'][] = ['critical', 'high', 'medium', 'low'];

export const TasksView: React.FC = () => {
  const tasks = useAppStore((s) => s.tasks);
  const preferences = useAppStore((s) => s.preferences);
  const projects = useAppStore((s) => s.projects);
  const goals = useAppStore((s) => s.goals);
  const createTask = useAppStore((s) => s.createTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);
  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, []);

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [nlInput, setNlInput] = useState('');
  const [extracting, setExtracting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Task> | null>(null);
  const [carryOpen, setCarryOpen] = useState(false);
  const [carryDate, setCarryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });

  const categories = preferences?.activeCategories || [
    'College & Semester 4',
    'SIH & Hackathons',
    'Club Responsibilities',
    'Kathak Classes & Practice',
    'Internship & Job Applications',
    'Personal Projects',
    'DSA & Coding Practice',
    'Freelancing & Earning',
    'Interview Preparation',
  ];

  const today = getTodayIsoIst();
  const overdueTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.deadline &&
          t.deadline < today &&
          ['inbox', 'not_started', 'in_progress'].includes(t.status),
      ),
    [tasks, today],
  );

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (filterCat !== 'all' && t.category !== filterCat) return false;
      if (filterPriority !== 'all' && t.priority !== filterPriority) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (search.trim() && !`${t.title} ${t.notes} ${t.category}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [tasks, filterCat, filterPriority, filterStatus, search]);

  const handleNaturalExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlInput.trim() || extracting) return;
    setExtracting(true);
    try {
      const res = await authFetch('/api/ai/extract-task', {
        method: 'POST',
        body: JSON.stringify({ text: nlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI extraction unavailable');
      setEditing({
        title: data.extracted.title,
        description: data.extracted.description || '',
        category: data.extracted.category || categories[0],
        priority: data.extracted.priority || 'medium',
        deadline: data.extracted.deadline || null,
        estimatedMinutes: data.extracted.estimatedMinutes || 30,
        isEstimate: Boolean(data.extracted.isEstimate),
        tags: data.extracted.tags || [],
        recurrenceLabel: data.extracted.recurrenceLabel || 'none',
        status: 'not_started',
      });
      setModalOpen(true);
      setNlInput('');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not parse with AI — add manually instead.', 'error');
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return;
    if (editing.id) {
      await updateTask(editing.id, editing);
      pushToast('Task updated.', 'success');
    } else {
      await createTask({ ...editing, title: editing.title.trim() });
      pushToast('Task created.', 'success');
    }
    setModalOpen(false);
    setEditing(null);
  };

  const handleCarryForward = async (action: 'reschedule' | 'defer' | 'cancel') => {
    const res = await authFetch('/api/tasks/carry-forward', {
      method: 'POST',
      body: JSON.stringify({
        action,
        taskIds: overdueTasks.map((t) => t.id),
        targetDate: carryDate,
      }),
    });
    if (res.ok) {
      pushToast(`Carried forward ${overdueTasks.length} task(s).`, 'success');
      setCarryOpen(false);
      await hydrate();
    } else {
      pushToast('Could not complete carry-forward.', 'error');
    }
  };

  return (
    <div ref={rootRef} className="space-y-5">
      <div data-gsap-header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="life-title text-[var(--text-primary)]">Tasks</h1>
          <p className="life-subtitle mt-1">
            {tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length} open · {tasks.filter((t) => t.status === 'completed').length} completed
          </p>
        </div>
        <div className="flex items-center gap-2">
          {overdueTasks.length > 0 && (
            <button
              type="button"
              onClick={() => setCarryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 whitespace-nowrap"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Review {overdueTasks.length} overdue
            </button>
          )}
          <div className="flex items-center rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${viewMode === 'list' ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${viewMode === 'kanban' ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Board
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditing({ category: categories[0], priority: 'medium', status: 'not_started', estimatedMinutes: 30 });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New task
          </button>
        </div>
      </div>

      {/* Natural-language AI capture */}
      <form onSubmit={handleNaturalExtract} className="flex flex-col sm:flex-row gap-2">
        <input
          value={nlInput}
          onChange={(e) => setNlInput(e.target.value)}
          placeholder='Natural language: "Remind me to submit the DBMS assignment by Friday, high priority, ~45 min"'
          className="flex-1 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100"
        />
        <button
          type="submit"
          disabled={extracting || !nlInput.trim()}
          className="px-4 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap"
        >
          {extracting ? 'Extracting...' : 'Extract with AI'}
        </button>
      </form>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tasks..."
          className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
        />
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100">
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100">
          <option value="all">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100">
          <option value="all">All statuses</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      {/* Views */}
      {viewMode === 'list' ? (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-x-auto">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-stone-500 dark:text-stone-400">
              No tasks match your filters. Create one above to get started.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400">
                  <th className="py-3 px-4 font-medium w-10"></th>
                  <th className="py-3 px-3 font-medium">Task</th>
                  <th className="py-3 px-3 font-medium">Category</th>
                  <th className="py-3 px-3 font-medium">Priority</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium text-right">Due</th>
                  <th className="py-3 px-3 font-medium text-right">Est.</th>
                  <th className="py-3 px-4 w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => updateTask(t.id, { status: t.status === 'completed' ? 'not_started' : 'completed' })}
                        aria-label={`Toggle ${t.title}`}
                        className={`h-5 w-5 rounded-full border flex items-center justify-center ${
                          t.status === 'completed'
                            ? 'bg-brand border-brand text-white'
                            : 'border-stone-300 dark:border-stone-600 text-transparent hover:border-brand'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(t);
                          setModalOpen(true);
                        }}
                        className={`text-left font-medium hover:underline ${t.status === 'completed' ? 'line-through text-stone-400' : 'text-stone-900 dark:text-stone-100'}`}
                      >
                        {t.title}
                      </button>
                      {t.isTopPriority && <span className="ml-2 text-xs text-brand">Top 3</span>}
                    </td>
                    <td className="py-3 px-3 text-xs text-stone-500 dark:text-stone-400">{t.category}</td>
                    <td className="py-3 px-3 text-xs capitalize text-stone-700 dark:text-stone-300">{t.priority}</td>
                    <td className="py-3 px-3">
                      <select
                        value={t.status}
                        onChange={(e) => updateTask(t.id, { status: e.target.value as Task['status'] })}
                        className="rounded border border-stone-200 dark:border-stone-700 bg-transparent px-2 py-1 text-xs text-stone-700 dark:text-stone-300"
                      >
                        {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-xs text-stone-500">{t.deadline ? formatDate(t.deadline) : '—'}</td>
                    <td className="py-3 px-3 text-right font-mono-num text-xs text-stone-500">
                      {t.estimatedMinutes ? `${t.isEstimate ? '~' : ''}${t.estimatedMinutes}m` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button type="button" onClick={() => deleteTask(t.id)} aria-label={`Delete ${t.title}`} className="text-stone-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {(['inbox', 'not_started', 'in_progress', 'completed'] as Task['status'][]).map((st) => {
            const colTasks = filtered.filter((t) => t.status === st);
            return (
              <div key={st} className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-100/60 dark:bg-stone-900/60 p-3 space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    {STATUSES.find((s) => s.value === st)?.label}
                  </span>
                  <span className="font-mono-num text-xs text-stone-500">{colTasks.length}</span>
                </div>
                {colTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => {
                      setEditing(t);
                      setModalOpen(true);
                    }}
                    className="cursor-pointer rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3 hover:border-stone-400 dark:hover:border-stone-600 transition-colors"
                  >
                    <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{t.title}</p>
                    <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                      {t.category} · {t.priority}
                      {t.deadline ? ` · ${formatDate(t.deadline)}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Task create/edit modal */}
      {modalOpen && editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveModal} className="w-full max-w-lg rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                {editing.id ? 'Edit task' : 'New task'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close modal">
                <X className="h-4 w-4 text-stone-500" />
              </button>
            </div>
            <input
              required
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              placeholder="Task title"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-stone-500">Category</span>
                <select value={editing.category || categories[0]} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100">
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-stone-500">Priority</span>
                <select value={editing.priority || 'medium'} onChange={(e) => setEditing({ ...editing, priority: e.target.value as Task['priority'] })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100">
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-stone-500">Deadline</span>
                <DateInput value={editing.deadline || ''} onChange={(iso) => setEditing({ ...editing, deadline: iso || null })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100" />
              </label>
              <label className="block text-xs">
                <span className="text-stone-500">Estimated minutes</span>
                <input type="number" min="5" max="480" value={editing.estimatedMinutes ?? 30} onChange={(e) => setEditing({ ...editing, estimatedMinutes: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100" />
              </label>
              <label className="block text-xs">
                <span className="text-stone-500">Recurrence</span>
                <select value={editing.recurrenceLabel || 'none'} onChange={(e) => setEditing({ ...editing, recurrenceLabel: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100">
                  <option value="none">One-time</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-stone-500">Related project</span>
                <select value={editing.projectId || ''} onChange={(e) => setEditing({ ...editing, projectId: e.target.value || null })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100">
                  <option value="">None</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            </div>
            <label className="block text-xs">
              <span className="text-stone-500">Related goal</span>
              <select value={editing.goalId || ''} onChange={(e) => setEditing({ ...editing, goalId: e.target.value || null })} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100">
                <option value="">None</option>
                {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
            </label>
            <textarea
              rows={3}
              value={editing.notes || ''}
              onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              placeholder="Notes, links, or dependencies"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
            <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300">
              <input type="checkbox" checked={Boolean(editing.isTopPriority)} onChange={(e) => setEditing({ ...editing, isTopPriority: e.target.checked })} />
              Pin to Top Three Priorities on Dashboard
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-brand text-xs font-medium text-white">
                Save task
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Carry-forward review modal */}
      {carryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">End-of-day carry-forward</h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {overdueTasks.length} incomplete task(s) passed their deadline. History is preserved regardless of what you choose.
            </p>
            <ul className="max-h-40 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 text-xs">
              {overdueTasks.map((t) => (
                <li key={t.id} className="py-1.5 flex justify-between gap-2">
                  <span className="truncate">{t.title}</span>
                  <span className="font-mono-num text-stone-400 shrink-0">{formatDate(t.deadline)}</span>
                </li>
              ))}
            </ul>
            <label className="block text-xs">
              <span className="text-stone-500">New date if rescheduling</span>
              <DateInput value={carryDate} onChange={setCarryDate} className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setCarryOpen(false)} className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs">Close</button>
              <button type="button" onClick={() => handleCarryForward('defer')} className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs">Defer</button>
              <button type="button" onClick={() => handleCarryForward('cancel')} className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 dark:text-red-300 text-xs">Cancel tasks</button>
              <button type="button" onClick={() => handleCarryForward('reschedule')} className="px-3.5 py-1.5 rounded-lg bg-brand text-white text-xs font-medium">Reschedule</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
