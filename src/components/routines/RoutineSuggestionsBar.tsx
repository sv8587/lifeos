import React from 'react';
import { Check, Lightbulb, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';

export interface RoutineSuggestion {
  id: string;
  domain: string;
  feedbackType: string;
  message: string;
  suggestionText: string;
  status: string;
  proposedChange?: Record<string, unknown> | null;
}

const ENGINE_ACTIONS = new Set([
  'reduce_domain_duration',
  'gentle_fitness_progression',
  'flag_minimum_skincare',
  'note_derm_review',
]);

interface Props {
  suggestions: RoutineSuggestion[];
  onReload: () => void;
}

export const RoutineSuggestionsBar: React.FC<Props> = ({ suggestions, onReload }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const pending = suggestions.filter((s) => s.status === 'pending');
  if (pending.length === 0) return null;

  const resolve = async (suggestion: RoutineSuggestion, decision: 'approve' | 'dismiss') => {
    const action = typeof suggestion.proposedChange?.['action'] === 'string'
      ? suggestion.proposedChange['action']
      : '';
    const base = ENGINE_ACTIONS.has(action)
      ? `/api/routine-engine/suggestions/${suggestion.id}/resolve`
      : `/api/routines/suggestions/${suggestion.id}/resolve`;
    const res = await authFetch(base, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      pushToast(decision === 'approve' ? 'Routine adjustment applied.' : 'Suggestion dismissed.', 'info');
      onReload();
    } else {
      pushToast('Could not update suggestion.', 'error');
    }
  };

  return (
    <div className="space-y-2">
      {pending.map((s) => (
        <div
          key={s.id}
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs"
        >
          <div className="space-y-0.5">
            <p className="font-semibold text-amber-500 flex items-center gap-1.5 capitalize">
              <Lightbulb className="h-3.5 w-3.5" /> Adaptive {s.domain} suggestion
            </p>
            <p className="text-stone-700 dark:text-stone-200">{s.message} {s.suggestionText}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => resolve(s, 'approve')}
              className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-white font-medium"
            >
              <Check className="h-3 w-3" /> Apply
            </button>
            <button
              type="button"
              onClick={() => resolve(s, 'dismiss')}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-stone-600 dark:text-stone-300"
            >
              <X className="h-3 w-3" /> Dismiss
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
