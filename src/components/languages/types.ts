import type { LanguageMeta, SupportedLanguage } from '../../lib/languageCurriculum';
import type { LearningFilterStatus } from '../../lib/languageSrs';

export interface LanguageCardSummary {
  language: SupportedLanguage;
  nativeName: string;
  flag: string;
  accentClass: string;
  framework: 'CEFR' | 'Custom';
  frameworkLabel: string;
  levelOptions: string[];
  hasDuolingo: boolean;
  duolingoCourseUrl: string | null;
  duolingoLinked: boolean;
  duolingoStatus: string;
  track: {
    id: string;
    language: SupportedLanguage;
    currentLevel: string;
    dailyGoalMinutes: number;
    weeklyTargetMinutes: number;
    priority: string;
    assessmentDate: string | null;
    learningStatus: LearningFilterStatus;
    skillFocus: string[];
    notes: string;
  };
  metrics: {
    overallProgressPct: number;
    streakDays: number;
    totalMinutes: number;
    totalHours: number;
    todayMinutes: number;
    weeklyMinutes: number;
    lessonsCompleted: number;
    lessonsInProgress: number;
    lessonsNeedsRevision: number;
    lessonsTotal: number;
    vocabTotal: number;
    vocabMastered: number;
    dueCardsCount: number;
    avgQuizPct: number | null;
    quizzesCount: number;
    milestonesCompleted: number;
    milestonesTotal: number;
    lastPracticedDate: string | null;
    daysSinceLastPractice: number | null;
    nextMilestone: { title: string; targetDate: string | null } | null;
    tamilTrackBreakdown: Array<{ name: string; completed: number; total: number; percent: number }>;
  };
}

export interface LanguageOverviewResponse {
  today: string;
  languages: LanguageCardSummary[];
  summary: {
    totalHours: number;
    totalLessonsCompleted: number;
    totalVocabMastered: number;
    totalDueCards: number;
    activeLanguages: number;
    needsRevisionCount: number;
  };
  preferences: LanguagePreferencesData | null;
}

export interface LanguagePreferencesData {
  priorityLanguages: SupportedLanguage[];
  scheduleDays: Record<string, number[]>;
  preferredMinutesByLanguage: Record<string, number>;
  reminderTime: string;
  tutorDefaultLanguage: string;
}

export interface LessonProgressRecord {
  id: string;
  lessonKey: string;
  levelCode: string;
  skillType: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'needs_revision';
  score: number | null;
  notes: string;
  completedAt: string | null;
  updatedAt: string;
}

export interface VocabCardRecord {
  id: string;
  trackId: string;
  term: string;
  translation: string;
  pronunciation: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  exampleSentence: string;
  easeFactor: string | number;
  intervalDays: number;
  repetitions: number;
  confidenceRating: number | null;
  lastReviewedDate: string | null;
  nextReviewDate: string;
  notes: string;
  isMastered: boolean;
  isDue: boolean;
}

export interface PracticeSessionRecord {
  id: string;
  date: string;
  skill: string;
  durationMinutes: number;
  score: string;
  notes: string;
}

export interface QuizAttemptRecord {
  id: string;
  levelCode: string;
  topic: string;
  skill: string;
  score: number;
  maxScore: number;
  attemptedDate: string;
  notes: string;
}

export interface MilestoneRecord {
  id: string;
  title: string;
  levelCode: string;
  targetDate: string | null;
  completed: boolean;
  calendarEventId: string | null;
  notes: string;
}

export interface ResourceRecord {
  id: string;
  title: string;
  url: string;
  description: string;
  category: string;
  isCurrentlyUsing: boolean;
  isBuiltIn: boolean;
  notes: string;
}

export interface DuolingoLogRecord {
  id: string;
  practiceDate: string;
  durationMinutes: number;
  xpEarned: number;
  lessonsCompleted: number;
  unitsCovered: string;
  duolingoScore: number | null;
  notes: string;
  dataSource: string;
}

export interface TutorMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  mode: string;
  content: string;
  createdAt: string;
}

export interface LanguageWorkspaceResponse extends LanguageCardSummary {
  today: string;
  curriculum: LanguageMeta;
  lessonProgress: LessonProgressRecord[];
  vocabulary: VocabCardRecord[];
  practices: PracticeSessionRecord[];
  quizzes: QuizAttemptRecord[];
  milestones: MilestoneRecord[];
  resources: ResourceRecord[];
  duolingoIntegration: {
    id: string;
    provider: string;
    accountUsername: string;
    profileUrl: string;
    status: string;
    metadata?: Record<string, unknown>;
    lastSyncedAt: string | null;
    lastSyncStatus: string;
  } | null;
  duolingoLogs: DuolingoLogRecord[];
  duolingoStats: {
    totalSessions: number;
    totalMinutes: number;
    totalXp: number;
    totalLessons: number;
    manualLogsCount: number;
    importedLogsCount: number;
    latestDuolingoScore: number | null;
    lastLogDate: string | null;
  };
  tutorMessages: TutorMessageRecord[];
}
