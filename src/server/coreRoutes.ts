import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicSemesters,
  academicSubjects,
  achievements,
  assignments,
  attendanceRecords,
  calendarEvents,
  dsaProblems,
  examinations,
  fitnessLogs,
  focusSessions,
  freelanceClients,
  freelancePayments,
  freelanceProposals,
  goalMilestones,
  goals,
  habitCompletions,
  habits,
  haircareLogs,
  hydrationLogs,
  jobApplications,
  journalEntries,
  kathakSessions,
  languagePractice,
  languageTracks,
  learningResources,
  mealLogItems,
  mealLogs,
  notificationPreferences,
  notifications,
  profiles,
  projectMilestones,
  projects,
  routines,
  routineItems,
  skillMilestones,
  skills,
  skillTracks,
  skincareLogs,
  skippedMeals,
  sleepLogs,
  syncMetadata,
  tasks,
  userPreferences,
  ventures,
  vocabulary,
  weeklyReviews,
  weightLogs,
  yogaLogs,
} from '../db/schema.ts';
import { ensureUserSeeded } from '../db/seedUser.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { awardXp, evaluateAchievements } from './achievements.ts';
import {
  calendarEventCreateSchema,
  goalCreateSchema,
  preferencesUpdateSchema,
  profileUpdateSchema,
  taskCreateSchema,
} from './validation.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

function handleDbError(res: { status: (c: number) => { json: (b: unknown) => void } }, label: string, err: unknown) {
  console.error(`${label}:`, err);
  res.status(500).json({ error: `${label}. Please try again.` });
}

// Bootstrap entire signed-in user workspace (all user-scoped)
router.get('/bootstrap', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = req.user!.name ?? undefined;
    await ensureUserSeeded(uid, email, displayName);

    const [
      profileRows,
      prefRows,
      goalRows,
      taskRows,
      eventRows,
      habitRows,
      habitCompRows,
      projectRows,
      trackRows,
      langRows,
      journalRows,
      focusRows,
      weightRows,
      sleepRows,
      fitnessRows,
      achievementRows,
      notifRows,
      notifPrefRows,
    ] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1),
      db.select().from(userPreferences).where(eq(userPreferences.userId, uid)).limit(1),
      db.select().from(goals).where(eq(goals.userId, uid)).orderBy(asc(goals.createdAt)),
      db.select().from(tasks).where(eq(tasks.userId, uid)).orderBy(desc(tasks.createdAt)),
      db.select().from(calendarEvents).where(eq(calendarEvents.userId, uid)).orderBy(asc(calendarEvents.date), asc(calendarEvents.startTime)),
      db.select().from(habits).where(eq(habits.userId, uid)).orderBy(asc(habits.createdAt)),
      db.select().from(habitCompletions).where(eq(habitCompletions.userId, uid)).orderBy(desc(habitCompletions.date)),
      db.select().from(projects).where(eq(projects.userId, uid)).orderBy(desc(projects.createdAt)),
      db.select().from(skillTracks).where(eq(skillTracks.userId, uid)).orderBy(asc(skillTracks.sortOrder)),
      db.select().from(languageTracks).where(eq(languageTracks.userId, uid)).orderBy(asc(languageTracks.createdAt)),
      db.select().from(journalEntries).where(eq(journalEntries.userId, uid)).orderBy(desc(journalEntries.date)),
      db.select().from(focusSessions).where(eq(focusSessions.userId, uid)).orderBy(desc(focusSessions.startedAt)),
      db.select().from(weightLogs).where(eq(weightLogs.userId, uid)).orderBy(asc(weightLogs.date)),
      db.select().from(sleepLogs).where(eq(sleepLogs.userId, uid)).orderBy(asc(sleepLogs.date)),
      db.select().from(fitnessLogs).where(eq(fitnessLogs.userId, uid)).orderBy(desc(fitnessLogs.date)),
      db.select().from(achievements).where(eq(achievements.userId, uid)).orderBy(desc(achievements.unlockedAt)),
      db.select().from(notifications).where(eq(notifications.userId, uid)).orderBy(desc(notifications.createdAt)),
      db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, uid)).limit(1),
    ]);

    res.json({
      profile: profileRows[0],
      preferences: prefRows[0],
      goals: goalRows,
      tasks: taskRows,
      calendarEvents: eventRows,
      habits: habitRows,
      habitCompletions: habitCompRows,
      projects: projectRows,
      skillTracks: trackRows,
      languageTracks: langRows,
      journalEntries: journalRows,
      focusSessions: focusRows,
      weightLogs: weightRows,
      sleepLogs: sleepRows,
      fitnessLogs: fitnessRows,
      achievements: achievementRows,
      notifications: notifRows,
      notificationPreferences: notifPrefRows[0],
    });
  } catch (err) {
    handleDbError(res, 'Failed to load workspace', err);
  }
});

// Profile
router.patch('/profile', async (req: AuthRequest, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile fields', details: parsed.error.flatten() });
      return;
    }
    const uid = req.user!.uid;
    const [updated] = await db
      .update(profiles)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(profiles.uid, uid))
      .returning();
    res.json({ profile: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update profile', err);
  }
});

// Preferences
router.patch('/preferences', async (req: AuthRequest, res) => {
  try {
    const parsed = preferencesUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preference settings', details: parsed.error.flatten() });
      return;
    }
    const uid = req.user!.uid;
    const payload: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (payload['productiveHoursPerDay'] !== undefined) {
      payload['productiveHoursPerDay'] = String(payload['productiveHoursPerDay']);
    }
    if (payload['personalCareHoursPerDay'] !== undefined) {
      payload['personalCareHoursPerDay'] = String(payload['personalCareHoursPerDay']);
    }
    const [updated] = await db
      .update(userPreferences)
      .set(payload)
      .where(eq(userPreferences.userId, uid))
      .returning();
    res.json({ preferences: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update preferences', err);
  }
});

// Goals CRUD
router.get('/goals', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [goalRows, milestoneRows] = await Promise.all([
      db.select().from(goals).where(eq(goals.userId, uid)).orderBy(asc(goals.createdAt)),
      db.select().from(goalMilestones).where(eq(goalMilestones.userId, uid)).orderBy(asc(goalMilestones.sortOrder)),
    ]);
    res.json({ goals: goalRows, milestones: milestoneRows });
  } catch (err) {
    handleDbError(res, 'Failed to fetch goals', err);
  }
});

router.post('/goals', async (req: AuthRequest, res) => {
  try {
    const parsed = goalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal data' });
      return;
    }
    const uid = req.user!.uid;
    const [created] = await db
      .insert(goals)
      .values({
        id: parsed.data.id || genId('goal'),
        userId: uid,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        priority: parsed.data.priority,
        status: parsed.data.status,
        targetDate: parsed.data.targetDate ?? null,
        targetValue: parsed.data.targetValue !== undefined && parsed.data.targetValue !== null ? String(parsed.data.targetValue) : null,
        currentValue: String(parsed.data.currentValue ?? 0),
        unit: parsed.data.unit,
        progressPercent: parsed.data.progressPercent,
      })
      .returning();
    res.status(201).json({ goal: created });
  } catch (err) {
    handleDbError(res, 'Failed to create goal', err);
  }
});

router.patch('/goals/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = goalCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal update' });
      return;
    }
    const updateData: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (updateData['targetValue'] !== undefined && updateData['targetValue'] !== null) {
      updateData['targetValue'] = String(updateData['targetValue']);
    }
    if (updateData['currentValue'] !== undefined) {
      updateData['currentValue'] = String(updateData['currentValue']);
    }
    delete updateData['id'];
    const [updated] = await db
      .update(goals)
      .set(updateData)
      .where(and(eq(goals.id, String(req.params['id'])), eq(goals.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    res.json({ goal: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update goal', err);
  }
});

router.delete('/goals/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db.delete(goals).where(and(eq(goals.id, String(req.params['id'])), eq(goals.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Failed to delete goal', err);
  }
});

// Tasks CRUD
router.get('/tasks', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(tasks)
      .where(eq(tasks.userId, uid))
      .orderBy(desc(tasks.createdAt));
    res.json({ tasks: rows });
  } catch (err) {
    handleDbError(res, 'Failed to fetch tasks', err);
  }
});

router.post('/tasks', async (req: AuthRequest, res) => {
  try {
    const parsed = taskCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task data', details: parsed.error.flatten() });
      return;
    }
    const uid = req.user!.uid;
    const taskId = parsed.data.id || genId('tsk');
    const [created] = await db
      .insert(tasks)
      .values({
        id: taskId,
        userId: uid,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        subcategory: parsed.data.subcategory,
        priority: parsed.data.priority,
        status: parsed.data.status,
        deadline: parsed.data.deadline ?? null,
        startDate: parsed.data.startDate ?? null,
        scheduledStart: parsed.data.scheduledStart ?? null,
        scheduledEnd: parsed.data.scheduledEnd ?? null,
        estimatedMinutes: parsed.data.estimatedMinutes ?? 30,
        isEstimate: parsed.data.isEstimate,
        actualMinutes: parsed.data.actualMinutes ?? 0,
        isTopPriority: parsed.data.isTopPriority,
        recurrenceLabel: parsed.data.recurrenceLabel,
        notes: parsed.data.notes,
        tags: parsed.data.tags,
        projectId: parsed.data.projectId ?? null,
        goalId: parsed.data.goalId ?? null,
        carryForwardCount: parsed.data.carryForwardCount,
        completedAt: parsed.data.status === 'completed' ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: tasks.id,
        set: {
          title: parsed.data.title,
          status: parsed.data.status,
          priority: parsed.data.priority,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (parsed.data.status === 'completed') {
      await awardXp(uid, 20);
      await evaluateAchievements(uid);
    }

    res.status(201).json({ task: created });
  } catch (err) {
    handleDbError(res, 'Failed to create task', err);
  }
});

router.patch('/tasks/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const taskId = String(req.params['id']);
    const parsed = taskCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task update' });
      return;
    }

    const [existing] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const updateData: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    delete updateData['id'];
    if (parsed.data.status === 'completed' && existing.status !== 'completed') {
      updateData['completedAt'] = new Date();
    } else if (parsed.data.status && parsed.data.status !== 'completed') {
      updateData['completedAt'] = null;
    }

    const [updated] = await db
      .update(tasks)
      .set(updateData)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, uid)))
      .returning();

    if (parsed.data.status === 'completed' && existing.status !== 'completed') {
      await awardXp(uid, 20);
      await evaluateAchievements(uid);
    }

    res.json({ task: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update task', err);
  }
});

router.delete('/tasks/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db.delete(tasks).where(and(eq(tasks.id, String(req.params['id'])), eq(tasks.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Failed to delete task', err);
  }
});

// Carry-forward batch endpoint
router.post('/tasks/carry-forward', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const action = req.body?.action as 'reschedule' | 'defer' | 'cancel';
    const taskIds = Array.isArray(req.body?.taskIds) ? (req.body.taskIds as string[]) : [];
    const targetDate = typeof req.body?.targetDate === 'string' ? req.body.targetDate : null;

    if (!['reschedule', 'defer', 'cancel'].includes(action) || taskIds.length === 0) {
      res.status(400).json({ error: 'Select tasks and a valid carry-forward action.' });
      return;
    }

    const results = [];
    for (const tid of taskIds.slice(0, 50)) {
      const [existing] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, tid), eq(tasks.userId, uid)))
        .limit(1);
      if (!existing) continue;
      const update: Record<string, unknown> = {
        carryForwardCount: existing.carryForwardCount + 1,
        updatedAt: new Date(),
      };
      if (action === 'reschedule' && targetDate) {
        update['deadline'] = targetDate;
        update['startDate'] = targetDate;
        update['status'] = 'not_started';
      } else if (action === 'defer') {
        update['status'] = 'deferred';
      } else if (action === 'cancel') {
        update['status'] = 'cancelled';
      }
      const [u] = await db.update(tasks).set(update).where(eq(tasks.id, tid)).returning();
      results.push(u);
    }

    res.json({ updated: results });
  } catch (err) {
    handleDbError(res, 'Failed to carry forward tasks', err);
  }
});

// Calendar Events CRUD
router.get('/calendar', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(calendarEvents)
      .where(eq(calendarEvents.userId, uid))
      .orderBy(asc(calendarEvents.date), asc(calendarEvents.startTime));
    res.json({ events: rows });
  } catch (err) {
    handleDbError(res, 'Failed to fetch calendar events', err);
  }
});

router.post('/calendar', async (req: AuthRequest, res) => {
  try {
    const parsed = calendarEventCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid calendar event data' });
      return;
    }
    const uid = req.user!.uid;
    const [created] = await db
      .insert(calendarEvents)
      .values({
        id: parsed.data.id || genId('evt'),
        userId: uid,
        ...parsed.data,
        taskId: parsed.data.taskId ?? null,
      })
      .returning();
    res.status(201).json({ event: created });
  } catch (err) {
    handleDbError(res, 'Failed to create calendar event', err);
  }
});

router.patch('/calendar/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = calendarEventCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid calendar event update' });
      return;
    }
    const data: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    delete data['id'];
    const [updated] = await db
      .update(calendarEvents)
      .set(data)
      .where(and(eq(calendarEvents.id, String(req.params['id'])), eq(calendarEvents.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }
    res.json({ event: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update calendar event', err);
  }
});

router.delete('/calendar/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(calendarEvents)
      .where(and(eq(calendarEvents.id, String(req.params['id'])), eq(calendarEvents.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Failed to delete calendar event', err);
  }
});

// Focus sessions
router.post('/focus-sessions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const durationMinutes = Number(req.body?.durationMinutes);
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 480) {
      res.status(400).json({ error: 'Duration must be between 1 and 480 minutes.' });
      return;
    }
    const [created] = await db
      .insert(focusSessions)
      .values({
        id: req.body?.id || genId('foc'),
        userId: uid,
        taskId: typeof req.body?.taskId === 'string' ? req.body.taskId : null,
        category: String(req.body?.category || 'Deep Work').slice(0, 80),
        date: String(req.body?.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        durationMinutes: Math.round(durationMinutes),
        completed: true,
        notes: String(req.body?.notes || '').slice(0, 1000),
        endedAt: new Date(),
      })
      .returning();
    await awardXp(uid, Math.min(40, Math.max(5, Math.round(durationMinutes / 3))));
    res.status(201).json({ session: created });
  } catch (err) {
    handleDbError(res, 'Failed to save focus session', err);
  }
});

// Notifications & preferences
router.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [items, prefs] = await Promise.all([
      db.select().from(notifications).where(eq(notifications.userId, uid)).orderBy(desc(notifications.createdAt)),
      db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, uid)).limit(1),
    ]);
    res.json({ notifications: items, preferences: prefs[0] });
  } catch (err) {
    handleDbError(res, 'Failed to load notifications', err);
  }
});

router.post('/notifications', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Notification title required' });
      return;
    }
    const dedupeKey = typeof req.body?.dedupeKey === 'string' ? req.body.dedupeKey : null;
    if (dedupeKey) {
      const existing = await db
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, uid), eq(notifications.dedupeKey, dedupeKey)))
        .limit(1);
      if (existing.length > 0) {
        res.json({ notification: existing[0], deduped: true });
        return;
      }
    }
    const [created] = await db
      .insert(notifications)
      .values({
        id: genId('ntf'),
        userId: uid,
        title: title.slice(0, 160),
        body: String(req.body?.body || '').slice(0, 500),
        category: String(req.body?.category || 'reminder').slice(0, 50),
        scheduledFor: req.body?.scheduledFor ? new Date(req.body.scheduledFor) : null,
        dedupeKey,
      })
      .returning();
    res.status(201).json({ notification: created });
  } catch (err) {
    handleDbError(res, 'Failed to create notification', err);
  }
});

router.patch('/notifications/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const update: Record<string, unknown> = {};
    if (typeof req.body?.read === 'boolean') update['read'] = req.body.read;
    if (req.body?.snoozedUntil) update['snoozedUntil'] = new Date(req.body.snoozedUntil);
    const [updated] = await db
      .update(notifications)
      .set(update)
      .where(and(eq(notifications.id, String(req.params['id'])), eq(notifications.userId, uid)))
      .returning();
    res.json({ notification: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update notification', err);
  }
});

router.patch('/notification-preferences', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof req.body?.browserPushEnabled === 'boolean') update['browserPushEnabled'] = req.body.browserPushEnabled;
    if (typeof req.body?.quietHoursStart === 'string') update['quietHoursStart'] = req.body.quietHoursStart;
    if (typeof req.body?.quietHoursEnd === 'string') update['quietHoursEnd'] = req.body.quietHoursEnd;
    if (Array.isArray(req.body?.enabledCategories)) update['enabledCategories'] = req.body.enabledCategories;
    if (typeof req.body?.maxDailyReminders === 'number') update['maxDailyReminders'] = req.body.maxDailyReminders;
    if (typeof req.body?.snoozeMinutes === 'number') update['snoozeMinutes'] = req.body.snoozeMinutes;

    const [updated] = await db
      .update(notificationPreferences)
      .set(update)
      .where(eq(notificationPreferences.userId, uid))
      .returning();
    res.json({ preferences: updated });
  } catch (err) {
    handleDbError(res, 'Failed to update notification settings', err);
  }
});

// Offline sync queue receiver with conflict detection
router.post('/sync', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const ops = Array.isArray(req.body?.operations) ? req.body.operations : [];
    const results: Array<{ opId: string; status: 'applied' | 'conflict' | 'error'; serverRecord?: unknown; reason?: string }> = [];

    for (const op of ops.slice(0, 100)) {
      try {
        if (op.entityType === 'task') {
          if (op.method === 'DELETE') {
            await db.delete(tasks).where(and(eq(tasks.id, op.entityId), eq(tasks.userId, uid)));
            results.push({ opId: op.opId, status: 'applied' });
          } else {
            const [existing] = await db
              .select()
              .from(tasks)
              .where(and(eq(tasks.id, op.entityId), eq(tasks.userId, uid)))
              .limit(1);
            if (existing && op.clientUpdatedAt && existing.updatedAt && new Date(existing.updatedAt).getTime() > new Date(op.clientUpdatedAt).getTime() + 2000) {
              results.push({
                opId: op.opId,
                status: 'conflict',
                serverRecord: existing,
                reason: 'A newer version exists on the server.',
              });
              continue;
            }
            const parsed = taskCreateSchema.safeParse({ ...op.payload, id: op.entityId });
            if (!parsed.success) {
              results.push({ opId: op.opId, status: 'error', reason: 'Invalid task payload' });
              continue;
            }
            if (existing) {
              const [updated] = await db
                .update(tasks)
                .set({
                  title: parsed.data.title,
                  description: parsed.data.description,
                  category: parsed.data.category,
                  priority: parsed.data.priority,
                  status: parsed.data.status,
                  deadline: parsed.data.deadline ?? null,
                  estimatedMinutes: parsed.data.estimatedMinutes ?? 30,
                  updatedAt: new Date(),
                })
                .where(and(eq(tasks.id, op.entityId), eq(tasks.userId, uid)))
                .returning();
              results.push({ opId: op.opId, status: 'applied', serverRecord: updated });
            } else {
              const [created] = await db
                .insert(tasks)
                .values({
                  id: op.entityId,
                  userId: uid,
                  title: parsed.data.title,
                  description: parsed.data.description,
                  category: parsed.data.category,
                  priority: parsed.data.priority,
                  status: parsed.data.status,
                  deadline: parsed.data.deadline ?? null,
                  estimatedMinutes: parsed.data.estimatedMinutes ?? 30,
                })
                .returning();
              results.push({ opId: op.opId, status: 'applied', serverRecord: created });
            }
            await db
              .insert(syncMetadata)
              .values({
                id: genId('syn'),
                userId: uid,
                entityType: op.entityType,
                entityId: op.entityId,
                clientUpdatedAt: String(op.clientUpdatedAt || new Date().toISOString()),
                serverUpdatedAt: new Date(),
              })
              .onConflictDoNothing();
          }
        } else if (op.entityType === 'meal_log') {
          if (op.method === 'DELETE') {
            await db.delete(mealLogs).where(and(eq(mealLogs.id, op.entityId), eq(mealLogs.userId, uid)));
            results.push({ opId: op.opId, status: 'applied' });
          } else {
            const p = (op.payload || {}) as Record<string, unknown>;
            const [existing] = await db
              .select()
              .from(mealLogs)
              .where(and(eq(mealLogs.id, op.entityId), eq(mealLogs.userId, uid)))
              .limit(1);
            if (existing && op.clientUpdatedAt && existing.updatedAt && new Date(existing.updatedAt).getTime() > new Date(op.clientUpdatedAt).getTime() + 2000) {
              results.push({ opId: op.opId, status: 'conflict', serverRecord: existing, reason: 'A newer meal log exists on the server.' });
              continue;
            }
            const items = Array.isArray(p['items']) ? (p['items'] as Array<Record<string, unknown>>) : [];
            const totals = {
              cal: items.reduce((a, i) => a + Number(i['caloriesKcal'] || 0), 0),
              pro: items.reduce((a, i) => a + Number(i['proteinG'] || 0), 0),
              carb: items.reduce((a, i) => a + Number(i['carbsG'] || 0), 0),
              fat: items.reduce((a, i) => a + Number(i['fatG'] || 0), 0),
              fib: items.reduce((a, i) => a + Number(i['fibreG'] || 0), 0),
            };
            const date = String(p['date'] || new Date().toISOString().slice(0, 10)).slice(0, 10);
            const mealType = ['breakfast', 'lunch', 'evening_snacks', 'dinner'].includes(String(p['mealType'] || ''))
              ? String(p['mealType'])
              : 'lunch';
            await db.delete(skippedMeals).where(and(eq(skippedMeals.userId, uid), eq(skippedMeals.date, date), eq(skippedMeals.mealType, mealType)));
            if (existing) {
              await db
                .update(mealLogs)
                .set({
                  date,
                  mealType,
                  source: String(p['source'] || 'mess'),
                  totalCaloriesKcal: totals.cal.toFixed(1),
                  totalProteinG: totals.pro.toFixed(1),
                  totalCarbsG: totals.carb.toFixed(1),
                  totalFatG: totals.fat.toFixed(1),
                  totalFibreG: totals.fib.toFixed(1),
                  notes: String(p['notes'] || '').slice(0, 500),
                  clientUpdatedAt: String(op.clientUpdatedAt || new Date().toISOString()),
                  updatedAt: new Date(),
                })
                .where(eq(mealLogs.id, op.entityId));
              await db.delete(mealLogItems).where(eq(mealLogItems.mealLogId, op.entityId));
            } else {
              await db.insert(mealLogs).values({
                id: op.entityId,
                userId: uid,
                date,
                mealType,
                source: String(p['source'] || 'mess'),
                messMenuId: typeof p['messMenuId'] === 'string' ? p['messMenuId'] : null,
                totalCaloriesKcal: totals.cal.toFixed(1),
                totalProteinG: totals.pro.toFixed(1),
                totalCarbsG: totals.carb.toFixed(1),
                totalFatG: totals.fat.toFixed(1),
                totalFibreG: totals.fib.toFixed(1),
                loggedAt: String(p['loggedAt'] || '').slice(0, 10),
                notes: String(p['notes'] || '').slice(0, 500),
                clientUpdatedAt: String(op.clientUpdatedAt || new Date().toISOString()),
              });
            }
            if (items.length > 0) {
              await db.insert(mealLogItems).values(
                items.slice(0, 30).map((it) => ({
                  id: genId('mli'),
                  userId: uid,
                  mealLogId: op.entityId,
                  foodItemId: typeof it['foodItemId'] === 'string' ? it['foodItemId'] : null,
                  itemName: String(it['itemName'] || 'Food').slice(0, 160),
                  quantity: Number(it['quantity'] || 1).toFixed(2),
                  unit: String(it['unit'] || 'serving').slice(0, 30),
                  gramsOrMl: it['gramsOrMl'] ? Number(it['gramsOrMl']).toFixed(2) : null,
                  caloriesKcal: Number(it['caloriesKcal'] || 0).toFixed(1),
                  proteinG: Number(it['proteinG'] || 0).toFixed(1),
                  carbsG: Number(it['carbsG'] || 0).toFixed(1),
                  fatG: Number(it['fatG'] || 0).toFixed(1),
                  fibreG: Number(it['fibreG'] || 0).toFixed(1),
                  sourceLabel: String(it['sourceLabel'] || 'recipe_estimate').slice(0, 30),
                  confidence: String(it['confidence'] || 'medium').slice(0, 20),
                })),
              );
            }
            results.push({ opId: op.opId, status: 'applied' });
          }
        } else if (op.entityType === 'skipped_meal') {
          if (op.method === 'DELETE') {
            await db.delete(skippedMeals).where(and(eq(skippedMeals.id, op.entityId), eq(skippedMeals.userId, uid)));
          } else {
            const p = (op.payload || {}) as Record<string, unknown>;
            const date = String(p['date'] || new Date().toISOString().slice(0, 10)).slice(0, 10);
            const mealType = String(p['mealType'] || 'lunch').slice(0, 30);
            await db
              .insert(skippedMeals)
              .values({
                id: op.entityId,
                userId: uid,
                date,
                mealType,
                reason: String(p['reason'] || 'other').slice(0, 40),
                notes: String(p['notes'] || '').slice(0, 500),
              })
              .onConflictDoUpdate({
                target: [skippedMeals.userId, skippedMeals.date, skippedMeals.mealType],
                set: { reason: String(p['reason'] || 'other').slice(0, 40), notes: String(p['notes'] || '').slice(0, 500), updatedAt: new Date() },
              });
          }
          results.push({ opId: op.opId, status: 'applied' });
        } else if (op.entityType === 'hydration_log') {
          if (op.method === 'DELETE') {
            await db.delete(hydrationLogs).where(and(eq(hydrationLogs.id, op.entityId), eq(hydrationLogs.userId, uid)));
          } else {
            const p = (op.payload || {}) as Record<string, unknown>;
            await db
              .insert(hydrationLogs)
              .values({
                id: op.entityId,
                userId: uid,
                date: String(p['date'] || new Date().toISOString().slice(0, 10)).slice(0, 10),
                amountMl: Math.max(25, Math.min(3000, Math.round(Number(p['amountMl'] || 250)))),
                containerLabel: String(p['containerLabel'] || 'Glass').slice(0, 50),
                loggedAt: String(p['loggedAt'] || '').slice(0, 10),
                notes: String(p['notes'] || '').slice(0, 200),
              })
              .onConflictDoNothing();
          }
          results.push({ opId: op.opId, status: 'applied' });
        } else {
          results.push({ opId: op.opId, status: 'applied' });
        }
      } catch (err) {
        console.error('Sync op failed:', err);
        results.push({ opId: op.opId, status: 'error', reason: 'Sync operation failed' });
      }
    }
    res.json({ results });
  } catch (err) {
    handleDbError(res, 'Failed to process sync queue', err);
  }
});

// Full personal data export (JSON)
router.get('/export', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const scope = String(req.query['scope'] || 'all');
    const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), scope };

    if (scope === 'all' || scope === 'tasks') {
      data['tasks'] = await db.select().from(tasks).where(eq(tasks.userId, uid));
      data['calendarEvents'] = await db.select().from(calendarEvents).where(eq(calendarEvents.userId, uid));
    }
    if (scope === 'all' || scope === 'goals') {
      data['goals'] = await db.select().from(goals).where(eq(goals.userId, uid));
      data['habits'] = await db.select().from(habits).where(eq(habits.userId, uid));
      data['habitCompletions'] = await db.select().from(habitCompletions).where(eq(habitCompletions.userId, uid));
    }
    if (scope === 'all' || scope === 'journal') {
      data['journalEntries'] = await db.select().from(journalEntries).where(eq(journalEntries.userId, uid));
      data['weeklyReviews'] = await db.select().from(weeklyReviews).where(eq(weeklyReviews.userId, uid));
    }
    if (scope === 'all') {
      const [
        p, pr, sem, sub, asg, exm, att, st, sk, sm, lr, dsa, proj, pm, jobs, fc, fp, fpay, ven,
        rt, ri, wl, fl, sl, skl, hl, yl, lt, voc, lp, ks, fs, ach,
      ] = await Promise.all([
        db.select().from(profiles).where(eq(profiles.uid, uid)),
        db.select().from(userPreferences).where(eq(userPreferences.userId, uid)),
        db.select().from(academicSemesters).where(eq(academicSemesters.userId, uid)),
        db.select().from(academicSubjects).where(eq(academicSubjects.userId, uid)),
        db.select().from(assignments).where(eq(assignments.userId, uid)),
        db.select().from(examinations).where(eq(examinations.userId, uid)),
        db.select().from(attendanceRecords).where(eq(attendanceRecords.userId, uid)),
        db.select().from(skillTracks).where(eq(skillTracks.userId, uid)),
        db.select().from(skills).where(eq(skills.userId, uid)),
        db.select().from(skillMilestones).where(eq(skillMilestones.userId, uid)),
        db.select().from(learningResources).where(eq(learningResources.userId, uid)),
        db.select().from(dsaProblems).where(eq(dsaProblems.userId, uid)),
        db.select().from(projects).where(eq(projects.userId, uid)),
        db.select().from(projectMilestones).where(eq(projectMilestones.userId, uid)),
        db.select().from(jobApplications).where(eq(jobApplications.userId, uid)),
        db.select().from(freelanceClients).where(eq(freelanceClients.userId, uid)),
        db.select().from(freelanceProposals).where(eq(freelanceProposals.userId, uid)),
        db.select().from(freelancePayments).where(eq(freelancePayments.userId, uid)),
        db.select().from(ventures).where(eq(ventures.userId, uid)),
        db.select().from(routines).where(eq(routines.userId, uid)),
        db.select().from(routineItems).where(eq(routineItems.userId, uid)),
        db.select().from(weightLogs).where(eq(weightLogs.userId, uid)),
        db.select().from(fitnessLogs).where(eq(fitnessLogs.userId, uid)),
        db.select().from(sleepLogs).where(eq(sleepLogs.userId, uid)),
        db.select().from(skincareLogs).where(eq(skincareLogs.userId, uid)),
        db.select().from(haircareLogs).where(eq(haircareLogs.userId, uid)),
        db.select().from(yogaLogs).where(eq(yogaLogs.userId, uid)),
        db.select().from(languageTracks).where(eq(languageTracks.userId, uid)),
        db.select().from(vocabulary).where(eq(vocabulary.userId, uid)),
        db.select().from(languagePractice).where(eq(languagePractice.userId, uid)),
        db.select().from(kathakSessions).where(eq(kathakSessions.userId, uid)),
        db.select().from(focusSessions).where(eq(focusSessions.userId, uid)),
        db.select().from(achievements).where(eq(achievements.userId, uid)),
      ]);
      Object.assign(data, {
        profile: p[0], preferences: pr[0], academicSemesters: sem, academicSubjects: sub,
        assignments: asg, examinations: exm, attendanceRecords: att, skillTracks: st, skills: sk,
        skillMilestones: sm, learningResources: lr, dsaProblems: dsa, projects: proj,
        projectMilestones: pm, jobApplications: jobs, freelanceClients: fc, freelanceProposals: fp,
        freelancePayments: fpay, ventures: ven, routines: rt, routineItems: ri, weightLogs: wl,
        fitnessLogs: fl, sleepLogs: sl, skincareLogs: skl, haircareLogs: hl, yogaLogs: yl,
        languageTracks: lt, vocabulary: voc, languagePractice: lp, kathakSessions: ks,
        focusSessions: fs, achievements: ach,
      });
    }

    res.setHeader('Content-Disposition', `attachment; filename="lifeos-export-${scope}.json"`);
    res.json(data);
  } catch (err) {
    handleDbError(res, 'Failed to export data', err);
  }
});

// Delete authenticated user's account and cascaded data
router.delete('/account', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    if (req.body?.confirm !== 'DELETE') {
      res.status(400).json({ error: 'Please confirm account deletion.' });
      return;
    }
    await db.delete(profiles).where(eq(profiles.uid, uid));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Failed to delete account', err);
  }
});

export default router;
