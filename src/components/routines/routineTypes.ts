import type {
  BeginnerExerciseSpec,
  LifestyleFitnessProfile,
  LifestyleHairProfile,
  LifestyleHobbiesProfile,
  LifestyleScheduleProfile,
  LifestyleSkinProfile,
} from '../../db/schema';
import type { LifestyleProfilePayload, RoutineDomain } from '../../lib/routineEngine';
import type { RoutineSuggestion } from './RoutineSuggestionsBar';

export interface RoutineEngineProfileRecord extends LifestyleProfilePayload {
  userId: string;
  onboardingCompleted: boolean;
  activeMinimumModeDate: string | null;
  routineVersion: number;
  scheduleProfile: LifestyleScheduleProfile;
  skinProfile: LifestyleSkinProfile;
  hairProfile: LifestyleHairProfile;
  fitnessProfile: LifestyleFitnessProfile;
  hobbiesProfile: LifestyleHobbiesProfile;
  updatedAt?: string;
}

export interface RoutineBlueprintItem {
  id: string;
  domain: RoutineDomain;
  slot: 'morning' | 'midday' | 'evening' | 'night' | 'flexible' | 'weekly';
  title: string;
  windowLabel: string;
  durationMinutes: number;
  minimumDurationMinutes: number;
  frequencyLabel: string;
  weekdays: number[];
  instructions: string[];
  minimumSteps: string[];
  beginnerExercises: BeginnerExerciseSpec[];
  productsUsed: string[];
  notes: string;
  reminderTime: string | null;
  reminderEnabled: boolean;
  sortOrder: number;
  isActive: boolean;
  version: number;
}

export interface RoutineInstanceRecord {
  id: string;
  itemId: string;
  date: string;
  status: 'pending' | 'completed' | 'minimum' | 'skipped' | 'snoozed' | 'rescheduled';
  skipReason: string;
  snoozedUntil: string | null;
  rescheduledTo: string | null;
  rescheduledWindow: string | null;
  isMinimumMode: boolean;
  actualMinutes: number | null;
  notes: string;
  completedAt: string | null;
}

export interface TodayRoutineItem extends RoutineBlueprintItem {
  kathakFocus: string | null;
  todayStatus: RoutineInstanceRecord['status'];
  todayInstance: RoutineInstanceRecord | null;
  rescheduledFromDate: string | null;
  effectiveWindowLabel: string;
}

export interface WeeklyOverviewDay {
  date: string;
  label: string;
  weekday: number;
  isToday: boolean;
  scheduledCount: number;
  completedCount: number;
  items: Array<{
    id: string;
    domain: string;
    title: string;
    durationMinutes: number;
    slot: string;
  }>;
}

export interface DailyFeedbackRecord {
  id: string;
  date: string;
  mood: string;
  energy: number | null;
  sleepQuality: number | null;
  stress: number | null;
  soreness: number | null;
  skinCondition: string;
  scalpCondition: string;
  hairFallPerception: string;
  routineCompletionSelfRating: string;
  minimumModeUsed: boolean;
  notes: string;
}

export interface WeeklyReviewReport {
  completionPct: number;
  completedCount: number;
  minimumCount: number;
  skippedCount: number;
  avgEnergy: number | null;
  avgStress: number | null;
  avgSoreness: number | null;
  domainCompletion: Array<{
    domain: string;
    completed: number;
    minimum: number;
    skipped: number;
    pct: number;
  }>;
  skipReasons: Array<{ reason: string; count: number }>;
  improvements: string[];
  difficulties: string[];
  missedActivities: Array<{ title: string; domain: string; date: string; reason: string }>;
  upcomingPriorities: string[];
  disclaimer: string;
}

export interface WeeklyReviewRecord {
  id: string;
  weekStart: string;
  answers: Record<string, unknown>;
  report: WeeklyReviewReport;
  updatedAt?: string;
}

export interface RoutineVersionEntry {
  id: string;
  version: number;
  changeType: string;
  domain: string;
  summary: string;
  createdAt: string;
}

export interface RoutineProgressMetric {
  id: string;
  domain: string;
  metricKey: string;
  label: string;
  valueNum: string | null;
  valueText: string;
  unit: string;
  date: string;
  notes: string;
  isSensitive: boolean;
}

export interface RoutineEngineState {
  today: string;
  weekStart: string;
  profile: RoutineEngineProfileRecord | null;
  defaultProfile: LifestyleProfilePayload;
  onboardingCompleted: boolean;
  isMinimumModeActive: boolean;
  suggestMinimumMode: boolean;
  sundayPromptDue: boolean;
  dermFlagActive: boolean;
  items: RoutineBlueprintItem[];
  todayItems: TodayRoutineItem[];
  weeklyOverview: WeeklyOverviewDay[];
  weeklySummary: { completed: number; skipped: number; pct: number };
  todayFeedback: DailyFeedbackRecord | null;
  recentFeedback: DailyFeedbackRecord[];
  reviews: WeeklyReviewRecord[];
  pendingSuggestions: RoutineSuggestion[];
  versionHistory: RoutineVersionEntry[];
  metrics: RoutineProgressMetric[];
}

export interface RoutineAnalyticsResponse {
  range: '7d' | '30d';
  startDate: string;
  endDate: string;
  hideSensitiveMetrics: boolean;
  indicators: {
    skincareConsistencyPct: number;
    hairWashCount: number;
    yogaMinutes: number;
    workoutSessions: number;
    kathakHours: number;
    editingSessions: number;
    readingMinutes: number;
    journalingConsistencyPct: number;
  };
  domainConsistency: Array<{
    domain: string;
    full: number;
    minimum: number;
    skipped: number;
    minutes: number;
    consistencyPct: number;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    completed: number;
    minimum: number;
    skipped: number;
    energy: number | null;
    stress: number | null;
    sleepQuality: number | null;
  }>;
  symptomTrend: Array<{
    date: string;
    label: string;
    skinCondition: string;
    scalpCondition: string;
    hairFallPerception: string;
  }>;
  metrics: RoutineProgressMetric[];
  disclaimer: string;
}

export const WEEKDAY_LABELS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const SKIP_REASON_PRESETS = [
  'Low energy',
  'Heavy college workload',
  'Late night / sleep',
  'Travel / away from hostel',
  'Muscle soreness / discomfort',
  'Time crunch',
  'Taking intentional rest',
];
