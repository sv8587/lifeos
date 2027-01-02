import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  calendarEvents,
  goals,
  growthLearningLogs,
  growthMonthlyTracks,
  growthSkillMilestones,
  growthSkillResources,
  growthSkills,
  languageTracks,
  type MonthlyTrackResource,
  type MonthlyWeekPlan,
} from '../db/schema.ts';
import {
  CURRICULUM_2027,
  GROWTH_CATEGORIES,
  MONTH_NAMES,
  SUGGESTED_SKILLS_LIBRARY,
  buildSeededResources,
  buildSeededWeeks,
  computeLearningStreak,
  computeMonthlyTrackProgress,
} from '../lib/growthCurriculum2027.ts';
import { getTodayIsoIst, isValidIsoDateString } from '../lib/dateTimeFormat.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { isSafeHttpUrl } from './validation.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDateString, 'Invalid date');

const skillCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).default('Software Development'),
  trackKind: z.enum(['academic', 'non_academic']).optional().default('academic'),
  currentLevel: z.string().trim().max(40).optional().default('Not Started'),
  targetLevel: z.string().trim().max(40).optional().default('Intermediate'),
  status: z.enum(['not_started', 'in_progress', 'paused', 'completed', 'abandoned']).optional().default('not_started'),
  stage: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Practical Application']).optional().default('Beginner'),
  difficulty: z.enum(['foundational', 'intermediate', 'advanced']).optional().default('foundational'),
  startDate: isoDateSchema.nullable().optional(),
  targetDate: isoDateSchema.nullable().optional(),
  plannedHours: z.coerce.number().finite().min(0.5).max(1000).optional().default(12),
  notes: z.string().max(4000).optional().default(''),
});

const skillUpdateSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  trackKind: z.enum(['academic', 'non_academic']).optional(),
  currentLevel: z.string().trim().max(40).optional(),
  targetLevel: z.string().trim().max(40).optional(),
  status: z.enum(['not_started', 'in_progress', 'paused', 'completed', 'abandoned']).optional(),
  stage: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Practical Application']).optional(),
  difficulty: z.enum(['foundational', 'intermediate', 'advanced']).optional(),
  startDate: isoDateSchema.nullable().optional(),
  targetDate: isoDateSchema.nullable().optional(),
  plannedHours: z.coerce.number().finite().min(0.5).max(1000).optional(),
  actualHours: z.coerce.number().finite().min(0).max(5000).optional(),
  completionEvidence: z.string().max(4000).optional(),
  certifications: z.string().max(2000).optional(),
  assessmentNotes: z.string().max(4000).optional(),
  selfAssessedProficiency: z.coerce.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(4000).optional(),
});

const milestoneCreateSchema = z.object({
  stage: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Practical Application']).optional().default('Beginner'),
  title: z.string().trim().min(1).max(240),
  description: z.string().max(1000).optional().default(''),
  itemType: z.enum(['lesson', 'milestone', 'practice', 'project', 'assessment', 'experiment', 'reflection']).optional().default('milestone'),
  dueDate: isoDateSchema.nullable().optional(),
  weekNumber: z.coerce.number().int().min(1).max(4).nullable().optional(),
  evidenceUrl: z.string().max(500).refine(isSafeHttpUrl, 'Invalid URL').optional().default(''),
});

const resourceCreateSchema = z.object({
  title: z.string().trim().min(1).max(240),
  resourceType: z.enum(['doc', 'course', 'book', 'video', 'documentary', 'article', 'repo', 'exercise', 'certification']).optional().default('doc'),
  url: z.string().max(500).refine(isSafeHttpUrl, 'Invalid URL').optional().default(''),
  notes: z.string().max(1000).optional().default(''),
});

const weekActivitySchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(300),
  kind: z.enum(['lesson', 'exercise', 'project', 'reading', 'reflection', 'assessment']),
  estimatedMinutes: z.coerce.number().int().min(5).max(600),
  completed: z.boolean(),
});

const weekPlanSchema = z.object({
  weekNumber: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  title: z.string().trim().min(1).max(200),
  objective: z.string().max(600),
  topics: z.array(z.string().max(140)).max(20),
  activities: z.array(weekActivitySchema).max(30),
  resources: z.array(z.object({ title: z.string().max(200), url: z.string().max(500).refine(isSafeHttpUrl), type: z.string().max(40) })).max(15),
  practicalExercise: z.string().max(1000),
  milestone: z.string().max(400),
  milestoneCompleted: z.boolean(),
});

const monthlyTrackPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  learningObjective: z.string().max(1000).optional(),
  difficulty: z.enum(['foundational', 'intermediate', 'advanced']).optional(),
  weeklyTargetHours: z.coerce.number().finite().min(0.5).max(40).optional(),
  status: z.enum(['upcoming', 'active', 'paused', 'completed', 'carried_forward']).optional(),
  finalProjectTitle: z.string().max(240).optional(),
  finalProjectDescription: z.string().max(1500).optional(),
  finalProjectCompleted: z.boolean().optional(),
  finalProjectEvidence: z.string().max(2000).optional(),
  finalAssessmentPrompt: z.string().max(1000).optional(),
  finalAssessmentResponse: z.string().max(4000).optional(),
  selfAssessedProficiency: z.coerce.number().int().min(1).max(5).nullable().optional(),
  reflectionQuestions: z.array(z.string().max(400)).max(10).optional(),
  reflectionNotes: z.string().max(4000).optional(),
  completionCriteria: z.string().max(1000).optional(),
  weeks: z.array(weekPlanSchema).length(4).optional(),
  resources: z.array(z.object({
    id: z.string().min(1).max(80),
    title: z.string().trim().min(1).max(240),
    url: z.string().max(500).refine(isSafeHttpUrl),
    type: z.enum(['doc', 'course', 'book', 'video', 'documentary', 'article', 'repo', 'exercise', 'certification']),
    completed: z.boolean(),
    notes: z.string().max(1000),
  })).max(30).optional(),
});

const learningLogCreateSchema = z.object({
  skillId: z.string().max(80).nullable().optional(),
  monthlyTrackId: z.string().max(80).nullable().optional(),
  trackKind: z.enum(['academic', 'non_academic']).optional().default('academic'),
  date: isoDateSchema,
  durationMinutes: z.coerce.number().int().min(5).max(600),
  topic: z.string().trim().max(240).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
});

/**
 * Idempotently seeds suggested skill library (linking languages to existing `language_tracks`)
 * and the 24-track 2027 two-track monthly curriculum (1 Academic + 1 Non-Academic per month).
 */
async function ensureGrowthSeeded(uid: string, year = 2027) {
  const existingTracks = await db
    .select({ id: growthMonthlyTracks.id, month: growthMonthlyTracks.month, trackKind: growthMonthlyTracks.trackKind })
    .from(growthMonthlyTracks)
    .where(and(eq(growthMonthlyTracks.userId, uid), eq(growthMonthlyTracks.year, year)));

  const existingSkills = await db
    .select({ id: growthSkills.id, name: growthSkills.name })
    .from(growthSkills)
    .where(eq(growthSkills.userId, uid));

  const langTracks = await db.select().from(languageTracks).where(eq(languageTracks.userId, uid));
  const langByName = new Map(langTracks.map((l) => [l.language.toLowerCase(), l.id]));

  if (existingSkills.length === 0) {
    for (const seed of SUGGESTED_SKILLS_LIBRARY) {
      await db
        .insert(growthSkills)
        .values({
          id: genId('gsk'),
          userId: uid,
          name: seed.name,
          category: seed.category,
          trackKind: seed.trackKind,
          linkedLanguageTrackId: seed.languageLink ? (langByName.get(seed.languageLink.toLowerCase()) || null) : null,
          currentLevel: 'Not Started',
          targetLevel: 'Intermediate',
          status: 'not_started',
          stage: 'Beginner',
          difficulty: seed.difficulty,
          plannedHours: seed.plannedHours.toFixed(1),
          actualHours: '0.0',
          isSuggested: true,
        })
        .onConflictDoNothing();
    }
  }

  if (year === 2027 && existingTracks.length < 24) {
    const todayMonth = Number(getTodayIsoIst().slice(5, 7));
    const existingSet = new Set(existingTracks.map((t) => `${t.month}:${t.trackKind}`));

    for (const seed of CURRICULUM_2027) {
      const key = `${seed.month}:${seed.trackKind}`;
      if (existingSet.has(key)) continue;

      const weeks = buildSeededWeeks(seed);
      const resources = buildSeededResources(seed);
      const status = seed.month === todayMonth ? 'active' : 'upcoming';

      await db
        .insert(growthMonthlyTracks)
        .values({
          id: genId('gmt'),
          userId: uid,
          year: 2027,
          month: seed.month,
          trackKind: seed.trackKind,
          title: seed.title,
          category: seed.category,
          learningObjective: seed.learningObjective,
          difficulty: seed.difficulty,
          weeklyTargetHours: seed.weeklyTargetHours.toFixed(1),
          plannedHours: (seed.weeklyTargetHours * 4).toFixed(1),
          actualHours: '0.0',
          status,
          finalProjectTitle: seed.finalProjectTitle,
          finalProjectDescription: seed.finalProjectDescription,
          finalProjectCompleted: false,
          finalAssessmentPrompt: seed.finalAssessmentPrompt,
          reflectionQuestions: seed.reflectionQuestions,
          completionCriteria: seed.completionCriteria,
          weeks,
          resources,
          progressPercent: 0,
        })
        .onConflictDoNothing();
    }
  }
}

async function recomputeSkillProgress(uid: string, skillId: string) {
  const milestones = await db
    .select()
    .from(growthSkillMilestones)
    .where(and(eq(growthSkillMilestones.skillId, skillId), eq(growthSkillMilestones.userId, uid)));
  const total = milestones.length;
  const done = milestones.filter((m) => m.completed).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  await db
    .update(growthSkills)
    .set({
      lessonsTotal: total,
      lessonsCompleted: done,
      progressPercent: pct,
      updatedAt: new Date(),
    })
    .where(and(eq(growthSkills.id, skillId), eq(growthSkills.userId, uid)));

  return { total, done, pct };
}

router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = getTodayIsoIst();
    const year = Number(req.query.year) || 2027;
    const monthParam = Math.max(1, Math.min(12, Number(req.query.month) || Number(today.slice(5, 7)) || 1));

    await ensureGrowthSeeded(uid, year);

    const [skillRows, trackRows, milestoneRows, logRows, langRows] = await Promise.all([
      db.select().from(growthSkills).where(eq(growthSkills.userId, uid)).orderBy(asc(growthSkills.category), asc(growthSkills.name)),
      db.select().from(growthMonthlyTracks).where(and(eq(growthMonthlyTracks.userId, uid), eq(growthMonthlyTracks.year, year))).orderBy(asc(growthMonthlyTracks.month), asc(growthMonthlyTracks.trackKind)),
      db.select().from(growthSkillMilestones).where(eq(growthSkillMilestones.userId, uid)).orderBy(asc(growthSkillMilestones.dueDate)),
      db.select().from(growthLearningLogs).where(eq(growthLearningLogs.userId, uid)).orderBy(desc(growthLearningLogs.date), desc(growthLearningLogs.createdAt)),
      db.select().from(languageTracks).where(eq(languageTracks.userId, uid)),
    ]);

    const langMap = new Map(langRows.map((l) => [l.id, l]));

    const skills = skillRows.map((s) => {
      const lang = s.linkedLanguageTrackId ? langMap.get(s.linkedLanguageTrackId) || null : null;
      return {
        ...s,
        plannedHours: Number(s.plannedHours) || 0,
        actualHours: Number(s.actualHours) || 0,
        linkedLanguage: lang
          ? { id: lang.id, language: lang.language, currentLevel: lang.currentLevel, streakDays: lang.streakDays, dailyGoalMinutes: lang.dailyGoalMinutes }
          : null,
      };
    });

    const tracks = trackRows.map((t) => ({
      ...t,
      weeklyTargetHours: Number(t.weeklyTargetHours) || 0,
      plannedHours: Number(t.plannedHours) || 0,
      actualHours: Number(t.actualHours) || 0,
    }));

    const activeMonthAcademic = tracks.find((t) => t.month === monthParam && t.trackKind === 'academic') || null;
    const activeMonthNonAcademic = tracks.find((t) => t.month === monthParam && t.trackKind === 'non_academic') || null;

    const totalMinutesLogged = logRows.reduce((s, l) => s + (Number(l.durationMinutes) || 0), 0);
    const totalHours = +(totalMinutesLogged / 60).toFixed(1);
    const streakDays = computeLearningStreak(logRows.map((l) => l.date), today);

    // Consistency in current month
    const monthPrefix = `${year}-${String(monthParam).padStart(2, '0')}-`;
    const activeDaysThisMonth = new Set(logRows.filter((l) => l.date.startsWith(monthPrefix)).map((l) => l.date)).size;
    const consistencyPct = Math.min(100, Math.round((activeDaysThisMonth / 20) * 100));

    // Planned vs actual hours across 12 months
    const monthlyChart = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const mTracks = tracks.filter((t) => t.month === m);
      const planned = mTracks.reduce((s, t) => s + t.plannedHours, 0);
      const mPrefix = `${year}-${String(m).padStart(2, '0')}-`;
      const actualMins = logRows.filter((l) => l.date.startsWith(mPrefix)).reduce((s, l) => s + (Number(l.durationMinutes) || 0), 0);
      const academicPct = mTracks.find((t) => t.trackKind === 'academic')?.progressPercent ?? 0;
      const nonAcademicPct = mTracks.find((t) => t.trackKind === 'non_academic')?.progressPercent ?? 0;
      return {
        month: m,
        label: MONTH_NAMES[idx].slice(0, 3),
        plannedHours: +planned.toFixed(1),
        actualHours: +(actualMins / 60).toFixed(1),
        academicPct,
        nonAcademicPct,
      };
    });

    // Activity calendar (last 90 days)
    const activityMap: Record<string, number> = {};
    for (const l of logRows) {
      activityMap[l.date] = (activityMap[l.date] || 0) + (Number(l.durationMinutes) || 0);
    }

    const upcomingMilestones = milestoneRows
      .filter((m) => !m.completed && m.dueDate && m.dueDate >= today)
      .slice(0, 6)
      .map((m) => ({
        ...m,
        skillName: skills.find((s) => s.id === m.skillId)?.name || 'Skill',
      }));

    res.json({
      year,
      month: monthParam,
      categories: GROWTH_CATEGORIES,
      kpis: {
        activeTracksCount: tracks.filter((t) => t.status === 'active').length,
        totalLearningHours: totalHours,
        skillsInProgress: skills.filter((s) => s.status === 'in_progress').length,
        skillsCompleted: skills.filter((s) => s.status === 'completed').length,
        skillsPaused: skills.filter((s) => s.status === 'paused' || s.status === 'abandoned').length,
        monthlyTracksCompleted: tracks.filter((t) => t.status === 'completed' || t.progressPercent === 100).length,
        totalMilestonesCompleted: milestoneRows.filter((m) => m.completed).length,
        streakDays,
        consistencyPct,
      },
      activeMonth: {
        month: monthParam,
        monthName: MONTH_NAMES[monthParam - 1],
        academic: activeMonthAcademic,
        nonAcademic: activeMonthNonAcademic,
      },
      monthlyTracks: tracks,
      skills,
      recentLogs: logRows.slice(0, 30),
      recentlyUpdatedSkills: [...skills].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 5),
      upcomingMilestones,
      monthlyChart,
      activityMap,
    });
  } catch (err) {
    console.error('Growth overview error:', err);
    res.status(500).json({ error: 'Could not load Skills & Personal Growth.' });
  }
});

router.post('/skills', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = skillCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid skill data.' });
      return;
    }
    const d = parsed.data;
    const [created] = await db
      .insert(growthSkills)
      .values({
        id: genId('gsk'),
        userId: uid,
        name: d.name,
        category: d.category,
        trackKind: d.trackKind,
        currentLevel: d.currentLevel,
        targetLevel: d.targetLevel,
        status: d.status,
        stage: d.stage,
        difficulty: d.difficulty,
        startDate: d.startDate || null,
        targetDate: d.targetDate || null,
        plannedHours: d.plannedHours.toFixed(1),
        notes: d.notes,
        isSuggested: false,
      })
      .returning();
    res.status(201).json({ skill: { ...created, plannedHours: Number(created.plannedHours), actualHours: Number(created.actualHours) } });
  } catch (err: unknown) {
    const code = (err as { code?: string; cause?: { code?: string } })?.code || (err as { cause?: { code?: string } })?.cause?.code;
    if (code === '23505') {
      res.status(409).json({ error: 'A skill with this name already exists in your library.' });
      return;
    }
    console.error('Create skill error:', err);
    res.status(500).json({ error: 'Could not create skill.' });
  }
});

router.get('/skills/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db
      .select()
      .from(growthSkills)
      .where(and(eq(growthSkills.id, req.params.id), eq(growthSkills.userId, uid)))
      .limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    const [milestones, resources, logs, linkedLang] = await Promise.all([
      db.select().from(growthSkillMilestones).where(and(eq(growthSkillMilestones.skillId, found[0].id), eq(growthSkillMilestones.userId, uid))).orderBy(asc(growthSkillMilestones.sortOrder), asc(growthSkillMilestones.createdAt)),
      db.select().from(growthSkillResources).where(and(eq(growthSkillResources.skillId, found[0].id), eq(growthSkillResources.userId, uid))).orderBy(desc(growthSkillResources.createdAt)),
      db.select().from(growthLearningLogs).where(and(eq(growthLearningLogs.skillId, found[0].id), eq(growthLearningLogs.userId, uid))).orderBy(desc(growthLearningLogs.date)),
      found[0].linkedLanguageTrackId
        ? db.select().from(languageTracks).where(and(eq(languageTracks.id, found[0].linkedLanguageTrackId), eq(languageTracks.userId, uid))).limit(1)
        : Promise.resolve([]),
    ]);

    res.json({
      skill: { ...found[0], plannedHours: Number(found[0].plannedHours), actualHours: Number(found[0].actualHours) },
      milestones,
      resources,
      logs,
      linkedLanguage: linkedLang[0] || null,
    });
  } catch (err) {
    console.error('Skill workspace load error:', err);
    res.status(500).json({ error: 'Could not load skill workspace.' });
  }
});

router.patch('/skills/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = skillUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid skill update.' });
      return;
    }
    const d = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (d.name !== undefined) patch.name = d.name;
    if (d.category !== undefined) patch.category = d.category;
    if (d.trackKind !== undefined) patch.trackKind = d.trackKind;
    if (d.currentLevel !== undefined) patch.currentLevel = d.currentLevel;
    if (d.targetLevel !== undefined) patch.targetLevel = d.targetLevel;
    if (d.status !== undefined) patch.status = d.status;
    if (d.stage !== undefined) patch.stage = d.stage;
    if (d.difficulty !== undefined) patch.difficulty = d.difficulty;
    if (d.startDate !== undefined) patch.startDate = d.startDate;
    if (d.targetDate !== undefined) patch.targetDate = d.targetDate;
    if (d.plannedHours !== undefined) patch.plannedHours = d.plannedHours.toFixed(1);
    if (d.actualHours !== undefined) patch.actualHours = d.actualHours.toFixed(1);
    if (d.completionEvidence !== undefined) patch.completionEvidence = d.completionEvidence;
    if (d.certifications !== undefined) patch.certifications = d.certifications;
    if (d.assessmentNotes !== undefined) patch.assessmentNotes = d.assessmentNotes;
    if (d.selfAssessedProficiency !== undefined) patch.selfAssessedProficiency = d.selfAssessedProficiency;
    if (d.notes !== undefined) patch.notes = d.notes;

    const [updated] = await db
      .update(growthSkills)
      .set(patch)
      .where(and(eq(growthSkills.id, req.params.id), eq(growthSkills.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    res.json({ skill: { ...updated, plannedHours: Number(updated.plannedHours), actualHours: Number(updated.actualHours) } });
  } catch (err) {
    console.error('Update skill error:', err);
    res.status(500).json({ error: 'Could not update skill.' });
  }
});

router.delete('/skills/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(growthSkills)
      .where(and(eq(growthSkills.id, req.params.id), eq(growthSkills.userId, uid)))
      .returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete skill error:', err);
    res.status(500).json({ error: 'Could not delete skill.' });
  }
});

router.post('/skills/:id/milestones', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = milestoneCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid milestone.' });
      return;
    }
    const found = await db.select().from(growthSkills).where(and(eq(growthSkills.id, req.params.id), eq(growthSkills.userId, uid))).limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    const [created] = await db
      .insert(growthSkillMilestones)
      .values({
        id: genId('gms'),
        userId: uid,
        skillId: found[0].id,
        stage: parsed.data.stage,
        title: parsed.data.title,
        description: parsed.data.description,
        itemType: parsed.data.itemType,
        dueDate: parsed.data.dueDate || null,
        weekNumber: parsed.data.weekNumber ?? null,
        evidenceUrl: parsed.data.evidenceUrl,
      })
      .returning();
    const progress = await recomputeSkillProgress(uid, found[0].id);
    res.status(201).json({ milestone: created, progress });
  } catch (err) {
    console.error('Create milestone error:', err);
    res.status(500).json({ error: 'Could not create milestone.' });
  }
});

router.patch('/milestones/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const existing = await db.select().from(growthSkillMilestones).where(and(eq(growthSkillMilestones.id, req.params.id), eq(growthSkillMilestones.userId, uid))).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    const completed = typeof req.body?.completed === 'boolean' ? req.body.completed : existing[0].completed;
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 240) : existing[0].title;
    const evidenceUrl = typeof req.body?.evidenceUrl === 'string' && isSafeHttpUrl(req.body.evidenceUrl) ? req.body.evidenceUrl : existing[0].evidenceUrl;

    const [updated] = await db
      .update(growthSkillMilestones)
      .set({
        title,
        completed,
        completedAt: completed ? (existing[0].completedAt || new Date()) : null,
        evidenceUrl,
        updatedAt: new Date(),
      })
      .where(eq(growthSkillMilestones.id, existing[0].id))
      .returning();
    const progress = await recomputeSkillProgress(uid, existing[0].skillId);
    res.json({ milestone: updated, progress });
  } catch (err) {
    console.error('Update milestone error:', err);
    res.status(500).json({ error: 'Could not update milestone.' });
  }
});

router.delete('/milestones/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db.delete(growthSkillMilestones).where(and(eq(growthSkillMilestones.id, req.params.id), eq(growthSkillMilestones.userId, uid))).returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    const progress = await recomputeSkillProgress(uid, deleted[0].skillId);
    res.json({ ok: true, progress });
  } catch (err) {
    console.error('Delete milestone error:', err);
    res.status(500).json({ error: 'Could not delete milestone.' });
  }
});

router.post('/skills/:id/resources', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = resourceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid resource.' });
      return;
    }
    const found = await db.select().from(growthSkills).where(and(eq(growthSkills.id, req.params.id), eq(growthSkills.userId, uid))).limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    const [created] = await db
      .insert(growthSkillResources)
      .values({
        id: genId('gres'),
        userId: uid,
        skillId: found[0].id,
        title: parsed.data.title,
        resourceType: parsed.data.resourceType,
        url: parsed.data.url,
        notes: parsed.data.notes,
      })
      .returning();
    res.status(201).json({ resource: created });
  } catch (err) {
    console.error('Create resource error:', err);
    res.status(500).json({ error: 'Could not add resource.' });
  }
});

router.patch('/resources/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const completed = typeof req.body?.completed === 'boolean' ? req.body.completed : undefined;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 1000) : undefined;
    const [updated] = await db
      .update(growthSkillResources)
      .set({
        ...(completed !== undefined ? { completed } : {}),
        ...(notes !== undefined ? { notes } : {}),
      })
      .where(and(eq(growthSkillResources.id, req.params.id), eq(growthSkillResources.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ resource: updated });
  } catch (err) {
    console.error('Update resource error:', err);
    res.status(500).json({ error: 'Could not update resource.' });
  }
});

router.delete('/resources/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db.delete(growthSkillResources).where(and(eq(growthSkillResources.id, req.params.id), eq(growthSkillResources.userId, uid))).returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete resource error:', err);
    res.status(500).json({ error: 'Could not delete resource.' });
  }
});

router.post('/skills/:id/link-goal', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db.select().from(growthSkills).where(and(eq(growthSkills.id, req.params.id), eq(growthSkills.userId, uid))).limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    if (found[0].linkedGoalId) {
      res.json({ goalId: found[0].linkedGoalId, alreadyLinked: true });
      return;
    }
    const gid = genId('goal');
    await db.insert(goals).values({
      id: gid,
      userId: uid,
      title: `Master ${found[0].name}`,
      description: `${found[0].category} · Target: ${found[0].targetLevel}`,
      category: found[0].trackKind === 'academic' ? 'Academic Skills' : 'Personal Growth',
      priority: 'medium',
      status: found[0].status === 'completed' ? 'completed' : 'active',
      targetDate: found[0].targetDate,
      targetValue: '100',
      currentValue: String(found[0].progressPercent),
      unit: '%',
      progressPercent: found[0].progressPercent,
    });
    await db.update(growthSkills).set({ linkedGoalId: gid, updatedAt: new Date() }).where(eq(growthSkills.id, found[0].id));
    res.status(201).json({ goalId: gid });
  } catch (err) {
    console.error('Link skill goal error:', err);
    res.status(500).json({ error: 'Could not link skill to Goals.' });
  }
});

// Two-track Monthly Learning Endpoints
router.get('/monthly-tracks/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db
      .select()
      .from(growthMonthlyTracks)
      .where(and(eq(growthMonthlyTracks.id, req.params.id), eq(growthMonthlyTracks.userId, uid)))
      .limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Monthly track not found.' });
      return;
    }
    const logs = await db
      .select()
      .from(growthLearningLogs)
      .where(and(eq(growthLearningLogs.monthlyTrackId, found[0].id), eq(growthLearningLogs.userId, uid)))
      .orderBy(desc(growthLearningLogs.date));

    res.json({
      track: {
        ...found[0],
        weeklyTargetHours: Number(found[0].weeklyTargetHours) || 0,
        plannedHours: Number(found[0].plannedHours) || 0,
        actualHours: Number(found[0].actualHours) || 0,
      },
      logs,
    });
  } catch (err) {
    console.error('Load monthly track error:', err);
    res.status(500).json({ error: 'Could not load monthly track.' });
  }
});

router.patch('/monthly-tracks/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = monthlyTrackPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid monthly track update.' });
      return;
    }
    const existing = await db
      .select()
      .from(growthMonthlyTracks)
      .where(and(eq(growthMonthlyTracks.id, req.params.id), eq(growthMonthlyTracks.userId, uid)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Monthly track not found.' });
      return;
    }

    const d = parsed.data;
    const nextWeeks: MonthlyWeekPlan[] = d.weeks ?? existing[0].weeks;
    const nextFinalDone = d.finalProjectCompleted ?? existing[0].finalProjectCompleted;
    const nextProgress = computeMonthlyTrackProgress(nextWeeks, nextFinalDone);
    const nextWeeklyHours = d.weeklyTargetHours ?? Number(existing[0].weeklyTargetHours);
    const nextResources: MonthlyTrackResource[] = d.resources ?? existing[0].resources;

    const [updated] = await db
      .update(growthMonthlyTracks)
      .set({
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.learningObjective !== undefined ? { learningObjective: d.learningObjective } : {}),
        ...(d.difficulty !== undefined ? { difficulty: d.difficulty } : {}),
        weeklyTargetHours: nextWeeklyHours.toFixed(1),
        plannedHours: (nextWeeklyHours * 4).toFixed(1),
        ...(d.status !== undefined ? { status: d.status } : {}),
        ...(d.finalProjectTitle !== undefined ? { finalProjectTitle: d.finalProjectTitle } : {}),
        ...(d.finalProjectDescription !== undefined ? { finalProjectDescription: d.finalProjectDescription } : {}),
        finalProjectCompleted: nextFinalDone,
        ...(d.finalProjectEvidence !== undefined ? { finalProjectEvidence: d.finalProjectEvidence } : {}),
        ...(d.finalAssessmentPrompt !== undefined ? { finalAssessmentPrompt: d.finalAssessmentPrompt } : {}),
        ...(d.finalAssessmentResponse !== undefined ? { finalAssessmentResponse: d.finalAssessmentResponse } : {}),
        ...(d.selfAssessedProficiency !== undefined ? { selfAssessedProficiency: d.selfAssessedProficiency } : {}),
        ...(d.reflectionQuestions !== undefined ? { reflectionQuestions: d.reflectionQuestions } : {}),
        ...(d.reflectionNotes !== undefined ? { reflectionNotes: d.reflectionNotes } : {}),
        ...(d.completionCriteria !== undefined ? { completionCriteria: d.completionCriteria } : {}),
        weeks: nextWeeks,
        resources: nextResources,
        progressPercent: nextProgress,
        updatedAt: new Date(),
      })
      .where(eq(growthMonthlyTracks.id, existing[0].id))
      .returning();

    res.json({
      track: {
        ...updated,
        weeklyTargetHours: Number(updated.weeklyTargetHours) || 0,
        plannedHours: Number(updated.plannedHours) || 0,
        actualHours: Number(updated.actualHours) || 0,
      },
    });
  } catch (err) {
    console.error('Update monthly track error:', err);
    res.status(500).json({ error: 'Could not update monthly track.' });
  }
});

router.post('/monthly-tracks/:id/carry-forward', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const existing = await db
      .select()
      .from(growthMonthlyTracks)
      .where(and(eq(growthMonthlyTracks.id, req.params.id), eq(growthMonthlyTracks.userId, uid)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    const targetMonth = Math.min(12, Math.max(1, Number(req.body?.targetMonth) || (existing[0].month < 12 ? existing[0].month + 1 : 12)));
    const sourceLabel = `${MONTH_NAMES[existing[0].month - 1]} ${existing[0].year}`;

    const target = await db
      .select()
      .from(growthMonthlyTracks)
      .where(
        and(
          eq(growthMonthlyTracks.userId, uid),
          eq(growthMonthlyTracks.year, existing[0].year),
          eq(growthMonthlyTracks.month, targetMonth),
          eq(growthMonthlyTracks.trackKind, existing[0].trackKind),
        ),
      )
      .limit(1);

    await db
      .update(growthMonthlyTracks)
      .set({ status: 'carried_forward', updatedAt: new Date() })
      .where(eq(growthMonthlyTracks.id, existing[0].id));

    if (target[0] && target[0].id !== existing[0].id) {
      await db
        .update(growthMonthlyTracks)
        .set({
          carriedFromMonth: sourceLabel,
          updatedAt: new Date(),
        })
        .where(eq(growthMonthlyTracks.id, target[0].id));
    }

    res.json({ ok: true, carriedFrom: sourceLabel, targetMonth });
  } catch (err) {
    console.error('Carry forward error:', err);
    res.status(500).json({ error: 'Could not carry forward track.' });
  }
});

router.post('/monthly-tracks/:id/schedule-week', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db
      .select()
      .from(growthMonthlyTracks)
      .where(and(eq(growthMonthlyTracks.id, req.params.id), eq(growthMonthlyTracks.userId, uid)))
      .limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Monthly track not found.' });
      return;
    }
    const startDate = isoDateSchema.parse(req.body?.startDate || getTodayIsoIst());
    const startTime = typeof req.body?.startTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.startTime)
      ? req.body.startTime
      : (found[0].trackKind === 'academic' ? '20:00' : '18:30');
    const sessionMinutes = Math.max(20, Math.min(120, Number(req.body?.durationMinutes) || (found[0].trackKind === 'academic' ? 60 : 45)));

    // Distribute flexibly: academic Mon/Thu, non-academic Wed/Sat (never both tracks every day!)
    const dayOffsets = found[0].trackKind === 'academic' ? [0, 3] : [2, 5];
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const createdEvents = [];

    for (const offset of dayOffsets) {
      const dt = new Date(Date.UTC(sy, sm - 1, sd + offset));
      const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      const [h, m] = startTime.split(':').map(Number);
      const endTotal = Math.min(23 * 60 + 55, h * 60 + m + sessionMinutes);
      const endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;

      const [ev] = await db
        .insert(calendarEvents)
        .values({
          id: genId('evt'),
          userId: uid,
          title: `${found[0].trackKind === 'academic' ? 'Academic' : 'Enrichment'}: ${found[0].title}`,
          description: `Flexible weekly session · ${found[0].learningObjective}`,
          category: found[0].trackKind === 'academic' ? 'Skill Growth' : 'Personal Enrichment',
          eventType: 'flexible',
          date: iso,
          startTime,
          endTime,
          color: found[0].trackKind === 'academic' ? '#6d52c7' : '#d97706',
          source: 'growth_module',
        })
        .returning();
      createdEvents.push(ev);
    }

    res.status(201).json({ events: createdEvents });
  } catch (err) {
    console.error('Schedule growth week error:', err);
    res.status(500).json({ error: 'Could not schedule learning sessions.' });
  }
});

router.post('/logs', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = learningLogCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid learning log.' });
      return;
    }
    const d = parsed.data;
    const hoursDelta = +(d.durationMinutes / 60).toFixed(2);

    const [created] = await db
      .insert(growthLearningLogs)
      .values({
        id: genId('glog'),
        userId: uid,
        skillId: d.skillId || null,
        monthlyTrackId: d.monthlyTrackId || null,
        trackKind: d.trackKind,
        date: d.date,
        durationMinutes: d.durationMinutes,
        topic: d.topic,
        notes: d.notes,
      })
      .returning();

    if (d.skillId) {
      const sk = await db.select().from(growthSkills).where(and(eq(growthSkills.id, d.skillId), eq(growthSkills.userId, uid))).limit(1);
      if (sk[0]) {
        const nextHrs = +(Number(sk[0].actualHours) + hoursDelta).toFixed(1);
        await db.update(growthSkills).set({ actualHours: nextHrs.toFixed(1), status: sk[0].status === 'not_started' ? 'in_progress' : sk[0].status, updatedAt: new Date() }).where(eq(growthSkills.id, sk[0].id));
      }
    }

    if (d.monthlyTrackId) {
      const mt = await db.select().from(growthMonthlyTracks).where(and(eq(growthMonthlyTracks.id, d.monthlyTrackId), eq(growthMonthlyTracks.userId, uid))).limit(1);
      if (mt[0]) {
        const nextHrs = +(Number(mt[0].actualHours) + hoursDelta).toFixed(1);
        await db.update(growthMonthlyTracks).set({ actualHours: nextHrs.toFixed(1), status: mt[0].status === 'upcoming' ? 'active' : mt[0].status, updatedAt: new Date() }).where(eq(growthMonthlyTracks.id, mt[0].id));
      }
    }

    res.status(201).json({ log: created });
  } catch (err) {
    console.error('Create learning log error:', err);
    res.status(500).json({ error: 'Could not log learning session.' });
  }
});

router.delete('/logs/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(growthLearningLogs)
      .where(and(eq(growthLearningLogs.id, req.params.id), eq(growthLearningLogs.userId, uid)))
      .returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Log not found.' });
      return;
    }
    const removed = deleted[0];
    const hoursDelta = +(Number(removed.durationMinutes || 0) / 60).toFixed(2);
    if (removed.skillId && hoursDelta > 0) {
      const sk = await db.select().from(growthSkills).where(and(eq(growthSkills.id, removed.skillId), eq(growthSkills.userId, uid))).limit(1);
      if (sk[0]) {
        const nextHrs = Math.max(0, +(Number(sk[0].actualHours) - hoursDelta).toFixed(1));
        await db.update(growthSkills).set({ actualHours: nextHrs.toFixed(1), updatedAt: new Date() }).where(eq(growthSkills.id, sk[0].id));
      }
    }
    if (removed.monthlyTrackId && hoursDelta > 0) {
      const mt = await db.select().from(growthMonthlyTracks).where(and(eq(growthMonthlyTracks.id, removed.monthlyTrackId), eq(growthMonthlyTracks.userId, uid))).limit(1);
      if (mt[0]) {
        const nextHrs = Math.max(0, +(Number(mt[0].actualHours) - hoursDelta).toFixed(1));
        await db.update(growthMonthlyTracks).set({ actualHours: nextHrs.toFixed(1), updatedAt: new Date() }).where(eq(growthMonthlyTracks.id, mt[0].id));
      }
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete learning log error:', err);
    res.status(500).json({ error: 'Could not delete learning log.' });
  }
});

export default router;
