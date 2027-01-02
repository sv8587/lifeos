import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { Pool } from 'pg';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  calendarEvents,
  financeTransactions,
  fitnessLogs,
  freelanceClients,
  freelancePayments,
  habitCompletions,
  habits,
  jobApplications,
  journalEntries,
  projects,
  skillMilestones,
  tasks,
  travelTrips,
  visionBoardMedia,
  visionBoards,
  weightLogs,
  type VisionBoardAffirmation,
  type VisionBoardCategory,
  type VisionBoardDestination,
  type VisionBoardGoal,
  type VisionBoardImageRef,
} from '../db/schema.ts';
import { getTodayIsoIst } from '../lib/dateTimeFormat.ts';
import { buildDefaultVisionBoardSeed, isValidImageSrc } from '../lib/visionBoardDefaults.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

const PG_SCHEMA_MISSING_CODES = new Set(['42P01', '42703']);
const PG_CONN_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
]);

function extractPgErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof e.code === 'string' && e.code) return e.code;
  if (e.cause && typeof e.cause.code === 'string' && e.cause.code) return e.cause.code;
  return '';
}

function logVisionBoardError(context: string, err: unknown): string {
  const code = extractPgErrorCode(err) || 'UNKNOWN';
  const name = err instanceof Error ? err.name : typeof err;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const causeMsg =
    err && typeof err === 'object' && 'cause' in err && (err as { cause?: unknown }).cause instanceof Error
      ? ((err as { cause: Error }).cause.message || '').slice(0, 220)
      : '';
  console.error(`[vision-board] ${context} failed`, {
    code,
    name,
    message: rawMessage.slice(0, 260),
    ...(causeMsg ? { cause: causeMsg } : {}),
  });
  return code;
}

function sendClassifiedVisionBoardError(
  res: { status: (c: number) => { json: (b: unknown) => void } },
  context: string,
  err: unknown,
  fallbackMessage: string,
): void {
  const code = logVisionBoardError(context, err);
  if (PG_SCHEMA_MISSING_CODES.has(code)) {
    res.status(503).json({
      code: 'DB_SCHEMA_MISSING',
      error:
        'The Vision Board database tables are not set up in this environment yet. Sync the database schema to enable your saved collage.',
    });
    return;
  }
  if (code === '42501') {
    res.status(503).json({
      code: 'DB_PERMISSION_DENIED',
      error: 'Database permissions prevented loading your Vision Board.',
    });
    return;
  }
  if (PG_CONN_ERROR_CODES.has(code)) {
    res.status(503).json({
      code: 'DB_UNAVAILABLE',
      error: 'The database is temporarily unavailable. Please try again in a moment.',
    });
    return;
  }
  res.status(500).json({
    code: 'DB_ERROR',
    error: fallbackMessage,
  });
}

const VISION_BOARD_DDL = [
  `ALTER TABLE public.user_preferences ADD COLUMN IF NOT EXISTS show_vision_board_on_login boolean NOT NULL DEFAULT true`,
  `ALTER TABLE public.user_preferences ADD COLUMN IF NOT EXISTS vision_board_animations boolean NOT NULL DEFAULT true`,
  `CREATE TABLE IF NOT EXISTS public.vision_boards (
    id text PRIMARY KEY,
    user_id text NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
    year integer NOT NULL,
    title text NOT NULL DEFAULT '2027 — The year I become her.',
    main_affirmation text NOT NULL DEFAULT 'Dream boldly. Live fully. Become intentionally.',
    supporting_message text NOT NULL DEFAULT 'A year of financial independence, strength, adventure, creativity and meaningful connections.',
    hero_intention text NOT NULL DEFAULT '',
    layout_mode text NOT NULL DEFAULT 'editorial',
    hero_images jsonb NOT NULL DEFAULT '[]'::jsonb,
    affirmations jsonb NOT NULL DEFAULT '[]'::jsonb,
    categories jsonb NOT NULL DEFAULT '[]'::jsonb,
    goals jsonb NOT NULL DEFAULT '[]'::jsonb,
    destinations jsonb NOT NULL DEFAULT '[]'::jsonb,
    journal_prompts jsonb NOT NULL DEFAULT '[]'::jsonb,
    hide_private_health_details boolean NOT NULL DEFAULT true,
    created_at timestamp without time zone NOT NULL DEFAULT now(),
    updated_at timestamp without time zone NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vision_boards_user_year_uq ON public.vision_boards (user_id, year)`,
  `CREATE TABLE IF NOT EXISTS public.vision_board_media (
    id text PRIMARY KEY,
    user_id text NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
    mime_type text NOT NULL,
    data_base64 text NOT NULL,
    filename text NOT NULL DEFAULT 'image',
    size_bytes integer NOT NULL DEFAULT 0,
    created_at timestamp without time zone NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS vision_board_media_user_idx ON public.vision_board_media (user_id)`,
];

let schemaEnsureState: 'idle' | 'ready' | 'unavailable' = 'idle';
let schemaEnsureInFlight: Promise<boolean> | null = null;

/**
 * Idempotently verifies that Vision Board tables and columns exist.
 * When DDL credentials are present via SQL_ADMIN_USER/SQL_ADMIN_PASSWORD,
 * creates missing tables/columns non-destructively without touching existing data.
 */
export async function ensureVisionBoardSchema(): Promise<boolean> {
  if (schemaEnsureState === 'ready') return true;
  if (schemaEnsureInFlight) return schemaEnsureInFlight;

  schemaEnsureInFlight = (async () => {
    const host = process.env['SQL_HOST'];
    const database = process.env['SQL_DB_NAME'];
    const adminUser = process.env['SQL_ADMIN_USER'];
    const adminPassword = process.env['SQL_ADMIN_PASSWORD'];
    const runtimeUser = process.env['SQL_USER'];

    if (!host || !database || !adminUser || !adminPassword) {
      // Runtime user lacks DDL permissions in managed environments; just log once if tables are absent.
      try {
        await db.select({ id: visionBoards.id }).from(visionBoards).limit(1);
        await db.select({ id: visionBoardMedia.id }).from(visionBoardMedia).limit(1);
        schemaEnsureState = 'ready';
        return true;
      } catch (err) {
        const code = extractPgErrorCode(err);
        if (PG_SCHEMA_MISSING_CODES.has(code)) {
          schemaEnsureState = 'unavailable';
          console.error('[vision-board] Schema missing in database and no DDL credentials configured.', {
            code,
            database,
          });
        } else {
          logVisionBoardError('schema-probe', err);
        }
        return false;
      }
    }

    const adminPool = new Pool({
      host,
      database,
      user: adminUser,
      password: adminPassword,
      max: 1,
      connectionTimeoutMillis: 10000,
    });
    try {
      for (const stmt of VISION_BOARD_DDL) {
        await adminPool.query(stmt);
      }
      if (runtimeUser && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(runtimeUser)) {
        await adminPool.query(
          `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vision_boards, public.vision_board_media TO "${runtimeUser}"`,
        );
      }
      schemaEnsureState = 'ready';
      return true;
    } catch (err) {
      logVisionBoardError('schema-ensure', err);
      return false;
    } finally {
      await adminPool.end().catch(() => undefined);
    }
  })().finally(() => {
    schemaEnsureInFlight = null;
  });

  return schemaEnsureInFlight;
}

const EMPTY_METRICS_BUNDLE = {
  liveMetrics: {
    earnedIncomeInYear: 0,
    paidFreelanceInYear: 0,
    financeIncomeInYear: 0,
    internshipsAccepted: 0,
    internshipsActivePipeline: 0,
    projectsCompleted: 0,
    projectsInProgress: 0,
    freelanceActiveClients: 0,
    freelancePaidCount: 0,
    ossCompleted: 0,
    tripsCompleted: 0,
    tripsPlanned: 0,
    workoutsCount: 0,
    workoutMinutes: 0,
    activeHabitCount: 0,
    habitCheckinsCount: 0,
    privateWeightProgress: { hasLogs: false, lostKg: 0, logsCount: 0 },
  },
  linkOptions: {
    projects: [] as Array<{ id: string; name: string; status: string; progressPercent: number }>,
    tasks: [] as Array<{ id: string; title: string; status: string }>,
    events: [] as Array<{ id: string; title: string; date: string }>,
    trips: [] as Array<{ id: string; title: string; destination: string; status: string }>,
  },
};

async function computeLiveMetricsSafe(uid: string, year: number) {
  try {
    return await computeLiveMetricsAndLinks(uid, year);
  } catch (err) {
    logVisionBoardError('computeLiveMetricsAndLinks', err);
    return EMPTY_METRICS_BUNDLE;
  }
}

const imageRefSchema = z.object({
  id: z.string().min(1).max(80),
  src: z.string().min(1).max(600).refine(isValidImageSrc, 'Invalid image source'),
  caption: z.string().max(180).optional().default(''),
  position: z.number().int().min(0).max(50).optional().default(0),
  focalPoint: z.string().max(40).optional(),
  x: z.number().min(-5).max(100).optional(),
  y: z.number().min(-5).max(110).optional(),
  width: z.number().min(6).max(48).optional(),
  rotation: z.number().min(-22).max(22).optional(),
  zIndex: z.number().int().min(1).max(80).optional(),
  frameStyle: z.enum(['polaroid', 'torn', 'editorial', 'film', 'taped']).optional(),
  tapePosition: z.enum(['none', 'top', 'left', 'right', 'corners']).optional(),
  aspect: z.enum(['portrait', 'landscape', 'square', 'tall']).optional(),
  cluster: z.enum(['health', 'travel', 'relationships', 'creativity', 'lifestyle', 'growth']).optional(),
  note: z.string().max(220).optional(),
});

const affirmationSchema = z.object({
  id: z.string().min(1).max(80),
  text: z.string().trim().min(1).max(240),
  isDefault: z.boolean().optional(),
});

const moduleLinkSchema = z.object({
  label: z.string().trim().min(1).max(60),
  nav: z.string().trim().min(1).max(40),
  healthTab: z.string().max(40).optional(),
});

const categorySchema = z.object({
  id: z.string().min(1).max(80),
  slug: z.enum(['health', 'travel', 'relationships', 'creativity', 'lifestyle', 'growth']),
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().max(220).optional().default(''),
  accentTone: z.enum(['sage', 'slate', 'blush', 'terracotta', 'champagne', 'lavender']),
  intention: z.string().max(1200).optional().default(''),
  affirmationNote: z.string().max(300).optional().default(''),
  notes: z.string().max(4000).optional().default(''),
  order: z.number().int().min(0).max(20).optional().default(0),
  images: z.array(imageRefSchema).max(12).optional().default([]),
  moduleLinks: z.array(moduleLinkSchema).max(8).optional().default([]),
});

const goalMilestoneSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  completed: z.boolean().optional().default(false),
});

const goalSchema = z.object({
  id: z.string().min(1).max(80),
  categoryId: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(1500).optional().default(''),
  target: z.string().max(200).optional().default(''),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  progressPercent: z.number().min(0).max(100).optional().default(0),
  status: z.enum(['active', 'completed', 'paused']).optional().default('active'),
  archived: z.boolean().optional().default(false),
  notes: z.string().max(3000).optional().default(''),
  imageSrc: z.string().max(600).refine((v) => !v || isValidImageSrc(v), 'Invalid image').nullable().optional().default(null),
  isCareerMilestone: z.boolean().optional().default(false),
  trackerKind: z
    .enum(['custom', 'income', 'internships', 'projects', 'freelancing', 'oss', 'travel', 'weight', 'fitness'])
    .optional()
    .default('custom'),
  targetNumeric: z.number().nonnegative().max(100_000_000).nullable().optional().default(null),
  linkedProjectId: z.string().max(120).nullable().optional().default(null),
  linkedTaskId: z.string().max(120).nullable().optional().default(null),
  linkedCalendarEventId: z.string().max(120).nullable().optional().default(null),
  milestones: z.array(goalMilestoneSchema).max(40).optional().default([]),
  sortOrder: z.number().int().min(0).max(500).optional().default(0),
});

const destinationSchema = z.object({
  id: z.string().min(1).max(80),
  slotNumber: z.number().int().min(1).max(20),
  name: z.string().max(120).optional().default(''),
  region: z.string().max(120).optional().default(''),
  status: z.enum(['open', 'planned', 'visited']).optional().default('open'),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  memories: z.string().max(2500).optional().default(''),
  imageSrc: z.string().max(600).refine((v) => !v || isValidImageSrc(v), 'Invalid image').nullable().optional().default(null),
  linkedTripId: z.string().max(120).nullable().optional().default(null),
});

const boardUpsertSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  mainAffirmation: z.string().trim().min(1).max(240).optional(),
  supportingMessage: z.string().max(500).optional(),
  heroIntention: z.string().max(800).optional(),
  layoutMode: z.enum(['editorial', 'gallery']).optional(),
  heroImages: z.array(imageRefSchema).max(30).optional(),
  affirmations: z.array(affirmationSchema).max(30).optional(),
  categories: z.array(categorySchema).max(10).optional(),
  goals: z.array(goalSchema).max(80).optional(),
  destinations: z.array(destinationSchema).max(12).optional(),
  journalPrompts: z.array(z.string().max(300)).max(20).optional(),
  hidePrivateHealthDetails: z.boolean().optional(),
});

const mediaUploadSchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  dataBase64: z.string().min(16).max(1_700_000),
  filename: z.string().max(120).optional().default('photo.jpg'),
});

const reflectionSchema = z.object({
  content: z.string().trim().min(1).max(4000),
  prompt: z.string().max(300).optional().default('What is one thing I can do today to move closer to this life?'),
});

function collectMediaIds(board: {
  heroImages: VisionBoardImageRef[];
  categories: VisionBoardCategory[];
  goals: VisionBoardGoal[];
  destinations: VisionBoardDestination[];
}): string[] {
  const ids = new Set<string>();
  const add = (src: string | null | undefined) => {
    if (src && src.startsWith('media:')) {
      ids.add(src.slice(6));
    }
  };
  for (const img of board.heroImages || []) add(img.src);
  for (const cat of board.categories || []) {
    for (const img of cat.images || []) add(img.src);
  }
  for (const g of board.goals || []) add(g.imageSrc);
  for (const d of board.destinations || []) add(d.imageSrc);
  return Array.from(ids);
}

async function computeLiveMetricsAndLinks(uid: string, year: number) {
  const yearPrefix = `${year}-`;
  const [
    projRows,
    taskRows,
    eventRows,
    jobRows,
    clientRows,
    paymentRows,
    txRows,
    tripRows,
    fitnessRows,
    weightRows,
    habitRows,
    habitCompRows,
    milestoneRows,
  ] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        progressPercent: projects.progressPercent,
      })
      .from(projects)
      .where(eq(projects.userId, uid))
      .orderBy(desc(projects.updatedAt)),
    db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status })
      .from(tasks)
      .where(eq(tasks.userId, uid))
      .orderBy(desc(tasks.updatedAt))
      .limit(120),
    db
      .select({ id: calendarEvents.id, title: calendarEvents.title, date: calendarEvents.date })
      .from(calendarEvents)
      .where(eq(calendarEvents.userId, uid))
      .orderBy(desc(calendarEvents.date))
      .limit(80),
    db
      .select({ id: jobApplications.id, company: jobApplications.company, role: jobApplications.role, status: jobApplications.status })
      .from(jobApplications)
      .where(eq(jobApplications.userId, uid)),
    db
      .select({ id: freelanceClients.id, stage: freelanceClients.stage })
      .from(freelanceClients)
      .where(eq(freelanceClients.userId, uid)),
    db
      .select({ amount: freelancePayments.amount, status: freelancePayments.status, paidDate: freelancePayments.paidDate })
      .from(freelancePayments)
      .where(eq(freelancePayments.userId, uid)),
    db
      .select({
        type: financeTransactions.type,
        amount: financeTransactions.amount,
        date: financeTransactions.date,
        accountTransfer: financeTransactions.accountTransfer,
        category: financeTransactions.category,
      })
      .from(financeTransactions)
      .where(eq(financeTransactions.userId, uid)),
    db
      .select({
        id: travelTrips.id,
        title: travelTrips.title,
        destination: travelTrips.destination,
        status: travelTrips.status,
        startDate: travelTrips.startDate,
      })
      .from(travelTrips)
      .where(eq(travelTrips.userId, uid)),
    db
      .select({ date: fitnessLogs.date, durationMinutes: fitnessLogs.durationMinutes })
      .from(fitnessLogs)
      .where(eq(fitnessLogs.userId, uid)),
    db
      .select({ date: weightLogs.date, weightKg: weightLogs.weightKg, initialWeightKg: weightLogs.initialWeightKg, targetWeightKg: weightLogs.targetWeightKg })
      .from(weightLogs)
      .where(eq(weightLogs.userId, uid))
      .orderBy(desc(weightLogs.date))
      .limit(30),
    db.select({ id: habits.id, isActive: habits.isActive }).from(habits).where(eq(habits.userId, uid)),
    db
      .select({ date: habitCompletions.date, mode: habitCompletions.mode })
      .from(habitCompletions)
      .where(eq(habitCompletions.userId, uid)),
    db
      .select({ type: skillMilestones.type, completed: skillMilestones.completed })
      .from(skillMilestones)
      .where(eq(skillMilestones.userId, uid)),
  ]);

  // 1. Income: strictly RECEIVED / PAID income in `year` (never pending proposals or transfers)
  const paidFreelanceInYear = paymentRows
    .filter((p) => p.status === 'paid' && (p.paidDate || '').startsWith(yearPrefix))
    .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const financeIncomeInYear = txRows
    .filter((t) => t.type === 'income' && !t.accountTransfer && (t.date || '').startsWith(yearPrefix))
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  // Avoid double counting if someone logs freelance income in both places: take the higher of the two real ledgers and report breakdown transparently
  const earnedIncomeInYear = Math.max(paidFreelanceInYear, financeIncomeInYear);

  // 2. Internships: strictly accepted offers / completed (never count applications/wishlists as completed!)
  const internshipsAccepted = jobRows.filter((j) => j.status === 'offer' || j.status === 'completed').length;
  const internshipsActivePipeline = jobRows.filter((j) =>
    ['applied', 'assessment', 'interview'].includes(j.status),
  ).length;

  // 3. Projects: strictly completed or launched (never count ideas!)
  const projectsCompleted = projRows.filter((p) => p.status === 'completed' || p.status === 'launched').length;
  const projectsInProgress = projRows.filter((p) => p.status === 'in_progress' || p.status === 'planning').length;

  // 4. Freelancing: active/completed clients + paid invoices
  const freelanceActiveClients = clientRows.filter((c) => c.stage === 'active' || c.stage === 'completed').length;
  const freelancePaidCount = paymentRows.filter((p) => p.status === 'paid' && (p.paidDate || '').startsWith(yearPrefix)).length;

  // 5. Open source: real completed skill milestones tagged 'oss'
  const ossCompleted = milestoneRows.filter((m) => m.type === 'oss' && m.completed).length;

  // 6. Travel: trips in `year` marked completed
  const tripsCompleted = tripRows.filter((t) => t.status === 'completed' && (!t.startDate || t.startDate.startsWith(yearPrefix))).length;
  const tripsPlanned = tripRows.filter((t) => t.status === 'planning' || t.status === 'booked').length;

  // 7. Fitness & Workouts in `year`
  const workoutsInYear = fitnessRows.filter((f) => (f.date || '').startsWith(yearPrefix));
  const workoutMinutesInYear = workoutsInYear.reduce((acc, f) => acc + (f.durationMinutes || 0), 0);

  // 8. Habits consistency (last 30 entries ratio)
  const activeHabitCount = habitRows.filter((h) => h.isActive).length;
  const recentHabitCheckins = habitCompRows.filter((c) => c.mode !== 'skipped').length;

  // 9. Private weight progress (never shared publicly — authenticated owner only)
  let privateWeightProgress: { hasLogs: boolean; lostKg: number; logsCount: number } = {
    hasLogs: false,
    lostKg: 0,
    logsCount: weightRows.length,
  };
  if (weightRows.length >= 2) {
    const latest = Number(weightRows[0].weightKg);
    const earliest = Number(weightRows[weightRows.length - 1].weightKg);
    if (Number.isFinite(latest) && Number.isFinite(earliest)) {
      privateWeightProgress = {
        hasLogs: true,
        lostKg: Math.max(0, Number((earliest - latest).toFixed(1))),
        logsCount: weightRows.length,
      };
    }
  }

  return {
    liveMetrics: {
      earnedIncomeInYear: Math.round(earnedIncomeInYear),
      paidFreelanceInYear: Math.round(paidFreelanceInYear),
      financeIncomeInYear: Math.round(financeIncomeInYear),
      internshipsAccepted,
      internshipsActivePipeline,
      projectsCompleted,
      projectsInProgress,
      freelanceActiveClients,
      freelancePaidCount,
      ossCompleted,
      tripsCompleted,
      tripsPlanned,
      workoutsCount: workoutsInYear.length,
      workoutMinutes: workoutMinutesInYear,
      activeHabitCount,
      habitCheckinsCount: recentHabitCheckins,
      privateWeightProgress,
    },
    linkOptions: {
      projects: projRows.slice(0, 50).map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        progressPercent: p.progressPercent,
      })),
      tasks: taskRows.slice(0, 60).map((t) => ({ id: t.id, title: t.title, status: t.status })),
      events: eventRows.slice(0, 50).map((e) => ({ id: e.id, title: e.title, date: e.date })),
      trips: tripRows.slice(0, 40).map((t) => ({
        id: t.id,
        title: t.title,
        destination: t.destination,
        status: t.status,
      })),
    },
  };
}

// GET /api/vision-board/:year
router.get('/:year', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const year = Number(req.params.year);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      res.status(400).json({ error: 'Invalid year.' });
      return;
    }

    const [rows, metricsBundle] = await Promise.all([
      db
        .select()
        .from(visionBoards)
        .where(and(eq(visionBoards.userId, uid), eq(visionBoards.year, year)))
        .limit(1),
      computeLiveMetricsSafe(uid, year),
    ]);

    const board = rows[0] || null;
    const mediaMap: Record<string, string> = {};
    if (board) {
      const mediaIds = collectMediaIds(board);
      if (mediaIds.length > 0) {
        try {
          const mediaRows = await db
            .select({
              id: visionBoardMedia.id,
              mimeType: visionBoardMedia.mimeType,
              dataBase64: visionBoardMedia.dataBase64,
            })
            .from(visionBoardMedia)
            .where(and(eq(visionBoardMedia.userId, uid), inArray(visionBoardMedia.id, mediaIds)));
          for (const m of mediaRows) {
            mediaMap[m.id] = `data:${m.mimeType};base64,${m.dataBase64}`;
          }
        } catch (mediaErr) {
          // Keep the board usable even if an uploaded media lookup fails
          logVisionBoardError('GET /api/vision-board/:year media lookup', mediaErr);
        }
      }
    }

    res.json({
      exists: Boolean(board),
      board,
      mediaMap,
      ...metricsBundle,
    });
  } catch (err) {
    sendClassifiedVisionBoardError(
      res,
      'GET /api/vision-board/:year',
      err,
      'Could not load your Vision Board.',
    );
  }
});

// POST /api/vision-board/:year/init
router.post('/:year/init', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const year = Number(req.params.year);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      res.status(400).json({ error: 'Invalid year.' });
      return;
    }

    const existing = await db
      .select()
      .from(visionBoards)
      .where(and(eq(visionBoards.userId, uid), eq(visionBoards.year, year)))
      .limit(1);

    if (existing[0]) {
      const metricsBundle = await computeLiveMetricsSafe(uid, year);
      res.json({ board: existing[0], mediaMap: {}, ...metricsBundle });
      return;
    }

    const seed = buildDefaultVisionBoardSeed(year);
    const now = new Date();
    const [created] = await db
      .insert(visionBoards)
      .values({
        id: genId('vb'),
        userId: uid,
        year,
        title: seed.title,
        mainAffirmation: seed.mainAffirmation,
        supportingMessage: seed.supportingMessage,
        heroIntention: seed.heroIntention,
        layoutMode: 'editorial',
        heroImages: seed.heroImages,
        affirmations: seed.affirmations,
        categories: seed.categories,
        goals: seed.goals,
        destinations: seed.destinations,
        journalPrompts: seed.journalPrompts,
        hidePrivateHealthDetails: seed.hidePrivateHealthDetails,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const metricsBundle = await computeLiveMetricsSafe(uid, year);
    res.status(201).json({ board: created, mediaMap: {}, ...metricsBundle });
  } catch (err) {
    sendClassifiedVisionBoardError(
      res,
      'POST /api/vision-board/:year/init',
      err,
      'Could not initialize your Vision Board.',
    );
  }
});

// PUT /api/vision-board/:year
router.put('/:year', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const year = Number(req.params.year);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      res.status(400).json({ error: 'Invalid year.' });
      return;
    }
    const parsed = boardUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Vision Board data.', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;

    const [existingRows, projRows, taskRows, eventRows, tripRows] = await Promise.all([
      db
        .select()
        .from(visionBoards)
        .where(and(eq(visionBoards.userId, uid), eq(visionBoards.year, year)))
        .limit(1),
      db.select({ id: projects.id }).from(projects).where(eq(projects.userId, uid)),
      db.select({ id: tasks.id }).from(tasks).where(eq(tasks.userId, uid)),
      db.select({ id: calendarEvents.id }).from(calendarEvents).where(eq(calendarEvents.userId, uid)),
      db.select({ id: travelTrips.id }).from(travelTrips).where(eq(travelTrips.userId, uid)),
    ]);

    const ownedProjects = new Set(projRows.map((p) => p.id));
    const ownedTasks = new Set(taskRows.map((t) => t.id));
    const ownedEvents = new Set(eventRows.map((e) => e.id));
    const ownedTrips = new Set(tripRows.map((t) => t.id));

    const sanitizeGoals = (list: VisionBoardGoal[] | undefined): VisionBoardGoal[] | undefined => {
      if (!list) return undefined;
      return list.map((g, idx) => ({
        ...g,
        progressPercent: Math.max(0, Math.min(100, Math.round(g.progressPercent))),
        linkedProjectId: g.linkedProjectId && ownedProjects.has(g.linkedProjectId) ? g.linkedProjectId : null,
        linkedTaskId: g.linkedTaskId && ownedTasks.has(g.linkedTaskId) ? g.linkedTaskId : null,
        linkedCalendarEventId: g.linkedCalendarEventId && ownedEvents.has(g.linkedCalendarEventId) ? g.linkedCalendarEventId : null,
        sortOrder: g.sortOrder ?? idx,
      }));
    };

    const sanitizeDests = (list: VisionBoardDestination[] | undefined): VisionBoardDestination[] | undefined => {
      if (!list) return undefined;
      return list.map((dest) => ({
        ...dest,
        linkedTripId: dest.linkedTripId && ownedTrips.has(dest.linkedTripId) ? dest.linkedTripId : null,
      }));
    };

    const now = new Date();
    const existing = existingRows[0];
    if (!existing) {
      const seed = buildDefaultVisionBoardSeed(year);
      const [created] = await db
        .insert(visionBoards)
        .values({
          id: genId('vb'),
          userId: uid,
          year,
          title: d.title ?? seed.title,
          mainAffirmation: d.mainAffirmation ?? seed.mainAffirmation,
          supportingMessage: d.supportingMessage ?? seed.supportingMessage,
          heroIntention: d.heroIntention ?? seed.heroIntention,
          layoutMode: d.layoutMode ?? 'editorial',
          heroImages: (d.heroImages as VisionBoardImageRef[]) ?? seed.heroImages,
          affirmations: (d.affirmations as VisionBoardAffirmation[]) ?? seed.affirmations,
          categories: (d.categories as VisionBoardCategory[]) ?? seed.categories,
          goals: sanitizeGoals(d.goals as VisionBoardGoal[]) ?? seed.goals,
          destinations: sanitizeDests(d.destinations as VisionBoardDestination[]) ?? seed.destinations,
          journalPrompts: d.journalPrompts ?? seed.journalPrompts,
          hidePrivateHealthDetails: d.hidePrivateHealthDetails ?? seed.hidePrivateHealthDetails,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.json({ board: created });
      return;
    }

    const patch: Record<string, unknown> = { updatedAt: now };
    if (d.title !== undefined) patch.title = d.title;
    if (d.mainAffirmation !== undefined) patch.mainAffirmation = d.mainAffirmation;
    if (d.supportingMessage !== undefined) patch.supportingMessage = d.supportingMessage;
    if (d.heroIntention !== undefined) patch.heroIntention = d.heroIntention;
    if (d.layoutMode !== undefined) patch.layoutMode = d.layoutMode;
    if (d.heroImages !== undefined) patch.heroImages = d.heroImages;
    if (d.affirmations !== undefined) patch.affirmations = d.affirmations;
    if (d.categories !== undefined) patch.categories = d.categories;
    if (d.goals !== undefined) patch.goals = sanitizeGoals(d.goals as VisionBoardGoal[]);
    if (d.destinations !== undefined) patch.destinations = sanitizeDests(d.destinations as VisionBoardDestination[]);
    if (d.journalPrompts !== undefined) patch.journalPrompts = d.journalPrompts;
    if (d.hidePrivateHealthDetails !== undefined) patch.hidePrivateHealthDetails = d.hidePrivateHealthDetails;

    const [updated] = await db
      .update(visionBoards)
      .set(patch)
      .where(and(eq(visionBoards.id, existing.id), eq(visionBoards.userId, uid)))
      .returning();

    res.json({ board: updated });
  } catch (err) {
    sendClassifiedVisionBoardError(
      res,
      'PUT /api/vision-board/:year',
      err,
      'Could not save your Vision Board.',
    );
  }
});

// POST /api/vision-board/media — upload compressed user image into PostgreSQL
router.post('/media', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = mediaUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image upload payload.' });
      return;
    }
    const { mimeType, dataBase64, filename } = parsed.data;
    const sizeBytes = Math.round((dataBase64.length * 3) / 4);
    const id = genId('vbm');
    await db.insert(visionBoardMedia).values({
      id,
      userId: uid,
      mimeType,
      dataBase64,
      filename,
      sizeBytes,
    });
    res.status(201).json({
      mediaId: id,
      ref: `media:${id}`,
      dataUrl: `data:${mimeType};base64,${dataBase64}`,
    });
  } catch (err) {
    sendClassifiedVisionBoardError(
      res,
      'POST /api/vision-board/media',
      err,
      'Could not upload image.',
    );
  }
});

// DELETE /api/vision-board/media/:id
router.delete('/media/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = String(req.params.id);
    await db
      .delete(visionBoardMedia)
      .where(and(eq(visionBoardMedia.id, id), eq(visionBoardMedia.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    sendClassifiedVisionBoardError(
      res,
      'DELETE /api/vision-board/media/:id',
      err,
      'Could not remove image.',
    );
  }
});

// POST /api/vision-board/daily-reflection — saves directly into existing journal_entries table
router.post('/daily-reflection', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = reflectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please write a short reflection before saving.' });
      return;
    }
    const today = getTodayIsoIst();
    const [entry] = await db
      .insert(journalEntries)
      .values({
        id: genId('jr'),
        userId: uid,
        date: today,
        entryType: 'daily',
        mood: 'focused',
        energyLevel: 4,
        content: `${parsed.data.prompt}\n\n${parsed.data.content}`,
        highlights: 'Saved from 2027 Vision Board',
      })
      .returning();
    res.status(201).json({ entry });
  } catch (err) {
    console.error('POST /api/vision-board/daily-reflection failed:', err);
    res.status(500).json({ error: 'Could not save reflection to Journal.' });
  }
});

export default router;
