import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Info,
  Link2,
  PenLine,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import type { SupportedLanguage } from '../../lib/languageCurriculum';
import { FrenchDashboard } from './FrenchDashboard';
import type { LanguageWorkspaceResponse, LessonProgressRecord } from './types';
import { formatDate, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';

type TabId = 'overview' | 'roadmap' | 'vocabulary' | 'duolingo' | 'resources' | 'tutor';
type TutorMode = 'explain' | 'exercise' | 'correct' | 'quiz' | 'conversation' | 'pronunciation' | 'translation';

interface GeneratedExercise {
  title: string;
  explanation: string;
  items: Array<{ term: string; translation: string; pronunciation: string; exampleSentence?: string }>;
  quizQuestion: string;
  quizAnswer: string;
  accuracyNote: string;
}

const TUTOR_MODES: Array<{ id: TutorMode; label: string; placeholder: string }> = [
  { id: 'explain', label: 'Explain grammar', placeholder: 'Ask about a grammar rule, tense, or particle...' },
  { id: 'exercise', label: 'Generate exercise', placeholder: 'What topic or skill should I build a drill for?' },
  { id: 'correct', label: 'Correct writing', placeholder: 'Paste sentences for gentle correction and feedback...' },
  { id: 'quiz', label: 'Mini quiz', placeholder: 'Topic for a 4-question quiz...' },
  { id: 'conversation', label: 'Conversation', placeholder: 'Start a dialogue (e.g., ordering food, introducing yourself)...' },
  { id: 'pronunciation', label: 'Pronunciation', placeholder: 'Paste a word or phrase to break down sounds...' },
  { id: 'translation', label: 'Translation', placeholder: 'Enter a phrase to translate and explain nuance...' },
];

interface Props {
  language: SupportedLanguage;
  onBack: () => void;
  onOverviewChanged: () => void;
}

export const LanguageWorkspace: React.FC<Props> = ({ language, onBack, onOverviewChanged }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [data, setData] = useState<LanguageWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('overview');

  // Settings draft
  const [levelDraft, setLevelDraft] = useState('');
  const [dailyDraft, setDailyDraft] = useState('20');
  const [weeklyDraft, setWeeklyDraft] = useState('140');
  const [priorityDraft, setPriorityDraft] = useState('normal');

  // Practice form
  const [pracDate, setPracDate] = useState(getTodayIsoIst());
  const [pracSkill, setPracSkill] = useState('vocabulary');
  const [pracDuration, setPracDuration] = useState('20');
  const [pracScore, setPracScore] = useState('');
  const [pracNotes, setPracNotes] = useState('');

  // Quiz form
  const [quizTopic, setQuizTopic] = useState('');
  const [quizSkill, setQuizSkill] = useState('quiz');
  const [quizScore, setQuizScore] = useState('');
  const [quizMax, setQuizMax] = useState('10');

  // Milestone form
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  const [msCalendar, setMsCalendar] = useState(true);

  // Roadmap state
  const [expandedLevels, setExpandedLevels] = useState<Record<string, boolean>>({});
  const [roadmapStatusFilter, setRoadmapStatusFilter] = useState('all');
  const [tamilTrackFilter, setTamilTrackFilter] = useState('all');

  // Vocab form
  const [vTerm, setVTerm] = useState('');
  const [vTranslation, setVTranslation] = useState('');
  const [vPron, setVPron] = useState('');
  const [vDiff, setVDiff] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [vExample, setVExample] = useState('');
  const [vNotes, setVNotes] = useState('');
  const [showReviewAnswer, setShowReviewAnswer] = useState(false);

  // Duolingo state
  const [duoUsername, setDuoUsername] = useState('');
  const [duoProfileUrl, setDuoProfileUrl] = useState('');
  const [duoUnit, setDuoUnit] = useState('');
  const [duoLogDate, setDuoLogDate] = useState(getTodayIsoIst());
  const [duoLogMins, setDuoLogMins] = useState('15');
  const [duoLogXp, setDuoLogXp] = useState('');
  const [duoLogLessons, setDuoLogLessons] = useState('1');
  const [duoLogUnits, setDuoLogUnits] = useState('');
  const [duoLogScore, setDuoLogScore] = useState('');
  const [duoLogNotes, setDuoLogNotes] = useState('');

  // Resource form
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resCat, setResCat] = useState('course');

  // AI Tutor + quick exercise generator
  const [tutorMode, setTutorMode] = useState<TutorMode>('explain');
  const [tutorInput, setTutorInput] = useState('');
  const [tutorSending, setTutorSending] = useState(false);
  const [genSkill, setGenSkill] = useState('phrases');
  const [genTopic, setGenTopic] = useState('everyday conversation');
  const [genLoading, setGenLoading] = useState(false);
  const [exercise, setExercise] = useState<GeneratedExercise | null>(null);
  const [revealExAns, setRevealExAns] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await authFetch(`/api/language-hub/workspace/${encodeURIComponent(language)}`);
      if (!res.ok) {
        setLoadError(`Could not load ${language} workspace.`);
        return;
      }
      const json = (await res.json()) as LanguageWorkspaceResponse;
      setData(json);
      setLevelDraft(json.track.currentLevel);
      setDailyDraft(String(json.track.dailyGoalMinutes));
      setWeeklyDraft(String(json.track.weeklyTargetMinutes));
      setPriorityDraft(json.track.priority);
      setDuoUsername(json.duolingoIntegration?.accountUsername || '');
      setDuoProfileUrl(json.duolingoIntegration?.profileUrl || '');
      setDuoUnit(String((json.duolingoIntegration?.metadata as Record<string, unknown> | undefined)?.currentUnit || ''));
      setExpandedLevels((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const firstCode = json.curriculum.levels[0]?.code;
        return firstCode ? { [firstCode]: true } : {};
      });
    } catch {
      setLoadError(`Connection hiccup loading ${language}. Please try again.`);
    } finally {
      setLoading(false);
    }
  }, [language]);

  useEffect(() => {
    setExpandedLevels({});
    setExercise(null);
    setTab('overview');
    loadWorkspace();
  }, [language, loadWorkspace]);

  const refreshAll = async () => {
    await loadWorkspace();
    onOverviewChanged();
  };

  if (loading && !data) {
    return (
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-sm text-stone-500">
        Loading {language} workspace...
      </div>
    );
  }
  if (!data) {
    return (
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-3">
        <p className="text-sm text-stone-500">{loadError || `Unable to load ${language} workspace.`}</p>
        <div className="flex items-center justify-center gap-2">
          <button type="button" onClick={loadWorkspace} className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">
            Try again
          </button>
          <button type="button" onClick={onBack} className="rounded-lg border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs text-stone-600 dark:text-stone-300">
            Back
          </button>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'overview', label: 'Overview & Log' },
    { id: 'roadmap', label: 'Roadmap' },
    { id: 'vocabulary', label: `Vocabulary (${data.metrics.vocabTotal})` },
    ...(data.hasDuolingo ? [{ id: 'duolingo' as TabId, label: 'Duolingo' }] : []),
    { id: 'resources', label: 'Resources' },
    { id: 'tutor', label: 'AI Tutor' },
  ];

  const progressMap = new Map<string, LessonProgressRecord>();
  for (const p of data.lessonProgress) progressMap.set(p.lessonKey, p);
  const dueCards = data.vocabulary.filter((c) => c.isDue);
  const activeReviewCard = dueCards[0] ?? null;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/language-hub/tracks/${data.track.id}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({
        currentLevel: levelDraft,
        dailyGoalMinutes: Number(dailyDraft),
        weeklyTargetMinutes: Number(weeklyDraft),
        priority: priorityDraft,
      }),
    });
    if (res.ok) {
      pushToast(`${language} targets saved.`, 'success');
      refreshAll();
    } else {
      pushToast('Could not save settings.', 'error');
    }
  };

  const handleLogPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/practice', {
      method: 'POST',
      body: JSON.stringify({
        language,
        date: pracDate,
        skill: pracSkill,
        durationMinutes: Number(pracDuration || 20),
        score: pracScore.trim(),
        notes: pracNotes.trim(),
      }),
    });
    if (res.ok) {
      setPracScore('');
      setPracNotes('');
      pushToast('Practice session logged.', 'success');
      refreshAll();
    } else {
      pushToast('Failed to log practice.', 'error');
    }
  };

  const handleLogQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/quizzes', {
      method: 'POST',
      body: JSON.stringify({
        language,
        topic: quizTopic.trim(),
        skill: quizSkill,
        score: Number(quizScore),
        maxScore: Number(quizMax),
        attemptedDate: pracDate,
      }),
    });
    if (res.ok) {
      setQuizTopic('');
      setQuizScore('');
      pushToast('Quiz score recorded.', 'success');
      refreshAll();
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast(err.error || 'Could not save quiz score.', 'error');
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/milestones', {
      method: 'POST',
      body: JSON.stringify({
        language,
        title: msTitle.trim(),
        targetDate: msDate || null,
        addToCalendar: Boolean(msCalendar && msDate),
      }),
    });
    if (res.ok) {
      setMsTitle('');
      setMsDate('');
      pushToast(msCalendar && msDate ? 'Milestone created and added to Calendar.' : 'Milestone created.', 'success');
      refreshAll();
    }
  };

  const updateLessonStatus = async (lessonKey: string, status: LessonProgressRecord['status'], score?: number | null) => {
    const existing = progressMap.get(lessonKey);
    const res = await authFetch(`/api/language-hub/lessons/${encodeURIComponent(lessonKey)}`, {
      method: 'PUT',
      body: JSON.stringify({
        language,
        status,
        score: score !== undefined ? score : existing?.score ?? null,
        notes: existing?.notes ?? '',
      }),
    });
    if (res.ok) {
      refreshAll();
    } else {
      pushToast('Could not update lesson status.', 'error');
    }
  };

  const handleAddVocab = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/vocabulary', {
      method: 'POST',
      body: JSON.stringify({
        language,
        term: vTerm.trim(),
        translation: vTranslation.trim(),
        pronunciation: vPron.trim(),
        difficulty: vDiff,
        exampleSentence: vExample.trim(),
        notes: vNotes.trim(),
      }),
    });
    if (res.ok) {
      setVTerm('');
      setVTranslation('');
      setVPron('');
      setVExample('');
      setVNotes('');
      pushToast('Flashcard added to deck.', 'success');
      refreshAll();
    }
  };

  const handleReviewCard = async (cardId: string, rating: 'again' | 'hard' | 'good' | 'easy') => {
    const res = await authFetch(`/api/language-hub/vocabulary/${cardId}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    });
    if (res.ok) {
      setShowReviewAnswer(false);
      refreshAll();
    }
  };

  const handleSaveDuolingoLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/duolingo/link', {
      method: 'POST',
      body: JSON.stringify({
        language,
        accountUsername: duoUsername.trim(),
        profileUrl: duoProfileUrl.trim(),
        currentUnit: duoUnit.trim(),
      }),
    });
    if (res.ok) {
      pushToast('Duolingo shortcut saved.', 'success');
      refreshAll();
    }
  };

  const handleLogDuolingoSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/duolingo/logs', {
      method: 'POST',
      body: JSON.stringify({
        language,
        practiceDate: duoLogDate,
        durationMinutes: Number(duoLogMins || 15),
        xpEarned: duoLogXp === '' ? 0 : Number(duoLogXp),
        lessonsCompleted: duoLogLessons === '' ? 0 : Number(duoLogLessons),
        unitsCovered: duoLogUnits.trim(),
        duolingoScore: duoLogScore === '' ? null : Number(duoLogScore),
        notes: duoLogNotes.trim(),
      }),
    });
    if (res.ok) {
      setDuoLogXp('');
      setDuoLogUnits('');
      setDuoLogNotes('');
      pushToast('Manual Duolingo session logged.', 'success');
      refreshAll();
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/language-hub/resources', {
      method: 'POST',
      body: JSON.stringify({
        language,
        title: resTitle.trim(),
        url: resUrl.trim(),
        description: resDesc.trim(),
        category: resCat,
        isCurrentlyUsing: true,
      }),
    });
    if (res.ok) {
      setResTitle('');
      setResUrl('');
      setResDesc('');
      pushToast('Resource added.', 'success');
      refreshAll();
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast(err.error || 'Could not add resource.', 'error');
    }
  };

  const handleTutorSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutorInput.trim() || tutorSending) return;
    setTutorSending(true);
    try {
      const res = await authFetch(`/api/language-hub/tutor/${encodeURIComponent(language)}`, {
        method: 'POST',
        body: JSON.stringify({ mode: tutorMode, message: tutorInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Tutor unavailable');
      setTutorInput('');
      await loadWorkspace();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not reach AI tutor.', 'error');
    } finally {
      setTutorSending(false);
    }
  };

  const handleGenerateExercise = async () => {
    setGenLoading(true);
    setRevealExAns(false);
    try {
      const res = await authFetch('/api/ai/language-practice', {
        method: 'POST',
        body: JSON.stringify({
          language,
          level: data.track.currentLevel,
          skill: genSkill,
          topic: genTopic,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI unavailable');
      setExercise(json.exercise);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not generate exercise.', 'error');
    } finally {
      setGenLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Languages
          </button>
          <div>
            <h1 className="font-display text-2xl font-medium tracking-tight text-[var(--text-primary)] flex items-center gap-2">
              <span className="font-mono-num text-[11px] font-sans px-2 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                {data.flag}
              </span>
              {data.language}
              <span className="font-sans text-sm font-normal text-[var(--text-muted)]">{data.nativeName}</span>
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              {data.frameworkLabel} · Current: {data.track.currentLevel} · Streak:{' '}
              <span className="font-mono-num">{data.metrics.streakDays}d</span>
            </p>
          </div>
        </div>
        <div className="text-right font-mono-num text-xs text-stone-600 dark:text-stone-400">
          <span className="text-lg font-semibold text-stone-900 dark:text-stone-100 mr-1.5">
            {data.metrics.overallProgressPct}%
          </span>
          overall progress
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-stone-200 dark:border-stone-800">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
              tab === t.id
                ? 'border-brand text-brand'
                : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW & LOG */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Total Hours</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">{data.metrics.totalHours}h</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">This Week</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">{data.metrics.weeklyMinutes}m</p>
              <p className="text-[10px] text-stone-400">Target {data.track.weeklyTargetMinutes}m</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Lessons Done</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">
                {data.metrics.lessonsCompleted}/{data.metrics.lessonsTotal}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Vocab Mastered</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">
                {data.metrics.vocabMastered}/{data.metrics.vocabTotal}
              </p>
              <p className="text-[10px] text-stone-400">{data.metrics.dueCardsCount} due today</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Quiz Average</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">
                {data.metrics.avgQuizPct !== null ? `${data.metrics.avgQuizPct}%` : '—'}
              </p>
              <p className="text-[10px] text-stone-400">{data.metrics.quizzesCount} attempts</p>
            </div>
          </div>

          {/* Tamil 4-Skill Tracks */}
          {language === 'Tamil' && data.metrics.tamilTrackBreakdown.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Tamil Skill Tracks</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {data.metrics.tamilTrackBreakdown.map((tr) => (
                  <div key={tr.name} className="rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-100 dark:border-stone-800 p-3 space-y-1.5">
                    <div className="flex justify-between text-xs font-medium">
                      <span>{tr.name}</span>
                      <span className="font-mono-num text-stone-500">{tr.completed}/{tr.total}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                      <div className="h-full bg-amber-600" style={{ width: `${tr.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Preserve existing FrenchDashboard inside French workspace */}
          {language === 'French' && <FrenchDashboard onDataChanged={refreshAll} />}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Level & Goal Settings */}
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-5 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold">Level & targets</h3>
              <div className="space-y-2 text-xs">
                <label className="block">
                  <span className="text-stone-500">Current level ({data.framework === 'CEFR' ? 'CEFR' : 'Custom'})</span>
                  <select
                    value={levelDraft}
                    onChange={(e) => setLevelDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  >
                    {!data.levelOptions.includes(levelDraft) && levelDraft && (
                      <option value={levelDraft}>{levelDraft}</option>
                    )}
                    {data.levelOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-stone-500">Daily target (min)</span>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={dailyDraft}
                      onChange={(e) => setDailyDraft(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-stone-500">Weekly target (min)</span>
                    <input
                      type="number"
                      min={15}
                      max={2100}
                      value={weeklyDraft}
                      onChange={(e) => setWeeklyDraft(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="text-stone-500">Priority</span>
                  <select
                    value={priorityDraft}
                    onChange={(e) => setPriorityDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  >
                    <option value="high">High priority</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                    <option value="paused">Paused</option>
                  </select>
                </label>
              </div>
              <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">
                Save targets
              </button>
            </form>

            {/* Quick Practice Logger */}
            <form
              onSubmit={handleLogPractice}
              className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold">Log practice session</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <DateInput
                  value={pracDate}
                  onChange={setPracDate}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num"
                />
                <select
                  value={pracSkill}
                  onChange={(e) => setPracSkill(e.target.value)}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                >
                  <option value="vocabulary">Vocabulary</option>
                  <option value="grammar">Grammar</option>
                  <option value="reading">Reading</option>
                  <option value="writing">Writing</option>
                  <option value="listening">Listening</option>
                  <option value="speaking">Speaking</option>
                  <option value="pronunciation">Pronunciation</option>
                  <option value="revision">Revision</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={pracDuration}
                  onChange={(e) => setPracDuration(e.target.value)}
                  placeholder="Minutes"
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input
                  value={pracScore}
                  onChange={(e) => setPracScore(e.target.value)}
                  placeholder="Score (optional)"
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                />
                <input
                  value={pracNotes}
                  onChange={(e) => setPracNotes(e.target.value)}
                  placeholder="What did you practice?"
                  className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                />
              </div>
              <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">
                Log session
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Milestones */}
            <div className="lg:col-span-6 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Milestones</h3>
              <form onSubmit={handleAddMilestone} className="space-y-2 text-xs">
                <input
                  required
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="e.g., Finish Level 1 script reading"
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <DateInput
                    value={msDate}
                    onChange={setMsDate}
                    className="w-36 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 font-mono-num"
                  />
                  <label className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                    <input type="checkbox" checked={msCalendar} onChange={(e) => setMsCalendar(e.target.checked)} />
                    <CalendarPlus className="h-3.5 w-3.5" /> Add to Calendar
                  </label>
                  <button type="submit" className="ml-auto rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-3 py-1.5 font-medium">
                    Add
                  </button>
                </div>
              </form>
              {data.milestones.length === 0 ? (
                <p className="text-xs text-stone-500">No custom milestones yet.</p>
              ) : (
                <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                  {data.milestones.map((m) => (
                    <li key={m.id} className="py-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/language-hub/milestones/${m.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ completed: !m.completed }),
                          });
                          refreshAll();
                        }}
                        className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          m.completed ? 'bg-brand border-brand text-white' : 'border-stone-300 dark:border-stone-600 text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <span className={m.completed ? 'line-through text-stone-400' : 'text-stone-800 dark:text-stone-200'}>
                        {m.title}
                      </span>
                      {m.targetDate && <span className="ml-auto font-mono-num text-[11px] text-stone-400">{formatDate(m.targetDate)}</span>}
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/language-hub/milestones/${m.id}`, { method: 'DELETE' });
                          refreshAll();
                        }}
                        className="text-stone-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Quiz Logger & History */}
            <div className="lg:col-span-6 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Quiz & assessment scores</h3>
              <form onSubmit={handleLogQuiz} className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <input
                  required
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                  placeholder="Topic"
                  className="col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
                <input
                  required
                  type="number"
                  min={0}
                  value={quizScore}
                  onChange={(e) => setQuizScore(e.target.value)}
                  placeholder="Score"
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num"
                />
                <input
                  required
                  type="number"
                  min={1}
                  value={quizMax}
                  onChange={(e) => setQuizMax(e.target.value)}
                  placeholder="Max"
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num"
                />
                <select
                  value={quizSkill}
                  onChange={(e) => setQuizSkill(e.target.value)}
                  className="col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                >
                  <option value="quiz">General quiz</option>
                  <option value="vocabulary">Vocabulary</option>
                  <option value="grammar">Grammar</option>
                  <option value="listening">Listening</option>
                  <option value="reading">Reading</option>
                </select>
                <button type="submit" className="col-span-2 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-3 py-2 font-medium">
                  Save score
                </button>
              </form>
              {data.quizzes.length > 0 && (
                <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                  {data.quizzes.slice(0, 6).map((q) => (
                    <li key={q.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-stone-800 dark:text-stone-200">{q.topic}</p>
                        <p className="text-[11px] text-stone-500">{formatDate(q.attemptedDate)} · {q.skill}</p>
                      </div>
                      <div className="flex items-center gap-2 font-mono-num">
                        <span>{q.score}/{q.maxScore}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await authFetch(`/api/language-hub/quizzes/${q.id}`, { method: 'DELETE' });
                            refreshAll();
                          }}
                          className="text-stone-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Recent general practice logs */}
          {data.practices.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-2.5">
              <h3 className="text-sm font-semibold">Recent practice sessions</h3>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {data.practices.slice(0, 10).map((p) => (
                  <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-stone-800 dark:text-stone-200 capitalize">
                        {p.skill} <span className="font-mono-num text-stone-500 font-normal">· {p.durationMinutes} min</span>
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {formatDate(p.date)}{p.score ? ` · Score: ${p.score}` : ''}{p.notes ? ` · ${p.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/language-hub/practice/${p.id}`, { method: 'DELETE' });
                        refreshAll();
                      }}
                      className="text-stone-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TAB: ROADMAP */}
      {tab === 'roadmap' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-stone-500">
              {data.frameworkLabel} · {data.metrics.lessonsCompleted} of {data.metrics.lessonsTotal} completed
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={roadmapStatusFilter}
                onChange={(e) => setRoadmapStatusFilter(e.target.value)}
                className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5"
              >
                <option value="all">All statuses</option>
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="needs_revision">Needs revision</option>
              </select>
              {language === 'Tamil' && data.curriculum.skillTracks && (
                <select
                  value={tamilTrackFilter}
                  onChange={(e) => setTamilTrackFilter(e.target.value)}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5"
                >
                  <option value="all">All Tamil tracks</option>
                  {data.curriculum.skillTracks.map((tr) => (
                    <option key={tr} value={tr}>{tr}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {data.curriculum.levels.map((level) => {
              const allLevelLessons = level.units.flatMap((u) => u.lessons);
              const levelDone = allLevelLessons.filter((l) => progressMap.get(l.key)?.status === 'completed').length;
              const isOpen = Boolean(expandedLevels[level.code]);

              return (
                <div
                  key={level.code}
                  className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedLevels((prev) => ({ ...prev, [level.code]: !prev[level.code] }))}
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-stone-50 dark:hover:bg-stone-800/40"
                  >
                    <div className="flex items-center gap-2.5">
                      {isOpen ? <ChevronDown className="h-4 w-4 text-stone-400" /> : <ChevronRight className="h-4 w-4 text-stone-400" />}
                      <div>
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-50">{level.label}</p>
                        <p className="text-xs text-stone-500">{level.description}</p>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-stone-600 dark:text-stone-400 shrink-0 ml-3">
                      {levelDone}/{allLevelLessons.length}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 pt-1 border-t border-stone-100 dark:border-stone-800 space-y-4">
                      {level.units.map((unit) => {
                        const filteredLessons = unit.lessons.filter((lesson) => {
                          const st = progressMap.get(lesson.key)?.status || 'not_started';
                          if (roadmapStatusFilter !== 'all' && st !== roadmapStatusFilter) return false;
                          if (tamilTrackFilter !== 'all' && lesson.trackLabel !== tamilTrackFilter) return false;
                          return true;
                        });
                        if (filteredLessons.length === 0) return null;

                        return (
                          <div key={unit.key} className="space-y-2.5">
                            <div>
                              <h4 className="text-xs font-semibold text-stone-800 dark:text-stone-200">{unit.title}</h4>
                              <p className="text-[11px] text-stone-500">{unit.summary}</p>
                            </div>
                            <div className="space-y-2">
                              {filteredLessons.map((lesson) => {
                                const prog = progressMap.get(lesson.key);
                                const status = prog?.status || 'not_started';
                                return (
                                  <div
                                    key={lesson.key}
                                    className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3.5 space-y-2 text-xs"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div>
                                        <p className="font-medium text-stone-900 dark:text-stone-100">
                                          {lesson.title}
                                        </p>
                                        <p className="text-[11px] text-stone-500 mt-0.5 capitalize">
                                          {lesson.skillType}
                                          {lesson.trackLabel ? ` · ${lesson.trackLabel}` : ''}
                                        </p>
                                      </div>
                                      <select
                                        value={status}
                                        onChange={(e) =>
                                          updateLessonStatus(lesson.key, e.target.value as LessonProgressRecord['status'])
                                        }
                                        className="rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1 text-[11px] font-medium"
                                      >
                                        <option value="not_started">Not started</option>
                                        <option value="in_progress">In progress</option>
                                        <option value="completed">Completed</option>
                                        <option value="needs_revision">Needs revision</option>
                                      </select>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-stone-600 dark:text-stone-400">
                                      <p><span className="font-medium text-stone-700 dark:text-stone-300">Topics:</span> {lesson.topics.join(', ')}</p>
                                      <p><span className="font-medium text-stone-700 dark:text-stone-300">Vocab focus:</span> {lesson.vocabularyFocus.join(', ')}</p>
                                      <p><span className="font-medium text-stone-700 dark:text-stone-300">Grammar:</span> {lesson.grammarFocus.join(', ')}</p>
                                      <p><span className="font-medium text-stone-700 dark:text-stone-300">Done when:</span> {lesson.completionCriteria}</p>
                                    </div>
                                    <p className="text-[11px] text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded px-2.5 py-1.5">
                                      <span className="font-medium">Practice activity:</span> {lesson.exercisePrompt}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: VOCABULARY & SRS */}
      {tab === 'vocabulary' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            {/* Due review focus box */}
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Spaced-repetition review</h3>
                <span className="font-mono-num text-xs text-stone-500">{dueCards.length} due</span>
              </div>
              {activeReviewCard ? (
                <div className="space-y-3 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4">
                  <p className="text-lg font-semibold text-stone-900 dark:text-stone-50">{activeReviewCard.term}</p>
                  {activeReviewCard.pronunciation && (
                    <p className="text-xs text-stone-500">{activeReviewCard.pronunciation}</p>
                  )}
                  {showReviewAnswer ? (
                    <div className="space-y-1.5 pt-2 border-t border-stone-200 dark:border-stone-800">
                      <p className="text-sm font-medium text-brand">{activeReviewCard.translation}</p>
                      {activeReviewCard.exampleSentence && (
                        <p className="text-xs text-stone-600 dark:text-stone-400">{activeReviewCard.exampleSentence}</p>
                      )}
                      {activeReviewCard.notes && (
                        <p className="text-[11px] text-stone-500">{activeReviewCard.notes}</p>
                      )}
                      <div className="grid grid-cols-4 gap-1.5 pt-2">
                        {([
                          { id: 'again', label: 'Again', cls: 'border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300' },
                          { id: 'hard', label: 'Hard', cls: 'border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300' },
                          { id: 'good', label: 'Good', cls: 'border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300' },
                          { id: 'easy', label: 'Easy', cls: 'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300' },
                        ] as const).map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => handleReviewCard(activeReviewCard.id, btn.id)}
                            className={`rounded-lg border px-2 py-1.5 text-xs font-medium ${btn.cls}`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowReviewAnswer(true)}
                      className="w-full rounded-lg bg-brand py-2 text-xs font-medium text-white"
                    >
                      Reveal answer
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-stone-500">All caught up! No cards due for {language} today.</p>
              )}
            </div>

            {/* Add card form */}
            <form
              onSubmit={handleAddVocab}
              className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-2.5 text-xs"
            >
              <h3 className="text-sm font-semibold">Add {language} card</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  required
                  value={vTerm}
                  onChange={(e) => setVTerm(e.target.value)}
                  placeholder={`${language} word / phrase`}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
                <input
                  required
                  value={vTranslation}
                  onChange={(e) => setVTranslation(e.target.value)}
                  placeholder="English meaning"
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={vPron}
                  onChange={(e) => setVPron(e.target.value)}
                  placeholder="Pronunciation / transliteration"
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
                <select
                  value={vDiff}
                  onChange={(e) => setVDiff(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <input
                value={vExample}
                onChange={(e) => setVExample(e.target.value)}
                placeholder="Example sentence (optional)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <input
                value={vNotes}
                onChange={(e) => setVNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <button type="submit" className="w-full rounded-lg bg-brand py-2 font-medium text-white">
                Add to {language} deck
              </button>
            </form>
          </div>

          {/* Full deck list */}
          <div className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold">
              {language} deck ({data.vocabulary.length}) · {data.metrics.vocabMastered} mastered
            </h3>
            {data.vocabulary.length === 0 ? (
              <p className="text-xs text-stone-500">No vocabulary cards in {language} yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs max-h-[540px] overflow-y-auto">
                {data.vocabulary.map((card) => (
                  <li key={card.id} className="py-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-stone-900 dark:text-stone-100">
                          {card.term} <span className="text-stone-400 font-normal">— {card.translation}</span>
                        </p>
                        {card.pronunciation && <p className="text-[11px] text-stone-500">{card.pronunciation}</p>}
                        {card.exampleSentence && <p className="text-[11px] text-stone-400">{card.exampleSentence}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-[10px] text-stone-400">
                          {card.isMastered ? 'Mastered' : `Next: ${formatDate(card.nextReviewDate)}`}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await authFetch(`/api/language-hub/vocabulary/${card.id}`, { method: 'DELETE' });
                            refreshAll();
                          }}
                          className="text-stone-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB: DUOLINGO (FR / DE / ES) */}
      {tab === 'duolingo' && data.hasDuolingo && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 text-xs text-stone-600 dark:text-stone-400">
            <Info className="h-4 w-4 text-brand shrink-0 mt-0.5" />
            <p>
              <strong>Honest companion mode:</strong> Duolingo does not provide an official public third-party API or OAuth. LifeOS never asks for your password or scrapes private pages. All XP, lessons, and Duolingo Scores below are clearly marked as <strong>Manual log</strong> or <strong>User import</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Link shortcut card */}
            <form
              onSubmit={handleSaveDuolingoLink}
              className="lg:col-span-5 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Duolingo {language}</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-[11px] font-medium text-stone-700 dark:text-stone-300">
                  <Link2 className="h-3 w-3" />
                  {data.duolingoLinked ? 'Linked shortcut' : 'Not linked'}
                </span>
              </div>
              {data.duolingoCourseUrl && (
                <a
                  href={data.duolingoCourseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-brand/30 bg-brand/5 text-brand py-2 font-medium hover:bg-brand/10"
                >
                  Open official {language} course <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <input
                value={duoUsername}
                onChange={(e) => setDuoUsername(e.target.value)}
                placeholder="Duolingo username (optional, no password)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <input
                value={duoProfileUrl}
                onChange={(e) => setDuoProfileUrl(e.target.value)}
                placeholder="Public profile URL (optional)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <input
                value={duoUnit}
                onChange={(e) => setDuoUnit(e.target.value)}
                placeholder="Current section / unit (e.g., Section 2, Unit 4)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
              <div className="flex items-center gap-2">
                <button type="submit" className="rounded-lg bg-brand px-4 py-2 font-medium text-white">
                  Save shortcut
                </button>
                {data.duolingoLinked && (
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/language-hub/duolingo/link/${language}`, { method: 'DELETE' });
                      pushToast('Duolingo shortcut removed.', 'info');
                      refreshAll();
                    }}
                    className="text-stone-500 hover:text-red-500 px-2 py-1"
                  >
                    Remove
                  </button>
                )}
              </div>
            </form>

            {/* Manual session logger */}
            <form
              onSubmit={handleLogDuolingoSession}
              className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold">Log Duolingo {language} session (manual)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <DateInput value={duoLogDate} onChange={setDuoLogDate} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num" />
                <input type="number" min={1} max={360} value={duoLogMins} onChange={(e) => setDuoLogMins(e.target.value)} placeholder="Minutes" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num" />
                <input type="number" min={0} value={duoLogXp} onChange={(e) => setDuoLogXp(e.target.value)} placeholder="XP earned" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num" />
                <input type="number" min={0} value={duoLogLessons} onChange={(e) => setDuoLogLessons(e.target.value)} placeholder="Lessons" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 font-mono-num" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={duoLogUnits} onChange={(e) => setDuoLogUnits(e.target.value)} placeholder="Unit / skill covered" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
                <input type="number" min={0} max={160} value={duoLogScore} onChange={(e) => setDuoLogScore(e.target.value)} placeholder="Duolingo Score (opt)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 font-mono-num" />
              </div>
              <input value={duoLogNotes} onChange={(e) => setDuoLogNotes(e.target.value)} placeholder="Notes (optional)" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
              <button type="submit" className="rounded-lg bg-brand px-4 py-2 font-medium text-white">
                Log session
              </button>
            </form>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Logged XP</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">{data.duolingoStats.totalXp.toLocaleString()}</p>
              <p className="text-[10px] text-stone-400">Manually entered</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Lessons logged</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">{data.duolingoStats.totalLessons}</p>
              <p className="text-[10px] text-stone-400">{data.duolingoStats.totalSessions} sessions</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Time logged</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">{data.duolingoStats.totalMinutes} min</p>
              <p className="text-[10px] text-stone-400">Last: {data.duolingoStats.lastLogDate ? formatDate(data.duolingoStats.lastLogDate) : '—'}</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-[11px] text-stone-500">Duolingo Score</p>
              <p className="font-mono-num text-xl font-semibold mt-0.5">
                {data.duolingoStats.latestDuolingoScore !== null ? data.duolingoStats.latestDuolingoScore : '—'}
              </p>
              <p className="text-[10px] text-stone-400">Self-reported</p>
            </div>
          </div>

          {data.duolingoLogs.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-2">
              <h3 className="text-sm font-semibold">Session history</h3>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {data.duolingoLogs.map((l) => (
                  <li key={l.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-stone-800 dark:text-stone-200">
                        {l.unitsCovered || `${l.lessonsCompleted} lesson(s)`}{' '}
                        <span className="font-normal text-stone-400">· {l.dataSource === 'user_import' ? 'User import' : 'Manual log'}</span>
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {formatDate(l.practiceDate)} · {l.durationMinutes} min · {l.xpEarned} XP
                        {l.duolingoScore !== null ? ` · Score ${l.duolingoScore}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/language-hub/duolingo/logs/${l.id}`, { method: 'DELETE' });
                        refreshAll();
                      }}
                      className="text-stone-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TAB: RESOURCES */}
      {tab === 'resources' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.resources.map((r) => (
              <div
                key={r.id}
                className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100 leading-snug">{r.title}</h4>
                    <span className="text-[11px] capitalize text-[var(--text-muted)] shrink-0">{r.category.replace('_', ' ')}</span>
                  </div>
                  <p className="text-stone-600 dark:text-stone-400 leading-relaxed">{r.description}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-600 dark:text-stone-300">
                    <input
                      type="checkbox"
                      checked={r.isCurrentlyUsing}
                      onChange={async (e) => {
                        await authFetch(`/api/language-hub/resources/${r.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isCurrentlyUsing: e.target.checked }),
                        });
                        refreshAll();
                      }}
                    />
                    Using
                  </label>
                  <div className="flex items-center gap-2">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-brand font-medium hover:underline"
                    >
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                    {!r.isBuiltIn && (
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch(`/api/language-hub/resources/${r.id}`, { method: 'DELETE' });
                          refreshAll();
                        }}
                        className="text-stone-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddResource}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Add custom {language} resource
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input required value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder="Title" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
              <input required type="url" value={resUrl} onChange={(e) => setResUrl(e.target.value)} placeholder="https://..." className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
              <select value={resCat} onChange={(e) => setResCat(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
                <option value="course">Course</option>
                <option value="mobile_app">Mobile app</option>
                <option value="grammar">Grammar</option>
                <option value="listening">Listening</option>
                <option value="reading">Reading</option>
                <option value="practice">Practice</option>
              </select>
            </div>
            <input value={resDesc} onChange={(e) => setResDesc(e.target.value)} placeholder="Short note about why this resource helps" className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
            <button type="submit" className="rounded-lg bg-brand px-4 py-2 font-medium text-white">Save resource</button>
          </form>
        </div>
      )}

      {/* TAB: AI TUTOR */}
      {tab === 'tutor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex flex-col h-[560px]">
            <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-brand" />
                <span className="text-sm font-semibold">{language} AI Tutor</span>
                <span className="text-[11px] text-stone-500">Isolated · English explanations</span>
              </div>
              {data.tutorMessages.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await authFetch(`/api/language-hub/tutor/${encodeURIComponent(language)}`, { method: 'DELETE' });
                    loadWorkspace();
                  }}
                  className="text-[11px] text-stone-500 hover:text-red-500"
                >
                  Clear chat
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {data.tutorMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-stone-500 space-y-1.5 px-6">
                  <BookOpen className="h-6 w-6 text-stone-300" />
                  <p className="font-medium text-stone-700 dark:text-stone-300">
                    Your dedicated {language} tutor is ready
                  </p>
                  <p>
                    Conversations here stay strictly inside {language} and adapt to {data.track.currentLevel}.
                  </p>
                </div>
              ) : (
                data.tutorMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl px-3.5 py-2.5 max-w-[90%] whitespace-pre-wrap leading-relaxed ${
                      msg.role === 'user'
                        ? 'ml-auto bg-brand text-white'
                        : 'mr-auto bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100'
                    }`}
                  >
                    <p className={`text-[11px] mb-1 capitalize ${msg.role === 'user' ? 'text-white/75' : 'text-[var(--text-muted)]'}`}>
                      {msg.role === 'user' ? msg.mode : `${language} tutor`}
                    </p>
                    {msg.content}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleTutorSend} className="p-3 border-t border-stone-200 dark:border-stone-800 space-y-2 text-xs">
              <div className="flex flex-wrap gap-1">
                {TUTOR_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTutorMode(m.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                      tutorMode === m.id
                        ? 'bg-brand/10 border-brand/40 text-brand'
                        : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-50 dark:hover:bg-stone-800'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={tutorInput}
                  onChange={(e) => setTutorInput(e.target.value)}
                  placeholder={TUTOR_MODES.find((m) => m.id === tutorMode)?.placeholder}
                  className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={tutorSending || !tutorInput.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand px-4 py-2 font-medium text-white disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {tutorSending ? '...' : 'Send'}
                </button>
              </div>
            </form>
          </div>

          {/* Quick structured practice generator */}
          <div className="lg:col-span-5 space-y-4">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <PenLine className="h-4 w-4 text-brand" /> Quick exercise generator
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select value={genSkill} onChange={(e) => setGenSkill(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2">
                  <option value="phrases">Common phrases</option>
                  <option value="vocabulary">Vocabulary</option>
                  <option value="grammar">Grammar</option>
                  <option value="pronunciation">Pronunciation</option>
                  <option value="reading">Reading</option>
                  <option value="writing">Writing</option>
                  <option value="speaking">Speaking prompt</option>
                </select>
                <input value={genTopic} onChange={(e) => setGenTopic(e.target.value)} placeholder="Topic" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2" />
              </div>
              <button
                type="button"
                onClick={handleGenerateExercise}
                disabled={genLoading}
                className="w-full rounded-lg bg-brand py-2 font-medium text-white disabled:opacity-60"
              >
                {genLoading ? 'Generating...' : `Generate ${language} exercise`}
              </button>
              <p className="text-[11px] text-stone-400">
                AI translations and pronunciation notes can have nuances — double-check important phrases with audio or dictionaries.
              </p>
            </div>

            {exercise && (
              <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 text-xs">
                <h4 className="text-sm font-semibold">{exercise.title}</h4>
                <p className="text-stone-600 dark:text-stone-400 leading-relaxed">{exercise.explanation}</p>
                <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                  {exercise.items.map((it, idx) => (
                    <li key={idx} className="py-2 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-stone-900 dark:text-stone-100">
                          {it.term} — {it.translation}
                        </p>
                        <p className="text-stone-500">{it.pronunciation}</p>
                        {it.exampleSentence && <p className="text-stone-400 mt-0.5">{it.exampleSentence}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch('/api/language-hub/vocabulary', {
                            method: 'POST',
                            body: JSON.stringify({
                              language,
                              term: it.term,
                              translation: it.translation,
                              pronunciation: it.pronunciation,
                              exampleSentence: it.exampleSentence || '',
                            }),
                          });
                          pushToast(`Added to ${language} deck.`, 'success');
                          refreshAll();
                        }}
                        className="text-brand shrink-0 hover:underline font-medium"
                      >
                        + Deck
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3 space-y-1">
                  <p className="font-medium">Quick check: {exercise.quizQuestion}</p>
                  <button type="button" onClick={() => setRevealExAns((v) => !v)} className="text-brand underline">
                    {revealExAns ? 'Hide answer' : 'Show answer'}
                  </button>
                  {revealExAns && <p className="text-stone-700 dark:text-stone-300">{exercise.quizAnswer}</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
