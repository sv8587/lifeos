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
  hydrationLogs,
  importedFiles,
  journalEntries,
  mealLogItems,
  mealLogs,
  messMenuItems,
  messMenus,
  nutritionProfiles,
  nutritionalTargets,
  profiles,
  skippedMeals,
  tasks,
  userPreferences,
} from '../db/schema.ts';
import { desc } from 'drizzle-orm';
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

    const [
      profileRows,
      prefRows,
      evtRows,
      taskRows,
      goalRows,
      habitRows,
      compRows,
      historyRows,
      nutProfRows,
      nutTargetRows,
      menuRows,
      menuItemRows,
      mealLogRows,
      mealLogItemRows,
      skipRows,
      hydrationRows,
    ] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1),
      db.select().from(userPreferences).where(eq(userPreferences.userId, uid)).limit(1),
      db.select().from(calendarEvents).where(and(eq(calendarEvents.userId, uid), eq(calendarEvents.date, today))),
      db.select().from(tasks).where(eq(tasks.userId, uid)),
      db.select().from(goals).where(eq(goals.userId, uid)),
      db.select().from(habits).where(eq(habits.userId, uid)),
      db.select().from(habitCompletions).where(and(eq(habitCompletions.userId, uid), eq(habitCompletions.date, today))),
      db.select().from(aiConversations).where(eq(aiConversations.userId, uid)).orderBy(asc(aiConversations.createdAt)),
      db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, uid)).limit(1),
      db
        .select()
        .from(nutritionalTargets)
        .where(and(eq(nutritionalTargets.userId, uid), eq(nutritionalTargets.isActive, true)))
        .orderBy(desc(nutritionalTargets.createdAt))
        .limit(1),
      db.select().from(messMenus).where(eq(messMenus.userId, uid)).orderBy(desc(messMenus.startDate)),
      db.select().from(messMenuItems).where(eq(messMenuItems.userId, uid)),
      db.select().from(mealLogs).where(and(eq(mealLogs.userId, uid), eq(mealLogs.date, today))),
      db.select().from(mealLogItems).where(eq(mealLogItems.userId, uid)),
      db.select().from(skippedMeals).where(and(eq(skippedMeals.userId, uid), eq(skippedMeals.date, today))),
      db.select().from(hydrationLogs).where(and(eq(hydrationLogs.userId, uid), eq(hydrationLogs.date, today))),
    ]);

    const pref = prefRows[0];
    const doneHabitIds = new Set(compRows.filter((c) => c.mode !== 'skipped').map((c) => c.habitId));

    const activeMenus = menuRows.filter((m) => m.isActive);
    const matchingMenu =
      activeMenus
        .filter((m) => m.startDate <= today && (!m.endDate || m.endDate >= today))
        .sort((a, b) => (a.startDate < b.startDate ? 1 : -1))[0] ?? activeMenus[0] ?? null;
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    const todayMenuDishes = matchingMenu
      ? menuItemRows
          .filter((i) => i.menuId === matchingMenu.id && i.weekday === weekday && i.isAvailable)
          .map((i) => ({ mealType: i.mealType, dishName: i.dishName, servingInfo: i.servingInfo }))
      : [];
    const nutTarget = nutTargetRows[0] ?? null;
    const nutProfile = nutProfRows[0] ?? null;
    const itemsByLog = new Map<string, string[]>();
    for (const item of mealLogItemRows) {
      const arr = itemsByLog.get(item.mealLogId) ?? [];
      arr.push(`${item.quantity} ${item.unit} ${item.itemName}`);
      itemsByLog.set(item.mealLogId, arr);
    }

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
        nutrition: {
          hasTargets: Boolean(nutTarget),
          caloriesTarget: nutTarget?.caloriesKcal ?? null,
          proteinTargetG: nutTarget?.proteinG ? Number(nutTarget.proteinG) : null,
          fibreTargetG: nutTarget?.fibreG ? Number(nutTarget.fibreG) : null,
          waterTargetMl: nutTarget?.waterMl ?? null,
          dietaryPreference: nutProfile?.dietaryPreference ?? 'unspecified',
          allergies: Array.isArray(nutProfile?.allergies) ? (nutProfile.allergies as string[]) : [],
          consumedCalories: Math.round(mealLogRows.reduce((a, l) => a + Number(l.totalCaloriesKcal), 0)),
          consumedProteinG: +mealLogRows.reduce((a, l) => a + Number(l.totalProteinG), 0).toFixed(1),
          consumedFibreG: +mealLogRows.reduce((a, l) => a + Number(l.totalFibreG), 0).toFixed(1),
          waterMl: hydrationRows.reduce((a, h) => a + h.amountMl, 0),
          loggedMealsToday: mealLogRows.map((l) => ({
            mealType: l.mealType,
            source: l.source,
            calories: Math.round(Number(l.totalCaloriesKcal)),
            items: itemsByLog.get(l.id) ?? [],
          })),
          skippedMealsToday: skipRows.map((s) => ({ mealType: s.mealType, reason: s.reason })),
          activeMessMenuToday: todayMenuDishes,
        },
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

    const proposedMeals = Array.isArray(plan.proposedMeals) ? plan.proposedMeals : [];
    const proposedSkippedMeals = Array.isArray(plan.proposedSkippedMeals) ? plan.proposedSkippedMeals : [];
    const hasProposal =
      plan.proposedTasks.length > 0 ||
      plan.proposedSchedule.length > 0 ||
      proposedMeals.length > 0 ||
      proposedSkippedMeals.length > 0;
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
          proposedMeals,
          proposedSkippedMeals,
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
    const schedulePayload = msg.proposedSchedule as {
      items?: Array<Record<string, unknown>>;
      proposedMeals?: Array<Record<string, unknown>>;
      proposedSkippedMeals?: Array<Record<string, unknown>>;
    } | null;
    const proposedEvents = Array.isArray(req.body?.selectedEvents)
      ? req.body.selectedEvents
      : Array.isArray(schedulePayload?.items)
        ? schedulePayload.items
        : [];
    const proposedMeals = Array.isArray(req.body?.selectedMeals)
      ? req.body.selectedMeals
      : Array.isArray(schedulePayload?.proposedMeals)
        ? schedulePayload.proposedMeals
        : [];
    const proposedSkippedMeals = Array.isArray(req.body?.selectedSkippedMeals)
      ? req.body.selectedSkippedMeals
      : Array.isArray(schedulePayload?.proposedSkippedMeals)
        ? schedulePayload.proposedSkippedMeals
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

    const validMealTypes = new Set(['breakfast', 'lunch', 'evening_snacks', 'dinner']);
    const validMealSources = new Set(['mess', 'outside', 'home']);
    const validSkipReasons = new Set(['busy', 'not_hungry', 'food_unavailable', 'ate_earlier', 'unwell', 'other']);
    const createdMeals = [];
    for (const ml of proposedMeals.slice(0, 10)) {
      const mealType = validMealTypes.has(String(ml?.mealType || '')) ? String(ml.mealType) : 'lunch';
      const source = validMealSources.has(String(ml?.source || '')) ? String(ml.source) : 'outside';
      const mealDate = /^\d{4}-\d{2}-\d{2}$/.test(String(ml?.date || '')) ? String(ml.date) : new Date().toISOString().slice(0, 10);
      const rawItems = Array.isArray(ml?.items) ? (ml.items as Array<Record<string, unknown>>) : [];
      if (rawItems.length === 0) continue;

      const items = rawItems.slice(0, 25).map((it) => ({
        itemName: String(it?.itemName || 'Food item').slice(0, 160),
        quantity: Math.max(0.05, Number(it?.quantity || 1)),
        unit: String(it?.unit || 'serving').slice(0, 30),
        caloriesKcal: Math.max(0, Number(it?.caloriesKcal || 0)),
        proteinG: Math.max(0, Number(it?.proteinG || 0)),
        carbsG: Math.max(0, Number(it?.carbsG || 0)),
        fatG: Math.max(0, Number(it?.fatG || 0)),
        fibreG: Math.max(0, Number(it?.fibreG || 0)),
        confidence: ['high', 'medium', 'low'].includes(String(it?.confidence || '')) ? String(it.confidence) : 'medium',
      }));

      await db
        .delete(skippedMeals)
        .where(and(eq(skippedMeals.userId, uid), eq(skippedMeals.date, mealDate), eq(skippedMeals.mealType, mealType)));

      const logId = genId('ml');
      const [savedLog] = await db
        .insert(mealLogs)
        .values({
          id: logId,
          userId: uid,
          date: mealDate,
          mealType,
          source,
          totalCaloriesKcal: items.reduce((a, i) => a + i.caloriesKcal, 0).toFixed(1),
          totalProteinG: items.reduce((a, i) => a + i.proteinG, 0).toFixed(1),
          totalCarbsG: items.reduce((a, i) => a + i.carbsG, 0).toFixed(1),
          totalFatG: items.reduce((a, i) => a + i.fatG, 0).toFixed(1),
          totalFibreG: items.reduce((a, i) => a + i.fibreG, 0).toFixed(1),
          loggedAt: new Date().toTimeString().slice(0, 5),
          notes: 'Approved from AI Planner',
        })
        .returning();

      await db.insert(mealLogItems).values(
        items.map((it) => ({
          id: genId('mli'),
          userId: uid,
          mealLogId: logId,
          itemName: it.itemName,
          quantity: it.quantity.toFixed(2),
          unit: it.unit,
          caloriesKcal: it.caloriesKcal.toFixed(1),
          proteinG: it.proteinG.toFixed(1),
          carbsG: it.carbsG.toFixed(1),
          fatG: it.fatG.toFixed(1),
          fibreG: it.fibreG.toFixed(1),
          sourceLabel: 'ai_estimate',
          confidence: it.confidence,
        })),
      );
      createdMeals.push(savedLog);
    }

    const createdSkippedMeals = [];
    for (const sk of proposedSkippedMeals.slice(0, 6)) {
      const mealType = validMealTypes.has(String(sk?.mealType || '')) ? String(sk.mealType) : 'lunch';
      const reason = validSkipReasons.has(String(sk?.reason || '')) ? String(sk.reason) : 'other';
      const skipDate = /^\d{4}-\d{2}-\d{2}$/.test(String(sk?.date || '')) ? String(sk.date) : new Date().toISOString().slice(0, 10);
      const [row] = await db
        .insert(skippedMeals)
        .values({
          id: genId('skp'),
          userId: uid,
          date: skipDate,
          mealType,
          reason,
          notes: 'Approved from AI Planner',
        })
        .onConflictDoUpdate({
          target: [skippedMeals.userId, skippedMeals.date, skippedMeals.mealType],
          set: { reason, updatedAt: new Date() },
        })
        .returning();
      createdSkippedMeals.push(row);
    }

    await db
      .update(aiConversations)
      .set({ approvalStatus: 'approved' })
      .where(and(eq(aiConversations.id, messageId), eq(aiConversations.userId, uid)));

    res.json({ ok: true, createdTasks, createdEvents, createdMeals, createdSkippedMeals });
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
