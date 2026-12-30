import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  cycleDailyLogs,
  cyclePeriods,
  cycleSettings,
  DEFAULT_CYCLE_REMINDER_PREFS,
  DEFAULT_CYCLE_TRACKING_PREFS,
  fitnessLogs,
  hydrationLogs,
  mealLogs,
  sleepLogs,
  weightLogs,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  addDaysIso,
  calculateCycleInsights,
  CYCLE_DISCLAIMER,
  isValidIsoDate,
  normalizeIrregularityReason,
} from '../lib/cycleMath.ts';
import { getTodayIsoIst } from '../lib/dateTimeFormat.ts';
import {
  cycleDailyLogSchema,
  cyclePeriodSchema,
  cyclePeriodUpdateSchema,
  cycleSettingsSchema,
} from './validation.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

function resolveDate(raw: unknown): string {
  return isValidIsoDate(raw) ? raw : getTodayIsoIst();
}

function defaultSettings(userId: string) {
  return {
    userId,
    onboardingCompleted: false,
    lastPeriodStartDate: null as string | null,
    lastPeriodEndDate: null as string | null,
    averageCycleLengthDays: null as number | null,
    averagePeriodDurationDays: null as number | null,
    regularity: 'unsure',
    enableOvulationEstimate: false,
    allowAiContext: true,
    showDashboardWidget: true,
    trackingPreferences: { ...DEFAULT_CYCLE_TRACKING_PREFS },
    reminderPreferences: { ...DEFAULT_CYCLE_REMINDER_PREFS },
  };
}

function rangeToStartDate(range: string, today: string): string {
  if (range === '7d') return addDaysIso(today, -6);
  if (range === '3m') return addDaysIso(today, -89);
  if (range === '12m') return addDaysIso(today, -364);
  return addDaysIso(today, -29); // default 30d
}

// Compact dashboard & cross-module summary (no sensitive notes or full logs)
router.get('/summary', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = resolveDate(req.query['date']);
    const lookback = addDaysIso(today, -400);

    const [settingsRows, periods, logs] = await Promise.all([
      db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1),
      db
        .select()
        .from(cyclePeriods)
        .where(and(eq(cyclePeriods.userId, uid), gte(cyclePeriods.startDate, lookback)))
        .orderBy(asc(cyclePeriods.startDate)),
      db
        .select()
        .from(cycleDailyLogs)
        .where(and(eq(cycleDailyLogs.userId, uid), gte(cycleDailyLogs.date, lookback)))
        .orderBy(asc(cycleDailyLogs.date)),
    ]);

    const settings = settingsRows[0] ?? defaultSettings(uid);
    const insights = calculateCycleInsights({ today, settings, periods, dailyLogs: logs });
    const todayLog = logs.find((l) => l.date === today) ?? null;

    res.json({
      date: today,
      showDashboardWidget: settings.showDashboardWidget,
      allowAiContext: settings.allowAiContext,
      onboardingCompleted: settings.onboardingCompleted,
      regularity: settings.regularity,
      discreetPreviews: settings.reminderPreferences?.discreetPreviews ?? true,
      currentCycleDay: insights.currentCycleDay,
      periodStatus: insights.periodStatus,
      predictedNextPeriodStart: insights.predictedNextPeriodStart,
      daysUntilNextPeriod: insights.daysUntilNextPeriod,
      predictionConfidence: insights.predictionConfidence,
      predictionNote: insights.predictionNote,
      reliabilityStatus: insights.reliabilityStatus,
      reliabilityLabel: insights.reliabilityLabel,
      recordedCyclesCount: insights.recordedCyclesCount,
      irregularCyclesCount: insights.irregularCyclesCount,
      todayLog: todayLog
        ? {
            bleedingFlow: todayLog.bleedingFlow,
            mood: todayLog.mood,
            energyLevel: todayLog.energyLevel,
            symptomCount: (todayLog.physicalSymptoms?.length || 0) + (todayLog.customSymptoms?.length || 0),
            physicalSymptoms: todayLog.physicalSymptoms || [],
          }
        : null,
      disclaimer: CYCLE_DISCLAIMER,
    });
  } catch {
    res.status(500).json({ error: 'Could not load cycle summary.' });
  }
});

// Full month overview for Health & Fitness → Cycle & Period
router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = resolveDate(req.query['date']);
    const monthParam = typeof req.query['month'] === 'string' && /^\d{4}-\d{2}$/.test(req.query['month'])
      ? req.query['month']
      : today.slice(0, 7);
    const monthStart = `${monthParam}-01`;
    const monthEnd = `${monthParam}-31`;
    const lookback = addDaysIso(today, -450);

    const [settingsRows, periods, allRecentLogs] = await Promise.all([
      db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1),
      db
        .select()
        .from(cyclePeriods)
        .where(eq(cyclePeriods.userId, uid))
        .orderBy(desc(cyclePeriods.startDate)),
      db
        .select()
        .from(cycleDailyLogs)
        .where(and(eq(cycleDailyLogs.userId, uid), gte(cycleDailyLogs.date, lookback)))
        .orderBy(desc(cycleDailyLogs.date)),
    ]);

    const settings = settingsRows[0] ?? defaultSettings(uid);
    const insights = calculateCycleInsights({
      today,
      settings,
      periods: [...periods].reverse(),
      dailyLogs: [...allRecentLogs].reverse(),
    });
    const monthLogs = allRecentLogs.filter((l) => l.date >= monthStart && l.date <= monthEnd);

    res.json({
      month: monthParam,
      today,
      settings,
      periods,
      monthLogs,
      recentLogs: allRecentLogs.slice(0, 30),
      insights,
    });
  } catch {
    res.status(500).json({ error: 'Could not load cycle overview.' });
  }
});

// Save initial setup / settings / privacy / reminders
router.put('/settings', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = cycleSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cycle settings provided.' });
      return;
    }

    const existingRows = await db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1);
    const current = existingRows[0] ?? defaultSettings(uid);
    const data = parsed.data;

    const mergedTracking = {
      ...DEFAULT_CYCLE_TRACKING_PREFS,
      ...(current.trackingPreferences || {}),
      ...(data.trackingPreferences || {}),
    };
    const mergedReminders = {
      ...DEFAULT_CYCLE_REMINDER_PREFS,
      ...(current.reminderPreferences || {}),
      ...(data.reminderPreferences || {}),
    };

    const nextValues = {
      onboardingCompleted: data.onboardingCompleted ?? current.onboardingCompleted,
      lastPeriodStartDate:
        data.lastPeriodStartDate !== undefined ? data.lastPeriodStartDate : current.lastPeriodStartDate,
      lastPeriodEndDate:
        data.lastPeriodEndDate !== undefined ? data.lastPeriodEndDate : current.lastPeriodEndDate,
      averageCycleLengthDays:
        data.averageCycleLengthDays !== undefined ? data.averageCycleLengthDays : current.averageCycleLengthDays,
      averagePeriodDurationDays:
        data.averagePeriodDurationDays !== undefined
          ? data.averagePeriodDurationDays
          : current.averagePeriodDurationDays,
      regularity: data.regularity ?? current.regularity,
      enableOvulationEstimate: data.enableOvulationEstimate ?? current.enableOvulationEstimate,
      allowAiContext: data.allowAiContext ?? current.allowAiContext,
      showDashboardWidget: data.showDashboardWidget ?? current.showDashboardWidget,
      trackingPreferences: mergedTracking,
      reminderPreferences: mergedReminders,
      updatedAt: new Date(),
    };

    // Validate endDate >= startDate if both provided
    if (
      nextValues.lastPeriodStartDate &&
      nextValues.lastPeriodEndDate &&
      nextValues.lastPeriodEndDate < nextValues.lastPeriodStartDate
    ) {
      res.status(400).json({ error: 'Period end date cannot be earlier than start date.' });
      return;
    }

    const [saved] = await db
      .insert(cycleSettings)
      .values({ userId: uid, ...nextValues })
      .onConflictDoUpdate({
        target: cycleSettings.userId,
        set: nextValues,
      })
      .returning();

    // If user supplied a lastPeriodStartDate, upsert it into cyclePeriods cleanly without overwriting unrelated history
    if (data.lastPeriodStartDate) {
      const endDate =
        data.lastPeriodEndDate && data.lastPeriodEndDate >= data.lastPeriodStartDate
          ? data.lastPeriodEndDate
          : null;
      await db
        .insert(cyclePeriods)
        .values({
          id: genId('prd'),
          userId: uid,
          startDate: data.lastPeriodStartDate,
          endDate,
          notes: '',
        })
        .onConflictDoUpdate({
          target: [cyclePeriods.userId, cyclePeriods.startDate],
          set: endDate ? { endDate, updatedAt: new Date() } : { updatedAt: new Date() },
        });
    }

    res.json({ settings: saved });
  } catch {
    res.status(500).json({ error: 'Could not save cycle settings.' });
  }
});

// Periods CRUD
router.post('/periods', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = cyclePeriodSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid period start date.' });
      return;
    }
    const { startDate, endDate, notes, isIrregular, irregularityReason } = parsed.data;
    if (endDate && endDate < startDate) {
      res.status(400).json({ error: 'End date cannot be earlier than start date.' });
      return;
    }
    const cleanIrregular = Boolean(isIrregular);
    const cleanReason = normalizeIrregularityReason(irregularityReason, cleanIrregular);

    const [saved] = await db
      .insert(cyclePeriods)
      .values({
        id: genId('prd'),
        userId: uid,
        startDate,
        endDate: endDate ?? null,
        notes: notes || '',
        isIrregular: cleanIrregular,
        irregularityReason: cleanReason,
      })
      .onConflictDoUpdate({
        target: [cyclePeriods.userId, cyclePeriods.startDate],
        set: {
          endDate: endDate ?? null,
          notes: notes || '',
          isIrregular: cleanIrregular,
          irregularityReason: cleanReason,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.status(201).json({ period: saved });
  } catch {
    res.status(500).json({ error: 'Could not save period entry.' });
  }
});

router.patch('/periods/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const periodId = String(req.params['id']);
    const parsed = cyclePeriodUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid period update.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(cyclePeriods)
      .where(and(eq(cyclePeriods.id, periodId), eq(cyclePeriods.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Period record not found.' });
      return;
    }
    const nextStart = parsed.data.startDate ?? existing.startDate;
    const nextEnd = parsed.data.endDate !== undefined ? parsed.data.endDate : existing.endDate;
    if (nextEnd && nextEnd < nextStart) {
      res.status(400).json({ error: 'End date cannot be earlier than start date.' });
      return;
    }
    // Prevent duplicate start dates for the same user when editing startDate
    if (nextStart !== existing.startDate) {
      const [conflict] = await db
        .select({ id: cyclePeriods.id })
        .from(cyclePeriods)
        .where(and(eq(cyclePeriods.userId, uid), eq(cyclePeriods.startDate, nextStart)))
        .limit(1);
      if (conflict && conflict.id !== periodId) {
        res.status(409).json({ error: 'Another period record already uses this start date.' });
        return;
      }
    }
    const nextIsIrregular =
      parsed.data.isIrregular !== undefined ? parsed.data.isIrregular : Boolean(existing.isIrregular);
    const rawReason =
      parsed.data.irregularityReason !== undefined
        ? parsed.data.irregularityReason
        : existing.irregularityReason;
    const nextReason = normalizeIrregularityReason(rawReason, nextIsIrregular);

    const [updated] = await db
      .update(cyclePeriods)
      .set({
        startDate: nextStart,
        endDate: nextEnd,
        notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
        isIrregular: nextIsIrregular,
        irregularityReason: nextReason,
        updatedAt: new Date(),
      })
      .where(and(eq(cyclePeriods.id, periodId), eq(cyclePeriods.userId, uid)))
      .returning();
    res.json({ period: updated });
  } catch {
    res.status(500).json({ error: 'Could not update period entry.' });
  }
});

router.delete('/periods/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(cyclePeriods)
      .where(and(eq(cyclePeriods.id, String(req.params['id'])), eq(cyclePeriods.userId, uid)))
      .returning({ id: cyclePeriods.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Period record not found.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete period entry.' });
  }
});

// Daily symptom & flow logs
router.get('/daily/:date', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = String(req.params['date']);
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'Invalid date format.' });
      return;
    }
    const [log] = await db
      .select()
      .from(cycleDailyLogs)
      .where(and(eq(cycleDailyLogs.userId, uid), eq(cycleDailyLogs.date, date)))
      .limit(1);
    res.json({ log: log ?? null });
  } catch {
    res.status(500).json({ error: 'Could not load daily log.' });
  }
});

router.put('/daily/:date', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = String(req.params['date']);
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'Invalid date format.' });
      return;
    }
    const parsed = cycleDailyLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid daily log values.' });
      return;
    }

    const d = parsed.data;
    const [saved] = await db
      .insert(cycleDailyLogs)
      .values({
        id: genId('cdl'),
        userId: uid,
        date,
        bleedingFlow: d.bleedingFlow,
        physicalSymptoms: d.physicalSymptoms,
        customSymptoms: d.customSymptoms,
        mood: d.mood,
        irritability: d.irritability ?? null,
        anxiety: d.anxiety ?? null,
        stress: d.stress ?? null,
        energyLevel: d.energyLevel ?? null,
        sleepQuality: d.sleepQuality ?? null,
        appetite: d.appetite,
        cravings: d.cravings,
        exercise: d.exercise,
        discharge: d.discharge,
        notes: d.notes,
      })
      .onConflictDoUpdate({
        target: [cycleDailyLogs.userId, cycleDailyLogs.date],
        set: {
          bleedingFlow: d.bleedingFlow,
          physicalSymptoms: d.physicalSymptoms,
          customSymptoms: d.customSymptoms,
          mood: d.mood,
          irritability: d.irritability ?? null,
          anxiety: d.anxiety ?? null,
          stress: d.stress ?? null,
          energyLevel: d.energyLevel ?? null,
          sleepQuality: d.sleepQuality ?? null,
          appetite: d.appetite,
          cravings: d.cravings,
          exercise: d.exercise,
          discharge: d.discharge,
          notes: d.notes,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ log: saved });
  } catch {
    res.status(500).json({ error: 'Could not save daily log.' });
  }
});

router.delete('/daily/:date', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = String(req.params['date']);
    if (!isValidIsoDate(date)) {
      res.status(400).json({ error: 'Invalid date format.' });
      return;
    }
    await db
      .delete(cycleDailyLogs)
      .where(and(eq(cycleDailyLogs.userId, uid), eq(cycleDailyLogs.date, date)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete daily log.' });
  }
});

// Cycle analytics & optional Health cross-trends (no causation claims)
router.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = resolveDate(req.query['date']);
    const range = ['7d', '30d', '3m', '12m'].includes(String(req.query['range']))
      ? String(req.query['range'])
      : '30d';
    const startDate = rangeToStartDate(range, today);
    const lookback = addDaysIso(today, -450);

    const [settingsRows, periods, allLogs, sleeps, weights, workouts, meals, waters] = await Promise.all([
      db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1),
      db.select().from(cyclePeriods).where(eq(cyclePeriods.userId, uid)).orderBy(asc(cyclePeriods.startDate)),
      db
        .select()
        .from(cycleDailyLogs)
        .where(and(eq(cycleDailyLogs.userId, uid), gte(cycleDailyLogs.date, lookback)))
        .orderBy(asc(cycleDailyLogs.date)),
      db
        .select()
        .from(sleepLogs)
        .where(and(eq(sleepLogs.userId, uid), gte(sleepLogs.date, startDate), lte(sleepLogs.date, today))),
      db
        .select()
        .from(weightLogs)
        .where(and(eq(weightLogs.userId, uid), gte(weightLogs.date, startDate), lte(weightLogs.date, today))),
      db
        .select()
        .from(fitnessLogs)
        .where(and(eq(fitnessLogs.userId, uid), gte(fitnessLogs.date, startDate), lte(fitnessLogs.date, today))),
      db
        .select()
        .from(mealLogs)
        .where(and(eq(mealLogs.userId, uid), gte(mealLogs.date, startDate), lte(mealLogs.date, today))),
      db
        .select()
        .from(hydrationLogs)
        .where(and(eq(hydrationLogs.userId, uid), gte(hydrationLogs.date, startDate), lte(hydrationLogs.date, today))),
    ]);

    const settings = settingsRows[0] ?? defaultSettings(uid);
    const rangeLogs = allLogs.filter((l) => l.date >= startDate && l.date <= today);
    const fullInsights = calculateCycleInsights({ today, settings, periods, dailyLogs: allLogs });

    // Build symptom & mood counts scoped to selected range
    const symptomMap = new Map<string, number>();
    const moodMap = new Map<string, number>();
    for (const log of rangeLogs) {
      for (const s of [...(log.physicalSymptoms || []), ...(log.customSymptoms || [])]) {
        const clean = s.trim();
        if (clean) symptomMap.set(clean, (symptomMap.get(clean) || 0) + 1);
      }
      if (log.mood && log.mood.trim()) {
        moodMap.set(log.mood.trim(), (moodMap.get(log.mood.trim()) || 0) + 1);
      }
    }

    // Build daily overlay series comparing cycle logs with existing health logs (strictly observational)
    const sleepByDate = new Map(sleeps.map((s) => [s.date, Number(s.durationHours)]));
    const weightByDate = new Map(weights.map((w) => [w.date, Number(w.weightKg)]));
    const workoutByDate = new Map<string, number>();
    for (const f of workouts) workoutByDate.set(f.date, (workoutByDate.get(f.date) || 0) + f.durationMinutes);
    const caloriesByDate = new Map<string, number>();
    for (const m of meals) caloriesByDate.set(m.date, (caloriesByDate.get(m.date) || 0) + Number(m.totalCaloriesKcal));
    const waterByDate = new Map<string, number>();
    for (const h of waters) waterByDate.set(h.date, (waterByDate.get(h.date) || 0) + h.amountMl);
    const logByDate = new Map(rangeLogs.map((l) => [l.date, l]));

    const allDates = Array.from(
      new Set([
        ...rangeLogs.map((l) => l.date),
        ...sleeps.map((s) => s.date),
        ...weights.map((w) => w.date),
        ...workouts.map((f) => f.date),
      ]),
    ).sort();

    const dailyTrends = allDates.map((d) => {
      const l = logByDate.get(d);
      return {
        date: d,
        bleedingFlow: l?.bleedingFlow ?? 'none',
        isPeriodDay: fullInsights.periodDays.includes(d),
        energyLevel: l?.energyLevel ?? null,
        sleepQualityRating: l?.sleepQuality ?? null,
        mood: l?.mood ?? '',
        sleepHours: sleepByDate.get(d) ?? null,
        weightKg: weightByDate.get(d) ?? null,
        activityMinutes: workoutByDate.get(d) ?? 0,
        caloriesKcal: caloriesByDate.get(d) ? Math.round(caloriesByDate.get(d)!) : null,
        waterMl: waterByDate.get(d) ?? null,
      };
    });

    const overlapDays = dailyTrends.filter(
      (pt) => pt.energyLevel !== null && (pt.sleepHours !== null || pt.caloriesKcal !== null || pt.activityMinutes > 0),
    ).length;

    res.json({
      range,
      startDate,
      endDate: today,
      insights: {
        currentCycleDay: fullInsights.currentCycleDay,
        averageCycleLengthDays: fullInsights.averageCycleLengthDays,
        averageCycleLengthSource: fullInsights.averageCycleLengthSource,
        medianCycleLengthDays: fullInsights.medianCycleLengthDays,
        weightedCycleLengthDays: fullInsights.weightedCycleLengthDays,
        averagePeriodDurationDays: fullInsights.averagePeriodDurationDays,
        cycleLengthVariationDays: fullInsights.cycleLengthVariationDays,
        cycleToCycleVariationDays: fullInsights.cycleToCycleVariationDays,
        minCycleLengthDays: fullInsights.minCycleLengthDays,
        maxCycleLengthDays: fullInsights.maxCycleLengthDays,
        recordedCyclesCount: fullInsights.recordedCyclesCount,
        validIntervalsCount: fullInsights.validIntervalsCount,
        irregularCyclesCount: fullInsights.irregularCyclesCount,
        normalCyclesCount: fullInsights.normalCyclesCount,
        recentCycleTrend: fullInsights.recentCycleTrend,
        recentCycleTrendLabel: fullInsights.recentCycleTrendLabel,
        variabilityTrend: fullInsights.variabilityTrend,
        predictionConfidence: fullInsights.predictionConfidence,
        predictionNote: fullInsights.predictionNote,
        reliabilityStatus: fullInsights.reliabilityStatus,
        reliabilityLabel: fullInsights.reliabilityLabel,
        reliabilityExplanation: fullInsights.reliabilityExplanation,
        cycleHistory: fullInsights.cycleHistory,
        cycleChangeOverTime: fullInsights.cycleChangeOverTime,
        durationTrend: fullInsights.durationTrend,
        monthlyHistory: fullInsights.monthlyHistory,
        irregularitySummary: fullInsights.irregularitySummary,
        personalizedObservations: fullInsights.personalizedObservations,
        concerningSymptomNotice: fullInsights.concerningSymptomNotice,
      },
      loggedDaysCount: rangeLogs.length,
      symptomFrequency: Array.from(symptomMap.entries())
        .map(([symptom, count]) => ({ symptom, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12),
      moodFrequency: Array.from(moodMap.entries())
        .map(([mood, count]) => ({ mood, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      dailyTrends,
      hasSufficientCrossData: overlapDays >= 4,
      correlationNote:
        overlapDays >= 4
          ? 'Observational trends only — co-occurring patterns do not imply medical causation.'
          : 'Log at least 4 overlapping days across cycle check-ins and Health logs to view side-by-side comparisons.',
      disclaimer: CYCLE_DISCLAIMER,
    });
  } catch {
    res.status(500).json({ error: 'Could not load cycle analytics.' });
  }
});

// Private export of authenticated user's cycle data
router.get('/export', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [settingsRows, periods, dailyLogs] = await Promise.all([
      db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1),
      db.select().from(cyclePeriods).where(eq(cyclePeriods.userId, uid)).orderBy(asc(cyclePeriods.startDate)),
      db.select().from(cycleDailyLogs).where(eq(cycleDailyLogs.userId, uid)).orderBy(asc(cycleDailyLogs.date)),
    ]);
    res.setHeader('Content-Disposition', 'attachment; filename="lifeos-cycle-export.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      exportedAt: new Date().toISOString(),
      disclaimer: CYCLE_DISCLAIMER,
      cycleSettings: settingsRows[0] ?? null,
      cyclePeriods: periods,
      cycleDailyLogs: dailyLogs,
    });
  } catch {
    res.status(500).json({ error: 'Could not export cycle data.' });
  }
});

// Delete ALL cycle tracking records for the authenticated user only
router.delete('/data', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await Promise.all([
      db.delete(cycleDailyLogs).where(eq(cycleDailyLogs.userId, uid)),
      db.delete(cyclePeriods).where(eq(cyclePeriods.userId, uid)),
      db.delete(cycleSettings).where(eq(cycleSettings.userId, uid)),
    ]);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete cycle data.' });
  }
});

export default router;
