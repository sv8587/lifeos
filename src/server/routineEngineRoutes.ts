import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  dailyRoutineInstances,
  fitnessLogs,
  habitCompletions,
  habits,
  haircareProducts,
  haircareProfiles,
  kathakSessions as hobbySessions,
  lifestyleProfiles,
  personalizedRoutineItems,
  routineDailyFeedback,
  routineFeedback,
  routineLogs,
  routineProgressMetrics,
  routineVersionHistory,
  routineWeeklyReviews,
  skincareProducts,
  skincareProfiles,
  weightLogs,
  yogaLogs,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  buildWeeklyAdaptationAnalysis,
  DEFAULT_LIFESTYLE_PROFILE,
  evaluateDermSafetyFlag,
  generatePersonalizedRoutine,
  getKathakFocusForDate,
  type LifestyleProfilePayload,
  type RoutineDomain,
} from '../lib/routineEngine.ts';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat.ts';
import { addDaysIso, isValidIsoDate } from '../lib/cycleMath.ts';
import { awardXp } from './achievements.ts';

const router = Router();
router.use(requireAuth);

const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;
const cleanStr = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

const VALID_DOMAINS = new Set<string>([
  'skincare',
  'haircare',
  'yoga',
  'fitness',
  'kathak',
  'creative',
  'reading',
  'journaling',
  'grooming',
]);

function resolveDate(raw: unknown): string {
  return isValidIsoDate(raw) ? raw : getTodayIsoIst();
}

function getMondayOfWeek(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function getWeekdayOfIso(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

function mergeProfile(raw: Record<string, unknown> | null | undefined, existing?: typeof lifestyleProfiles.$inferSelect | null): LifestyleProfilePayload {
  const base: LifestyleProfilePayload = existing
    ? {
        scheduleProfile: existing.scheduleProfile,
        skinProfile: existing.skinProfile,
        hairProfile: existing.hairProfile,
        fitnessProfile: existing.fitnessProfile,
        hobbiesProfile: existing.hobbiesProfile,
        adaptationMode: existing.adaptationMode === 'manual' ? 'manual' : 'hybrid',
        hideSensitiveMetrics: Boolean(existing.hideSensitiveMetrics),
      }
    : DEFAULT_LIFESTYLE_PROFILE;

  if (!raw) return base;

  const sched = (raw['scheduleProfile'] || {}) as Record<string, unknown>;
  const skin = (raw['skinProfile'] || {}) as Record<string, unknown>;
  const hair = (raw['hairProfile'] || {}) as Record<string, unknown>;
  const fit = (raw['fitnessProfile'] || {}) as Record<string, unknown>;
  const hob = (raw['hobbiesProfile'] || {}) as Record<string, unknown>;

  const strArr = (val: unknown, fallback: string[]) =>
    Array.isArray(val) ? val.map((x) => cleanStr(x, 120)).filter(Boolean).slice(0, 30) : fallback;
  const numArr = (val: unknown, fallback: number[]) =>
    Array.isArray(val)
      ? Array.from(new Set(val.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))).sort()
      : fallback;

  const mergedHair = {
    ...base.hairProfile,
    ...('length' in hair ? { length: cleanStr(hair['length'], 60) } : {}),
    ...('thickness' in hair ? { thickness: cleanStr(hair['thickness'], 60) } : {}),
    ...('texture' in hair ? { texture: cleanStr(hair['texture'], 60) } : {}),
    ...('frizzAfterWash' in hair ? { frizzAfterWash: Boolean(hair['frizzAfterWash']) } : {}),
    ...('scalpType' in hair ? { scalpType: cleanStr(hair['scalpType'], 40) } : {}),
    ...('regularDandruff' in hair ? { regularDandruff: Boolean(hair['regularDandruff']) } : {}),
    ...('significantFlakes' in hair ? { significantFlakes: Boolean(hair['significantFlakes']) } : {}),
    ...('scalpItching' in hair ? { scalpItching: Boolean(hair['scalpItching']) } : {}),
    ...('hairFallThroughoutDay' in hair ? { hairFallThroughoutDay: Boolean(hair['hairFallThroughoutDay']) } : {}),
    ...('noticeableThinning' in hair ? { noticeableThinning: Boolean(hair['noticeableThinning']) } : {}),
    ...('heatOrChemicalTreatments' in hair ? { heatOrChemicalTreatments: Boolean(hair['heatOrChemicalTreatments']) } : {}),
    ...('preferredWashTime' in hair
      ? {
          preferredWashTime: (['morning', 'evening', 'flexible'].includes(String(hair['preferredWashTime']))
            ? String(hair['preferredWashTime'])
            : 'morning') as 'morning' | 'evening' | 'flexible',
        }
      : {}),
    ...('washesPerWeek' in hair ? { washesPerWeek: clampInt(hair['washesPerWeek'], 1, 7, 3) } : {}),
    ...('oilFrequencyPerWeek' in hair ? { oilFrequencyPerWeek: clampInt(hair['oilFrequencyPerWeek'], 0, 7, 2) } : {}),
    ...('oilsOvernight' in hair ? { oilsOvernight: Boolean(hair['oilsOvernight']) } : {}),
    ...('existingProducts' in hair ? { existingProducts: strArr(hair['existingProducts'], base.hairProfile.existingProducts) } : {}),
    ...('monthlyBudgetInr' in hair
      ? { monthlyBudgetInr: hair['monthlyBudgetInr'] ? clampInt(hair['monthlyBudgetInr'], 0, 50000, 1000) : null }
      : {}),
    dermAssessmentFlag: false,
  };
  mergedHair.dermAssessmentFlag = evaluateDermSafetyFlag(mergedHair);

  return {
    scheduleProfile: {
      ...base.scheduleProfile,
      ...('collegeWakeEarly' in sched ? { collegeWakeEarly: cleanStr(sched['collegeWakeEarly'], 10) || '06:00' } : {}),
      ...('collegeWakeLate' in sched ? { collegeWakeLate: cleanStr(sched['collegeWakeLate'], 10) || '09:00' } : {}),
      ...('collegeSleepStart' in sched ? { collegeSleepStart: cleanStr(sched['collegeSleepStart'], 10) || '23:30' } : {}),
      ...('collegeSleepEnd' in sched ? { collegeSleepEnd: cleanStr(sched['collegeSleepEnd'], 10) || '00:30' } : {}),
      ...('weekendWakeStart' in sched ? { weekendWakeStart: cleanStr(sched['weekendWakeStart'], 10) || '09:00' } : {}),
      ...('weekendWakeEnd' in sched ? { weekendWakeEnd: cleanStr(sched['weekendWakeEnd'], 10) || '10:00' } : {}),
      ...('weekendSleepStart' in sched ? { weekendSleepStart: cleanStr(sched['weekendSleepStart'], 10) || '00:00' } : {}),
      ...('weekendSleepEnd' in sched ? { weekendSleepEnd: cleanStr(sched['weekendSleepEnd'], 10) || '02:00' } : {}),
      ...('commuteMinutes' in sched ? { commuteMinutes: clampInt(sched['commuteMinutes'], 0, 180, 10) } : {}),
      ...('commuteMode' in sched ? { commuteMode: cleanStr(sched['commuteMode'], 40) } : {}),
      ...('productivePattern' in sched ? { productivePattern: cleanStr(sched['productivePattern'], 240) } : {}),
      ...('dailyPersonalMinutesMin' in sched
        ? { dailyPersonalMinutesMin: clampInt(sched['dailyPersonalMinutesMin'], 15, 240, 60) }
        : {}),
      ...('dailyPersonalMinutesMax' in sched
        ? { dailyPersonalMinutesMax: clampInt(sched['dailyPersonalMinutesMax'], 30, 360, 120) }
        : {}),
      ...('schedulePreference' in sched
        ? { schedulePreference: sched['schedulePreference'] === 'fixed' ? 'fixed' : 'flexible' }
        : {}),
      ...('gymAvailable' in sched ? { gymAvailable: Boolean(sched['gymAvailable']) } : {}),
      ...('timetableStatus' in sched
        ? {
            timetableStatus: (['pending_upload', 'uploaded', 'manual'].includes(String(sched['timetableStatus']))
              ? String(sched['timetableStatus'])
              : 'pending_upload') as 'pending_upload' | 'uploaded' | 'manual',
          }
        : {}),
      ...('fixedCommitmentsNotes' in sched ? { fixedCommitmentsNotes: cleanStr(sched['fixedCommitmentsNotes'], 400) } : {}),
      ...('weekendNotes' in sched ? { weekendNotes: cleanStr(sched['weekendNotes'], 400) } : {}),
    },
    skinProfile: {
      ...base.skinProfile,
      ...('age' in skin ? { age: skin['age'] ? clampInt(skin['age'], 10, 110, 20) : null } : {}),
      ...('skinType' in skin ? { skinType: cleanStr(skin['skinType'], 40) } : {}),
      ...('sensitivity' in skin ? { sensitivity: cleanStr(skin['sensitivity'], 40) } : {}),
      ...('concerns' in skin ? { concerns: strArr(skin['concerns'], base.skinProfile.concerns) } : {}),
      ...('tightnessAfterWash' in skin ? { tightnessAfterWash: Boolean(skin['tightnessAfterWash']) } : {}),
      ...('sunExposure' in skin ? { sunExposure: cleanStr(skin['sunExposure'], 60) } : {}),
      ...('sunscreenFrequency' in skin ? { sunscreenFrequency: cleanStr(skin['sunscreenFrequency'], 60) } : {}),
      ...('priorActivesExperience' in skin ? { priorActivesExperience: cleanStr(skin['priorActivesExperience'], 300) } : {}),
      ...('existingProducts' in skin ? { existingProducts: strArr(skin['existingProducts'], base.skinProfile.existingProducts) } : {}),
      ...('monthlyBudgetInr' in skin
        ? { monthlyBudgetInr: skin['monthlyBudgetInr'] ? clampInt(skin['monthlyBudgetInr'], 0, 50000, 1000) : null }
        : {}),
      ...('morningMinutes' in skin ? { morningMinutes: clampInt(skin['morningMinutes'], 2, 90, 30) } : {}),
      ...('nightMinutes' in skin ? { nightMinutes: clampInt(skin['nightMinutes'], 2, 90, 30) } : {}),
      ...('weeklyExtraMinutes' in skin ? { weeklyExtraMinutes: clampInt(skin['weeklyExtraMinutes'], 10, 180, 60) } : {}),
      ...('preferSimpleHomeCare' in skin ? { preferSimpleHomeCare: Boolean(skin['preferSimpleHomeCare']) } : {}),
    },
    hairProfile: mergedHair,
    fitnessProfile: {
      ...base.fitnessProfile,
      ...('priorities' in fit ? { priorities: strArr(fit['priorities'], base.fitnessProfile.priorities) } : {}),
      ...('additionalGoals' in fit ? { additionalGoals: strArr(fit['additionalGoals'], base.fitnessProfile.additionalGoals) } : {}),
      ...('level' in fit
        ? {
            level: (['beginner', 'intermediate', 'gentle'].includes(String(fit['level']))
              ? String(fit['level'])
              : 'beginner') as 'beginner' | 'intermediate' | 'gentle',
          }
        : {}),
      ...('enjoyedActivities' in fit ? { enjoyedActivities: strArr(fit['enjoyedActivities'], base.fitnessProfile.enjoyedActivities) } : {}),
      ...('daysPerWeek' in fit ? { daysPerWeek: clampInt(fit['daysPerWeek'], 1, 7, 6) } : {}),
      ...('sessionMinutesMin' in fit ? { sessionMinutesMin: clampInt(fit['sessionMinutesMin'], 10, 90, 20) } : {}),
      ...('sessionMinutesMax' in fit ? { sessionMinutesMax: clampInt(fit['sessionMinutesMax'], 15, 120, 30) } : {}),
      ...('hostelGymAvailable' in fit ? { hostelGymAvailable: Boolean(fit['hostelGymAvailable']) } : {}),
      ...('injuriesOrRestrictions' in fit ? { injuriesOrRestrictions: cleanStr(fit['injuriesOrRestrictions'], 300) } : {}),
      ...('preferBeforeCollege' in fit ? { preferBeforeCollege: Boolean(fit['preferBeforeCollege']) } : {}),
      ...('dailyShortYogaOnGymDays' in fit ? { dailyShortYogaOnGymDays: Boolean(fit['dailyShortYogaOnGymDays']) } : {}),
    },
    hobbiesProfile: {
      ...base.hobbiesProfile,
      ...('kathakDays' in hob ? { kathakDays: numArr(hob['kathakDays'], [3, 5]) } : {}),
      ...('kathakHoursPerWeek' in hob ? { kathakHoursPerWeek: Math.max(0.5, Math.min(20, Number(hob['kathakHoursPerWeek']) || 3.5)) } : {}),
      ...('kathakFocusRotation' in hob ? { kathakFocusRotation: strArr(hob['kathakFocusRotation'], base.hobbiesProfile.kathakFocusRotation) } : {}),
      ...('kathakChoreoSessionsPerWeek' in hob ? { kathakChoreoSessionsPerWeek: clampInt(hob['kathakChoreoSessionsPerWeek'], 0, 7, 2) } : {}),
      ...('videoEditingSessionsPerWeek' in hob ? { videoEditingSessionsPerWeek: clampInt(hob['videoEditingSessionsPerWeek'], 0, 7, 2) } : {}),
      ...('videoEditingMinutes' in hob ? { videoEditingMinutes: clampInt(hob['videoEditingMinutes'], 10, 180, 45) } : {}),
      ...('photographySessionsPerWeek' in hob ? { photographySessionsPerWeek: clampInt(hob['photographySessionsPerWeek'], 0, 7, 2) } : {}),
      ...('readingDaily' in hob ? { readingDaily: Boolean(hob['readingDaily']) } : {}),
      ...('journalingNightly' in hob ? { journalingNightly: Boolean(hob['journalingNightly']) } : {}),
      ...('weekendFocus' in hob ? { weekendFocus: strArr(hob['weekendFocus'], base.hobbiesProfile.weekendFocus) } : {}),
      ...('notes' in hob ? { notes: cleanStr(hob['notes'], 400) } : {}),
    },
    adaptationMode: raw['adaptationMode'] === 'manual' ? 'manual' : base.adaptationMode,
    hideSensitiveMetrics:
      'hideSensitiveMetrics' in raw ? Boolean(raw['hideSensitiveMetrics']) : base.hideSensitiveMetrics,
  };
}

async function syncProductsAndSubProfiles(uid: string, profile: LifestyleProfilePayload) {
  // Sync skincare & haircare sub-profiles without overwriting existing unrelated entries
  await db
    .insert(skincareProfiles)
    .values({
      userId: uid,
      skinType: profile.skinProfile.skinType || 'dry',
      concerns: profile.skinProfile.concerns,
      sensitivity: profile.skinProfile.sensitivity || 'high',
      preferredBudget: profile.skinProfile.monthlyBudgetInr ? `₹${profile.skinProfile.monthlyBudgetInr}/mo` : 'student',
      timeMorningMinutes: profile.skinProfile.morningMinutes,
      timeEveningMinutes: profile.skinProfile.nightMinutes,
      currentProducts: profile.skinProfile.existingProducts.join(', '),
      onboardingSkipped: false,
    })
    .onConflictDoUpdate({
      target: skincareProfiles.userId,
      set: {
        skinType: profile.skinProfile.skinType || 'dry',
        concerns: profile.skinProfile.concerns,
        sensitivity: profile.skinProfile.sensitivity || 'high',
        currentProducts: profile.skinProfile.existingProducts.join(', '),
        timeMorningMinutes: profile.skinProfile.morningMinutes,
        timeEveningMinutes: profile.skinProfile.nightMinutes,
        updatedAt: new Date(),
      },
    });

  await db
    .insert(haircareProfiles)
    .values({
      userId: uid,
      hairType: profile.hairProfile.texture || 'wavy',
      scalpType: profile.hairProfile.scalpType || 'dry',
      concerns: [
        ...(profile.hairProfile.regularDandruff ? ['dandruff'] : []),
        ...(profile.hairProfile.scalpItching ? ['itching'] : []),
        ...(profile.hairProfile.hairFallThroughoutDay ? ['hair fall'] : []),
        ...(profile.hairProfile.noticeableThinning ? ['thinning'] : []),
        ...(profile.hairProfile.frizzAfterWash ? ['frizz'] : []),
      ],
      washFrequencyPerWeek: profile.hairProfile.washesPerWeek,
      preferredBudget: profile.hairProfile.monthlyBudgetInr ? `₹${profile.hairProfile.monthlyBudgetInr}/mo` : 'student',
      onboardingSkipped: false,
    })
    .onConflictDoUpdate({
      target: haircareProfiles.userId,
      set: {
        hairType: profile.hairProfile.texture || 'wavy',
        scalpType: profile.hairProfile.scalpType || 'dry',
        washFrequencyPerWeek: profile.hairProfile.washesPerWeek,
        updatedAt: new Date(),
      },
    });

  // Ensure existing products exist once (deduped case-insensitively by name)
  const [existingSkinProds, existingHairProds] = await Promise.all([
    db.select({ name: skincareProducts.name }).from(skincareProducts).where(eq(skincareProducts.userId, uid)),
    db.select({ name: haircareProducts.name }).from(haircareProducts).where(eq(haircareProducts.userId, uid)),
  ]);
  const skinSet = new Set(existingSkinProds.map((p) => p.name.toLowerCase()));
  for (const name of profile.skinProfile.existingProducts) {
    if (!skinSet.has(name.toLowerCase())) {
      const category = /sunscreen/i.test(name) ? 'sunscreen' : /wash|cleanser/i.test(name) ? 'cleanser' : /cream|moistur/i.test(name) ? 'moisturizer' : 'other';
      const slot = category === 'sunscreen' ? 'morning' : 'both';
      await db.insert(skincareProducts).values({
        id: genId('skp'),
        userId: uid,
        name,
        category,
        slot,
        frequency: 'daily',
        status: 'active',
      });
    }
  }
  const hairSet = new Set(existingHairProds.map((p) => p.name.toLowerCase()));
  for (const name of profile.hairProfile.existingProducts) {
    if (!hairSet.has(name.toLowerCase())) {
      const category = /shampoo/i.test(name)
        ? 'shampoo'
        : /condition/i.test(name)
          ? 'conditioner'
          : /mask/i.test(name)
            ? 'mask'
            : /serum/i.test(name)
              ? 'serum'
              : /oil/i.test(name)
                ? 'oil'
                : 'other';
      await db.insert(haircareProducts).values({
        id: genId('hcp'),
        userId: uid,
        name,
        category,
        frequency: category === 'mask' ? 'weekly' : '2-3x/week',
        status: 'active',
      });
    }
  }
}

async function regenerateUserBlueprint(uid: string, profile: LifestyleProfilePayload, version: number, changeType: string, summary: string) {
  const generated = generatePersonalizedRoutine(profile);
  // Preserve manual edits? Only replace on explicit generate/onboarding regeneration.
  await db.delete(personalizedRoutineItems).where(eq(personalizedRoutineItems.userId, uid));
  const inserted = await db
    .insert(personalizedRoutineItems)
    .values(
      generated.map((g) => ({
        id: genId('pri'),
        userId: uid,
        domain: g.domain,
        slot: g.slot,
        title: g.title,
        windowLabel: g.windowLabel,
        durationMinutes: g.durationMinutes,
        minimumDurationMinutes: g.minimumDurationMinutes,
        frequencyLabel: g.frequencyLabel,
        weekdays: g.weekdays,
        instructions: g.instructions,
        minimumSteps: g.minimumSteps,
        beginnerExercises: g.beginnerExercises,
        productsUsed: g.productsUsed,
        notes: g.notes,
        sortOrder: g.sortOrder,
        version,
      })),
    )
    .returning();

  await db.insert(routineVersionHistory).values({
    id: genId('rvh'),
    userId: uid,
    version,
    changeType,
    domain: 'all',
    summary,
    diffPayload: { itemCount: inserted.length },
  });

  return inserted;
}

// ---------------------------------------------------------------------------
// GET /api/routine-engine/state
// ---------------------------------------------------------------------------
router.get('/state', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = resolveDate(req.query['date']);
    const todayDow = getWeekdayOfIso(today);
    const weekStart = getMondayOfWeek(today);
    const weekEnd = addDaysIso(weekStart, 6);

    const [profRows, items, instances, todayFbRows, recentFb, reviews, pendingSuggestions, historyRows, metrics] =
      await Promise.all([
        db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1),
        db
          .select()
          .from(personalizedRoutineItems)
          .where(and(eq(personalizedRoutineItems.userId, uid), eq(personalizedRoutineItems.isActive, true)))
          .orderBy(asc(personalizedRoutineItems.sortOrder), asc(personalizedRoutineItems.title)),
        db
          .select()
          .from(dailyRoutineInstances)
          .where(and(eq(dailyRoutineInstances.userId, uid), gte(dailyRoutineInstances.date, weekStart), lte(dailyRoutineInstances.date, addDaysIso(today, 14)))),
        db
          .select()
          .from(routineDailyFeedback)
          .where(and(eq(routineDailyFeedback.userId, uid), eq(routineDailyFeedback.date, today)))
          .limit(1),
        db
          .select()
          .from(routineDailyFeedback)
          .where(eq(routineDailyFeedback.userId, uid))
          .orderBy(desc(routineDailyFeedback.date))
          .limit(14),
        db
          .select()
          .from(routineWeeklyReviews)
          .where(eq(routineWeeklyReviews.userId, uid))
          .orderBy(desc(routineWeeklyReviews.weekStart))
          .limit(8),
        db
          .select()
          .from(routineFeedback)
          .where(and(eq(routineFeedback.userId, uid), eq(routineFeedback.status, 'pending')))
          .orderBy(desc(routineFeedback.createdAt))
          .limit(20),
        db
          .select()
          .from(routineVersionHistory)
          .where(eq(routineVersionHistory.userId, uid))
          .orderBy(desc(routineVersionHistory.version), desc(routineVersionHistory.createdAt))
          .limit(15),
        db
          .select()
          .from(routineProgressMetrics)
          .where(eq(routineProgressMetrics.userId, uid))
          .orderBy(desc(routineProgressMetrics.date))
          .limit(40),
      ]);

    const profileRow = profRows[0] ?? null;
    const isMinimumModeActive = profileRow?.activeMinimumModeDate === today;

    const todayInstancesMap = new Map<string, typeof instances[number]>();
    const rescheduledInMap = new Map<string, typeof instances[number]>();
    for (const inst of instances) {
      if (inst.date === today) todayInstancesMap.set(inst.itemId, inst);
      if (inst.status === 'rescheduled' && inst.rescheduledTo === today) {
        rescheduledInMap.set(inst.itemId, inst);
      }
    }

    const kathakFocus = getKathakFocusForDate(
      today,
      profileRow?.hobbiesProfile?.kathakFocusRotation || DEFAULT_LIFESTYLE_PROFILE.hobbiesProfile.kathakFocusRotation,
    );

    const todayItems = items
      .filter((item) => item.weekdays.includes(todayDow) || rescheduledInMap.has(item.id))
      .map((item) => {
        const inst = todayInstancesMap.get(item.id) || null;
        const rescheduledFrom = rescheduledInMap.get(item.id) || null;
        return {
          ...item,
          kathakFocus: item.domain === 'kathak' ? kathakFocus : null,
          todayStatus: inst?.status || 'pending',
          todayInstance: inst,
          rescheduledFromDate: rescheduledFrom ? rescheduledFrom.date : null,
          effectiveWindowLabel: rescheduledFrom?.rescheduledWindow || item.windowLabel,
        };
      });

    // Weekly upcoming preview (7 days starting today)
    const weeklyOverview = Array.from({ length: 7 }, (_, offset) => {
      const d = addDaysIso(today, offset);
      const dow = getWeekdayOfIso(d);
      const scheduled = items.filter((i) => i.weekdays.includes(dow));
      const dayDone = instances.filter((x) => x.date === d && (x.status === 'completed' || x.status === 'minimum')).length;
      return {
        date: d,
        label: formatDate(d),
        weekday: dow,
        isToday: offset === 0,
        scheduledCount: scheduled.length,
        completedCount: dayDone,
        items: scheduled.map((s) => ({
          id: s.id,
          domain: s.domain,
          title: s.title,
          durationMinutes: s.durationMinutes,
          slot: s.slot,
        })),
      };
    });

    // Offer gentle minimum-mode suggestion if user logged low energy, high stress, or soreness today
    const todayFeedback = todayFbRows[0] ?? null;
    const suggestMinimumMode = Boolean(
      !isMinimumModeActive &&
        todayFeedback &&
        ((typeof todayFeedback.energy === 'number' && todayFeedback.energy <= 2) ||
          (typeof todayFeedback.stress === 'number' && todayFeedback.stress >= 4) ||
          (typeof todayFeedback.soreness === 'number' && todayFeedback.soreness >= 4)),
    );

    const sundayPromptDue =
      todayDow === 0 && !reviews.some((r) => r.weekStart === weekStart);

    const weekInstances = instances.filter((x) => x.date >= weekStart && x.date <= weekEnd);
    const weekDone = weekInstances.filter((x) => x.status === 'completed' || x.status === 'minimum').length;
    const weekSkipped = weekInstances.filter((x) => x.status === 'skipped').length;
    const weekPct = weekDone + weekSkipped > 0 ? Math.round((weekDone / (weekDone + weekSkipped)) * 100) : 0;

    res.json({
      today,
      weekStart,
      profile: profileRow,
      defaultProfile: DEFAULT_LIFESTYLE_PROFILE,
      onboardingCompleted: Boolean(profileRow?.onboardingCompleted),
      isMinimumModeActive,
      suggestMinimumMode,
      sundayPromptDue,
      dermFlagActive: Boolean(profileRow ? evaluateDermSafetyFlag(profileRow.hairProfile) : false),
      items,
      todayItems,
      weeklyOverview,
      weeklySummary: { completed: weekDone, skipped: weekSkipped, pct: weekPct },
      todayFeedback,
      recentFeedback: recentFb,
      reviews,
      pendingSuggestions,
      versionHistory: historyRows,
      metrics: profileRow?.hideSensitiveMetrics ? metrics.filter((m) => !m.isSensitive) : metrics,
    });
  } catch (err) {
    console.error('Routine engine state error:', err);
    res.status(500).json({ error: 'Could not load personalized routine state.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/routine-engine/profile — save onboarding or edit answers
// ---------------------------------------------------------------------------
router.put('/profile', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [existing] = await db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1);
    const merged = mergeProfile(req.body as Record<string, unknown>, existing);
    const nextVersion = (existing?.routineVersion || 0) + 1;
    const shouldGenerate = Boolean(req.body?.regenerateRoutine) || !existing;

    const [saved] = await db
      .insert(lifestyleProfiles)
      .values({
        userId: uid,
        onboardingCompleted: true,
        scheduleProfile: merged.scheduleProfile,
        skinProfile: merged.skinProfile,
        hairProfile: merged.hairProfile,
        fitnessProfile: merged.fitnessProfile,
        hobbiesProfile: merged.hobbiesProfile,
        adaptationMode: merged.adaptationMode,
        hideSensitiveMetrics: merged.hideSensitiveMetrics,
        routineVersion: nextVersion,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: lifestyleProfiles.userId,
        set: {
          onboardingCompleted: true,
          scheduleProfile: merged.scheduleProfile,
          skinProfile: merged.skinProfile,
          hairProfile: merged.hairProfile,
          fitnessProfile: merged.fitnessProfile,
          hobbiesProfile: merged.hobbiesProfile,
          adaptationMode: merged.adaptationMode,
          hideSensitiveMetrics: merged.hideSensitiveMetrics,
          routineVersion: nextVersion,
          updatedAt: new Date(),
        },
      })
      .returning();

    await syncProductsAndSubProfiles(uid, merged);

    let generatedItems = null;
    if (shouldGenerate) {
      generatedItems = await regenerateUserBlueprint(
        uid,
        merged,
        nextVersion,
        existing ? 'profile_update' : 'generated',
        existing
          ? 'Regenerated personalized routine after updating personal profile.'
          : 'Initial personalized weekly routine generated from onboarding profile.',
      );
    } else {
      await db.insert(routineVersionHistory).values({
        id: genId('rvh'),
        userId: uid,
        version: nextVersion,
        changeType: 'profile_update',
        domain: 'all',
        summary: 'Updated personal routine profile preferences (kept manual routine edits intact).',
        diffPayload: {},
      });
    }

    res.json({ profile: saved, generatedItems });
  } catch (err) {
    console.error('Save lifestyle profile error:', err);
    res.status(500).json({ error: 'Could not save personal routine profile.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/routine-engine/generate — explicit regeneration
// ---------------------------------------------------------------------------
router.post('/generate', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [existing] = await db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1);
    const merged = mergeProfile(null, existing);
    const nextVersion = (existing?.routineVersion || 0) + 1;
    if (!existing) {
      await db.insert(lifestyleProfiles).values({
        userId: uid,
        onboardingCompleted: true,
        scheduleProfile: merged.scheduleProfile,
        skinProfile: merged.skinProfile,
        hairProfile: merged.hairProfile,
        fitnessProfile: merged.fitnessProfile,
        hobbiesProfile: merged.hobbiesProfile,
        adaptationMode: merged.adaptationMode,
        hideSensitiveMetrics: merged.hideSensitiveMetrics,
        routineVersion: nextVersion,
      });
      await syncProductsAndSubProfiles(uid, merged);
    } else {
      await db
        .update(lifestyleProfiles)
        .set({ routineVersion: nextVersion, updatedAt: new Date() })
        .where(eq(lifestyleProfiles.userId, uid));
    }
    const items = await regenerateUserBlueprint(
      uid,
      merged,
      nextVersion,
      'generated',
      'Regenerated weekly routine from saved profile.',
    );
    res.json({ items, version: nextVersion });
  } catch (err) {
    console.error('Generate routine error:', err);
    res.status(500).json({ error: 'Could not generate personalized routine.' });
  }
});

// ---------------------------------------------------------------------------
// Routine Blueprint Items CRUD (Manual Editing)
// ---------------------------------------------------------------------------
router.post('/items', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const domain = VALID_DOMAINS.has(String(req.body?.domain)) ? (String(req.body.domain) as RoutineDomain) : 'grooming';
    const title = cleanStr(req.body?.title, 140);
    if (!title) {
      res.status(400).json({ error: 'Routine title is required.' });
      return;
    }
    const rawWeekdays: number[] = Array.isArray(req.body?.weekdays)
      ? (req.body.weekdays as unknown[])
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
      : [0, 1, 2, 3, 4, 5, 6];
    const weekdays: number[] = Array.from(new Set<number>(rawWeekdays)).sort((a, b) => a - b);
    const [created] = await db
      .insert(personalizedRoutineItems)
      .values({
        id: genId('pri'),
        userId: uid,
        domain,
        slot: ['morning', 'midday', 'evening', 'night', 'flexible', 'weekly'].includes(String(req.body?.slot))
          ? String(req.body.slot)
          : 'flexible',
        title,
        windowLabel: cleanStr(req.body?.windowLabel, 140) || 'Flexible window',
        durationMinutes: clampInt(req.body?.durationMinutes, 2, 240, 15),
        minimumDurationMinutes: clampInt(req.body?.minimumDurationMinutes, 1, 60, 5),
        frequencyLabel: cleanStr(req.body?.frequencyLabel, 80) || 'Custom',
        weekdays,
        instructions: Array.isArray(req.body?.instructions)
          ? req.body.instructions.map((s: unknown) => cleanStr(s, 300)).filter(Boolean)
          : [],
        minimumSteps: Array.isArray(req.body?.minimumSteps)
          ? req.body.minimumSteps.map((s: unknown) => cleanStr(s, 200)).filter(Boolean)
          : [],
        notes: cleanStr(req.body?.notes, 500),
        reminderTime: /^\d{2}:\d{2}$/.test(String(req.body?.reminderTime || '')) ? String(req.body.reminderTime) : null,
        reminderEnabled: Boolean(req.body?.reminderEnabled),
        sortOrder: clampInt(req.body?.sortOrder, 0, 999, 60),
      })
      .returning();

    res.status(201).json({ item: created });
  } catch (err) {
    console.error('Create routine item error:', err);
    res.status(500).json({ error: 'Could not add routine item.' });
  }
});

router.patch('/items/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const itemId = String(req.params['id']);
    const [existing] = await db
      .select()
      .from(personalizedRoutineItems)
      .where(and(eq(personalizedRoutineItems.id, itemId), eq(personalizedRoutineItems.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Routine item not found.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const update: Partial<typeof personalizedRoutineItems.$inferInsert> = {
      updatedAt: new Date(),
      version: existing.version + 1,
    };
    if (body['title'] !== undefined) update.title = cleanStr(body['title'], 140) || existing.title;
    if (body['windowLabel'] !== undefined) update.windowLabel = cleanStr(body['windowLabel'], 140);
    if (body['slot'] !== undefined && ['morning', 'midday', 'evening', 'night', 'flexible', 'weekly'].includes(String(body['slot']))) {
      update.slot = String(body['slot']);
    }
    if (body['durationMinutes'] !== undefined) update.durationMinutes = clampInt(body['durationMinutes'], 2, 240, existing.durationMinutes);
    if (body['minimumDurationMinutes'] !== undefined) {
      update.minimumDurationMinutes = clampInt(body['minimumDurationMinutes'], 1, 60, existing.minimumDurationMinutes);
    }
    if (body['frequencyLabel'] !== undefined) update.frequencyLabel = cleanStr(body['frequencyLabel'], 80);
    if (Array.isArray(body['weekdays'])) {
      update.weekdays = Array.from(
        new Set(body['weekdays'].map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)),
      ).sort();
    }
    if (Array.isArray(body['instructions'])) {
      update.instructions = body['instructions'].map((s) => cleanStr(s, 300)).filter(Boolean);
    }
    if (Array.isArray(body['minimumSteps'])) {
      update.minimumSteps = body['minimumSteps'].map((s) => cleanStr(s, 200)).filter(Boolean);
    }
    if (body['notes'] !== undefined) update.notes = cleanStr(body['notes'], 600);
    if (body['reminderTime'] !== undefined) {
      update.reminderTime = /^\d{2}:\d{2}$/.test(String(body['reminderTime'] || '')) ? String(body['reminderTime']) : null;
    }
    if (body['reminderEnabled'] !== undefined) update.reminderEnabled = Boolean(body['reminderEnabled']);
    if (body['isActive'] !== undefined) update.isActive = Boolean(body['isActive']);

    const [updated] = await db
      .update(personalizedRoutineItems)
      .set(update)
      .where(and(eq(personalizedRoutineItems.id, itemId), eq(personalizedRoutineItems.userId, uid)))
      .returning();

    await db.insert(routineVersionHistory).values({
      id: genId('rvh'),
      userId: uid,
      version: updated.version,
      changeType: 'manual_edit',
      domain: updated.domain,
      summary: `Edited "${updated.title}" manually.`,
      diffPayload: { itemId: updated.id },
    });

    res.json({ item: updated });
  } catch (err) {
    console.error('Update routine item error:', err);
    res.status(500).json({ error: 'Could not update routine item.' });
  }
});

router.delete('/items/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(personalizedRoutineItems)
      .where(and(eq(personalizedRoutineItems.id, String(req.params['id'])), eq(personalizedRoutineItems.userId, uid)))
      .returning({ id: personalizedRoutineItems.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Routine item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete routine item error:', err);
    res.status(500).json({ error: 'Could not delete routine item.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/routine-engine/instances/action — Complete / Min / Skip / Snooze / Reschedule
// ---------------------------------------------------------------------------
router.post('/instances/action', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const itemId = cleanStr(req.body?.itemId, 80);
    const date = resolveDate(req.body?.date);
    const action = cleanStr(req.body?.action, 30);

    const [item] = await db
      .select()
      .from(personalizedRoutineItems)
      .where(and(eq(personalizedRoutineItems.id, itemId), eq(personalizedRoutineItems.userId, uid)))
      .limit(1);
    if (!item) {
      res.status(404).json({ error: 'Routine item not found.' });
      return;
    }

    const statusMap: Record<string, string> = {
      complete: 'completed',
      minimum: 'minimum',
      skip: 'skipped',
      snooze: 'snoozed',
      reschedule: 'rescheduled',
      reset: 'pending',
    };
    const nextStatus = statusMap[action] || 'pending';
    const isMin = nextStatus === 'minimum' || Boolean(req.body?.isMinimumMode);
    const actualMinutes = req.body?.actualMinutes
      ? clampInt(req.body.actualMinutes, 1, 240, item.durationMinutes)
      : nextStatus === 'minimum'
        ? item.minimumDurationMinutes
        : nextStatus === 'completed'
          ? item.durationMinutes
          : null;
    const rescheduledTo = isValidIsoDate(req.body?.rescheduledTo) ? String(req.body.rescheduledTo) : null;
    const snoozedUntil = /^\d{2}:\d{2}$/.test(String(req.body?.snoozedUntil || '')) ? String(req.body.snoozedUntil) : null;

    const [instance] = await db
      .insert(dailyRoutineInstances)
      .values({
        id: genId('dri'),
        userId: uid,
        itemId: item.id,
        date,
        status: nextStatus,
        skipReason: cleanStr(req.body?.skipReason, 200),
        snoozedUntil: nextStatus === 'snoozed' ? snoozedUntil : null,
        rescheduledTo: nextStatus === 'rescheduled' ? rescheduledTo : null,
        rescheduledWindow: nextStatus === 'rescheduled' ? cleanStr(req.body?.rescheduledWindow, 120) : null,
        isMinimumMode: isMin,
        actualMinutes,
        notes: cleanStr(req.body?.notes, 400),
        completedAt: nextStatus === 'completed' || nextStatus === 'minimum' ? new Date() : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [dailyRoutineInstances.userId, dailyRoutineInstances.itemId, dailyRoutineInstances.date],
        set: {
          status: nextStatus,
          skipReason: cleanStr(req.body?.skipReason, 200),
          snoozedUntil: nextStatus === 'snoozed' ? snoozedUntil : null,
          rescheduledTo: nextStatus === 'rescheduled' ? rescheduledTo : null,
          rescheduledWindow: nextStatus === 'rescheduled' ? cleanStr(req.body?.rescheduledWindow, 120) : null,
          isMinimumMode: isMin,
          actualMinutes,
          notes: cleanStr(req.body?.notes, 400),
          completedAt: nextStatus === 'completed' || nextStatus === 'minimum' ? new Date() : null,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Cross-module sync for completed/minimum wins (rest & minimum never penalized)
    if (nextStatus === 'completed' || nextStatus === 'minimum') {
      const mins = actualMinutes || item.durationMinutes;
      const mode = nextStatus === 'minimum' ? 'minimum' : 'full';

      if (item.domain === 'skincare' || item.domain === 'haircare' || item.domain === 'yoga') {
        await db.insert(routineLogs).values({
          id: genId('rlog'),
          userId: uid,
          domain: item.domain,
          slot: item.slot,
          date,
          status: nextStatus === 'minimum' ? 'minimum' : 'completed',
          durationMinutes: mins,
          notes: `Logged from Today's Routine: ${item.title}`,
        });
      }
      if (item.domain === 'yoga') {
        await db.insert(yogaLogs).values({
          id: genId('yog'),
          userId: uid,
          date,
          durationMinutes: mins,
          mode,
          focus: item.title,
          notes: nextStatus === 'minimum' ? 'Minimum flow' : 'Full daily flow',
        });
      }
      if (item.domain === 'fitness' || item.domain === 'yoga') {
        await db.insert(fitnessLogs).values({
          id: genId('fit'),
          userId: uid,
          date,
          exerciseType: nextStatus === 'minimum' ? `${item.title} (Minimum)` : item.title,
          durationMinutes: mins,
          intensity: nextStatus === 'minimum' || item.domain === 'yoga' ? 'gentle' : 'moderate',
          notes: 'Synced from Personalized Routine Engine',
        });
      }
      if (item.domain === 'kathak' || item.domain === 'creative') {
        await db.insert(hobbySessions).values({
          id: genId('hob'),
          userId: uid,
          hobbyName: item.domain === 'kathak' ? 'Kathak' : item.title,
          sessionType: 'practice',
          date,
          durationMinutes: mins,
          topic: item.title,
          notes: nextStatus === 'minimum' ? 'Minimum session' : 'Logged from Today’s Routine',
        });
      }

      // Mirror to matching existing habit anchor when present
      const userHabits = await db.select().from(habits).where(eq(habits.userId, uid));
      const matched = userHabits.find((h) => h.category.toLowerCase() === item.domain);
      if (matched) {
        await db
          .insert(habitCompletions)
          .values({
            id: genId('hc'),
            userId: uid,
            habitId: matched.id,
            date,
            mode,
            notes: `Synced from ${item.title}`,
          })
          .onConflictDoUpdate({
            target: [habitCompletions.habitId, habitCompletions.date],
            set: { mode, notes: `Synced from ${item.title}`, updatedAt: new Date() },
          });
      }

      await awardXp(uid, nextStatus === 'minimum' ? 8 : 12);
    } else if (nextStatus === 'rescheduled' && rescheduledTo) {
      await db.insert(routineVersionHistory).values({
        id: genId('rvh'),
        userId: uid,
        version: item.version,
        changeType: 'auto_reschedule',
        domain: item.domain,
        summary: `Rescheduled "${item.title}" to ${formatDate(rescheduledTo)}.`,
        diffPayload: { itemId: item.id, from: date, to: rescheduledTo },
      });
    }

    res.json({ instance });
  } catch (err) {
    console.error('Routine instance action error:', err);
    res.status(500).json({ error: 'Could not update routine status.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/routine-engine/minimum-mode — toggle hectic-day mode
// ---------------------------------------------------------------------------
router.post('/minimum-mode', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = resolveDate(req.body?.date);
    const enabled = Boolean(req.body?.enabled);

    const [existing] = await db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1);
    if (!existing) {
      const def = DEFAULT_LIFESTYLE_PROFILE;
      await db.insert(lifestyleProfiles).values({
        userId: uid,
        onboardingCompleted: false,
        scheduleProfile: def.scheduleProfile,
        skinProfile: def.skinProfile,
        hairProfile: def.hairProfile,
        fitnessProfile: def.fitnessProfile,
        hobbiesProfile: def.hobbiesProfile,
        activeMinimumModeDate: enabled ? date : null,
      });
    } else {
      await db
        .update(lifestyleProfiles)
        .set({ activeMinimumModeDate: enabled ? date : null, updatedAt: new Date() })
        .where(eq(lifestyleProfiles.userId, uid));
    }

    res.json({ date, isMinimumModeActive: enabled });
  } catch (err) {
    console.error('Toggle minimum mode error:', err);
    res.status(500).json({ error: 'Could not toggle minimum routine mode.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/routine-engine/daily-feedback
// ---------------------------------------------------------------------------
router.put('/daily-feedback', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body || {}) as Record<string, unknown>;
    const date = resolveDate(body['date']);
    const optRating = (v: unknown) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Math.round(Number(v));
      return Number.isFinite(n) ? Math.max(1, Math.min(5, n)) : null;
    };

    const payload = {
      mood: cleanStr(body['mood'], 60),
      energy: optRating(body['energy']),
      sleepQuality: optRating(body['sleepQuality']),
      stress: optRating(body['stress']),
      soreness: optRating(body['soreness']),
      skinCondition: cleanStr(body['skinCondition'], 200),
      scalpCondition: cleanStr(body['scalpCondition'], 200),
      hairFallPerception: cleanStr(body['hairFallPerception'], 120),
      routineCompletionSelfRating: ['full', 'minimum', 'partial', 'rest', ''].includes(String(body['routineCompletionSelfRating'] || ''))
        ? String(body['routineCompletionSelfRating'] || '')
        : '',
      minimumModeUsed: Boolean(body['minimumModeUsed']),
      notes: cleanStr(body['notes'], 600),
      updatedAt: new Date(),
    };

    const [saved] = await db
      .insert(routineDailyFeedback)
      .values({ id: genId('rdf'), userId: uid, date, ...payload })
      .onConflictDoUpdate({
        target: [routineDailyFeedback.userId, routineDailyFeedback.date],
        set: payload,
      })
      .returning();

    res.json({ feedback: saved });
  } catch (err) {
    console.error('Save daily feedback error:', err);
    res.status(500).json({ error: 'Could not save daily check-in.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/routine-engine/weekly-review — Sunday progress review + hybrid suggestions
// ---------------------------------------------------------------------------
router.post('/weekly-review', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const answers = (req.body?.answers || {}) as Record<string, unknown>;
    const targetDate = resolveDate(req.body?.date);
    const weekStart = isValidIsoDate(req.body?.weekStart) ? String(req.body.weekStart) : getMondayOfWeek(targetDate);
    const weekEnd = addDaysIso(weekStart, 6);

    const [profRows, items, instances, feedbacks] = await Promise.all([
      db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1),
      db.select().from(personalizedRoutineItems).where(eq(personalizedRoutineItems.userId, uid)),
      db
        .select()
        .from(dailyRoutineInstances)
        .where(and(eq(dailyRoutineInstances.userId, uid), gte(dailyRoutineInstances.date, weekStart), lte(dailyRoutineInstances.date, weekEnd))),
      db
        .select()
        .from(routineDailyFeedback)
        .where(and(eq(routineDailyFeedback.userId, uid), gte(routineDailyFeedback.date, weekStart), lte(routineDailyFeedback.date, weekEnd))),
    ]);

    const analysis = buildWeeklyAdaptationAnalysis({
      items,
      instances,
      dailyFeedbacks: feedbacks,
      weekAnswers: answers,
      hairProfile: profRows[0]?.hairProfile ?? null,
    });

    // Save optional weight ONLY when user explicitly typed it
    const optWeight = Number(answers['optionalWeightKg']);
    if (Number.isFinite(optWeight) && optWeight >= 25 && optWeight <= 250) {
      await db.insert(weightLogs).values({
        id: genId('wt'),
        userId: uid,
        date: targetDate,
        weightKg: optWeight.toFixed(2),
        notes: 'Logged optionally during Sunday Weekly Check-in',
      });
    }

    const [savedReview] = await db
      .insert(routineWeeklyReviews)
      .values({
        id: genId('rwr'),
        userId: uid,
        weekStart,
        answers,
        report: analysis as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [routineWeeklyReviews.userId, routineWeeklyReviews.weekStart],
        set: {
          answers,
          report: analysis as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Queue substantive adaptation suggestions for explicit user approval (never auto-mutate!)
    const existingPending = await db
      .select()
      .from(routineFeedback)
      .where(and(eq(routineFeedback.userId, uid), eq(routineFeedback.status, 'pending')));
    const existingMessages = new Set(existingPending.map((p) => p.message));
    const createdSuggestions = [];
    for (const s of analysis.suggestedAdjustments) {
      if (existingMessages.has(s.message)) continue;
      const [row] = await db
        .insert(routineFeedback)
        .values({
          id: genId('rfb'),
          userId: uid,
          domain: s.domain === 'all' ? 'yoga' : s.domain,
          feedbackType: s.feedbackType,
          message: s.message,
          suggestionText: s.suggestionText,
          proposedChange: s.proposedChange,
          status: 'pending',
        })
        .returning();
      createdSuggestions.push(row);
    }

    res.json({ review: savedReview, report: analysis, createdSuggestions });
  } catch (err) {
    console.error('Weekly review error:', err);
    res.status(500).json({ error: 'Could not save Sunday weekly review.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/routine-engine/suggestions/:id/resolve — approval-gated substantive updates
// ---------------------------------------------------------------------------
router.post('/suggestions/:id/resolve', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const decision = req.body?.decision === 'approve' ? 'approved' : 'dismissed';
    const [fb] = await db
      .select()
      .from(routineFeedback)
      .where(and(eq(routineFeedback.id, String(req.params['id'])), eq(routineFeedback.userId, uid)))
      .limit(1);
    if (!fb) {
      res.status(404).json({ error: 'Suggestion not found.' });
      return;
    }

    if (decision === 'approved') {
      const change = (fb.proposedChange || {}) as Record<string, unknown>;
      const action = String(change['action'] || '');
      const targetDomain = cleanStr(change['domain'], 40);

      if (action === 'reduce_domain_duration' && targetDomain) {
        const factor = Math.max(0.5, Math.min(0.95, Number(change['factor']) || 0.8));
        const domainItems = await db
          .select()
          .from(personalizedRoutineItems)
          .where(and(eq(personalizedRoutineItems.userId, uid), eq(personalizedRoutineItems.domain, targetDomain)));
        for (const it of domainItems) {
          const nextDur = Math.max(it.minimumDurationMinutes, Math.round(it.durationMinutes * factor));
          await db
            .update(personalizedRoutineItems)
            .set({ durationMinutes: nextDur, version: it.version + 1, updatedAt: new Date() })
            .where(eq(personalizedRoutineItems.id, it.id));
        }
        await db.insert(routineVersionHistory).values({
          id: genId('rvh'),
          userId: uid,
          version: Date.now() % 100000,
          changeType: 'approved_adjustment',
          domain: targetDomain,
          summary: `Approved shorter ${targetDomain} duration (~${Math.round(factor * 100)}%).`,
          diffPayload: change,
        });
      } else if (action === 'gentle_fitness_progression') {
        const addMins = clampInt(change['addMinutes'], 1, 10, 5);
        const fitItems = await db
          .select()
          .from(personalizedRoutineItems)
          .where(and(eq(personalizedRoutineItems.userId, uid), eq(personalizedRoutineItems.domain, 'fitness')));
        for (const it of fitItems) {
          await db
            .update(personalizedRoutineItems)
            .set({
              durationMinutes: Math.min(45, it.durationMinutes + addMins),
              version: it.version + 1,
              updatedAt: new Date(),
            })
            .where(eq(personalizedRoutineItems.id, it.id));
        }
        await db.insert(routineVersionHistory).values({
          id: genId('rvh'),
          userId: uid,
          version: Date.now() % 100000,
          changeType: 'approved_adjustment',
          domain: 'fitness',
          summary: `Approved gentle fitness progression (+${addMins} min).`,
          diffPayload: change,
        });
      } else if (action === 'flag_minimum_skincare') {
        await db.insert(routineVersionHistory).values({
          id: genId('rvh'),
          userId: uid,
          version: Date.now() % 100000,
          changeType: 'approved_adjustment',
          domain: 'skincare',
          summary: 'Acknowledged gentle barrier-only skincare reminder (no products changed).',
          diffPayload: change,
        });
      }
    }

    const [updated] = await db
      .update(routineFeedback)
      .set({ status: decision, resolvedAt: new Date() })
      .where(eq(routineFeedback.id, fb.id))
      .returning();

    res.json({ suggestion: updated });
  } catch (err) {
    console.error('Resolve engine suggestion error:', err);
    res.status(500).json({ error: 'Could not resolve suggestion.' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/routine-engine/analytics — weekly & monthly charts
// ---------------------------------------------------------------------------
router.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = resolveDate(req.query['date']);
    const range = req.query['range'] === '7d' ? '7d' : '30d';
    const days = range === '7d' ? 7 : 30;
    const startDate = addDaysIso(today, -(days - 1));

    const [profRows, items, instances, feedbacks, metrics, hobRows, yogaRows, fitRows] = await Promise.all([
      db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1),
      db.select().from(personalizedRoutineItems).where(eq(personalizedRoutineItems.userId, uid)),
      db
        .select()
        .from(dailyRoutineInstances)
        .where(and(eq(dailyRoutineInstances.userId, uid), gte(dailyRoutineInstances.date, startDate), lte(dailyRoutineInstances.date, today))),
      db
        .select()
        .from(routineDailyFeedback)
        .where(and(eq(routineDailyFeedback.userId, uid), gte(routineDailyFeedback.date, startDate), lte(routineDailyFeedback.date, today)))
        .orderBy(asc(routineDailyFeedback.date)),
      db
        .select()
        .from(routineProgressMetrics)
        .where(eq(routineProgressMetrics.userId, uid))
        .orderBy(desc(routineProgressMetrics.date))
        .limit(50),
      db
        .select()
        .from(hobbySessions)
        .where(and(eq(hobbySessions.userId, uid), gte(hobbySessions.date, startDate), lte(hobbySessions.date, today))),
      db
        .select()
        .from(yogaLogs)
        .where(and(eq(yogaLogs.userId, uid), gte(yogaLogs.date, startDate), lte(yogaLogs.date, today))),
      db
        .select()
        .from(fitnessLogs)
        .where(and(eq(fitnessLogs.userId, uid), gte(fitnessLogs.date, startDate), lte(fitnessLogs.date, today))),
    ]);

    const hideSensitive = Boolean(profRows[0]?.hideSensitiveMetrics);
    const byItem = new Map(items.map((i) => [i.id, i]));

    const domainTotals = new Map<string, { full: number; min: number; skipped: number; minutes: number }>();
    for (const inst of instances) {
      const domain = byItem.get(inst.itemId)?.domain || 'other';
      const cur = domainTotals.get(domain) || { full: 0, min: 0, skipped: 0, minutes: 0 };
      if (inst.status === 'completed') {
        cur.full += 1;
        cur.minutes += inst.actualMinutes || byItem.get(inst.itemId)?.durationMinutes || 0;
      } else if (inst.status === 'minimum') {
        cur.min += 1;
        cur.minutes += inst.actualMinutes || byItem.get(inst.itemId)?.minimumDurationMinutes || 0;
      } else if (inst.status === 'skipped') {
        cur.skipped += 1;
      }
      domainTotals.set(domain, cur);
    }

    const domainConsistency = Array.from(domainTotals.entries()).map(([domain, t]) => {
      const denom = t.full + t.min + t.skipped;
      return {
        domain,
        full: t.full,
        minimum: t.min,
        skipped: t.skipped,
        minutes: t.minutes,
        consistencyPct: denom > 0 ? Math.round(((t.full + t.min) / denom) * 100) : 0,
      };
    });

    const dailySeries = Array.from({ length: days }, (_, idx) => {
      const d = addDaysIso(startDate, idx);
      const dayInst = instances.filter((x) => x.date === d);
      const fb = feedbacks.find((f) => f.date === d);
      return {
        date: d,
        label: formatDate(d),
        completed: dayInst.filter((x) => x.status === 'completed').length,
        minimum: dayInst.filter((x) => x.status === 'minimum').length,
        skipped: dayInst.filter((x) => x.status === 'skipped').length,
        energy: fb?.energy ?? null,
        stress: fb?.stress ?? null,
        sleepQuality: fb?.sleepQuality ?? null,
      };
    });

    const kathakHours =
      Math.round(
        (hobRows.filter((h) => /kathak/i.test(h.hobbyName)).reduce((s, h) => s + h.durationMinutes, 0) / 60) * 10,
      ) / 10;
    const editingSessions = hobRows.filter((h) => /edit/i.test(h.hobbyName) || /edit/i.test(h.topic)).length;
    const yogaMinutes = yogaRows.reduce((s, y) => s + y.durationMinutes, 0);
    const workoutSessions = fitRows.filter((f) => !/yoga/i.test(f.exerciseType)).length;

    const symptomTrend = hideSensitive
      ? []
      : feedbacks.map((f) => ({
          date: f.date,
          label: formatDate(f.date),
          skinCondition: f.skinCondition,
          scalpCondition: f.scalpCondition,
          hairFallPerception: f.hairFallPerception,
        }));

    res.json({
      range,
      startDate,
      endDate: today,
      hideSensitiveMetrics: hideSensitive,
      indicators: {
        skincareConsistencyPct: domainConsistency.find((d) => d.domain === 'skincare')?.consistencyPct ?? 0,
        hairWashCount: (domainTotals.get('haircare')?.full || 0) + (domainTotals.get('haircare')?.min || 0),
        yogaMinutes,
        workoutSessions,
        kathakHours,
        editingSessions,
        readingMinutes: domainTotals.get('reading')?.minutes || 0,
        journalingConsistencyPct: domainConsistency.find((d) => d.domain === 'journaling')?.consistencyPct ?? 0,
      },
      domainConsistency,
      dailySeries,
      symptomTrend,
      metrics: hideSensitive ? metrics.filter((m) => !m.isSensitive) : metrics,
      disclaimer:
        'Routine analytics reflect self-logged consistency only — completion does not guarantee skin improvement, hair growth, or weight loss.',
    });
  } catch (err) {
    console.error('Routine analytics error:', err);
    res.status(500).json({ error: 'Could not load routine analytics.' });
  }
});

// ---------------------------------------------------------------------------
// Progress Metrics CRUD (flexibility milestones, strength progression, etc.)
// ---------------------------------------------------------------------------
router.post('/metrics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const label = cleanStr(req.body?.label, 120);
    if (!label) {
      res.status(400).json({ error: 'Metric label is required.' });
      return;
    }
    const valNum =
      req.body?.valueNum !== undefined && req.body?.valueNum !== null && req.body?.valueNum !== ''
        ? Number(req.body.valueNum)
        : null;
    const [created] = await db
      .insert(routineProgressMetrics)
      .values({
        id: genId('rpm'),
        userId: uid,
        domain: VALID_DOMAINS.has(String(req.body?.domain)) ? String(req.body.domain) : 'fitness',
        metricKey: cleanStr(req.body?.metricKey, 60) || 'milestone',
        label,
        valueNum: valNum !== null && Number.isFinite(valNum) ? valNum.toFixed(2) : null,
        valueText: cleanStr(req.body?.valueText, 200),
        unit: cleanStr(req.body?.unit, 30),
        date: resolveDate(req.body?.date),
        notes: cleanStr(req.body?.notes, 400),
        isSensitive: Boolean(req.body?.isSensitive),
      })
      .returning();
    res.status(201).json({ metric: created });
  } catch (err) {
    console.error('Add routine metric error:', err);
    res.status(500).json({ error: 'Could not save progress milestone.' });
  }
});

router.delete('/metrics/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(routineProgressMetrics)
      .where(and(eq(routineProgressMetrics.id, String(req.params['id'])), eq(routineProgressMetrics.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete routine metric error:', err);
    res.status(500).json({ error: 'Could not delete progress milestone.' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/routine-engine/export — full private JSON export
// ---------------------------------------------------------------------------
router.get('/export', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [profileRows, items, instances, feedbacks, reviews, metrics, versions] = await Promise.all([
      db.select().from(lifestyleProfiles).where(eq(lifestyleProfiles.userId, uid)).limit(1),
      db.select().from(personalizedRoutineItems).where(eq(personalizedRoutineItems.userId, uid)),
      db.select().from(dailyRoutineInstances).where(eq(dailyRoutineInstances.userId, uid)),
      db.select().from(routineDailyFeedback).where(eq(routineDailyFeedback.userId, uid)),
      db.select().from(routineWeeklyReviews).where(eq(routineWeeklyReviews.userId, uid)),
      db.select().from(routineProgressMetrics).where(eq(routineProgressMetrics.userId, uid)),
      db.select().from(routineVersionHistory).where(eq(routineVersionHistory.userId, uid)),
    ]);

    res.setHeader('Content-Disposition', 'attachment; filename="lifeos-routine-engine-export.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      exportedAt: new Date().toISOString(),
      profile: profileRows[0] ?? null,
      routineItems: items,
      dailyInstances: instances,
      dailyFeedback: feedbacks,
      weeklyReviews: reviews,
      progressMetrics: metrics,
      versionHistory: versions,
    });
  } catch (err) {
    console.error('Export routine engine error:', err);
    res.status(500).json({ error: 'Could not export routine records.' });
  }
});

export default router;
