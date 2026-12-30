import React, { useState } from 'react';
import { CalendarCheck2, History, Sparkles } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { useAppStore } from '../../store/useAppStore';
import type { RoutineVersionEntry, WeeklyReviewRecord } from './routineTypes';

interface Props {
  weekStart: string;
  sundayPromptDue: boolean;
  reviews: WeeklyReviewRecord[];
  versionHistory: RoutineVersionEntry[];
  onReload: () => void;
}

export const SundayReviewPanel: React.FC<Props> = ({
  weekStart,
  sundayPromptDue,
  reviews,
  versionHistory,
  onReload,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [manageable, setManageable] = useState('');
  const [exhausting, setExhausting] = useState('');
  const [collegeWorkload, setCollegeWorkload] = useState('');
  const [skinHairScalp, setSkinHairScalp] = useState('');
  const [fitnessNotes, setFitnessNotes] = useState('');
  const [includeWeight, setIncludeWeight] = useState(false);
  const [optionalWeightKg, setOptionalWeightKg] = useState('');
  const [hobbiesNotes, setHobbiesNotes] = useState('');
  const [moodStressEnergy, setMoodStressEnergy] = useState('');
  const [nextWeekPriorities, setNextWeekPriorities] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const latestReview = reviews[0] || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const answers: Record<string, unknown> = {
        manageable: manageable.trim(),
        exhausting: exhausting.trim(),
        collegeWorkload: collegeWorkload.trim(),
        skinHairScalp: skinHairScalp.trim(),
        fitnessNotes: fitnessNotes.trim(),
        hobbiesNotes: hobbiesNotes.trim(),
        moodStressEnergy: moodStressEnergy.trim(),
        nextWeekPriorities: nextWeekPriorities.trim(),
      };
      if (includeWeight && optionalWeightKg.trim()) {
        answers['optionalWeightKg'] = Number(optionalWeightKg);
      }
      const res = await authFetch('/api/routine-engine/weekly-review', {
        method: 'POST',
        body: JSON.stringify({
          date: getTodayIsoIst(),
          weekStart,
          answers,
        }),
      });
      if (!res.ok) {
        pushToast('Could not save Sunday weekly review.', 'error');
        return;
      }
      const data = await res.json();
      const count = Array.isArray(data.createdSuggestions) ? data.createdSuggestions.length : 0;
      pushToast(
        count > 0
          ? `Weekly report ready with ${count} approval-gated suggestion(s).`
          : 'Weekly review saved and report updated.',
        'success',
      );
      setOptionalWeightKg('');
      onReload();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {sundayPromptDue && (
        <div className="rounded-xl border border-brand/30 bg-brand/5 px-4 py-3 flex items-center gap-2.5 text-xs">
          <Sparkles className="h-4 w-4 text-brand shrink-0" />
          <p className="text-stone-700 dark:text-stone-200">
            It’s Sunday — take 3 calm minutes to review week starting <span className="font-mono-num font-medium">{formatDate(weekStart)}</span>. Minimum-mode wins always count, and substantive adjustments wait for your approval.
          </p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3.5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <CalendarCheck2 className="h-4 w-4 text-brand" />
              Sunday Weekly Check-In
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Week of <span className="font-mono-num">{formatDate(weekStart)}</span> · Hybrid adaptation never auto-changes skincare products or actives.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">What felt manageable and supportive?</span>
            <textarea
              rows={2}
              value={manageable}
              onChange={(e) => setManageable(e.target.value)}
              placeholder="e.g. Short morning yoga and PM skincare felt easy"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">What felt exhausting or skipped often?</span>
            <textarea
              rows={2}
              value={exhausting}
              onChange={(e) => setExhausting(e.target.value)}
              placeholder="e.g. Heavy Thursday lab left little energy for strength"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">College workload / timetable changes next week</span>
            <input
              value={collegeWorkload}
              onChange={(e) => setCollegeWorkload(e.target.value)}
              placeholder="e.g. Quizzes on Tue/Thu, early 08:00 classes"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">Skin, hair & scalp observations</span>
            <input
              value={skinHairScalp}
              onChange={(e) => setSkinHairScalp(e.target.value)}
              placeholder="e.g. Dryness eased; flakes still present"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">Exercise, flexibility & strength feedback</span>
            <input
              value={fitnessNotes}
              onChange={(e) => setFitnessNotes(e.target.value)}
              placeholder="e.g. Hip mobility felt smoother; goblet squats steady"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">Kathak, reading & journaling reflection</span>
            <input
              value={hobbiesNotes}
              onChange={(e) => setHobbiesNotes(e.target.value)}
              placeholder="e.g. Loved Friday abhinaya practice, read 4 nights"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">Mood, stress & energy overall</span>
            <input
              value={moodStressEnergy}
              onChange={(e) => setMoodStressEnergy(e.target.value)}
              placeholder="e.g. Calm weekends, mid-week fatigue"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-stone-700 dark:text-stone-300">Next week’s top priorities (comma-separated)</span>
            <input
              value={nextWeekPriorities}
              onChange={(e) => setNextWeekPriorities(e.target.value)}
              placeholder="e.g. Keep daily yoga gentle, consistent sunscreen"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-stone-100 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
              <input
                type="checkbox"
                checked={includeWeight}
                onChange={(e) => setIncludeWeight(e.target.checked)}
              />
              Optionally log weight this week (kg)
            </label>
            {includeWeight && (
              <input
                type="number"
                step="0.1"
                min={25}
                max={250}
                value={optionalWeightKg}
                onChange={(e) => setOptionalWeightKg(e.target.value)}
                placeholder="e.g. 56.5"
                className="w-24 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 font-mono-num"
              />
            )}
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
          >
            {submitting ? 'Generating report...' : 'Submit Weekly Check-In'}
          </button>
        </div>
      </form>

      {/* Latest generated report */}
      {latestReview && latestReview.report && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Latest Weekly Report ({formatDate(latestReview.weekStart)})</h3>
            <span className="font-mono-num text-stone-500">
              {latestReview.report.completionPct}% consistency · {latestReview.report.minimumCount} minimum wins
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 space-y-1">
              <p className="font-semibold text-emerald-700 dark:text-emerald-300">What went well</p>
              {latestReview.report.improvements.length === 0 ? (
                <p className="text-stone-600 dark:text-stone-300">Log daily routines to see weekly wins here.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700 dark:text-stone-200">
                  {latestReview.report.improvements.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 space-y-1">
              <p className="font-semibold text-amber-700 dark:text-amber-300">Friction & recovery notes</p>
              {latestReview.report.difficulties.length === 0 ? (
                <p className="text-stone-600 dark:text-stone-300">No major friction patterns spotted this week.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-0.5 text-stone-700 dark:text-stone-200">
                  {latestReview.report.difficulties.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {latestReview.report.upcomingPriorities.length > 0 && (
            <div className="space-y-1">
              <p className="font-medium text-stone-700 dark:text-stone-300">Upcoming week priorities</p>
              <div className="flex flex-wrap gap-1.5">
                {latestReview.report.upcomingPriorities.map((pr, idx) => (
                  <span key={idx} className="rounded-lg bg-stone-100 dark:bg-stone-800 px-2.5 py-1 text-[11px]">
                    {pr}
                  </span>
                ))}
              </div>
            </div>
          )}

          {latestReview.report.disclaimer && (
            <p className="text-[11px] text-stone-500 pt-1">{latestReview.report.disclaimer}</p>
          )}
        </div>
      )}

      {/* Version History */}
      {versionHistory.length > 0 && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2 text-xs">
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <History className="h-4 w-4 text-brand" /> Routine Adaptation History
          </h3>
          <ul className="divide-y divide-stone-100 dark:divide-stone-800 max-h-56 overflow-y-auto">
            {versionHistory.map((h) => (
              <li key={h.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <p className="text-stone-800 dark:text-stone-200">{h.summary}</p>
                  <p className="text-[11px] text-stone-500 capitalize">{h.changeType.replace(/_/g, ' ')} · {h.domain}</p>
                </div>
                <span className="font-mono-num text-[11px] text-stone-400 shrink-0">{formatDate(h.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
