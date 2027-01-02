import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicSubjects,
  annualVisions,
  bucketListItems,
  calendarEvents,
  challengeLogs,
  challenges,
  dailyRoutineInstances,
  goals,
  habitCompletions,
  habits,
  notes,
  projects,
  resetSessions,
  tasks,
  type ResetChecklistItem,
  type VisionMilestone,
  type VisionPillar,
} from '../db/schema.ts';
import { getTodayIsoIst, isValidIsoDateString } from '../lib/dateTimeFormat.ts';
import {
  addDaysIso,
  buildDefaultVisionPillars,
  buildResetChecklist,
  computeChallengeStreaks,
} from '../lib/lifeExpansionHelpers.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDateString, 'Invalid date');
const nullableId = z.string().trim().min(1).max(120).nullable().optional();

async function ensureOwned<T extends { id: string }>(
  table: any,
  userIdCol: any,
  idCol: any,
  uid: string,
  id: string | null | undefined,
): Promise<string | null> {
  if (!id) return null;
  const rows = (await db
    .select({ id: idCol })
    .from(table)
    .where(and(eq(idCol, id), eq(userIdCol, uid)))
    .limit(1)) as T[];
  return rows[0] ? rows[0].id : null;
}

// ---------------------------------------------------------------------------
// 1. NOTES
// ---------------------------------------------------------------------------

const noteCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(40000).optional().default(''),
  folder: z.string().trim().min(1).max(80).optional().default('General'),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  isPinned: z.boolean().optional().default(false),
  isArchived: z.boolean().optional().default(false),
  linkedProjectId: nullableId,
  linkedGoalId: nullableId,
  linkedTaskId: nullableId,
  linkedSubjectId: nullableId,
});

const noteUpdateSchema = noteCreateSchema.partial();

router.get('/notes', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(notes)
      .where(eq(notes.userId, uid))
      .orderBy(desc(notes.isPinned), desc(notes.updatedAt));
    res.json({ notes: rows });
  } catch (err) {
    console.error('GET /api/life/notes failed:', err);
    res.status(500).json({ error: 'Failed to load notes.' });
  }
});

router.post('/notes', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = noteCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid note input.', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const [linkedProjectId, linkedGoalId, linkedTaskId, linkedSubjectId] = await Promise.all([
      ensureOwned(projects, projects.userId, projects.id, uid, d.linkedProjectId),
      ensureOwned(goals, goals.userId, goals.id, uid, d.linkedGoalId),
      ensureOwned(tasks, tasks.userId, tasks.id, uid, d.linkedTaskId),
      ensureOwned(academicSubjects, academicSubjects.userId, academicSubjects.id, uid, d.linkedSubjectId),
    ]);
    const now = new Date();
    const [created] = await db
      .insert(notes)
      .values({
        id: genId('note'),
        userId: uid,
        title: d.title,
        content: d.content,
        folder: d.folder,
        tags: d.tags,
        isPinned: d.isPinned,
        isArchived: d.isArchived,
        linkedProjectId,
        linkedGoalId,
        linkedTaskId,
        linkedSubjectId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ note: created });
  } catch (err) {
    console.error('POST /api/life/notes failed:', err);
    res.status(500).json({ error: 'Failed to create note.' });
  }
});

router.patch('/notes/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params.id;
    const parsed = noteUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid note update.' });
      return;
    }
    const existing = await db
      .select({ id: notes.id })
      .from(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, uid)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    const d = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) patch.title = d.title;
    if (d.content !== undefined) patch.content = d.content;
    if (d.folder !== undefined) patch.folder = d.folder;
    if (d.tags !== undefined) patch.tags = d.tags;
    if (d.isPinned !== undefined) patch.isPinned = d.isPinned;
    if (d.isArchived !== undefined) patch.isArchived = d.isArchived;
    if (d.linkedProjectId !== undefined) {
      patch.linkedProjectId = await ensureOwned(projects, projects.userId, projects.id, uid, d.linkedProjectId);
    }
    if (d.linkedGoalId !== undefined) {
      patch.linkedGoalId = await ensureOwned(goals, goals.userId, goals.id, uid, d.linkedGoalId);
    }
    if (d.linkedTaskId !== undefined) {
      patch.linkedTaskId = await ensureOwned(tasks, tasks.userId, tasks.id, uid, d.linkedTaskId);
    }
    if (d.linkedSubjectId !== undefined) {
      patch.linkedSubjectId = await ensureOwned(academicSubjects, academicSubjects.userId, academicSubjects.id, uid, d.linkedSubjectId);
    }
    const [updated] = await db
      .update(notes)
      .set(patch)
      .where(and(eq(notes.id, id), eq(notes.userId, uid)))
      .returning();
    res.json({ note: updated });
  } catch (err) {
    console.error('PATCH /api/life/notes/:id failed:', err);
    res.status(500).json({ error: 'Failed to update note.' });
  }
});

router.delete('/notes/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(notes)
      .where(and(eq(notes.id, req.params.id), eq(notes.userId, uid)))
      .returning({ id: notes.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/notes/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete note.' });
  }
});

// ---------------------------------------------------------------------------
// 2. RESET SESSIONS
// ---------------------------------------------------------------------------

const resetChecklistSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(1).max(300),
  category: z.string().trim().min(1).max(60),
  done: z.boolean(),
});

const resetCreateSchema = z.object({
  resetType: z.enum(['weekly', 'monthly', 'seasonal', 'emergency']).default('weekly'),
  title: z.string().trim().min(1).max(180).optional(),
  date: isoDateSchema.optional(),
  checklist: z.array(resetChecklistSchema).max(50).optional(),
  wins: z.string().max(4000).optional().default(''),
  blockers: z.string().max(4000).optional().default(''),
  nextFocus: z.string().max(4000).optional().default(''),
});

const resetUpdateSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  status: z.enum(['in_progress', 'completed']).optional(),
  checklist: z.array(resetChecklistSchema).max(50).optional(),
  wins: z.string().max(4000).optional(),
  blockers: z.string().max(4000).optional(),
  nextFocus: z.string().max(4000).optional(),
});

async function buildLiveResetSnapshot(uid: string) {
  const today = getTodayIsoIst();
  const weekAgo = addDaysIso(today, -6);
  const nextWeek = addDaysIso(today, 7);

  const [userHabits, recentHabitDone, routineToday, userTasks, upcomingEvents] = await Promise.all([
    db.select({ id: habits.id, isActive: habits.isActive }).from(habits).where(eq(habits.userId, uid)),
    db
      .select({ id: habitCompletions.id, mode: habitCompletions.mode })
      .from(habitCompletions)
      .where(and(eq(habitCompletions.userId, uid), gte(habitCompletions.date, weekAgo))),
    db
      .select({ status: dailyRoutineInstances.status })
      .from(dailyRoutineInstances)
      .where(and(eq(dailyRoutineInstances.userId, uid), eq(dailyRoutineInstances.date, today))),
    db
      .select({ status: tasks.status, deadline: tasks.deadline })
      .from(tasks)
      .where(eq(tasks.userId, uid)),
    db
      .select({ date: calendarEvents.date, isCancelled: calendarEvents.isCancelled })
      .from(calendarEvents)
      .where(and(eq(calendarEvents.userId, uid), gte(calendarEvents.date, today))),
  ]);

  const activeHabits = userHabits.filter((h) => h.isActive).length;
  const completedHabits7d = recentHabitDone.filter((c) => c.mode !== 'skipped').length;
  const routineDoneToday = routineToday.filter((r) => r.status === 'completed' || r.status === 'minimum').length;
  const openTasks = userTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length;
  const overdueTasks = userTasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'cancelled' && t.deadline && t.deadline < today,
  ).length;
  const upcomingEvents7d = upcomingEvents.filter((e) => !e.isCancelled && e.date <= nextWeek).length;

  return {
    capturedOn: today,
    activeHabits,
    completedHabits7d,
    routineTotalToday: routineToday.length,
    routineDoneToday,
    openTasks,
    overdueTasks,
    upcomingEvents7d,
  };
}

router.get('/reset/live-snapshot', async (req: AuthRequest, res) => {
  try {
    const snapshot = await buildLiveResetSnapshot(req.user!.uid);
    res.json({ snapshot });
  } catch (err) {
    console.error('GET /api/life/reset/live-snapshot failed:', err);
    res.status(500).json({ error: 'Failed to load live reset snapshot.' });
  }
});

router.get('/reset', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(resetSessions)
      .where(eq(resetSessions.userId, req.user!.uid))
      .orderBy(desc(resetSessions.date), desc(resetSessions.createdAt));
    res.json({ sessions: rows });
  } catch (err) {
    console.error('GET /api/life/reset failed:', err);
    res.status(500).json({ error: 'Failed to load reset sessions.' });
  }
});

router.post('/reset', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = resetCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reset session input.' });
      return;
    }
    const d = parsed.data;
    const date = d.date || getTodayIsoIst();
    const snapshot = await buildLiveResetSnapshot(uid);
    const defaultTitle = `${d.resetType.charAt(0).toUpperCase()}${d.resetType.slice(1)} Reset`;
    const checklist: ResetChecklistItem[] = d.checklist && d.checklist.length > 0 ? d.checklist : buildResetChecklist(d.resetType);
    const now = new Date();
    const [created] = await db
      .insert(resetSessions)
      .values({
        id: genId('rst'),
        userId: uid,
        resetType: d.resetType,
        title: d.title || defaultTitle,
        date,
        status: 'in_progress',
        checklist,
        snapshot,
        wins: d.wins,
        blockers: d.blockers,
        nextFocus: d.nextFocus,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ session: created });
  } catch (err) {
    console.error('POST /api/life/reset failed:', err);
    res.status(500).json({ error: 'Failed to create reset session.' });
  }
});

router.patch('/reset/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = resetUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reset update.' });
      return;
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    const d = parsed.data;
    if (d.title !== undefined) patch.title = d.title;
    if (d.status !== undefined) patch.status = d.status;
    if (d.checklist !== undefined) patch.checklist = d.checklist;
    if (d.wins !== undefined) patch.wins = d.wins;
    if (d.blockers !== undefined) patch.blockers = d.blockers;
    if (d.nextFocus !== undefined) patch.nextFocus = d.nextFocus;

    const [updated] = await db
      .update(resetSessions)
      .set(patch)
      .where(and(eq(resetSessions.id, req.params.id), eq(resetSessions.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Reset session not found.' });
      return;
    }
    res.json({ session: updated });
  } catch (err) {
    console.error('PATCH /api/life/reset/:id failed:', err);
    res.status(500).json({ error: 'Failed to update reset session.' });
  }
});

router.delete('/reset/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(resetSessions)
      .where(and(eq(resetSessions.id, req.params.id), eq(resetSessions.userId, req.user!.uid)))
      .returning({ id: resetSessions.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Reset session not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/reset/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete reset session.' });
  }
});

// ---------------------------------------------------------------------------
// 3. ANNUAL VISION ("YOUR YEAR")
// ---------------------------------------------------------------------------

const pillarSchema = z.object({
  id: z.string().min(1).max(60),
  area: z.string().trim().min(1).max(80),
  intention: z.string().max(400).default(''),
  target: z.string().max(400).default(''),
  progressPercent: z.coerce.number().min(0).max(100).default(0),
  linkedGoalId: nullableId,
});

const milestoneSchema = z.object({
  id: z.string().min(1).max(60),
  title: z.string().trim().min(1).max(200),
  quarter: z.enum(['Q1', 'Q2', 'Q3', 'Q4']),
  done: z.boolean().default(false),
  linkedGoalId: nullableId,
});

const visionUpsertSchema = z.object({
  wordOfYear: z.string().max(80).optional().default(''),
  theme: z.string().max(200).optional().default(''),
  visionStatement: z.string().max(5000).optional().default(''),
  pillars: z.array(pillarSchema).max(15).optional(),
  quarterlyFocus: z
    .object({
      q1: z.string().max(1000).default(''),
      q2: z.string().max(1000).default(''),
      q3: z.string().max(1000).default(''),
      q4: z.string().max(1000).default(''),
    })
    .optional(),
  milestones: z.array(milestoneSchema).max(60).optional(),
});

router.get('/vision/:year', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const year = Number(req.params.year);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      res.status(400).json({ error: 'Invalid year.' });
      return;
    }
    const [existing, userGoals] = await Promise.all([
      db
        .select()
        .from(annualVisions)
        .where(and(eq(annualVisions.userId, uid), eq(annualVisions.year, year)))
        .limit(1),
      db
        .select({
          id: goals.id,
          title: goals.title,
          category: goals.category,
          progressPercent: goals.progressPercent,
          status: goals.status,
          targetDate: goals.targetDate,
        })
        .from(goals)
        .where(eq(goals.userId, uid)),
    ]);

    const vision = existing[0] || {
      id: '',
      userId: uid,
      year,
      wordOfYear: '',
      theme: '',
      visionStatement: '',
      pillars: buildDefaultVisionPillars(),
      quarterlyFocus: { q1: '', q2: '', q3: '', q4: '' },
      milestones: [],
      isNew: true,
    };
    res.json({ vision, goals: userGoals });
  } catch (err) {
    console.error('GET /api/life/vision/:year failed:', err);
    res.status(500).json({ error: 'Failed to load annual vision.' });
  }
});

router.put('/vision/:year', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const year = Number(req.params.year);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      res.status(400).json({ error: 'Invalid year.' });
      return;
    }
    const parsed = visionUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vision payload.' });
      return;
    }
    const d = parsed.data;
    const userGoals = await db
      .select({ id: goals.id })
      .from(goals)
      .where(eq(goals.userId, uid));
    const ownedGoalIds = new Set(userGoals.map((g) => g.id));

    const cleanPillars: VisionPillar[] = (d.pillars ?? buildDefaultVisionPillars()).map((p) => ({
      ...p,
      progressPercent: Math.max(0, Math.min(100, Math.round(p.progressPercent))),
      linkedGoalId: p.linkedGoalId && ownedGoalIds.has(p.linkedGoalId) ? p.linkedGoalId : null,
    }));
    const cleanMilestones: VisionMilestone[] = (d.milestones ?? []).map((m) => ({
      ...m,
      linkedGoalId: m.linkedGoalId && ownedGoalIds.has(m.linkedGoalId) ? m.linkedGoalId : null,
    }));

    const existing = await db
      .select({ id: annualVisions.id })
      .from(annualVisions)
      .where(and(eq(annualVisions.userId, uid), eq(annualVisions.year, year)))
      .limit(1);

    const now = new Date();
    if (existing[0]) {
      const [updated] = await db
        .update(annualVisions)
        .set({
          wordOfYear: d.wordOfYear,
          theme: d.theme,
          visionStatement: d.visionStatement,
          pillars: cleanPillars,
          quarterlyFocus: d.quarterlyFocus ?? { q1: '', q2: '', q3: '', q4: '' },
          milestones: cleanMilestones,
          updatedAt: now,
        })
        .where(and(eq(annualVisions.id, existing[0].id), eq(annualVisions.userId, uid)))
        .returning();
      res.json({ vision: updated });
      return;
    }

    const [created] = await db
      .insert(annualVisions)
      .values({
        id: genId('vis'),
        userId: uid,
        year,
        wordOfYear: d.wordOfYear,
        theme: d.theme,
        visionStatement: d.visionStatement,
        pillars: cleanPillars,
        quarterlyFocus: d.quarterlyFocus ?? { q1: '', q2: '', q3: '', q4: '' },
        milestones: cleanMilestones,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.json({ vision: created });
  } catch (err) {
    console.error('PUT /api/life/vision/:year failed:', err);
    res.status(500).json({ error: 'Failed to save annual vision.' });
  }
});

// ---------------------------------------------------------------------------
// 4. BUCKET LIST
// ---------------------------------------------------------------------------

const bucketCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(3000).optional().default(''),
  category: z.string().trim().min(1).max(60).optional().default('Experience'),
  location: z.string().max(160).optional().default(''),
  targetTimeframe: z.string().max(80).optional().default(''),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  status: z.enum(['dream', 'planned', 'in_progress', 'completed']).optional().default('dream'),
  estimatedCost: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  completedDate: isoDateSchema.nullable().optional(),
  memories: z.string().max(4000).optional().default(''),
});

const bucketUpdateSchema = bucketCreateSchema.partial();

router.get('/bucket-list', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(bucketListItems)
      .where(eq(bucketListItems.userId, req.user!.uid))
      .orderBy(desc(bucketListItems.updatedAt));
    res.json({ items: rows });
  } catch (err) {
    console.error('GET /api/life/bucket-list failed:', err);
    res.status(500).json({ error: 'Failed to load bucket list.' });
  }
});

router.post('/bucket-list', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = bucketCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bucket list item.' });
      return;
    }
    const d = parsed.data;
    const now = new Date();
    const [created] = await db
      .insert(bucketListItems)
      .values({
        id: genId('bkt'),
        userId: uid,
        title: d.title,
        description: d.description,
        category: d.category,
        location: d.location,
        targetTimeframe: d.targetTimeframe,
        priority: d.priority,
        status: d.status,
        estimatedCost: d.estimatedCost !== undefined && d.estimatedCost !== null ? String(d.estimatedCost) : null,
        completedDate: d.completedDate ?? null,
        memories: d.memories,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ item: created });
  } catch (err) {
    console.error('POST /api/life/bucket-list failed:', err);
    res.status(500).json({ error: 'Failed to create bucket list item.' });
  }
});

router.patch('/bucket-list/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = bucketUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bucket list update.' });
      return;
    }
    const d = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) patch.title = d.title;
    if (d.description !== undefined) patch.description = d.description;
    if (d.category !== undefined) patch.category = d.category;
    if (d.location !== undefined) patch.location = d.location;
    if (d.targetTimeframe !== undefined) patch.targetTimeframe = d.targetTimeframe;
    if (d.priority !== undefined) patch.priority = d.priority;
    if (d.status !== undefined) {
      patch.status = d.status;
      if (d.status === 'completed' && d.completedDate === undefined) {
        patch.completedDate = getTodayIsoIst();
      }
    }
    if (d.estimatedCost !== undefined) {
      patch.estimatedCost = d.estimatedCost !== null ? String(d.estimatedCost) : null;
    }
    if (d.completedDate !== undefined) patch.completedDate = d.completedDate;
    if (d.memories !== undefined) patch.memories = d.memories;

    const [updated] = await db
      .update(bucketListItems)
      .set(patch)
      .where(and(eq(bucketListItems.id, req.params.id), eq(bucketListItems.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Bucket list item not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    console.error('PATCH /api/life/bucket-list/:id failed:', err);
    res.status(500).json({ error: 'Failed to update bucket list item.' });
  }
});

router.delete('/bucket-list/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(bucketListItems)
      .where(and(eq(bucketListItems.id, req.params.id), eq(bucketListItems.userId, req.user!.uid)))
      .returning({ id: bucketListItems.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Bucket list item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/bucket-list/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete bucket list item.' });
  }
});

router.post('/bucket-list/:id/convert', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const targetSchema = z.object({ target: z.enum(['goal', 'project']) });
    const parsed = targetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Target must be goal or project.' });
      return;
    }
    const existing = await db
      .select()
      .from(bucketListItems)
      .where(and(eq(bucketListItems.id, req.params.id), eq(bucketListItems.userId, uid)))
      .limit(1);
    const item = existing[0];
    if (!item) {
      res.status(404).json({ error: 'Bucket list item not found.' });
      return;
    }
    const now = new Date();
    if (parsed.data.target === 'goal') {
      if (item.linkedGoalId) {
        res.json({ item, alreadyLinked: true, linkedGoalId: item.linkedGoalId });
        return;
      }
      const goalId = genId('goal');
      await db.insert(goals).values({
        id: goalId,
        userId: uid,
        title: item.title,
        description: item.description || `From Bucket List (${item.category})`,
        category: item.category || 'Personal',
        priority: item.priority === 'high' ? 'high' : item.priority === 'low' ? 'low' : 'medium',
        status: 'active',
        targetValue: '1',
        currentValue: item.status === 'completed' ? '1' : '0',
        unit: 'milestone',
        progressPercent: item.status === 'completed' ? 100 : 0,
        createdAt: now,
        updatedAt: now,
      });
      const [updated] = await db
        .update(bucketListItems)
        .set({
          linkedGoalId: goalId,
          status: item.status === 'dream' ? 'planned' : item.status,
          updatedAt: now,
        })
        .where(and(eq(bucketListItems.id, item.id), eq(bucketListItems.userId, uid)))
        .returning();
      res.status(201).json({ item: updated, linkedGoalId: goalId });
      return;
    }

    if (item.linkedProjectId) {
      res.json({ item, alreadyLinked: true, linkedProjectId: item.linkedProjectId });
      return;
    }
    const projectId = genId('proj');
    await db.insert(projects).values({
      id: projectId,
      userId: uid,
      name: item.title,
      description: item.description || `Converted from Bucket List (${item.category})`,
      techStack: [],
      status: item.status === 'completed' ? 'completed' : 'planning',
      notes: item.location ? `Location: ${item.location}` : '',
      progressPercent: item.status === 'completed' ? 100 : 0,
      createdAt: now,
      updatedAt: now,
    });
    const [updated] = await db
      .update(bucketListItems)
      .set({
        linkedProjectId: projectId,
        status: item.status === 'dream' ? 'planned' : item.status,
        updatedAt: now,
      })
      .where(and(eq(bucketListItems.id, item.id), eq(bucketListItems.userId, uid)))
      .returning();
    res.status(201).json({ item: updated, linkedProjectId: projectId });
  } catch (err) {
    console.error('POST /api/life/bucket-list/:id/convert failed:', err);
    res.status(500).json({ error: 'Failed to convert bucket list item.' });
  }
});

// ---------------------------------------------------------------------------
// 5. CHALLENGES (with optional Habit sync!)
// ---------------------------------------------------------------------------

const challengeCreateSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().max(2000).optional().default(''),
  category: z.string().trim().min(1).max(60).optional().default('Personal'),
  durationDays: z.coerce.number().int().min(1).max(365).default(30),
  startDate: isoDateSchema.optional(),
  status: z.enum(['active', 'paused', 'completed']).optional().default('active'),
  rules: z.array(z.string().trim().min(1).max(240)).max(15).optional().default([]),
  dailyTarget: z.string().max(200).optional().default(''),
  linkedHabitId: nullableId,
  reward: z.string().max(200).optional().default(''),
});

const challengeUpdateSchema = challengeCreateSchema.partial();

async function recomputeChallengeStats(uid: string, challengeId: string, durationDays: number) {
  const today = getTodayIsoIst();
  const logs = await db
    .select()
    .from(challengeLogs)
    .where(and(eq(challengeLogs.challengeId, challengeId), eq(challengeLogs.userId, uid)));
  const completedDates = logs.filter((l) => l.completed).map((l) => l.date);
  const streaks = computeChallengeStreaks(completedDates, today);
  const statusUpdate = streaks.completedDaysCount >= durationDays ? 'completed' : undefined;
  const patch: Record<string, unknown> = {
    currentStreak: streaks.currentStreak,
    bestStreak: streaks.bestStreak,
    completedDaysCount: streaks.completedDaysCount,
    updatedAt: new Date(),
  };
  if (statusUpdate) patch.status = statusUpdate;
  await db
    .update(challenges)
    .set(patch)
    .where(and(eq(challenges.id, challengeId), eq(challenges.userId, uid)));
  return { ...streaks, status: statusUpdate };
}

router.get('/challenges', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = getTodayIsoIst();
    const [rows, logRows, userHabits] = await Promise.all([
      db.select().from(challenges).where(eq(challenges.userId, uid)).orderBy(desc(challenges.createdAt)),
      db.select().from(challengeLogs).where(eq(challengeLogs.userId, uid)),
      db
        .select({ id: habits.id, title: habits.title, category: habits.category })
        .from(habits)
        .where(and(eq(habits.userId, uid), eq(habits.isActive, true))),
    ]);

    const linkedHabitIds = rows.map((r) => r.linkedHabitId).filter((id): id is string => Boolean(id));
    const habitLogs =
      linkedHabitIds.length > 0
        ? await db
            .select()
            .from(habitCompletions)
            .where(and(eq(habitCompletions.userId, uid), inArray(habitCompletions.habitId, linkedHabitIds)))
        : [];

    const logsByChallenge = new Map<string, Array<{ date: string; completed: boolean; note: string }>>();
    for (const l of logRows) {
      const list = logsByChallenge.get(l.challengeId) ?? [];
      list.push({ date: l.date, completed: l.completed, note: l.note });
      logsByChallenge.set(l.challengeId, list);
    }

    const enriched = rows.map((ch) => {
      const direct = logsByChallenge.get(ch.id) ?? [];
      if (!ch.linkedHabitId) {
        return { ...ch, logs: direct };
      }
      const byDate = new Map(direct.map((l) => [l.date, l]));
      for (const hl of habitLogs) {
        if (hl.habitId !== ch.linkedHabitId) continue;
        if (hl.date >= ch.startDate && hl.date <= ch.endDate) {
          byDate.set(hl.date, {
            date: hl.date,
            completed: hl.mode !== 'skipped',
            note: byDate.get(hl.date)?.note || hl.notes || '',
          });
        }
      }
      const merged = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
      const streaks = computeChallengeStreaks(
        merged.filter((m) => m.completed).map((m) => m.date),
        today,
      );
      return {
        ...ch,
        ...streaks,
        logs: merged,
      };
    });

    res.json({ challenges: enriched, habits: userHabits });
  } catch (err) {
    console.error('GET /api/life/challenges failed:', err);
    res.status(500).json({ error: 'Failed to load challenges.' });
  }
});

router.post('/challenges', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = challengeCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid challenge payload.' });
      return;
    }
    const d = parsed.data;
    const startDate = d.startDate || getTodayIsoIst();
    const endDate = addDaysIso(startDate, Math.max(0, d.durationDays - 1));
    const linkedHabitId = await ensureOwned(habits, habits.userId, habits.id, uid, d.linkedHabitId);
    const now = new Date();
    const [created] = await db
      .insert(challenges)
      .values({
        id: genId('chl'),
        userId: uid,
        title: d.title,
        description: d.description,
        category: d.category,
        durationDays: d.durationDays,
        startDate,
        endDate,
        status: d.status,
        rules: d.rules,
        dailyTarget: d.dailyTarget,
        linkedHabitId,
        currentStreak: 0,
        bestStreak: 0,
        completedDaysCount: 0,
        reward: d.reward,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ challenge: { ...created, logs: [] } });
  } catch (err) {
    console.error('POST /api/life/challenges failed:', err);
    res.status(500).json({ error: 'Failed to create challenge.' });
  }
});

router.patch('/challenges/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = challengeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid challenge update.' });
      return;
    }
    const existing = await db
      .select()
      .from(challenges)
      .where(and(eq(challenges.id, req.params.id), eq(challenges.userId, uid)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Challenge not found.' });
      return;
    }
    const d = parsed.data;
    const startDate = d.startDate ?? existing[0].startDate;
    const durationDays = d.durationDays ?? existing[0].durationDays;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) patch.title = d.title;
    if (d.description !== undefined) patch.description = d.description;
    if (d.category !== undefined) patch.category = d.category;
    if (d.durationDays !== undefined) patch.durationDays = durationDays;
    if (d.startDate !== undefined) patch.startDate = startDate;
    if (d.startDate !== undefined || d.durationDays !== undefined) {
      patch.endDate = addDaysIso(startDate, Math.max(0, durationDays - 1));
    }
    if (d.status !== undefined) patch.status = d.status;
    if (d.rules !== undefined) patch.rules = d.rules;
    if (d.dailyTarget !== undefined) patch.dailyTarget = d.dailyTarget;
    if (d.reward !== undefined) patch.reward = d.reward;
    if (d.linkedHabitId !== undefined) {
      patch.linkedHabitId = await ensureOwned(habits, habits.userId, habits.id, uid, d.linkedHabitId);
    }

    const [updated] = await db
      .update(challenges)
      .set(patch)
      .where(and(eq(challenges.id, req.params.id), eq(challenges.userId, uid)))
      .returning();
    res.json({ challenge: updated });
  } catch (err) {
    console.error('PATCH /api/life/challenges/:id failed:', err);
    res.status(500).json({ error: 'Failed to update challenge.' });
  }
});

router.delete('/challenges/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(challenges)
      .where(and(eq(challenges.id, req.params.id), eq(challenges.userId, req.user!.uid)))
      .returning({ id: challenges.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Challenge not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/challenges/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete challenge.' });
  }
});

router.post('/challenges/:id/check-in', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const bodySchema = z.object({
      date: isoDateSchema,
      completed: z.boolean(),
      note: z.string().max(400).optional().default(''),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid check-in payload.' });
      return;
    }
    const found = await db
      .select()
      .from(challenges)
      .where(and(eq(challenges.id, req.params.id), eq(challenges.userId, uid)))
      .limit(1);
    const ch = found[0];
    if (!ch) {
      res.status(404).json({ error: 'Challenge not found.' });
      return;
    }
    const { date, completed, note } = parsed.data;
    const existingLog = await db
      .select({ id: challengeLogs.id })
      .from(challengeLogs)
      .where(and(eq(challengeLogs.challengeId, ch.id), eq(challengeLogs.date, date), eq(challengeLogs.userId, uid)))
      .limit(1);

    if (existingLog[0]) {
      await db
        .update(challengeLogs)
        .set({ completed, note })
        .where(and(eq(challengeLogs.id, existingLog[0].id), eq(challengeLogs.userId, uid)));
    } else {
      await db.insert(challengeLogs).values({
        id: genId('clg'),
        userId: uid,
        challengeId: ch.id,
        date,
        completed,
        note,
        createdAt: new Date(),
      });
    }

    // Sync to linked habit so we never duplicate habit tracking
    if (ch.linkedHabitId) {
      const existingHabitLog = await db
        .select({ id: habitCompletions.id })
        .from(habitCompletions)
        .where(
          and(
            eq(habitCompletions.habitId, ch.linkedHabitId),
            eq(habitCompletions.date, date),
            eq(habitCompletions.userId, uid),
          ),
        )
        .limit(1);
      const now = new Date();
      if (existingHabitLog[0]) {
        await db
          .update(habitCompletions)
          .set({ mode: completed ? 'full' : 'skipped', updatedAt: now })
          .where(and(eq(habitCompletions.id, existingHabitLog[0].id), eq(habitCompletions.userId, uid)));
      } else if (completed) {
        await db.insert(habitCompletions).values({
          id: genId('hcmp'),
          userId: uid,
          habitId: ch.linkedHabitId,
          date,
          mode: 'full',
          notes: `Synced from challenge: ${ch.title}`,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const stats = await recomputeChallengeStats(uid, ch.id, ch.durationDays);
    res.json({ ok: true, ...stats });
  } catch (err) {
    console.error('POST /api/life/challenges/:id/check-in failed:', err);
    res.status(500).json({ error: 'Failed to record challenge check-in.' });
  }
});

export default router;
