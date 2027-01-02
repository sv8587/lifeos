export type NavSection =
  | 'dashboard'
  | 'planner'
  | 'calendar'
  | 'tasks'
  | 'notes'
  | 'reset'
  | 'vision'
  | 'vision_board'
  | 'bucket_list'
  | 'challenges'
  | 'library'
  | 'academics'
  | 'career'
  | 'projects'
  | 'health'
  | 'habits'
  | 'languages'
  | 'finance'
  | 'travel'
  | 'household'
  | 'people'
  | 'reading'
  | 'growth'
  | 'journal'
  | 'analytics'
  | 'settings';

export interface DashboardWidgetConfig {
  id: string;
  label: string;
  visible: boolean;
  size: 'sm' | 'md' | 'lg' | 'full';
  order: number;
}

export interface Profile {
  uid: string;
  email: string;
  displayName: string;
  productName: string;
  logoGlyph: string;
  bio: string;
  avatarUrl: string;
  xp: number;
  level: number;
  onboardingCompleted: boolean;
}

export interface UserPreferences {
  userId: string;
  wakeUpTime: string;
  bedTime: string;
  productiveHoursPerDay: string;
  preferredWorkStyle: string;
  personalCareHoursPerDay: string;
  collegeStartDate: string;
  timezone: string;
  dateFormat: string;
  timeFormat: '12h' | '24h';
  weekStart: 'monday' | 'sunday';
  themeMode: 'light' | 'dark';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  fontFamily: string;
  cardStyle: 'bordered' | 'soft' | 'flat';
  sidebarCollapsed: boolean;
  aiPersonalityMode: 'adaptive' | 'supportive' | 'direct';
  activeCategories: string[];
  dashboardLayoutMode?: 'compact' | 'expanded';
  dashboardWidgets: DashboardWidgetConfig[];
  showVisionBoardOnLogin?: boolean;
  visionBoardAnimations?: boolean;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  targetDate: string | null;
  targetValue: string | null;
  currentValue: string | null;
  unit: string;
  progressPercent: number;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  category: string;
  subcategory: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'inbox' | 'not_started' | 'in_progress' | 'completed' | 'deferred' | 'cancelled';
  deadline: string | null;
  startDate: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  estimatedMinutes: number | null;
  isEstimate: boolean;
  actualMinutes: number | null;
  isTopPriority: boolean;
  recurrenceLabel: string;
  notes: string;
  tags: string[];
  projectId: string | null;
  goalId: string | null;
  completedAt: string | null;
  carryForwardCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  category: string;
  eventType: 'fixed' | 'flexible' | 'class' | 'habit' | 'break' | 'sleep';
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  color: string;
  isRecurring: boolean;
  recurrenceDays: number[];
  isHoliday: boolean;
  isCancelled: boolean;
  completed: boolean;
  taskId: string | null;
  source: string;
}

export interface Habit {
  id: string;
  title: string;
  category: string;
  isDailyAnchor: boolean;
  normalVersion: string;
  minimumVersion: string;
  scheduleType: string;
  daysOfWeek: number[];
  reminderTime: string;
  streakCount: number;
  bestStreak: number;
  isActive: boolean;
}

export interface HabitCompletion {
  id: string;
  habitId: string;
  date: string;
  mode: 'full' | 'minimum' | 'skipped';
  notes: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  techStack: string[];
  status: string;
  deadline: string | null;
  repoUrl: string;
  deploymentUrl: string;
  documentation: string;
  notes: string;
  progressPercent: number;
}

export interface SkillTrack {
  id: string;
  name: string;
  description: string;
  currentLevel: string;
  rotationDay: string;
  weeklyTargetHours: string;
  progressPercent: number;
  sortOrder: number;
}

export interface LanguageTrack {
  id: string;
  language: string;
  currentLevel: string;
  dailyGoalMinutes: number;
  streakDays: number;
  milestones: Array<{ id: string; title: string; level: string; completed: boolean }>;
  notes: string;
}

export interface JournalEntry {
  id: string;
  date: string;
  entryType: string;
  mood: string;
  energyLevel: number | null;
  content: string;
  gratitude: string;
  highlights: string;
  challenges: string;
  tomorrowPriorities: string;
  aiSummary: string;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  category: string;
  date: string;
  durationMinutes: number;
  completed: boolean;
  notes: string;
  startedAt: string;
}

export interface WeightLog {
  id: string;
  date: string;
  weightKg: string;
  initialWeightKg: string | null;
  targetWeightKg: string | null;
  waistCm: string | null;
  notes: string;
}

export interface SleepLog {
  id: string;
  date: string;
  bedTime: string;
  wakeTime: string;
  durationHours: string;
  quality: number | null;
  notes: string;
}

export interface FitnessLog {
  id: string;
  date: string;
  exerciseType: string;
  durationMinutes: number;
  steps: number | null;
  intensity: string;
  notes: string;
}

export interface Achievement {
  id: string;
  badgeKey: string;
  title: string;
  description: string;
  xpAwarded: number;
  unlockedAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationPreferences {
  browserPushEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  enabledCategories: string[];
  maxDailyReminders: number;
  snoozeMinutes: number;
}

export interface BootstrapPayload {
  profile: Profile;
  preferences: UserPreferences;
  goals: Goal[];
  tasks: Task[];
  calendarEvents: CalendarEvent[];
  habits: Habit[];
  habitCompletions: HabitCompletion[];
  projects: Project[];
  skillTracks: SkillTrack[];
  languageTracks: LanguageTrack[];
  journalEntries: JournalEntry[];
  focusSessions: FocusSession[];
  weightLogs: WeightLog[];
  sleepLogs: SleepLog[];
  fitnessLogs: FitnessLog[];
  achievements: Achievement[];
  notifications: AppNotification[];
  notificationPreferences: NotificationPreferences;
}
