import React, { useState } from 'react';
import { ArrowRight, BookOpen, Check, Clock, Flame, GraduationCap, Pencil, Target, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import type { SupportedLanguage } from '../../lib/languageCurriculum';
import type { LanguageCardSummary, LanguageOverviewResponse } from './types';
import { formatDate } from '../../lib/dateTimeFormat';

type FilterMode = 'all' | 'learning' | 'not_started' | 'consistent' | 'needs_revision';

const FILTERS: Array<{ id: FilterMode; label: string }> = [
  { id: 'all', label: 'All languages' },
  { id: 'learning', label: 'Currently learning' },
  { id: 'consistent', label: 'Learning consistently' },
  { id: 'needs_revision', label: 'Needs revision' },
  { id: 'not_started', label: 'Not started' },
];

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  not_started: { text: 'Not started', cls: 'text-stone-500 bg-stone-100 dark:bg-stone-800 dark:text-stone-400' },
  learning: { text: 'Learning', cls: 'text-blue-700 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300' },
  consistent: { text: 'Consistent', cls: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300' },
  needs_revision: { text: 'Needs revision', cls: 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300' },
};

const BAR_COLORS: Record<SupportedLanguage, string> = {
  French: 'bg-blue-600',
  Tamil: 'bg-amber-600',
  Sanskrit: 'bg-orange-600',
  German: 'bg-emerald-600',
  Spanish: 'bg-rose-600',
};

interface Props {
  data: LanguageOverviewResponse;
  onOpenLanguage: (lang: SupportedLanguage) => void;
  onRefresh: () => Promise<void> | void;
}

export const LanguageOverviewGrid: React.FC<Props> = ({ data, onOpenLanguage, onRefresh }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const visibleCards = data.languages.filter((card) => {
    if (filter === 'all') return true;
    if (filter === 'learning') return card.track.learningStatus !== 'not_started';
    return card.track.learningStatus === filter;
  });

  const saveDailyGoal = async (card: LanguageCardSummary) => {
    const mins = Math.round(Number(goalDraft));
    if (!Number.isFinite(mins) || mins < 5 || mins > 300) {
      pushToast('Enter a daily target between 5 and 300 minutes.', 'error');
      return;
    }
    setSavingId(card.track.id);
    try {
      const res = await authFetch(`/api/language-hub/tracks/${card.track.id}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({ dailyGoalMinutes: mins }),
      });
      if (!res.ok) throw new Error('Failed to update daily target');
      pushToast(`${card.language} daily target updated to ${mins} min.`, 'success');
      setEditingGoalId(null);
      await onRefresh();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact cross-language KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Total Practice</p>
          <p className="font-mono-num text-2xl font-semibold text-stone-900 dark:text-stone-50 mt-1">
            {data.summary.totalHours}h
          </p>
          <p className="text-xs text-stone-500 mt-0.5">{data.summary.activeLanguages} of 5 started</p>
        </div>
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Lessons Done</p>
          <p className="font-mono-num text-2xl font-semibold text-stone-900 dark:text-stone-50 mt-1">
            {data.summary.totalLessonsCompleted}
          </p>
          <p className="text-xs text-stone-500 mt-0.5">Across all roadmaps</p>
        </div>
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Vocab Mastered</p>
          <p className="font-mono-num text-2xl font-semibold text-stone-900 dark:text-stone-50 mt-1">
            {data.summary.totalVocabMastered}
          </p>
          <p className="text-xs text-stone-500 mt-0.5">{data.summary.totalDueCards} due for review</p>
        </div>
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <p className="text-[11px] uppercase tracking-wider text-stone-500">Needs Revision</p>
          <p className="font-mono-num text-2xl font-semibold text-stone-900 dark:text-stone-50 mt-1">
            {data.summary.needsRevisionCount}
          </p>
          <p className="text-xs text-stone-500 mt-0.5">Languages flagged</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                active
                  ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900 dark:border-stone-100'
                  : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* 5 Language Cards */}
      {visibleCards.length === 0 ? (
        <div className="surface-card rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-8 text-center">
          <p className="text-sm text-stone-600 dark:text-stone-400">
            No languages match this filter yet.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-2 text-xs font-medium text-brand hover:underline"
          >
            Show all 5 languages
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleCards.map((card) => {
            const statusMeta = STATUS_LABEL[card.track.learningStatus] || STATUS_LABEL.not_started;
            const todayPct =
              card.track.dailyGoalMinutes > 0
                ? Math.min(100, Math.round((card.metrics.todayMinutes / card.track.dailyGoalMinutes) * 100))
                : 0;
            const isEditingGoal = editingGoalId === card.track.id;

            return (
              <div
                key={card.language}
                className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-col justify-between gap-4 hover:border-stone-300 dark:hover:border-stone-700 transition-colors"
              >
                <div className="space-y-4">
                  {/* Card header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 flex items-center justify-center font-mono-num text-xs font-semibold text-stone-800 dark:text-stone-200">
                        {card.flag}
                      </div>
                      <div>
                        <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50 leading-tight">
                          {card.language}
                        </h2>
                        <p className="text-xs text-stone-500">
                          {card.nativeName} · {card.framework === 'CEFR' ? 'CEFR' : 'Custom'}
                        </p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${statusMeta.cls}`}>
                      {statusMeta.text}
                    </span>
                  </div>

                  {/* Level + progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700 dark:text-stone-300 truncate pr-2">
                        {card.track.currentLevel}
                      </span>
                      <span className="font-mono-num font-semibold text-stone-900 dark:text-stone-100 shrink-0">
                        {card.metrics.overallProgressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        className={`h-full transition-all ${BAR_COLORS[card.language]}`}
                        style={{ width: `${card.metrics.overallProgressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Core metrics grid */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs pt-1">
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                      <Flame className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                      <span>Streak:</span>
                      <span className="font-mono-num font-semibold text-stone-900 dark:text-stone-100 ml-auto">
                        {card.metrics.streakDays}d
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                      <Clock className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                      <span>Hours:</span>
                      <span className="font-mono-num font-semibold text-stone-900 dark:text-stone-100 ml-auto">
                        {card.metrics.totalHours}h
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                      <GraduationCap className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                      <span>Lessons:</span>
                      <span className="font-mono-num font-semibold text-stone-900 dark:text-stone-100 ml-auto">
                        {card.metrics.lessonsCompleted}/{card.metrics.lessonsTotal}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                      <BookOpen className="h-3.5 w-3.5 text-stone-400 shrink-0" />
                      <span>Mastered:</span>
                      <span className="font-mono-num font-semibold text-stone-900 dark:text-stone-100 ml-auto">
                        {card.metrics.vocabMastered}/{card.metrics.vocabTotal}
                      </span>
                    </div>
                  </div>

                  {/* Daily target (inline editable) */}
                  <div className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                        <Target className="h-3.5 w-3.5" />
                        Today’s target
                      </span>
                      {isEditingGoal ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={5}
                            max={300}
                            value={goalDraft}
                            onChange={(e) => setGoalDraft(e.target.value)}
                            className="w-16 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-1.5 py-0.5 text-xs font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={savingId === card.track.id}
                            onClick={() => saveDailyGoal(card)}
                            className="p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950 rounded"
                            aria-label="Save target"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGoalId(null)}
                            className="p-1 text-stone-400 hover:text-stone-600 rounded"
                            aria-label="Cancel edit"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGoalId(card.track.id);
                            setGoalDraft(String(card.track.dailyGoalMinutes));
                          }}
                          className="inline-flex items-center gap-1 font-mono-num font-medium text-stone-800 dark:text-stone-200 hover:text-brand"
                        >
                          {card.metrics.todayMinutes}/{card.track.dailyGoalMinutes} min
                          <Pencil className="h-3 w-3 text-stone-400" />
                        </button>
                      )}
                    </div>
                    <div className="h-1 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                      <div className="h-full bg-brand transition-all" style={{ width: `${todayPct}%` }} />
                    </div>
                  </div>

                  {/* Next milestone & last practiced */}
                  <div className="space-y-1 text-[11px] text-stone-500">
                    <p className="truncate">
                      <span className="font-medium text-stone-700 dark:text-stone-300">Next:</span>{' '}
                      {card.metrics.nextMilestone ? card.metrics.nextMilestone.title : 'Set a milestone inside workspace'}
                    </p>
                    <p className="flex items-center justify-between">
                      <span>
                        Last practiced:{' '}
                        <span className="font-mono-num text-stone-700 dark:text-stone-300">
                          {card.metrics.lastPracticedDate ? formatDate(card.metrics.lastPracticedDate) : 'Not yet'}
                        </span>
                      </span>
                      {card.metrics.dueCardsCount > 0 && (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          {card.metrics.dueCardsCount} due
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenLanguage(card.language)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 hover:bg-brand hover:border-brand hover:text-white px-3.5 py-2 text-xs font-medium text-stone-800 dark:text-stone-100 transition-colors"
                >
                  Open {card.language} workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
