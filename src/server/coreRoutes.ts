import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { formatDate } from '../lib/dateTimeFormat.ts';
import {
  academicSemesters,
  academicSubjects,
  achievements,
  assignments,
  attendanceRecords,
  calendarEvents,
  cycleDailyLogs,
  cyclePeriods,
  cycleSettings,
  dailyCheckIns,
  dsaProblems,
  examinations,
  fitnessLogs,
  focusSessions,
  freelanceClients,
  freelancePayments,
  freelanceProposals,
  githubRepositories,
  githubRepositoryActivity,
  goalMilestones,
  goals,
  habitCompletions,
  habits,
  haircareLogs,
  hydrationLogs,
  jobApplications,
  journalEntries,
  kathakSessions,
  languageActivityLogs,
  languagePractice,
  languageTracks,
  learningResources,
  mealLogItems,
  mealLogs,
  notificationPreferences,
  notifications,
  nutritionalTargets,
  practiceSessions,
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
import { addDaysIso, calculateCycleInsights, CYCLE_DISCLAIMER, isValidIsoDate } from '../lib/cycleMath.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { awardXp, evaluateAchievements } from './achievements.ts';
import {
  calendarEventCreateSchema,
  dailyCheckInSchema,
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
    if (scope === 'all' || scope === 'cycle') {
      const [cs, cp, cdl] = await Promise.all([
        db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)),
        db.select().from(cyclePeriods).where(eq(cyclePeriods.userId, uid)).orderBy(asc(cyclePeriods.startDate)),
        db.select().from(cycleDailyLogs).where(eq(cycleDailyLogs.userId, uid)).orderBy(asc(cycleDailyLogs.date)),
      ]);
      data['cycleSettings'] = cs[0] ?? null;
      data['cyclePeriods'] = cp;
      data['cycleDailyLogs'] = cdl;
      if (scope === 'cycle') {
        data['disclaimer'] = CYCLE_DISCLAIMER;
      }
    }
    if (scope === 'all') {
      const [
        p, pr, sem, sub, asg, exm, att, st, sk, sm, lr, dsa, proj, pm, jobs, fc, fp, fpay, ven,
        rt, ri, wl, fl, sl, skl, hl, yl, lt, voc, lp, ks, fs, ach, dci,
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
        db.select().from(dailyCheckIns).where(eq(dailyCheckIns.userId, uid)),
      ]);
      Object.assign(data, {
        profile: p[0], preferences: pr[0], academicSemesters: sem, academicSubjects: sub,
        assignments: asg, examinations: exm, attendanceRecords: att, skillTracks: st, skills: sk,
        skillMilestones: sm, learningResources: lr, dsaProblems: dsa, projects: proj,
        projectMilestones: pm, jobApplications: jobs, freelanceClients: fc, freelanceProposals: fp,
        freelancePayments: fpay, ventures: ven, routines: rt, routineItems: ri, weightLogs: wl,
        fitnessLogs: fl, sleepLogs: sl, skincareLogs: skl, haircareLogs: hl, yogaLogs: yl,
        languageTracks: lt, vocabulary: voc, languagePractice: lp, kathakSessions: ks,
        focusSessions: fs, achievements: ach, dailyCheckIns: dci,
      });
    }

    res.setHeader('Content-Disposition', `attachment; filename="lifeos-export-${scope}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  } catch (err) {
    handleDbError(res, 'Failed to export data', err);
  }
});

// Daily check-in (DB-backed intention, mood, energy)
router.get('/daily-checkin', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = isValidIsoDate(req.query['date']) ? req.query['date'] : new Date().toISOString().slice(0, 10);
    const [row] = await db
      .select()
      .from(dailyCheckIns)
      .where(and(eq(dailyCheckIns.userId, uid), eq(dailyCheckIns.date, date)))
      .limit(1);
    res.json({ checkIn: row ?? null, date });
  } catch (err) {
    handleDbError(res, 'Failed to load daily check-in', err);
  }
});

router.put('/daily-checkin', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = dailyCheckInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid daily check-in data.' });
      return;
    }
    const date = parsed.data.date && isValidIsoDate(parsed.data.date)
      ? parsed.data.date
      : new Date().toISOString().slice(0, 10);
    const [saved] = await db
      .insert(dailyCheckIns)
      .values({
        id: genId('dci'),
        userId: uid,
        date,
        intention: parsed.data.intention,
        mood: parsed.data.mood,
        energyLevel: parsed.data.energyLevel ?? null,
        notes: parsed.data.notes,
      })
      .onConflictDoUpdate({
        target: [dailyCheckIns.userId, dailyCheckIns.date],
        set: {
          intention: parsed.data.intention,
          mood: parsed.data.mood,
          energyLevel: parsed.data.energyLevel ?? null,
          notes: parsed.data.notes,
          updatedAt: new Date(),
        },
      })
      .returning();
    res.json({ checkIn: saved });
  } catch (err) {
    handleDbError(res, 'Failed to save daily check-in', err);
  }
});

// Aggregated real dashboard summary (cross-module, zero mocks)
router.get('/dashboard/summary', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = isValidIsoDate(req.query['date']) ? req.query['date'] : new Date().toISOString().slice(0, 10);
    const weekAgo = addDaysIso(today, -6);
    const cycleLookback = addDaysIso(today, -400);

    const [
      checkInRows,
      assignmentRows,
      examRows,
      practiceRows,
      dsaRows,
      trackRows,
      ghRepoRows,
      ghActRows,
      langRows,
      langActRows,
      mealRows,
      waterRows,
      nutTargetRows,
      milestoneRows,
      cSettingsRows,
      cPeriodRows,
      cLogRows,
    ] = await Promise.all([
      db.select().from(dailyCheckIns).where(and(eq(dailyCheckIns.userId, uid), eq(dailyCheckIns.date, today))).limit(1),
      db.select().from(assignments).where(eq(assignments.userId, uid)),
      db.select().from(examinations).where(eq(examinations.userId, uid)),
      db.select().from(practiceSessions).where(eq(practiceSessions.userId, uid)).orderBy(desc(practiceSessions.date)).limit(50),
      db.select().from(dsaProblems).where(eq(dsaProblems.userId, uid)),
      db.select().from(skillTracks).where(eq(skillTracks.userId, uid)),
      db.select().from(githubRepositories).where(and(eq(githubRepositories.userId, uid), eq(githubRepositories.isTracked, true))),
      db.select().from(githubRepositoryActivity).where(eq(githubRepositoryActivity.userId, uid)).orderBy(desc(githubRepositoryActivity.occurredAt)).limit(5),
      db.select().from(languageTracks).where(eq(languageTracks.userId, uid)),
      db.select().from(languageActivityLogs).where(eq(languageActivityLogs.userId, uid)).orderBy(desc(languageActivityLogs.date)).limit(40),
      db.select().from(mealLogs).where(and(eq(mealLogs.userId, uid), eq(mealLogs.date, today))),
      db.select().from(hydrationLogs).where(and(eq(hydrationLogs.userId, uid), eq(hydrationLogs.date, today))),
      db
        .select()
        .from(nutritionalTargets)
        .where(and(eq(nutritionalTargets.userId, uid), eq(nutritionalTargets.isActive, true)))
        .orderBy(desc(nutritionalTargets.createdAt))
        .limit(1),
      db.select().from(goalMilestones).where(eq(goalMilestones.userId, uid)),
      db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1),
      db.select().from(cyclePeriods).where(eq(cyclePeriods.userId, uid)).orderBy(asc(cyclePeriods.startDate)),
      db.select().from(cycleDailyLogs).where(eq(cycleDailyLogs.userId, uid)).orderBy(asc(cycleDailyLogs.date)),
    ]);

    const cSettings = cSettingsRows[0] ?? null;
    const recentCycleLogs = cLogRows.filter((l) => l.date >= cycleLookback);
    const recentPeriods = cPeriodRows.filter((p) => p.startDate >= cycleLookback);
    const insights = calculateCycleInsights({
      today,
      settings: cSettings,
      periods: recentPeriods,
      dailyLogs: recentCycleLogs,
    });
    const todayCycleLog = recentCycleLogs.find((l) => l.date === today) ?? null;

    const pendingAssignments = assignmentRows.filter((a) => a.status !== 'completed' && a.status !== 'submitted');
    const dueSoonAssignments = pendingAssignments
      .filter((a) => a.dueDate && a.dueDate <= addDaysIso(today, 14))
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    const upcomingExams = examRows
      .filter((e) => e.examDate && e.examDate >= today)
      .sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''));

    const weeklyPractice = practiceRows.filter((p) => p.date >= weekAgo && p.date <= today);
    const weeklyPracticeMinutes = weeklyPractice.reduce((a, p) => a + (p.durationMinutes || 0), 0);
    const dsaSolved = dsaRows.filter((d) => d.status === 'solved').length;

    const avgSkillProgress =
      trackRows.length > 0
        ? Math.round(trackRows.reduce((a, t) => a + (t.progressPercent || 0), 0) / trackRows.length)
        : 0;

    const nutTarget = nutTargetRows[0] ?? null;
    const consumedCalories = Math.round(mealRows.reduce((a, m) => a + Number(m.totalCaloriesKcal || 0), 0));
    const consumedProteinG = +mealRows.reduce((a, m) => a + Number(m.totalProteinG || 0), 0).toFixed(1);
    const waterMl = waterRows.reduce((a, w) => a + (w.amountMl || 0), 0);

    const languageSummary = langRows.map((lt) => {
      const weeklyMins = langActRows
        .filter((l) => l.language.toLowerCase() === lt.language.toLowerCase() && l.date >= weekAgo && l.date <= today)
        .reduce((a, l) => a + (l.durationMinutes || 0), 0);
      return {
        id: lt.id,
        language: lt.language,
        level: lt.currentLevel,
        weeklyMinutes: weeklyMins,
        targetMinutesPerWeek: (lt.dailyGoalMinutes || 20) * 7,
      };
    });

    res.json({
      date: today,
      dailyCheckIn: checkInRows[0] ?? null,
      academics: {
        pendingAssignmentsCount: pendingAssignments.length,
        dueSoonAssignments: dueSoonAssignments.slice(0, 4).map((a) => ({
          id: a.id,
          title: a.title,
          dueDate: a.dueDate,
          status: a.status,
        })),
        upcomingExams: upcomingExams.slice(0, 3).map((e) => ({
          id: e.id,
          title: e.title,
          examDate: e.examDate,
        })),
      },
      career: {
        weeklyPracticeMinutes,
        weeklySessionsCount: weeklyPractice.length,
        dsaTotal: dsaRows.length,
        dsaSolved,
        skillTracksCount: trackRows.length,
        averageSkillProgress: avgSkillProgress,
      },
      github: {
        trackedReposCount: ghRepoRows.length,
        openIssuesCount: ghRepoRows.reduce((a, r) => a + (r.openIssuesCount || 0), 0),
        openPrsCount: ghRepoRows.reduce((a, r) => a + (r.openPrsCount || 0), 0),
        recentActivity: ghActRows.slice(0, 3).map((a) => ({
          id: a.id,
          eventType: a.eventType,
          title: a.title,
          occurredAt: a.occurredAt.toISOString(),
        })),
      },
      languages: languageSummary,
      nutrition: {
        mealsLoggedToday: mealRows.length,
        consumedCalories,
        consumedProteinG,
        waterMl,
        caloriesTarget: nutTarget?.caloriesKcal ?? null,
        proteinTargetG: nutTarget?.proteinG ? Number(nutTarget.proteinG) : null,
        waterTargetMl: nutTarget?.waterMl ?? null,
      },
      milestones: {
        total: milestoneRows.length,
        completed: milestoneRows.filter((m) => m.completed).length,
        upcoming: milestoneRows
          .filter((m) => !m.completed)
          .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
          .slice(0, 4)
          .map((m) => ({ id: m.id, goalId: m.goalId, title: m.title, dueDate: m.dueDate })),
      },
      cycle: {
        showDashboardWidget: cSettings?.showDashboardWidget ?? true,
        onboardingCompleted: cSettings?.onboardingCompleted ?? false,
        currentCycleDay: insights.currentCycleDay,
        periodStatus: insights.periodStatus,
        predictedNextPeriodStart: insights.predictedNextPeriodStart,
        daysUntilNextPeriod: insights.daysUntilNextPeriod,
        predictionConfidence: insights.predictionConfidence,
        predictionNote: insights.predictionNote,
        averageCycleLengthDays: insights.averageCycleLengthDays,
        recordedCyclesCount: insights.recordedCyclesCount,
        todayLogged: Boolean(todayCycleLog),
        todayFlow: todayCycleLog?.bleedingFlow ?? null,
        todayEnergy: todayCycleLog?.energyLevel ?? null,
        todayMood: todayCycleLog?.mood ?? null,
        disclaimer: CYCLE_DISCLAIMER,
      },
    });
  } catch (err) {
    handleDbError(res, 'Failed to load dashboard summary', err);
  }
});

// Expanded Analytics Overview (real time-ranged series across modules)
router.get('/analytics/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = isValidIsoDate(req.query['date']) ? req.query['date'] : new Date().toISOString().slice(0, 10);
    const range = ['7d', '30d', '3m', '12m'].includes(String(req.query['range']))
      ? String(req.query['range'])
      : '30d';
    const days = range === '7d' ? 7 : range === '3m' ? 90 : range === '12m' ? 365 : 30;
    const startDate = addDaysIso(today, -(days - 1));

    const [
      taskRows,
      focusRows,
      habitRows,
      habitCompRows,
      assignmentRows,
      trackRows,
      dsaRows,
      practiceRows,
      projectRows,
      sleepRows,
      weightRows,
      mealRows,
      waterRows,
      checkInRows,
      journalRows,
    ] = await Promise.all([
      db.select().from(tasks).where(eq(tasks.userId, uid)),
      db.select().from(focusSessions).where(eq(focusSessions.userId, uid)),
      db.select().from(habits).where(eq(habits.userId, uid)),
      db.select().from(habitCompletions).where(eq(habitCompletions.userId, uid)),
      db.select().from(assignments).where(eq(assignments.userId, uid)),
      db.select().from(skillTracks).where(eq(skillTracks.userId, uid)),
      db.select().from(dsaProblems).where(eq(dsaProblems.userId, uid)),
      db.select().from(practiceSessions).where(eq(practiceSessions.userId, uid)),
      db.select().from(projects).where(eq(projects.userId, uid)),
      db.select().from(sleepLogs).where(eq(sleepLogs.userId, uid)),
      db.select().from(weightLogs).where(eq(weightLogs.userId, uid)),
      db.select().from(mealLogs).where(eq(mealLogs.userId, uid)),
      db.select().from(hydrationLogs).where(eq(hydrationLogs.userId, uid)),
      db.select().from(dailyCheckIns).where(eq(dailyCheckIns.userId, uid)),
      db.select().from(journalEntries).where(eq(journalEntries.userId, uid)),
    ]);

    const inRange = (d?: string | null) => Boolean(d && d >= startDate && d <= today);
    const activeHabits = habitRows.filter((h) => h.isActive);

    const rangeFocus = focusRows.filter((f) => inRange(f.date));
    const rangeHabitComps = habitCompRows.filter((c) => inRange(c.date) && c.mode !== 'skipped');
    const rangeSleep = sleepRows.filter((s) => inRange(s.date)).sort((a, b) => a.date.localeCompare(b.date));
    const rangeWeight = weightRows.filter((w) => inRange(w.date)).sort((a, b) => a.date.localeCompare(b.date));
    const rangeMeals = mealRows.filter((m) => inRange(m.date));
    const rangeWaters = waterRows.filter((w) => inRange(w.date));
    const rangePractice = practiceRows.filter((p) => inRange(p.date));
    const rangeCheckIns = checkInRows.filter((c) => inRange(c.date)).sort((a, b) => a.date.localeCompare(b.date));
    const rangeJournals = journalRows.filter((j) => inRange(j.date));

    const completedTasksInRange = taskRows.filter((t) => {
      if (t.status !== 'completed') return false;
      const doneDate = t.completedAt ? new Date(t.completedAt).toISOString().slice(0, 10) : t.updatedAt ? new Date(t.updatedAt).toISOString().slice(0, 10) : null;
      return inRange(doneDate);
    }).length;

    const totalTasksCompleted = taskRows.filter((t) => t.status === 'completed').length;
    const focusMinutesTotal = rangeFocus.reduce((a, f) => a + (f.durationMinutes || 0), 0);

    // Build daily focus & habit bucket series (bucket by week for 3m/12m so charts stay legible)
    const dailyNutritionMap = new Map<string, { calories: number; proteinG: number; waterMl: number }>();
    for (const m of rangeMeals) {
      const cur = dailyNutritionMap.get(m.date) ?? { calories: 0, proteinG: 0, waterMl: 0 };
      cur.calories += Number(m.totalCaloriesKcal || 0);
      cur.proteinG += Number(m.totalProteinG || 0);
      dailyNutritionMap.set(m.date, cur);
    }
    for (const w of rangeWaters) {
      const cur = dailyNutritionMap.get(w.date) ?? { calories: 0, proteinG: 0, waterMl: 0 };
      cur.waterMl += w.amountMl || 0;
      dailyNutritionMap.set(w.date, cur);
    }
    const nutritionSeries = Array.from(dailyNutritionMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, val]) => ({
        date,
        label: formatDate(date),
        calories: Math.round(val.calories),
        proteinG: +val.proteinG.toFixed(1),
        waterMl: val.waterMl,
      }));

    const focusByDate = new Map<string, number>();
    for (const f of rangeFocus) focusByDate.set(f.date, (focusByDate.get(f.date) || 0) + f.durationMinutes);
    const focusSeries =
      days <= 30
        ? Array.from({ length: days }, (_, idx) => {
            const d = addDaysIso(startDate, idx);
            return { date: d, label: formatDate(d), minutes: focusByDate.get(d) || 0 };
          })
        : Array.from(focusByDate.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([d, minutes]) => ({ date: d, label: formatDate(d), minutes }));

    const moodMap = new Map<string, number>();
    for (const ci of rangeCheckIns) {
      if (ci.mood && ci.mood.trim()) moodMap.set(ci.mood.trim(), (moodMap.get(ci.mood.trim()) || 0) + 1);
    }
    for (const j of rangeJournals) {
      if (j.mood && j.mood.trim()) moodMap.set(j.mood.trim(), (moodMap.get(j.mood.trim()) || 0) + 1);
    }

    const energySeries = rangeCheckIns
      .filter((c) => typeof c.energyLevel === 'number')
      .map((c) => ({ date: c.date, label: formatDate(c.date), energy: c.energyLevel! }));

    const habitCounts = activeHabits.map((h) => {
      const done = rangeHabitComps.filter((c) => c.habitId === h.id).length;
      const pct = Math.min(100, Math.round((done / days) * 100));
      return { id: h.id, name: h.title, category: h.category, completedDays: done, consistencyPct: pct };
    });

    const sleepAvg =
      rangeSleep.length > 0
        ? +(rangeSleep.reduce((a, s) => a + Number(s.durationHours || 0), 0) / rangeSleep.length).toFixed(1)
        : null;

    const avgCalories =
      nutritionSeries.filter((n) => n.calories > 0).length > 0
        ? Math.round(
            nutritionSeries.filter((n) => n.calories > 0).reduce((a, n) => a + n.calories, 0) /
              nutritionSeries.filter((n) => n.calories > 0).length,
          )
        : null;

    res.json({
      range,
      startDate,
      endDate: today,
      tasks: {
        total: taskRows.length,
        completedTotal: totalTasksCompleted,
        completedInRange: completedTasksInRange,
        pending: taskRows.filter((t) => ['inbox', 'not_started', 'in_progress', 'deferred'].includes(t.status)).length,
      },
      focus: {
        totalMinutes: focusMinutesTotal,
        sessionsCount: rangeFocus.length,
        series: focusSeries,
      },
      habits: {
        activeCount: activeHabits.length,
        completionsInRange: rangeHabitComps.length,
        consistencyPct:
          activeHabits.length > 0
            ? Math.min(100, Math.round((rangeHabitComps.length / (activeHabits.length * days)) * 100))
            : 0,
        perHabit: habitCounts,
      },
      academics: {
        assignmentsTotal: assignmentRows.length,
        assignmentsCompleted: assignmentRows.filter((a) => a.status === 'completed' || a.status === 'submitted').length,
      },
      career: {
        practiceMinutesInRange: rangePractice.reduce((a, p) => a + (p.durationMinutes || 0), 0),
        practiceSessionsInRange: rangePractice.length,
        dsaTotal: dsaRows.length,
        dsaSolved: dsaRows.filter((d) => d.status === 'solved').length,
        tracks: trackRows.map((t) => ({ id: t.id, name: t.name, progressPercent: t.progressPercent })),
      },
      projects: {
        total: projectRows.length,
        completed: projectRows.filter((p) => p.status === 'completed').length,
        active: projectRows.filter((p) => p.status === 'active' || p.status === 'in_progress').length,
        avgProgress:
          projectRows.length > 0
            ? Math.round(projectRows.reduce((a, p) => a + (p.progressPercent || 0), 0) / projectRows.length)
            : 0,
      },
      health: {
        sleepAvgHours: sleepAvg,
        sleepSeries: rangeSleep.map((s) => ({ date: s.date, label: formatDate(s.date), hours: Number(s.durationHours) })),
        weightSeries: rangeWeight.map((w) => ({ date: w.date, label: formatDate(w.date), weightKg: Number(w.weightKg) })),
        avgCalories,
        nutritionSeries,
      },
      moodAndEnergy: {
        moodFrequency: Array.from(moodMap.entries())
          .map(([mood, count]) => ({ mood, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        energySeries,
      },
      note: 'All metrics reflect only your recorded LifeOS data. Cross-module comparisons are observational and do not imply causation.',
    });
  } catch (err) {
    handleDbError(res, 'Failed to load analytics overview', err);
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
