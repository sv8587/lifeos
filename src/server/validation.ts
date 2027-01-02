import { z } from 'zod';

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const safeUrlSchema = z
  .string()
  .max(500)
  .refine(isSafeHttpUrl, 'URL must use http:// or https://')
  .optional()
  .default('');

export const profileUpdateSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  productName: z.string().min(1).max(60).optional(),
  logoGlyph: z.string().min(1).max(4).optional(),
  bio: z.string().max(600).optional(),
  onboardingCompleted: z.boolean().optional(),
});

export const preferencesUpdateSchema = z.object({
  wakeUpTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  bedTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  productiveHoursPerDay: z.union([z.string(), z.number()]).optional(),
  preferredWorkStyle: z.enum(['morning', 'balanced', 'night_owl']).optional(),
  personalCareHoursPerDay: z.union([z.string(), z.number()]).optional(),
  collegeStartDate: z.string().max(20).optional(),
  timezone: z.string().min(1).max(80).optional(),
  dateFormat: z.string().max(30).optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  weekStart: z.enum(['monday', 'sunday']).optional(),
  themeMode: z.enum(['light', 'dark']).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  fontFamily: z.string().max(60).optional(),
  cardStyle: z.enum(['bordered', 'soft', 'flat']).optional(),
  sidebarCollapsed: z.boolean().optional(),
  aiPersonalityMode: z.enum(['adaptive', 'supportive', 'direct']).optional(),
  activeCategories: z.array(z.string().max(80)).optional(),
  dashboardLayoutMode: z.enum(['compact', 'expanded']).optional(),
  dashboardWidgets: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        visible: z.boolean(),
        size: z.enum(['sm', 'md', 'lg', 'full']),
        order: z.number(),
      }),
    )
    .optional(),
  showVisionBoardOnLogin: z.boolean().optional(),
  visionBoardAnimations: z.boolean().optional(),
});

export const taskCreateSchema = z.object({
  id: z.string().min(3).max(80).optional(),
  title: z.string().min(1).max(240),
  description: z.string().max(4000).optional().default(''),
  category: z.string().max(100).optional().default('Personal Projects'),
  subcategory: z.string().max(100).optional().default(''),
  priority: z.enum(['critical', 'high', 'medium', 'low']).optional().default('medium'),
  status: z
    .enum(['inbox', 'not_started', 'in_progress', 'completed', 'deferred', 'cancelled'])
    .optional()
    .default('not_started'),
  deadline: z.string().max(40).nullable().optional(),
  startDate: z.string().max(40).nullable().optional(),
  scheduledStart: z.string().max(40).nullable().optional(),
  scheduledEnd: z.string().max(40).nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional().default(30),
  isEstimate: z.boolean().optional().default(false),
  actualMinutes: z.number().int().min(0).max(1440).nullable().optional().default(0),
  isTopPriority: z.boolean().optional().default(false),
  recurrenceLabel: z.string().max(40).optional().default('none'),
  notes: z.string().max(4000).optional().default(''),
  tags: z.array(z.string().max(40)).optional().default([]),
  projectId: z.string().max(80).nullable().optional(),
  goalId: z.string().max(80).nullable().optional(),
  carryForwardCount: z.number().int().min(0).optional().default(0),
});

export const calendarEventCreateSchema = z.object({
  id: z.string().min(3).max(80).optional(),
  title: z.string().min(1).max(240),
  description: z.string().max(2000).optional().default(''),
  category: z.string().max(80).optional().default('Study'),
  eventType: z.enum(['fixed', 'flexible', 'class', 'habit', 'break', 'sleep']).optional().default('flexible'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  location: z.string().max(160).optional().default(''),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#0f766e'),
  isRecurring: z.boolean().optional().default(false),
  recurrenceDays: z.array(z.number().int().min(0).max(6)).optional().default([]),
  isHoliday: z.boolean().optional().default(false),
  isCancelled: z.boolean().optional().default(false),
  completed: z.boolean().optional().default(false),
  taskId: z.string().max(80).nullable().optional(),
  source: z.enum(['manual', 'ai_planner', 'timetable_import']).optional().default('manual'),
});

export const goalCreateSchema = z.object({
  id: z.string().min(3).max(80).optional(),
  title: z.string().min(1).max(240),
  description: z.string().max(2000).optional().default(''),
  category: z.string().max(80).optional().default('Personal Growth'),
  priority: z.enum(['critical', 'high', 'medium', 'low']).optional().default('high'),
  status: z.enum(['active', 'paused', 'completed']).optional().default('active'),
  targetDate: z.string().max(40).nullable().optional(),
  targetValue: z.union([z.string(), z.number()]).nullable().optional(),
  currentValue: z.union([z.string(), z.number()]).optional().default('0'),
  unit: z.string().max(30).optional().default('%'),
  progressPercent: z.number().int().min(0).max(100).optional().default(0),
});

const isoDateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const cycleSettingsSchema = z.object({
  lastPeriodStartDate: isoDateStr.nullable().optional(),
  lastPeriodEndDate: isoDateStr.nullable().optional(),
  averageCycleLengthDays: z.number().int().min(18).max(60).nullable().optional(),
  averagePeriodDurationDays: z.number().int().min(1).max(14).nullable().optional(),
  regularity: z.enum(['regular', 'irregular', 'unsure']).optional(),
  enableOvulationEstimate: z.boolean().optional(),
  allowAiContext: z.boolean().optional(),
  showDashboardWidget: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
  trackingPreferences: z
    .object({
      trackDischarge: z.boolean(),
      trackSleep: z.boolean(),
      trackExercise: z.boolean(),
      trackAppetite: z.boolean(),
      customSymptoms: z.array(z.string().trim().min(1).max(50)).max(25),
    })
    .optional(),
  reminderPreferences: z
    .object({
      periodApproaching: z.boolean(),
      daysBefore: z.number().int().min(0).max(7),
      periodLogging: z.boolean(),
      dailyCheckIn: z.boolean(),
      personalReminder: z.boolean(),
      personalReminderTime: z.string().regex(/^\d{2}:\d{2}$/),
      personalReminderLabel: z.string().max(80),
      discreetPreviews: z.boolean(),
    })
    .optional(),
});

export const cyclePeriodIrregularityReasonSchema = z.enum([
  '',
  'normal',
  'longer_than_usual',
  'shorter_than_usual',
  'period_delayed',
  'came_earlier',
  'unusual_duration',
  'unusual_flow',
  'other',
]);

export const cyclePeriodSchema = z.object({
  startDate: isoDateStr,
  endDate: isoDateStr.nullable().optional(),
  notes: z.string().max(500).optional().default(''),
  isIrregular: z.boolean().optional().default(false),
  irregularityReason: cyclePeriodIrregularityReasonSchema.optional().default(''),
});

export const cyclePeriodUpdateSchema = z.object({
  startDate: isoDateStr.optional(),
  endDate: isoDateStr.nullable().optional(),
  notes: z.string().max(500).optional(),
  isIrregular: z.boolean().optional(),
  irregularityReason: cyclePeriodIrregularityReasonSchema.optional(),
});

export const cycleDailyLogSchema = z.object({
  bleedingFlow: z.enum(['none', 'spotting', 'light', 'medium', 'heavy']).optional().default('none'),
  physicalSymptoms: z.array(z.string().trim().min(1).max(50)).max(25).optional().default([]),
  customSymptoms: z.array(z.string().trim().min(1).max(50)).max(25).optional().default([]),
  mood: z.string().max(40).optional().default(''),
  irritability: z.number().int().min(0).max(5).nullable().optional(),
  anxiety: z.number().int().min(0).max(5).nullable().optional(),
  stress: z.number().int().min(0).max(5).nullable().optional(),
  energyLevel: z.number().int().min(1).max(5).nullable().optional(),
  sleepQuality: z.number().int().min(1).max(5).nullable().optional(),
  appetite: z.enum(['', 'low', 'normal', 'increased', 'variable']).optional().default(''),
  cravings: z.string().max(200).optional().default(''),
  exercise: z.string().max(200).optional().default(''),
  discharge: z.string().max(80).optional().default(''),
  notes: z.string().max(1500).optional().default(''),
});

export const dailyCheckInSchema = z.object({
  date: isoDateStr.optional(),
  intention: z.string().max(300).optional().default(''),
  mood: z.string().max(40).optional().default(''),
  energyLevel: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(800).optional().default(''),
});

export const privacyPinSchema = z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits');

export const privacyPinSetSchema = z.object({
  pin: privacyPinSchema,
  currentPin: privacyPinSchema.optional(),
  autoLockMinutes: z.number().int().min(5).max(120).optional(),
  maskNotificationsWhenLocked: z.boolean().optional(),
});

export const privacyPinVerifySchema = z.object({
  pin: privacyPinSchema,
});

export const privacyLockUpdateSchema = z.object({
  lockEnabled: z.boolean().optional(),
  currentPin: privacyPinSchema.optional(),
  autoLockMinutes: z.number().int().min(5).max(120).optional(),
  maskNotificationsWhenLocked: z.boolean().optional(),
});

export const notificationSnoozeSchema = z.object({
  minutes: z.number().int().min(5).max(1440).optional(),
});

