import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiConversations,
  calendarEvents,
  goals,
  habitCompletions,
  habits,
  importedFiles,
  journalEntries,
  profiles,
  tasks,
  userPreferences,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { aiProvider, AiServiceError } from './aiProvider.ts';

const router = Router();
router.use(requireAuth);

const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;

function sendAiError(res: { status: (c: number) => { json: (b: unknown) => void } }, err: unknown) {
  if (err instanceof AiServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  console.error('AI route error:', err);
  res.status(502).json({ error: 'AI service encountered an unexpected error. Please try again.', code: 'AI_UNAVAILABLE' });
}

router.get('/conversations', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, req.user!.uid))
      .orderBy(asc(aiConversations.createdAt));
    res.json({ messages: rows });
  } catch (err) {
    console.error('Load AI conversations error:', err);
    res.status(500).json({ error: 'Failed to load conversation history.' });
  }
});

router.post('/plan', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2500) : '';
    const today = typeof req.body?.currentDate === 'string' ? req.body.currentDate : new Date().toISOString().slice(0, 10);
    const localTime = typeof req.body?.currentTime === 'string' ? req.body.currentTime : '10:00';
    if (!message) {
      res.status(400).json({ error: 'Please describe what you want help planning.' });
      return;
    }

    const [profileRows, prefRows, evtRows, taskRows, goalRows, habitRows, compRows, historyRows] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1),
      db.select().from(userPreferences).where(eq(userPreferences.userId, uid)).limit(1),
      db.select().from(calendarEvents).where(and(eq(calendarEvents.userId, uid), eq(calendarEvents.date, today))),
      db.select().from(tasks).where(eq(tasks.userId, uid)),
      db.select().from(goals).where(eq(goals.userId, uid)),
      db.select().from(habits).where(eq(habits.userId, uid)),
      db.select().from(habitCompletions).where(and(eq(habitCompletions.userId, uid), eq(habitCompletions.date, today))),
      db.select().from(aiConversations).where(eq(aiConversations.userId, uid)).orderBy(asc(aiConversations.createdAt)),
    ]);

    const pref = prefRows[0];
    const doneHabitIds = new Set(compRows.filter((c) => c.mode !== 'skipped').map((c) => c.habitId));

    const plan = await aiProvider.planDay(
      message,
      {
        userName: profileRows[0]?.displayName || 'Friend',
        currentDate: today,
        currentTime: localTime,
        timezone: pref?.timezone || 'Asia/Kolkata',
        wakeUpTime: pref?.wakeUpTime || '06:00',
        bedTime: pref?.bedTime || '23:00',
        productiveHoursPerDay: Number(pref?.productiveHoursPerDay || 5.5),
        preferredWorkStyle: pref?.preferredWorkStyle || 'night_owl',
        personalCareHoursPerDay: Number(pref?.personalCareHoursPerDay || 2.5),
        personalityMode: pref?.aiPersonalityMode || 'adaptive',
        existingEvents: evtRows.filter((e) => !e.isCancelled).map((e) => ({
          title: e.title,
          startTime: e.startTime,
          endTime: e.endTime,
          eventType: e.eventType,
        })),
        pendingTasks: taskRows
          .filter((t) => ['inbox', 'not_started', 'in_progress', 'deferred'].includes(t.status))
          .map((t) => ({
            title: t.title,
            category: t.category,
            priority: t.priority,
            deadline: t.deadline,
            estimatedMinutes: t.estimatedMinutes,
          })),
        activeGoals: goalRows.filter((g) => g.status === 'active').map((g) => g.title),
        dailyHabits: habitRows.filter((h) => h.isActive).map((h) => ({
          title: h.title,
          normalVersion: h.normalVersion,
          minimumVersion: h.minimumVersion,
          doneToday: doneHabitIds.has(h.id),
        })),
      },
      historyRows.slice(-6).map((h) => ({ role: h.role, content: h.content })),
    );

    const [userMsg] = await db
      .insert(aiConversations)
      .values({
        id: genId('msg'),
        userId: uid,
        role: 'user',
        content: message,
        toneMode: 'user',
      })
      .returning();

    const hasProposal = plan.proposedTasks.length > 0 || plan.proposedSchedule.length > 0;
    const [assistantMsg] = await db
      .insert(aiConversations)
      .values({
        id: genId('msg'),
        userId: uid,
        role: 'assistant',
        content: plan.reply,
        toneMode: plan.detectedMood,
        proposedTasks: plan.proposedTasks,
        proposedSchedule: {
          items: plan.proposedSchedule,
          reasoning: plan.reasoning,
          suggestedMinimumMode: plan.suggestedMinimumMode,
        },
        approvalStatus: hasProposal ? 'pending' : 'none',
      })
      .returning();

    res.json({ userMessage: userMsg, assistantMessage: assistantMsg, plan });
  } catch (err) {
    sendAiError(res, err);
  }
});

// User explicitly approves an AI-proposed schedule before any tasks/events are written
router.post('/approve-plan/:messageId', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const messageId = String(req.params['messageId']);
    const [msg] = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.id, messageId), eq(aiConversations.userId, uid)))
      .limit(1);
    if (!msg) {
      res.status(404).json({ error: 'Proposal not found.' });
      return;
    }
    if (msg.approvalStatus === 'approved') {
      res.json({ ok: true, alreadyApproved: true });
      return;
    }

    const proposedTasks = Array.isArray(req.body?.selectedTasks)
      ? req.body.selectedTasks
      : Array.isArray(msg.proposedTasks)
        ? msg.proposedTasks
        : [];
    const schedulePayload = msg.proposedSchedule as { items?: Array<Record<string, unknown>> } | null;
    const proposedEvents = Array.isArray(req.body?.selectedEvents)
      ? req.body.selectedEvents
      : Array.isArray(schedulePayload?.items)
        ? schedulePayload.items
        : [];

    const createdTasks = [];
    for (const t of proposedTasks.slice(0, 20)) {
      if (!t?.title) continue;
      const [created] = await db
        .insert(tasks)
        .values({
          id: genId('tsk'),
          userId: uid,
          title: String(t.title).slice(0, 240),
          category: String(t.category || 'Personal Projects').slice(0, 100),
          priority: ['critical', 'high', 'medium', 'low'].includes(t.priority) ? t.priority : 'medium',
          estimatedMinutes: Math.max(5, Math.min(480, Math.round(Number(t.estimatedMinutes || 30)))),
          isEstimate: true,
          deadline: typeof t.deadline === 'string' && t.deadline ? t.deadline.slice(0, 20) : null,
          notes: String(t.notes || '').slice(0, 1000),
          status: 'not_started',
        })
        .returning();
      createdTasks.push(created);
    }

    const createdEvents = [];
    for (const ev of proposedEvents.slice(0, 25)) {
      if (!ev?.title || !/^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || '')) || !/^\d{2}:\d{2}$/.test(String(ev.startTime || '')) || !/^\d{2}:\d{2}$/.test(String(ev.endTime || ''))) {
        continue;
      }
      const [created] = await db
        .insert(calendarEvents)
        .values({
          id: genId('evt'),
          userId: uid,
          title: String(ev.title).slice(0, 240),
          category: String(ev.category || 'Study').slice(0, 80),
          eventType: ['fixed', 'flexible', 'habit', 'break', 'sleep'].includes(ev.eventType) ? ev.eventType : 'flexible',
          date: String(ev.date),
          startTime: String(ev.startTime),
          endTime: String(ev.endTime),
          description: String(ev.reason || '').slice(0, 500),
          source: 'ai_planner',
        })
        .returning();
      createdEvents.push(created);
    }

    await db
      .update(aiConversations)
      .set({ approvalStatus: 'approved' })
      .where(and(eq(aiConversations.id, messageId), eq(aiConversations.userId, uid)));

    res.json({ ok: true, createdTasks, createdEvents });
  } catch (err) {
    console.error('Approve AI plan error:', err);
    res.status(500).json({ error: 'Failed to save approved plan.' });
  }
});

router.post('/dismiss-plan/:messageId', async (req: AuthRequest, res) => {
  try {
    await db
      .update(aiConversations)
      .set({ approvalStatus: 'dismissed' })
      .where(and(eq(aiConversations.id, String(req.params['messageId'])), eq(aiConversations.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Dismiss plan error:', err);
    res.status(500).json({ error: 'Failed to dismiss proposal.' });
  }
});

router.post('/extract-task', async (req: AuthRequest, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 600) : '';
    if (!text) {
      res.status(400).json({ error: 'Enter a sentence describing the task.' });
      return;
    }
    const [pref] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, req.user!.uid))
      .limit(1);
    const categories = (pref?.activeCategories as string[] | undefined) ?? ['Personal Projects', 'DSA & Coding Practice', 'College & Semester 4'];
    const extracted = await aiProvider.extractTask(text, new Date().toISOString().slice(0, 10), categories);
    res.json({ extracted });
  } catch (err) {
    sendAiError(res, err);
  }
});

const ALLOWED_IMPORT_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/csv',
  'text/plain',
]);

router.post('/import-timetable', async (req: AuthRequest, res) => {
  try {
    const fileName = String(req.body?.fileName || 'timetable').slice(0, 180);
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : undefined;
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : undefined;

    if (!ALLOWED_IMPORT_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Supported formats: PNG, JPEG, WebP, PDF, CSV, or plain text.' });
      return;
    }
    const approxSize = base64Data ? Math.floor((base64Data.length * 3) / 4) : (rawText?.length ?? 0);
    if (approxSize > 6 * 1024 * 1024) {
      res.status(400).json({ error: 'File must be under 6 MB.' });
      return;
    }

    const result = await aiProvider.extractTimetable({ fileName, mimeType, base64Data, rawText });
    const [record] = await db
      .insert(importedFiles)
      .values({
        id: genId('imp'),
        userId: req.user!.uid,
        fileName,
        mimeType,
        fileSizeBytes: approxSize,
        importType: 'timetable',
        extractedData: result.entries,
        status: 'pending_review',
      })
      .returning();

    res.json({ importId: record.id, entries: result.entries, notes: result.notes });
  } catch (err) {
    sendAiError(res, err);
  }
});

const DAY_MAP: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

router.post('/confirm-timetable', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const importId = typeof req.body?.importId === 'string' ? req.body.importId : '';
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const anchorDate = typeof req.body?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.startDate)
      ? req.body.startDate
      : '2027-01-07';

    const created = [];
    for (const item of entries.slice(0, 60)) {
      if (!item?.subject || !/^\d{2}:\d{2}$/.test(String(item.startTime || '')) || !/^\d{2}:\d{2}$/.test(String(item.endTime || ''))) {
        continue;
      }
      const dayNum = DAY_MAP[String(item.dayOfWeek || '').toLowerCase().trim()] ?? 1;
      const base = new Date(`${anchorDate}T12:00:00Z`);
      const delta = (dayNum - base.getUTCDay() + 7) % 7;
      base.setUTCDate(base.getUTCDate() + delta);
      const eventDate = base.toISOString().slice(0, 10);

      const [ev] = await db
        .insert(calendarEvents)
        .values({
          id: genId('evt'),
          userId: uid,
          title: String(item.subject).slice(0, 200),
          category: 'College & Semester 4',
          eventType: 'class',
          date: eventDate,
          startTime: String(item.startTime),
          endTime: String(item.endTime),
          location: String(item.location || '').slice(0, 160),
          color: '#0369a1',
          isRecurring: String(item.recurringPattern || 'weekly').toLowerCase().includes('week'),
          recurrenceDays: [dayNum],
          source: 'timetable_import',
        })
        .returning();
      created.push(ev);
    }

    if (importId) {
      await db
        .update(importedFiles)
        .set({ status: 'confirmed' })
        .where(and(eq(importedFiles.id, importId), eq(importedFiles.userId, uid)));
    }

    res.json({ ok: true, created });
  } catch (err) {
    console.error('Confirm timetable error:', err);
    res.status(500).json({ error: 'Failed to save confirmed timetable entries.' });
  }
});

router.post('/language-practice', async (req: AuthRequest, res) => {
  try {
    const language = req.body?.language === 'French' ? 'French' : 'Tamil';
    const level = String(req.body?.level || 'Beginner (A1)').slice(0, 40);
    const skill = String(req.body?.skill || 'phrases').slice(0, 40);
    const topic = String(req.body?.topic || 'daily conversation').slice(0, 120);
    const exercise = await aiProvider.generateLanguagePractice(language, level, skill, topic);
    res.json({ exercise });
  } catch (err) {
    sendAiError(res, err);
  }
});

router.post('/exam-plan', async (req: AuthRequest, res) => {
  try {
    const subjectName = String(req.body?.subjectName || '').trim().slice(0, 140);
    const examDate = String(req.body?.examDate || '').trim().slice(0, 20);
    const syllabusText = String(req.body?.syllabusText || '').trim().slice(0, 6000);
    if (!subjectName || !examDate || !syllabusText) {
      res.status(400).json({ error: 'Subject name, exam date, and your syllabus text are required.' });
      return;
    }
    const plan = await aiProvider.generateExamPlan(subjectName, examDate, syllabusText, new Date().toISOString().slice(0, 10));
    res.json({ plan });
  } catch (err) {
    sendAiError(res, err);
  }
});

router.post('/summarize-journal/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [entry] = await db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, String(req.params['id'])), eq(journalEntries.userId, uid)))
      .limit(1);
    if (!entry) {
      res.status(404).json({ error: 'Journal entry not found.' });
      return;
    }
    const combined = [entry.content, entry.highlights, entry.challenges, entry.gratitude].filter(Boolean).join('\n');
    const result = await aiProvider.summarizeJournal(combined, entry.mood);
    await db
      .update(journalEntries)
      .set({ aiSummary: result.summary, updatedAt: new Date() })
      .where(eq(journalEntries.id, entry.id));
    res.json({ summary: result.summary });
  } catch (err) {
    sendAiError(res, err);
  }
});

router.post('/greeting', async (req: AuthRequest, res) => {
  try {
    const result = await aiProvider.dailyGreeting({
      userName: String(req.body?.userName || 'there').slice(0, 60),
      timeOfDay: String(req.body?.timeOfDay || 'day').slice(0, 20),
      topTask: req.body?.topTask ? String(req.body.topTask).slice(0, 120) : undefined,
      habitsDone: Number(req.body?.habitsDone || 0),
      habitsTotal: Number(req.body?.habitsTotal || 6),
    });
    res.json(result);
  } catch (err) {
    sendAiError(res, err);
  }
});

export default router;
