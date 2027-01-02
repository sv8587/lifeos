import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, CalendarDays, LayoutGrid } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { SupportedLanguage } from '../lib/languageCurriculum';
import { LanguageAnalyticsPanel } from '../components/languages/LanguageAnalyticsPanel';
import { LanguageOverviewGrid } from '../components/languages/LanguageOverviewGrid';
import { LanguageWeeklyPlanner } from '../components/languages/LanguageWeeklyPlanner';
import { LanguageWorkspace } from '../components/languages/LanguageWorkspace';
import type { LanguageOverviewResponse } from '../components/languages/types';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

type HubView = 'overview' | 'planner' | 'analytics';

export const LanguagesView: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<HubView>('overview');
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage | null>(null);
  useSectionMotion(rootRef, [view, selectedLanguage]);
  const [overview, setOverview] = useState<LanguageOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await authFetch('/api/language-hub/overview');
      if (res.ok) {
        setOverview(await res.json());
      } else {
        setLoadError('Unable to load languages right now.');
      }
    } catch {
      setLoadError('Network hiccup while loading languages. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (selectedLanguage) {
    return (
      <LanguageWorkspace
        language={selectedLanguage}
        onBack={() => {
          setSelectedLanguage(null);
          loadOverview();
        }}
        onOverviewChanged={loadOverview}
      />
    );
  }

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="life-title text-[var(--text-primary)]">Languages</h1>
          <p className="life-subtitle mt-1">
            Dedicated roadmaps, spaced-repetition vocabulary, resources, and AI tutors for French, Tamil, Sanskrit, German, and Spanish.
          </p>
        </div>

        <div className="flex items-center rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
          {([
            { id: 'overview', label: 'Overview', icon: LayoutGrid },
            { id: 'planner', label: 'Weekly Planner', icon: CalendarDays },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {view === 'overview' &&
        (loading && !overview ? (
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-sm text-stone-500">
            Loading your five language workspaces...
          </div>
        ) : overview ? (
          <LanguageOverviewGrid
            data={overview}
            onOpenLanguage={(lang) => setSelectedLanguage(lang)}
            onRefresh={loadOverview}
          />
        ) : (
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-3">
            <p className="text-sm text-stone-500">{loadError || 'Unable to load languages right now.'}</p>
            <button
              type="button"
              onClick={loadOverview}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white"
            >
              Try again
            </button>
          </div>
        ))}

      {view === 'planner' && <LanguageWeeklyPlanner onUpdated={loadOverview} />}

      {view === 'analytics' && <LanguageAnalyticsPanel onOpenLanguage={(lang) => setSelectedLanguage(lang)} />}
    </div>
  );
};
