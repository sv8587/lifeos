import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  fitnessLogs,
  habitCompletions,
  habits,
  haircareProducts,
  haircareProfiles,
  haircareRoutines,
  notificationPreferences,
  notifications,
  routineFeedback,
  routineLogs,
  routineTemplates,
  skincareProducts,
  skincareProfiles,
  skincareRoutines,
  yogaLogs,
  yogaProgrammes,
  yogaSessions,
} from '../db/schema.ts';
import {
  DEFAULT_SKINCARE_STEPS,
  DEFAULT_YOGA_WEEK,
  generateHaircareStarterWeek,
} from '../db/seedResources.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { awardXp, evaluateAchievements } from './achievements.ts';
import { formatDate } from '../lib/dateTimeFormat.ts';

const router = Router();
router.use(requireAuth);

const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const todayStr = () => new Date().toISOString().slice(0, 10);

async function seedDefaultSkincare(uid: string) {
  const existing = await db.select().from(skincareRoutines).where(eq(skincareRoutines.userId, uid));
  if (existing.length > 0) return existing;
  const rows = [
    ...DEFAULT_SKINCARE_STEPS.morning.map((s) => ({
      id: genId('skr'),
      userId: uid,
      slot: 'morning',
      stepOrder: s.stepOrder,
      stepName: s.stepName,
      isMinimumStep: s.isMinimumStep,
      notes: s.notes,
      frequencyDays: [0, 1, 2, 3, 4, 5, 6],
    })),
    ...DEFAULT_SKINCARE_STEPS.evening.map((s) => ({
      id: genId('skr'),
      userId: uid,
      slot: 'evening',
      stepOrder: s.stepOrder,
      stepName: s.stepName,
      isMinimumStep: s.isMinimumStep,
      notes: s.notes,
      frequencyDays: [0, 1, 2, 3, 4, 5, 6],
    })),
  ];
  return db.insert(skincareRoutines).values(rows).returning();
}

async function seedDefaultHaircare(uid: string, washFreq = 2) {
  const existing = await db.select().from(haircareRoutines).where(eq(haircareRoutines.userId, uid));
  if (existing.length > 0) return existing;
  const starter = generateHaircareStarterWeek(washFreq);
  return db
    .insert(haircareRoutines)
    .values(
      starter.map((s) => ({
        id: genId('hcr'),
        userId: uid,
        weekday: s.weekday,
        stepOrder: s.stepOrder,
        stepName: s.stepName,
        activityType: s.activityType,
        isMinimumStep: s.isMinimumStep,
        notes: s.notes,
      })),
    )
    .returning();
}

async function seedDefaultYoga(uid: string, opts?: { experienceLevel?: string; availableMinutes?: number; onboardingSkipped?: boolean }) {
  const existing = await db.select().from(yogaProgrammes).where(eq(yogaProgrammes.userId, uid));
  if (existing.length > 0) {
    const sessions = await db
      .select()
      .from(yogaSessions)
      .where(eq(yogaSessions.programmeId, existing[0].id))
      .orderBy(asc(yogaSessions.weekday));
    return { programme: existing[0], sessions };
  }
  const [programme] = await db
    .insert(yogaProgrammes)
    .values({
      id: genId('ygp'),
      userId: uid,
      name: '7-Day Balanced Yoga',
      experienceLevel: opts?.experienceLevel || 'beginner',
      goals: ['mobility', 'consistency', 'stress_relief'],
      availableMinutesPerDay: opts?.availableMinutes || 20,
      onboardingSkipped: Boolean(opts?.onboardingSkipped),
    })
    .returning();

  const sessions = await db
    .insert(yogaSessions)
    .values(
      DEFAULT_YOGA_WEEK.map((d) => ({
        id: genId('ygs'),
        userId: uid,
        programmeId: programme.id,
        weekday: d.weekday,
        title: d.title,
        focus: d.focus,
        durationMinutes: Math.min(d.durationMinutes, opts?.availableMinutes || d.durationMinutes),
        minimumDurationMinutes: d.minimumDurationMinutes,
        intensity: d.intensity,
        poses: d.poses,
      })),
    )
    .returning();
  return { programme, sessions };
}

function isWithinQuietHours(hhmm: string, start: string, end: string): boolean {
  const toMin = (s: string) => {
    const [h, m] = s.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const now = toMin(hhmm);
  const s = toMin(start);
  const e = toMin(end);
  if (s <= e) return now >= s && now < e;
  return now >= s || now < e;
}

// ---------------------------------------------------------------------------
// Overview (loads Skincare, Haircare, Yoga, logs, templates & suggestions)
// ---------------------------------------------------------------------------

router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [
      skinProf,
      skinProd,
      skinSteps,
      hairProf,
      hairProd,
      hairSteps,
      yogaProg,
      yogaSess,
      logs,
      suggestions,
      templates,
    ] = await Promise.all([
      db.select().from(skincareProfiles).where(eq(skincareProfiles.userId, uid)).limit(1),
      db.select().from(skincareProducts).where(eq(skincareProducts.userId, uid)).orderBy(asc(skincareProducts.slot), asc(skincareProducts.name)),
      db.select().from(skincareRoutines).where(eq(skincareRoutines.userId, uid)).orderBy(asc(skincareRoutines.slot), asc(skincareRoutines.stepOrder)),
      db.select().from(haircareProfiles).where(eq(haircareProfiles.userId, uid)).limit(1),
      db.select().from(haircareProducts).where(eq(haircareProducts.userId, uid)).orderBy(asc(haircareProducts.name)),
      db.select().from(haircareRoutines).where(eq(haircareRoutines.userId, uid)).orderBy(asc(haircareRoutines.weekday), asc(haircareRoutines.stepOrder)),
      db.select().from(yogaProgrammes).where(eq(yogaProgrammes.userId, uid)),
      db.select().from(yogaSessions).where(eq(yogaSessions.userId, uid)).orderBy(asc(yogaSessions.weekday)),
      db.select().from(routineLogs).where(eq(routineLogs.userId, uid)).orderBy(desc(routineLogs.date), desc(routineLogs.createdAt)).limit(120),
      db.select().from(routineFeedback).where(eq(routineFeedback.userId, uid)).orderBy(desc(routineFeedback.createdAt)).limit(30),
      db.select().from(routineTemplates).where(eq(routineTemplates.userId, uid)).orderBy(desc(routineTemplates.createdAt)),
    ]);

    res.json({
      skincare: { profile: skinProf[0] ?? null, products: skinProd, steps: skinSteps },
      haircare: { profile: hairProf[0] ?? null, products: hairProd, steps: hairSteps },
      yoga: { programme: yogaProg[0] ?? null, sessions: yogaSess },
      logs,
      suggestions,
      templates,
    });
  } catch (err) {
    console.error('Routines overview error:', err);
    res.status(500).json({ error: 'Failed to load care routines.' });
  }
});

// ---------------------------------------------------------------------------
// Onboarding (Personalized OR Skip for safe generic starter routine)
// ---------------------------------------------------------------------------

router.post('/onboarding/skincare', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const skipped = Boolean(req.body?.skip);
    const [profile] = await db
      .insert(skincareProfiles)
      .values({
        userId: uid,
        skinType: skipped ? 'unsure' : str(req.body?.skinType, 40) || 'unsure',
        concerns: skipped || !Array.isArray(req.body?.concerns) ? [] : req.body.concerns.map((c: unknown) => str(c, 60)).filter(Boolean),
        sensitivity: skipped ? 'normal' : str(req.body?.sensitivity, 40) || 'normal',
        preferredBudget: str(req.body?.preferredBudget, 40) || 'student',
        climate: str(req.body?.climate, 40) || 'humid',
        timeMorningMinutes: Math.max(2, Math.min(30, Math.round(Number(req.body?.timeMorningMinutes || 5)))),
        timeEveningMinutes: Math.max(2, Math.min(40, Math.round(Number(req.body?.timeEveningMinutes || 7)))),
        currentProducts: str(req.body?.currentProducts, 500),
        goals: str(req.body?.goals, 400),
        avoidedIngredients: Array.isArray(req.body?.avoidedIngredients) ? req.body.avoidedIngredients.map((i: unknown) => str(i, 60)).filter(Boolean) : [],
        onboardingSkipped: skipped,
      })
      .onConflictDoUpdate({
        target: skincareProfiles.userId,
        set: {
          skinType: skipped ? 'unsure' : str(req.body?.skinType, 40) || 'unsure',
          concerns: skipped || !Array.isArray(req.body?.concerns) ? [] : req.body.concerns.map((c: unknown) => str(c, 60)).filter(Boolean),
          sensitivity: skipped ? 'normal' : str(req.body?.sensitivity, 40) || 'normal',
          preferredBudget: str(req.body?.preferredBudget, 40) || 'student',
          climate: str(req.body?.climate, 40) || 'humid',
          timeMorningMinutes: Math.max(2, Math.min(30, Math.round(Number(req.body?.timeMorningMinutes || 5)))),
          timeEveningMinutes: Math.max(2, Math.min(40, Math.round(Number(req.body?.timeEveningMinutes || 7)))),
          currentProducts: str(req.body?.currentProducts, 500),
          goals: str(req.body?.goals, 400),
          onboardingSkipped: skipped,
          updatedAt: new Date(),
        },
      })
      .returning();
    const steps = await seedDefaultSkincare(uid);
    res.json({ profile, steps });
  } catch (err) {
    console.error('Skincare onboarding error:', err);
    res.status(500).json({ error: 'Failed to save skincare profile.' });
  }
});

router.post('/onboarding/haircare', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const skipped = Boolean(req.body?.skip);
    const washFrequencyPerWeek = skipped ? 2 : Math.max(1, Math.min(7, Math.round(Number(req.body?.washFrequencyPerWeek || 2))));
    const [profile] = await db
      .insert(haircareProfiles)
      .values({
        userId: uid,
        hairType: skipped ? 'unsure' : str(req.body?.hairType, 40) || 'unsure',
        scalpType: skipped ? 'normal' : str(req.body?.scalpType, 40) || 'normal',
        porosity: str(req.body?.porosity, 40) || 'unknown',
        concerns: skipped || !Array.isArray(req.body?.concerns) ? [] : req.body.concerns.map((c: unknown) => str(c, 60)).filter(Boolean),
        washFrequencyPerWeek,
        stylingHabits: str(req.body?.stylingHabits, 300),
        preferredBudget: str(req.body?.preferredBudget, 40) || 'student',
        avoidedIngredients: Array.isArray(req.body?.avoidedIngredients) ? req.body.avoidedIngredients.map((i: unknown) => str(i, 60)).filter(Boolean) : [],
        onboardingSkipped: skipped,
      })
      .onConflictDoUpdate({
        target: haircareProfiles.userId,
        set: {
          hairType: skipped ? 'unsure' : str(req.body?.hairType, 40) || 'unsure',
          scalpType: skipped ? 'normal' : str(req.body?.scalpType, 40) || 'normal',
          porosity: str(req.body?.porosity, 40) || 'unknown',
          concerns: skipped || !Array.isArray(req.body?.concerns) ? [] : req.body.concerns.map((c: unknown) => str(c, 60)).filter(Boolean),
          washFrequencyPerWeek,
          stylingHabits: str(req.body?.stylingHabits, 300),
          onboardingSkipped: skipped,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Check if wash frequency changed from prior schedule and create approval-gated adaptive suggestion
    const existingSteps = await db.select().from(haircareRoutines).where(eq(haircareRoutines.userId, uid));
    const currentWashDays = existingSteps.filter((s) => s.activityType === 'wash').length;
    if (existingSteps.length > 0 && currentWashDays !== washFrequencyPerWeek) {
      await db.insert(routineFeedback).values({
        id: genId('rfb'),
        userId: uid,
        domain: 'haircare',
        feedbackType: 'wash_frequency_change',
        message: `Your wash frequency is now set to ${washFrequencyPerWeek}× per week (currently ${currentWashDays} wash days scheduled).`,
        suggestionText: `Rebuild your weekly haircare schedule to ${washFrequencyPerWeek} wash days?`,
        proposedChange: { action: 'rebuild_haircare_week', washFrequencyPerWeek },
        status: 'pending',
      });
    }
    const steps = await seedDefaultHaircare(uid, washFrequencyPerWeek);
    res.json({ profile, steps });
  } catch (err) {
    console.error('Haircare onboarding error:', err);
    res.status(500).json({ error: 'Failed to save haircare profile.' });
  }
});

router.post('/onboarding/yoga', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const skipped = Boolean(req.body?.skip);
    const experienceLevel = ['beginner', 'intermediate', 'gentle'].includes(req.body?.experienceLevel) ? req.body.experienceLevel : 'beginner';
    const availableMinutes = Math.max(5, Math.min(90, Math.round(Number(req.body?.availableMinutesPerDay || 20))));
    const seeded = await seedDefaultYoga(uid, { experienceLevel, availableMinutes, onboardingSkipped: skipped });
    if (!skipped) {
      await db
        .update(yogaProgrammes)
        .set({
          experienceLevel,
          availableMinutesPerDay: availableMinutes,
          goals: Array.isArray(req.body?.goals) ? req.body.goals.map((g: unknown) => str(g, 60)).filter(Boolean) : ['mobility'],
          physicalLimitations: str(req.body?.physicalLimitations, 400),
          preferredTime: str(req.body?.preferredTime, 30) || 'morning',
          onboardingSkipped: false,
          updatedAt: new Date(),
        })
        .where(eq(yogaProgrammes.id, seeded.programme.id));
    }
    res.json(seeded);
  } catch (err) {
    console.error('Yoga onboarding error:', err);
    res.status(500).json({ error: 'Failed to set up yoga programme.' });
  }
});

// ---------------------------------------------------------------------------
// Skincare Products & Steps CRUD
// ---------------------------------------------------------------------------

router.post('/skincare/products', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }
    const [created] = await db
      .insert(skincareProducts)
      .values({
        id: genId('skp'),
        userId: req.user!.uid,
        brand: str(req.body?.brand, 120),
        name,
        category: str(req.body?.category, 40) || 'cleanser',
        keyIngredients: str(req.body?.keyIngredients, 400),
        slot: ['morning', 'evening', 'both'].includes(req.body?.slot) ? req.body.slot : 'both',
        frequency: str(req.body?.frequency, 60) || 'daily',
        purchaseDate: str(req.body?.purchaseDate, 20) || null,
        expiryDate: str(req.body?.expiryDate, 20) || null,
        startedDate: str(req.body?.startedDate, 20) || null,
        status: ['active', 'paused', 'finished', 'irritating'].includes(req.body?.status) ? req.body.status : 'active',
        feedback: str(req.body?.feedback, 400),
        notes: str(req.body?.notes, 1000),
      })
      .returning();
    res.status(201).json({ product: created });
  } catch (err) {
    console.error('Add skincare product error:', err);
    res.status(500).json({ error: 'Failed to add skincare product.' });
  }
});

router.patch('/skincare/products/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const prodId = String(req.params['id']);
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of ['brand', 'name', 'category', 'keyIngredients', 'frequency', 'feedback', 'notes']) {
      if (req.body?.[k] !== undefined) update[k] = str(req.body[k], 500);
    }
    if (['active', 'paused', 'finished', 'irritating'].includes(req.body?.status)) update['status'] = req.body.status;
    if (['morning', 'evening', 'both'].includes(req.body?.slot)) update['slot'] = req.body.slot;
    const [updated] = await db
      .update(skincareProducts)
      .set(update)
      .where(and(eq(skincareProducts.id, prodId), eq(skincareProducts.userId, uid)))
      .returning();
    if (updated && updated.status === 'irritating') {
      await db.insert(routineFeedback).values({
        id: genId('rfb'),
        userId: uid,
        domain: 'skincare',
        relatedProductId: updated.id,
        feedbackType: 'irritation',
        message: `${updated.name} was flagged as irritating.`,
        suggestionText: `Consider pausing ${updated.name} from your routine and monitoring your skin. Consult a dermatologist if irritation persists.`,
        proposedChange: { action: 'pause_skincare_product', productId: updated.id },
        status: 'pending',
      });
    }
    res.json({ product: updated });
  } catch (err) {
    console.error('Update skincare product error:', err);
    res.status(500).json({ error: 'Failed to update skincare product.' });
  }
});

router.delete('/skincare/products/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(skincareProducts).where(and(eq(skincareProducts.id, String(req.params['id'])), eq(skincareProducts.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete skincare product error:', err);
    res.status(500).json({ error: 'Failed to delete skincare product.' });
  }
});

router.post('/skincare/steps', async (req: AuthRequest, res) => {
  try {
    const stepName = str(req.body?.stepName, 180);
    if (!stepName) {
      res.status(400).json({ error: 'Step name is required.' });
      return;
    }
    const [created] = await db
      .insert(skincareRoutines)
      .values({
        id: genId('skr'),
        userId: req.user!.uid,
        slot: req.body?.slot === 'evening' ? 'evening' : 'morning',
        stepOrder: Math.max(1, Math.round(Number(req.body?.stepOrder || 1))),
        stepName,
        productId: str(req.body?.productId, 80) || null,
        isMinimumStep: Boolean(req.body?.isMinimumStep),
        notes: str(req.body?.notes, 400),
      })
      .returning();
    res.status(201).json({ step: created });
  } catch (err) {
    console.error('Add skincare step error:', err);
    res.status(500).json({ error: 'Failed to add skincare step.' });
  }
});

router.delete('/skincare/steps/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(skincareRoutines).where(and(eq(skincareRoutines.id, String(req.params['id'])), eq(skincareRoutines.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete skincare step error:', err);
    res.status(500).json({ error: 'Failed to delete step.' });
  }
});

// ---------------------------------------------------------------------------
// Haircare Products & Steps CRUD
// ---------------------------------------------------------------------------

router.post('/haircare/products', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }
    const [created] = await db
      .insert(haircareProducts)
      .values({
        id: genId('hcp'),
        userId: req.user!.uid,
        brand: str(req.body?.brand, 120),
        name,
        category: str(req.body?.category, 40) || 'shampoo',
        keyIngredients: str(req.body?.keyIngredients, 400),
        frequency: str(req.body?.frequency, 60) || 'weekly',
        purchaseDate: str(req.body?.purchaseDate, 20) || null,
        expiryDate: str(req.body?.expiryDate, 20) || null,
        startedDate: str(req.body?.startedDate, 20) || null,
        status: ['active', 'paused', 'finished', 'irritating'].includes(req.body?.status) ? req.body.status : 'active',
        feedback: str(req.body?.feedback, 400),
        notes: str(req.body?.notes, 1000),
      })
      .returning();
    res.status(201).json({ product: created });
  } catch (err) {
    console.error('Add haircare product error:', err);
    res.status(500).json({ error: 'Failed to add haircare product.' });
  }
});

router.delete('/haircare/products/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(haircareProducts).where(and(eq(haircareProducts.id, String(req.params['id'])), eq(haircareProducts.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete haircare product error:', err);
    res.status(500).json({ error: 'Failed to delete haircare product.' });
  }
});

router.post('/haircare/steps', async (req: AuthRequest, res) => {
  try {
    const stepName = str(req.body?.stepName, 180);
    const weekday = Math.max(0, Math.min(6, Math.round(Number(req.body?.weekday ?? 0))));
    if (!stepName) {
      res.status(400).json({ error: 'Step name is required.' });
      return;
    }
    const [created] = await db
      .insert(haircareRoutines)
      .values({
        id: genId('hcr'),
        userId: req.user!.uid,
        weekday,
        stepOrder: Math.max(1, Math.round(Number(req.body?.stepOrder || 1))),
        stepName,
        activityType: str(req.body?.activityType, 40) || 'wash',
        productId: str(req.body?.productId, 80) || null,
        isMinimumStep: Boolean(req.body?.isMinimumStep),
        notes: str(req.body?.notes, 400),
      })
      .returning();
    res.status(201).json({ step: created });
  } catch (err) {
    console.error('Add haircare step error:', err);
    res.status(500).json({ error: 'Failed to add haircare step.' });
  }
});

router.delete('/haircare/steps/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(haircareRoutines).where(and(eq(haircareRoutines.id, String(req.params['id'])), eq(haircareRoutines.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete haircare step error:', err);
    res.status(500).json({ error: 'Failed to delete haircare step.' });
  }
});

// ---------------------------------------------------------------------------
// Yoga Session Update (skip/replace poses, adjust duration/reschedule weekday)
// ---------------------------------------------------------------------------

router.patch('/yoga/sessions/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.title) update['title'] = str(req.body.title, 180);
    if (req.body?.focus !== undefined) update['focus'] = str(req.body.focus, 200);
    if (typeof req.body?.weekday === 'number') update['weekday'] = Math.max(0, Math.min(6, Math.round(req.body.weekday)));
    if (typeof req.body?.durationMinutes === 'number') update['durationMinutes'] = Math.max(5, Math.min(90, Math.round(req.body.durationMinutes)));
    if (typeof req.body?.minimumDurationMinutes === 'number') update['minimumDurationMinutes'] = Math.max(3, Math.min(30, Math.round(req.body.minimumDurationMinutes)));
    if (Array.isArray(req.body?.poses)) {
      update['poses'] = req.body.poses.slice(0, 20).map((p: Record<string, unknown>, idx: number) => ({
        id: str(p?.id, 40) || `p_${idx}`,
        name: str(p?.name, 140),
        durationSeconds: Math.max(15, Math.min(900, Math.round(Number(p?.durationSeconds || 120)))),
        instructions: str(p?.instructions, 500),
        beginnerMod: str(p?.beginnerMod, 300),
        safetyNote: str(p?.safetyNote, 300),
        skipped: Boolean(p?.skipped),
      }));
    }
    const [updated] = await db
      .update(yogaSessions)
      .set(update)
      .where(and(eq(yogaSessions.id, String(req.params['id'])), eq(yogaSessions.userId, req.user!.uid)))
      .returning();
    res.json({ session: updated });
  } catch (err) {
    console.error('Update yoga session error:', err);
    res.status(500).json({ error: 'Failed to update yoga session.' });
  }
});

// ---------------------------------------------------------------------------
// Routine Completion Logging (with cross-module sync & adaptive checks)
// ---------------------------------------------------------------------------

router.post('/log', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const domain = ['skincare', 'haircare', 'yoga'].includes(req.body?.domain) ? req.body.domain : 'skincare';
    const slot = str(req.body?.slot, 30) || (domain === 'skincare' ? 'morning' : domain === 'haircare' ? 'weekly' : 'daily');
    const validStatuses = ['completed', 'minimum', 'skipped', 'product_unavailable', 'irritated', 'adjusted'];
    const status = validStatuses.includes(req.body?.status) ? req.body.status : 'completed';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || '')) ? String(req.body.date) : todayStr();
    const durationMinutes = req.body?.durationMinutes ? Math.max(1, Math.min(180, Math.round(Number(req.body.durationMinutes)))) : null;

    const [log] = await db
      .insert(routineLogs)
      .values({
        id: genId('rlog'),
        userId: uid,
        domain,
        slot,
        date,
        status,
        durationMinutes,
        skippedPoses: Array.isArray(req.body?.skippedPoses) ? req.body.skippedPoses.map((x: unknown) => str(x, 100)).filter(Boolean) : [],
        productIdsUsed: Array.isArray(req.body?.productIdsUsed) ? req.body.productIdsUsed.map((x: unknown) => str(x, 80)).filter(Boolean) : [],
        notes: str(req.body?.notes, 600),
      })
      .returning();

    // Cross-module sync: Yoga -> fitness_logs + yoga_logs + habit_completions
    const isCompleted = status === 'completed' || status === 'minimum' || status === 'adjusted';
    const mode = status === 'minimum' ? 'minimum' : isCompleted ? 'full' : 'skipped';

    if (domain === 'yoga' && isCompleted) {
      const mins = durationMinutes || (status === 'minimum' ? 7 : 20);
      await Promise.all([
        db.insert(yogaLogs).values({
          id: genId('yog'),
          userId: uid,
          date,
          durationMinutes: mins,
          mode,
          focus: str(req.body?.focus, 120) || 'Daily yoga routine',
          notes: str(req.body?.notes, 300),
        }),
        db.insert(fitnessLogs).values({
          id: genId('fit'),
          userId: uid,
          date,
          exerciseType: status === 'minimum' ? 'Yoga (Minimum Session)' : 'Yoga',
          durationMinutes: mins,
          intensity: status === 'minimum' ? 'gentle' : 'moderate',
          notes: 'Synced from Habits & Care Yoga Programme',
        }),
      ]);
    }

    // Mirror completion to matching daily habit in existing habits table
    if (isCompleted) {
      const userHabits = await db.select().from(habits).where(eq(habits.userId, uid));
      const matchedHabit = userHabits.find((h) => h.category.toLowerCase() === domain);
      if (matchedHabit) {
        await db
          .insert(habitCompletions)
          .values({
            id: genId('hc'),
            userId: uid,
            habitId: matchedHabit.id,
            date,
            mode,
            notes: `Synced from ${domain} routine (${status})`,
          })
          .onConflictDoUpdate({
            target: [habitCompletions.habitId, habitCompletions.date],
            set: { mode, notes: `Synced from ${domain} routine (${status})`, updatedAt: new Date() },
          });
      }
      await awardXp(uid, status === 'minimum' ? 10 : 15);
      await evaluateAchievements(uid);
    }

    // Adaptive routine checks (never mutate silently; create reviewable suggestion)
    if (status === 'irritated' && domain !== 'yoga') {
      await db.insert(routineFeedback).values({
        id: genId('rfb'),
        userId: uid,
        domain,
        feedbackType: 'irritation',
        message: `You reported irritation during your ${domain} routine on ${formatDate(date)}.`,
        suggestionText: `Pause newly added or irritating products and keep your routine simple (gentle cleanse + moisturizer). If irritation persists, consult a dermatologist.`,
        proposedChange: { action: 'switch_to_minimum_mode', domain },
        status: 'pending',
      });
    } else if (status === 'skipped' && domain === 'yoga') {
      const recent = await db
        .select()
        .from(routineLogs)
        .where(and(eq(routineLogs.userId, uid), eq(routineLogs.domain, 'yoga')))
        .orderBy(desc(routineLogs.date))
        .limit(5);
      const skips = recent.filter((r) => r.status === 'skipped').length;
      if (skips >= 2) {
        await db.insert(routineFeedback).values({
          id: genId('rfb'),
          userId: uid,
          domain: 'yoga',
          feedbackType: 'missed_pattern',
          message: `You skipped yoga ${skips} times recently.`,
          suggestionText: 'Switch upcoming sessions to a gentler 10-minute flow so consistency feels sustainable?',
          proposedChange: { action: 'shorten_yoga_sessions', targetMinutes: 10 },
          status: 'pending',
        });
      }
    }

    res.status(201).json({ log });
  } catch (err) {
    console.error('Log routine error:', err);
    res.status(500).json({ error: 'Failed to log routine.' });
  }
});

// ---------------------------------------------------------------------------
// Adaptive Suggestions (Approve / Dismiss — never silently rewrite routines)
// ---------------------------------------------------------------------------

router.post('/suggestions/:id/resolve', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const action = req.body?.decision === 'approve' ? 'approved' : 'dismissed';
    const [fb] = await db
      .select()
      .from(routineFeedback)
      .where(and(eq(routineFeedback.id, String(req.params['id'])), eq(routineFeedback.userId, uid)))
      .limit(1);
    if (!fb) {
      res.status(404).json({ error: 'Suggestion not found.' });
      return;
    }

    if (action === 'approved') {
      const change = (fb.proposedChange || {}) as Record<string, unknown>;
      if (change['action'] === 'shorten_yoga_sessions') {
        const mins = Math.max(5, Math.min(20, Math.round(Number(change['targetMinutes'] || 10))));
        await db
          .update(yogaSessions)
          .set({ durationMinutes: mins, updatedAt: new Date() })
          .where(eq(yogaSessions.userId, uid));
      } else if (change['action'] === 'pause_skincare_product' && typeof change['productId'] === 'string') {
        await db
          .update(skincareRoutines)
          .set({ isActive: false, updatedAt: new Date() })
          .where(and(eq(skincareRoutines.userId, uid), eq(skincareRoutines.productId, change['productId'])));
      } else if (change['action'] === 'rebuild_haircare_week') {
        const freq = Math.max(1, Math.min(7, Math.round(Number(change['washFrequencyPerWeek'] || 2))));
        await db.delete(haircareRoutines).where(eq(haircareRoutines.userId, uid));
        const starter = generateHaircareStarterWeek(freq);
        await db.insert(haircareRoutines).values(
          starter.map((s) => ({
            id: genId('hcr'),
            userId: uid,
            weekday: s.weekday,
            stepOrder: s.stepOrder,
            stepName: s.stepName,
            activityType: s.activityType,
            isMinimumStep: s.isMinimumStep,
            notes: s.notes,
          })),
        );
      }
    }

    const [updated] = await db
      .update(routineFeedback)
      .set({ status: action, resolvedAt: new Date() })
      .where(eq(routineFeedback.id, fb.id))
      .returning();
    res.json({ suggestion: updated });
  } catch (err) {
    console.error('Resolve routine suggestion error:', err);
    res.status(500).json({ error: 'Failed to resolve suggestion.' });
  }
});

// ---------------------------------------------------------------------------
// Templates & Smart Reminders (respecting quiet hours & dedupe)
// ---------------------------------------------------------------------------

router.post('/templates', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const name = str(req.body?.name, 140);
    const domain = ['skincare', 'haircare', 'yoga'].includes(req.body?.domain) ? req.body.domain : 'skincare';
    if (!name) {
      res.status(400).json({ error: 'Template name is required.' });
      return;
    }
    const [created] = await db
      .insert(routineTemplates)
      .values({
        id: genId('rtpl'),
        userId: uid,
        domain,
        name,
        description: str(req.body?.description, 400),
        payload: typeof req.body?.payload === 'object' && req.body.payload ? req.body.payload : {},
      })
      .returning();
    res.status(201).json({ template: created });
  } catch (err) {
    console.error('Create template error:', err);
    res.status(500).json({ error: 'Failed to save routine template.' });
  }
});

router.post('/reminders/check', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = todayStr();
    const localHHMM = /^\d{2}:\d{2}$/.test(String(req.body?.localTime || '')) ? String(req.body.localTime) : new Date().toTimeString().slice(0, 5);

    const [prefsRows, existingNotifs, todayLogs] = await Promise.all([
      db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, uid)).limit(1),
      db.select().from(notifications).where(eq(notifications.userId, uid)).orderBy(desc(notifications.createdAt)).limit(40),
      db.select().from(routineLogs).where(and(eq(routineLogs.userId, uid), eq(routineLogs.date, today))),
    ]);

    const prefs = prefsRows[0];
    if (prefs && isWithinQuietHours(localHHMM, prefs.quietHoursStart, prefs.quietHoursEnd)) {
      res.json({ created: [], skippedReason: 'quiet_hours' });
      return;
    }

    const enabled = new Set(prefs?.enabledCategories || ['Skincare', 'Haircare', 'Yoga', 'Morning skincare', 'Evening skincare', 'Hair wash', 'Wind-down']);
    const existingKeys = new Set(existingNotifs.map((n) => n.dedupeKey).filter(Boolean));
    const candidates: Array<{ category: string; title: string; body: string; dedupeKey: string }> = [];

    const hour = Number(localHHMM.slice(0, 2));
    if (hour >= 7 && hour < 11 && !todayLogs.some((l) => l.domain === 'skincare' && l.slot === 'morning')) {
      if (enabled.has('Morning skincare') || enabled.has('Skincare')) {
        candidates.push({
          category: 'Morning skincare',
          title: 'Morning skincare check-in',
          body: 'Full routine or quick minimum mode (cleanser + sunscreen) both count.',
          dedupeKey: `routine_skincare_am_${today}`,
        });
      }
    }
    if (hour >= 20 && hour < 23 && !todayLogs.some((l) => l.domain === 'skincare' && l.slot === 'evening')) {
      if (enabled.has('Evening skincare') || enabled.has('Skincare')) {
        candidates.push({
          category: 'Evening skincare',
          title: 'Evening skincare reminder',
          body: 'Take 2 minutes to wash off sunscreen and moisturize.',
          dedupeKey: `routine_skincare_pm_${today}`,
        });
      }
    }
    if (hour >= 7 && hour < 20 && !todayLogs.some((l) => l.domain === 'yoga')) {
      if (enabled.has('Yoga')) {
        candidates.push({
          category: 'Yoga',
          title: 'Daily yoga flow',
          body: 'Short on time? A 7-minute minimum session keeps momentum going.',
          dedupeKey: `routine_yoga_${today}`,
        });
      }
    }

    const created = [];
    for (const c of candidates) {
      if (existingKeys.has(c.dedupeKey)) continue;
      const [row] = await db
        .insert(notifications)
        .values({
          id: genId('ntf'),
          userId: uid,
          title: c.title,
          body: c.body,
          category: c.category,
          dedupeKey: c.dedupeKey,
        })
        .returning();
      created.push(row);
    }
    res.json({ created });
  } catch (err) {
    console.error('Routine reminder check error:', err);
    res.status(500).json({ error: 'Failed to check routine reminders.' });
  }
});

export default router;
