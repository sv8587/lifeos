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
