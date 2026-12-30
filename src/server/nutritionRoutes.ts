import crypto from 'crypto';
import * as XLSX from 'xlsx';
import { Router } from 'express';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  foodItems,
  foodNutrients,
  hydrationLogs,
  importedFiles,
  mealLogItems,
  mealLogs,
  mealPlanItems,
  mealPlans,
  messMenuItems,
  messMenus,
  notificationPreferences,
  notifications,
  nutritionProfiles,
  nutritionalTargets,
  savedMeals,
  servingSizes,
  skippedMeals,
  weightLogs,
} from '../db/schema.ts';
import { calculateSafeNutritionTarget, ensureFoodCatalogSeeded } from '../db/seedNutrition.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { aiProvider, AiServiceError } from './aiProvider.ts';
import { formatDate } from '../lib/dateTimeFormat.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const MEAL_TYPES = ['breakfast', 'lunch', 'evening_snacks', 'dinner'] as const;
const SKIP_REASONS = ['busy', 'not_hungry', 'food_unavailable', 'ate_earlier', 'unwell', 'other'] as const;

function str(v: unknown, max = 500): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function validDate(v: unknown): string {
  const s = typeof v === 'string' ? v.trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : new Date().toISOString().slice(0, 10);
}

function sendErr(res: { status: (c: number) => { json: (b: unknown) => void } }, label: string, err: unknown) {
  if (err instanceof AiServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  console.error(`${label}:`, err);
  res.status(500).json({ error: `${label}. Please try again.` });
}

function findActiveMenuForDate<T extends { startDate: string; endDate: string | null; isActive: boolean; isRecurringWeekly: boolean }>(
  menus: T[],
  date: string,
): T | null {
  const active = menus.filter((m) => m.isActive);
  const matching = active.filter((m) => {
    if (m.startDate > date) return false;
    if (m.endDate && m.endDate < date) return false;
    if (!m.isRecurringWeekly && m.endDate) return date >= m.startDate && date <= m.endDate;
    return true;
  });
  return matching.sort((a, b) => (a.startDate < b.startDate ? 1 : -1))[0] ?? active[0] ?? null;
}

/**
 * Helper: load user foods + global seeded foods with nutrients and serving conversions.
 */
async function loadFoodsWithMeta(uid: string) {
  await ensureFoodCatalogSeeded();
  const [items, nutrients, servings] = await Promise.all([
    db
      .select()
      .from(foodItems)
      .where(or(isNull(foodItems.userId), eq(foodItems.userId, uid)))
      .orderBy(asc(foodItems.name)),
    db.select().from(foodNutrients),
    db
      .select()
      .from(servingSizes)
      .where(or(isNull(servingSizes.userId), eq(servingSizes.userId, uid))),
  ]);
  const nutMap = new Map(nutrients.map((n) => [n.foodItemId, n]));
  const srvMap = new Map<string, typeof servings>();
  for (const s of servings) {
    const arr = srvMap.get(s.foodItemId) ?? [];
    arr.push(s);
    srvMap.set(s.foodItemId, arr);
  }
  return items.map((item) => ({
    ...item,
    nutrients: nutMap.get(item.id) ?? null,
    servingSizes: srvMap.get(item.id) ?? [],
  }));
}

/**
 * Helper: compute meal totals safely from line items.
 */
function sumMealItems(
  items: Array<{
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fibreG: number;
  }>,
) {
  return {
    totalCaloriesKcal: +items.reduce((a, i) => a + i.caloriesKcal, 0).toFixed(1),
    totalProteinG: +items.reduce((a, i) => a + i.proteinG, 0).toFixed(1),
    totalCarbsG: +items.reduce((a, i) => a + i.carbsG, 0).toFixed(1),
    totalFatG: +items.reduce((a, i) => a + i.fatG, 0).toFixed(1),
    totalFibreG: +items.reduce((a, i) => a + i.fibreG, 0).toFixed(1),
  };
}

// ---------------------------------------------------------------------------
// BOOTSTRAP / SUMMARY FOR DASHBOARD, HEALTH & ANALYTICS
// ---------------------------------------------------------------------------

router.get('/bootstrap', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = validDate(req.query['date']);
    await ensureFoodCatalogSeeded();

    const [
      profRows,
      targetRows,
      weightRows,
      menus,
      menuItems,
      logs,
      logItems,
      skips,
      hydrations,
      savedMealRows,
      planRows,
      foods,
    ] = await Promise.all([
      db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, uid)).limit(1),
      db
        .select()
        .from(nutritionalTargets)
        .where(and(eq(nutritionalTargets.userId, uid), eq(nutritionalTargets.isActive, true)))
        .orderBy(desc(nutritionalTargets.createdAt))
        .limit(1),
      db.select().from(weightLogs).where(eq(weightLogs.userId, uid)).orderBy(asc(weightLogs.date)),
      db.select().from(messMenus).where(eq(messMenus.userId, uid)).orderBy(desc(messMenus.startDate)),
      db.select().from(messMenuItems).where(eq(messMenuItems.userId, uid)).orderBy(asc(messMenuItems.weekday), asc(messMenuItems.sortOrder)),
      db.select().from(mealLogs).where(eq(mealLogs.userId, uid)).orderBy(desc(mealLogs.date), asc(mealLogs.createdAt)),
      db.select().from(mealLogItems).where(eq(mealLogItems.userId, uid)),
      db.select().from(skippedMeals).where(eq(skippedMeals.userId, uid)).orderBy(desc(skippedMeals.date)),
      db.select().from(hydrationLogs).where(eq(hydrationLogs.userId, uid)).orderBy(desc(hydrationLogs.date), desc(hydrationLogs.createdAt)),
      db.select().from(savedMeals).where(eq(savedMeals.userId, uid)).orderBy(desc(savedMeals.useCount)),
      db.select().from(mealPlans).where(and(eq(mealPlans.userId, uid), eq(mealPlans.date, date))).limit(1),
      loadFoodsWithMeta(uid),
    ]);

    let planItems: Array<typeof mealPlanItems.$inferSelect> = [];
    if (planRows[0]) {
      planItems = await db.select().from(mealPlanItems).where(eq(mealPlanItems.planId, planRows[0].id));
    }

    const logItemMap = new Map<string, Array<typeof mealLogItems.$inferSelect>>();
    for (const item of logItems) {
      const arr = logItemMap.get(item.mealLogId) ?? [];
      arr.push(item);
      logItemMap.set(item.mealLogId, arr);
    }

    const latestWeightKg = weightRows.length ? Number(weightRows[weightRows.length - 1].weightKg) : null;
    const activeMenu = findActiveMenuForDate(menus, date);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();

    res.json({
      date,
      profile: profRows[0] ?? null,
      target: targetRows[0] ?? null,
      latestWeightKg,
      weightLogs: weightRows,
      messMenus: menus,
      messMenuItems: menuItems,
      activeMenuId: activeMenu?.id ?? null,
      activeMenuTodayItems: activeMenu ? menuItems.filter((i) => i.menuId === activeMenu.id && i.weekday === weekday && i.isAvailable) : [],
      mealLogs: logs.map((l) => ({ ...l, items: logItemMap.get(l.id) ?? [] })),
      skippedMeals: skips,
      hydrationLogs: hydrations,
      savedMeals: savedMealRows,
      todayPlan: planRows[0] ? { ...planRows[0], items: planItems } : null,
      foods,
    });
  } catch (err) {
    sendErr(res, 'Failed to load nutrition workspace', err);
  }
});

// Lightweight summary for Health Overview card
router.get('/summary', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = validDate(req.query['date']);
    const [targetRows, logs, hydrations, skips] = await Promise.all([
      db
        .select()
        .from(nutritionalTargets)
        .where(and(eq(nutritionalTargets.userId, uid), eq(nutritionalTargets.isActive, true)))
        .orderBy(desc(nutritionalTargets.createdAt))
        .limit(1),
      db.select().from(mealLogs).where(and(eq(mealLogs.userId, uid), eq(mealLogs.date, date))),
      db.select().from(hydrationLogs).where(and(eq(hydrationLogs.userId, uid), eq(hydrationLogs.date, date))),
      db.select().from(skippedMeals).where(and(eq(skippedMeals.userId, uid), eq(skippedMeals.date, date))),
    ]);

    res.json({
      date,
      caloriesConsumed: +logs.reduce((a, l) => a + Number(l.totalCaloriesKcal), 0).toFixed(0),
      proteinConsumed: +logs.reduce((a, l) => a + Number(l.totalProteinG), 0).toFixed(1),
      waterMl: hydrations.reduce((a, h) => a + h.amountMl, 0),
      mealsLoggedCount: new Set(logs.map((l) => l.mealType)).size,
      skippedCount: skips.length,
      target: targetRows[0] ?? null,
    });
  } catch (err) {
    sendErr(res, 'Failed to load nutrition summary', err);
  }
});

// ---------------------------------------------------------------------------
// NUTRITION PROFILE & SAFE PERSONALIZED TARGETS (reuses weight_logs)
// ---------------------------------------------------------------------------

router.put('/profile', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const age = req.body?.age ? Math.max(13, Math.min(100, Math.round(Number(req.body.age)))) : null;
    const sex = ['female', 'male', 'other'].includes(req.body?.sex) ? String(req.body.sex) : null;
    const heightCm = req.body?.heightCm ? Number(req.body.heightCm).toFixed(1) : null;
    const targetWeightKg = req.body?.targetWeightKg ? Number(req.body.targetWeightKg).toFixed(2) : null;
    const dietaryPreference = ['vegetarian', 'eggetarian', 'non_vegetarian', 'vegan', 'jain', 'unspecified'].includes(req.body?.dietaryPreference)
      ? String(req.body.dietaryPreference)
      : 'unspecified';
    const activityLevel = ['sedentary', 'lightly_active', 'moderately_active', 'very_active', 'unspecified'].includes(req.body?.activityLevel)
      ? String(req.body.activityLevel)
      : 'unspecified';
    const goalPace = ['maintenance', 'gentle', 'steady'].includes(req.body?.goalPace) ? String(req.body.goalPace) : 'gentle';
    const cleanArr = (val: unknown) => (Array.isArray(val) ? val.map((x) => str(x, 60)).filter(Boolean).slice(0, 20) : []);

    const [existing] = await db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, uid)).limit(1);
    const values = {
      userId: uid,
      age,
      sex,
      heightCm,
      targetWeightKg,
      dietaryPreference,
      activityLevel,
      exerciseFrequency: str(req.body?.exerciseFrequency, 120),
      allergies: cleanArr(req.body?.allergies),
      intolerances: cleanArr(req.body?.intolerances),
      restrictions: cleanArr(req.body?.restrictions),
      goalPace,
      notes: str(req.body?.notes, 1000),
      updatedAt: new Date(),
    };

    const [saved] = existing
      ? await db.update(nutritionProfiles).set(values).where(eq(nutritionProfiles.userId, uid)).returning()
      : await db.insert(nutritionProfiles).values(values).returning();

    res.json({ profile: saved });
  } catch (err) {
    sendErr(res, 'Failed to save nutrition profile', err);
  }
});

router.post('/targets/calculate', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [prof] = await db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, uid)).limit(1);
    const weightRows = await db.select().from(weightLogs).where(eq(weightLogs.userId, uid)).orderBy(desc(weightLogs.date)).limit(1);
    const currentWeightKg = weightRows[0] ? Number(weightRows[0].weightKg) : null;

    if (!prof) {
      res.status(400).json({
        ready: false,
        missingFields: ['age', 'height', 'activity level', ...(currentWeightKg ? [] : ['current weight (from Weight tracker)'])],
        error: 'Complete your nutrition profile first before generating personalized estimates.',
      });
      return;
    }

    const result = calculateSafeNutritionTarget({
      age: prof.age,
      sex: prof.sex,
      heightCm: prof.heightCm ? Number(prof.heightCm) : null,
      currentWeightKg,
      targetWeightKg: prof.targetWeightKg ? Number(prof.targetWeightKg) : null,
      activityLevel: prof.activityLevel,
      goalPace: prof.goalPace,
    });

    if (!result.ready || !result.target) {
      res.status(400).json({
        ready: false,
        missingFields: result.missingFields,
        error: `Please provide: ${result.missingFields.join(', ')}.`,
      });
      return;
    }

    await db.update(nutritionalTargets).set({ isActive: false, updatedAt: new Date() }).where(eq(nutritionalTargets.userId, uid));
    const [created] = await db
      .insert(nutritionalTargets)
      .values({
        id: genId('ntg'),
        userId: uid,
        isActive: true,
        source: 'calculated',
        caloriesKcal: result.target.caloriesKcal,
        proteinG: result.target.proteinG.toFixed(1),
        carbsG: result.target.carbsG.toFixed(1),
        fatG: result.target.fatG.toFixed(1),
        fibreG: result.target.fibreG.toFixed(1),
        waterMl: result.target.waterMl,
        bmrEstimate: result.target.bmrEstimate,
        tdeeEstimate: result.target.tdeeEstimate,
        rationale: result.target.rationale,
        effectiveFrom: new Date().toISOString().slice(0, 10),
      })
      .returning();

    res.json({ ready: true, target: created });
  } catch (err) {
    sendErr(res, 'Failed to calculate nutritional targets', err);
  }
});

router.put('/targets', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const calories = req.body?.caloriesKcal ? Math.max(1200, Math.min(5000, Math.round(Number(req.body.caloriesKcal)))) : null;
    const waterMl = Math.max(1000, Math.min(6000, Math.round(num(req.body?.waterMl, 2500))));
    await db.update(nutritionalTargets).set({ isActive: false, updatedAt: new Date() }).where(eq(nutritionalTargets.userId, uid));
    const [created] = await db
      .insert(nutritionalTargets)
      .values({
        id: genId('ntg'),
        userId: uid,
        isActive: true,
        source: 'user_entered',
        caloriesKcal: calories,
        proteinG: req.body?.proteinG ? num(req.body.proteinG).toFixed(1) : null,
        carbsG: req.body?.carbsG ? num(req.body.carbsG).toFixed(1) : null,
        fatG: req.body?.fatG ? num(req.body.fatG).toFixed(1) : null,
        fibreG: req.body?.fibreG ? num(req.body.fibreG).toFixed(1) : null,
        waterMl,
        rationale: 'Custom targets entered directly by you.',
        effectiveFrom: new Date().toISOString().slice(0, 10),
      })
      .returning();
    res.json({ target: created });
  } catch (err) {
    sendErr(res, 'Failed to save custom targets', err);
  }
});

// ---------------------------------------------------------------------------
// FOOD DATABASE & CUSTOM SERVING CONVERSIONS
// ---------------------------------------------------------------------------

router.get('/foods', async (req: AuthRequest, res) => {
  try {
    const q = str(req.query['q'], 120).toLowerCase();
    const all = await loadFoodsWithMeta(req.user!.uid);
    const filtered = q ? all.filter((f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)) : all;
    res.json({ foods: filtered });
  } catch (err) {
    sendErr(res, 'Failed to search foods', err);
  }
});

router.post('/foods', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const name = str(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Food name is required.' });
      return;
    }
    const foodId = genId('fd');
    const basisAmount = Math.max(1, num(req.body?.basisAmount, 100));
    const basisUnit = ['g', 'ml', 'serving'].includes(req.body?.basisUnit) ? String(req.body.basisUnit) : 'g';
    const defServingUnit = str(req.body?.defaultServingUnit, 30) || 'serving';
    const defEqVal = Math.max(1, num(req.body?.defaultEquivalentValue, basisAmount));
    const defEqUnit = req.body?.defaultEquivalentUnit === 'ml' ? 'ml' : 'g';

    const [item] = await db
      .insert(foodItems)
      .values({
        id: foodId,
        userId: uid,
        name,
        category: str(req.body?.category, 40) || 'dish',
        isVegetarian: req.body?.isVegetarian !== false,
        isGlobal: false,
        defaultServingSize: num(req.body?.defaultServingSize, 1).toFixed(2),
        defaultServingUnit: defServingUnit,
        defaultEquivalentValue: defEqVal.toFixed(2),
        defaultEquivalentUnit: defEqUnit,
        sourceLabel: ['verified', 'recipe_estimate', 'ai_estimate', 'user_entered'].includes(req.body?.sourceLabel)
          ? String(req.body.sourceLabel)
          : 'user_entered',
        sourceCitation: str(req.body?.sourceCitation, 240) || 'Added by user',
        confidence: ['high', 'medium', 'low'].includes(req.body?.confidence) ? String(req.body.confidence) : 'medium',
        notes: str(req.body?.notes, 500),
      })
      .returning();

    const [nut] = await db
      .insert(foodNutrients)
      .values({
        foodItemId: foodId,
        basisAmount: basisAmount.toFixed(2),
        basisUnit,
        caloriesKcal: Math.max(0, num(req.body?.caloriesKcal)).toFixed(2),
        proteinG: Math.max(0, num(req.body?.proteinG)).toFixed(2),
        carbsG: Math.max(0, num(req.body?.carbsG)).toFixed(2),
        fatG: Math.max(0, num(req.body?.fatG)).toFixed(2),
        saturatedFatG: req.body?.saturatedFatG !== undefined && req.body.saturatedFatG !== '' ? Math.max(0, num(req.body.saturatedFatG)).toFixed(2) : null,
        fibreG: Math.max(0, num(req.body?.fibreG)).toFixed(2),
        sugarG: req.body?.sugarG !== undefined && req.body.sugarG !== '' ? Math.max(0, num(req.body.sugarG)).toFixed(2) : null,
        sodiumMg: req.body?.sodiumMg !== undefined && req.body.sodiumMg !== '' ? Math.max(0, num(req.body.sodiumMg)).toFixed(1) : null,
      })
      .returning();

    const [srv] = await db
      .insert(servingSizes)
      .values({
        id: genId('srv'),
        foodItemId: foodId,
        userId: uid,
        unit: defServingUnit,
        label: str(req.body?.servingLabel, 80) || `1 ${defServingUnit} (${defEqVal} ${defEqUnit})`,
        equivalentValue: defEqVal.toFixed(2),
        equivalentUnit: defEqUnit,
        isDefault: true,
      })
      .returning();

    res.status(201).json({ food: { ...item, nutrients: nut, servingSizes: [srv] } });
  } catch (err) {
    sendErr(res, 'Failed to add food item', err);
  }
});

router.post('/foods/:id/servings', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const foodItemId = String(req.params['id']);
    const unit = str(req.body?.unit, 30) || 'bowl';
    const eqVal = num(req.body?.equivalentValue);
    if (eqVal <= 0) {
      res.status(400).json({ error: 'Serving equivalent weight/volume must be positive.' });
      return;
    }
    const eqUnit = req.body?.equivalentUnit === 'ml' ? 'ml' : 'g';
    const [created] = await db
      .insert(servingSizes)
      .values({
        id: genId('srv'),
        foodItemId,
        userId: uid,
        unit,
        label: str(req.body?.label, 100) || `1 ${unit} (${eqVal} ${eqUnit})`,
        equivalentValue: eqVal.toFixed(2),
        equivalentUnit: eqUnit,
        isDefault: Boolean(req.body?.isDefault),
      })
      .returning();
    res.status(201).json({ serving: created });
  } catch (err) {
    sendErr(res, 'Failed to add serving conversion', err);
  }
});

router.delete('/foods/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(foodItems)
      .where(and(eq(foodItems.id, String(req.params['id'])), eq(foodItems.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to delete custom food', err);
  }
});

// ---------------------------------------------------------------------------
// MESS MENUS & AI EXTRACTION (reuses imported_files)
// ---------------------------------------------------------------------------

const ALLOWED_MENU_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/csv',
  'text/plain',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

router.post('/mess-menus/extract', async (req: AuthRequest, res) => {
  try {
    const fileName = str(req.body?.fileName, 180) || 'mess-menu';
    const mimeType = str(req.body?.mimeType, 100).toLowerCase();
    const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : undefined;
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : undefined;

    if (!ALLOWED_MENU_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Supported formats: PDF, JPG, PNG, WebP, CSV, or plain text.' });
      return;
    }
    const approxSize = base64Data ? Math.floor((base64Data.length * 3) / 4) : (rawText?.length ?? 0);
    if (approxSize > 6 * 1024 * 1024) {
      res.status(400).json({ error: 'Menu file must be under 6 MB.' });
      return;
    }

    const isExcel =
      mimeType === 'application/vnd.ms-excel' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      /\.xlsx?$/i.test(fileName);

    let effectiveMimeType = mimeType;
    let effectiveRawText = rawText;
    let effectiveBase64 = base64Data;

    if (isExcel && base64Data) {
      try {
        const buffer = Buffer.from(base64Data, 'base64');
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        const sheetsText = workbook.SheetNames.slice(0, 4)
          .map((sheetName) => `--- Sheet: ${sheetName} ---\n${XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName])}`)
          .join('\n\n');
        if (!sheetsText.trim()) {
          res.status(400).json({ error: 'The uploaded Excel file appears to be empty.' });
          return;
        }
        effectiveMimeType = 'text/csv';
        effectiveRawText = sheetsText;
        effectiveBase64 = undefined;
      } catch {
        res.status(400).json({ error: 'Could not read that Excel file. Try saving it as CSV or PDF and uploading again.' });
        return;
      }
    }

    const result = await aiProvider.extractMessMenu({
      fileName,
      mimeType: effectiveMimeType,
      base64Data: effectiveBase64,
      rawText: effectiveRawText,
    });
    const [imp] = await db
      .insert(importedFiles)
      .values({
        id: genId('imp'),
        userId: req.user!.uid,
        fileName,
        mimeType,
        fileSizeBytes: approxSize,
        importType: 'mess_menu',
        extractedData: result.items,
        status: 'pending_review',
      })
      .returning();

    res.json({ importId: imp.id, items: result.items, notes: result.notes });
  } catch (err) {
    sendErr(res, 'Failed to extract mess menu', err);
  }
});

router.post('/mess-menus', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const name = str(req.body?.name, 160);
    const startDate = validDate(req.body?.startDate);
    const endDate = req.body?.endDate ? validDate(req.body.endDate) : null;
    const isRecurringWeekly = req.body?.isRecurringWeekly !== false;
    const replaceActive = Boolean(req.body?.replaceActive);
    const importId = str(req.body?.sourceImportId, 80) || null;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!name) {
      res.status(400).json({ error: 'Menu name is required.' });
      return;
    }

    if (replaceActive) {
      await db.update(messMenus).set({ isActive: false, updatedAt: new Date() }).where(eq(messMenus.userId, uid));
    }

    const [menu] = await db
      .insert(messMenus)
      .values({
        id: genId('mm'),
        userId: uid,
        name,
        startDate,
        endDate,
        isRecurringWeekly,
        isActive: true,
        sourceImportId: importId,
        notes: str(req.body?.notes, 500),
      })
      .returning();

    const createdItems = [];
    for (let i = 0; i < Math.min(rawItems.length, 300); i++) {
      const it = rawItems[i];
      const dishName = str(it?.dishName, 160);
      if (!dishName) continue;
      const weekday = Math.max(0, Math.min(6, Math.round(num(it?.weekday, 1))));
      const mealType = (MEAL_TYPES as readonly string[]).includes(it?.mealType) ? String(it.mealType) : 'lunch';
      const [row] = await db
        .insert(messMenuItems)
        .values({
          id: genId('mmi'),
          userId: uid,
          menuId: menu.id,
          weekday,
          mealType,
          dishName,
          foodItemId: it?.foodItemId ? str(it.foodItemId, 80) : null,
          servingInfo: str(it?.servingInfo, 160),
          alternatives: Array.isArray(it?.alternatives) ? it.alternatives.map((a: unknown) => str(a, 100)).filter(Boolean) : [],
          isAvailable: it?.isAvailable !== false,
          sortOrder: i,
        })
        .returning();
      createdItems.push(row);
    }

    if (importId) {
      await db
        .update(importedFiles)
        .set({ status: 'confirmed' })
        .where(and(eq(importedFiles.id, importId), eq(importedFiles.userId, uid)));
    }

    res.status(201).json({ menu, items: createdItems });
  } catch (err) {
    sendErr(res, 'Failed to save mess menu', err);
  }
});

router.patch('/mess-menus/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const menuId = String(req.params['id']);
    if (req.body?.isActive === true && req.body?.makeExclusive) {
      await db.update(messMenus).set({ isActive: false, updatedAt: new Date() }).where(eq(messMenus.userId, uid));
    }
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.name) update['name'] = str(req.body.name, 160);
    if (req.body?.startDate) update['startDate'] = validDate(req.body.startDate);
    if (req.body?.endDate !== undefined) update['endDate'] = req.body.endDate ? validDate(req.body.endDate) : null;
    if (typeof req.body?.isRecurringWeekly === 'boolean') update['isRecurringWeekly'] = req.body.isRecurringWeekly;
    if (typeof req.body?.isActive === 'boolean') update['isActive'] = req.body.isActive;
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 500);

    const [updated] = await db
      .update(messMenus)
      .set(update)
      .where(and(eq(messMenus.id, menuId), eq(messMenus.userId, uid)))
      .returning();
    res.json({ menu: updated });
  } catch (err) {
    sendErr(res, 'Failed to update mess menu', err);
  }
});

router.delete('/mess-menus/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(messMenus)
      .where(and(eq(messMenus.id, String(req.params['id'])), eq(messMenus.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to delete mess menu', err);
  }
});

router.post('/mess-menus/:menuId/items', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const menuId = String(req.params['menuId']);
    const dishName = str(req.body?.dishName, 160);
    if (!dishName) {
      res.status(400).json({ error: 'Dish name is required.' });
      return;
    }
    const [menu] = await db.select().from(messMenus).where(and(eq(messMenus.id, menuId), eq(messMenus.userId, uid))).limit(1);
    if (!menu) {
      res.status(404).json({ error: 'Mess menu not found.' });
      return;
    }
    const [item] = await db
      .insert(messMenuItems)
      .values({
        id: genId('mmi'),
        userId: uid,
        menuId,
        weekday: Math.max(0, Math.min(6, Math.round(num(req.body?.weekday, 1)))),
        mealType: (MEAL_TYPES as readonly string[]).includes(req.body?.mealType) ? String(req.body.mealType) : 'lunch',
        dishName,
        foodItemId: req.body?.foodItemId ? str(req.body.foodItemId, 80) : null,
        servingInfo: str(req.body?.servingInfo, 160),
        alternatives: Array.isArray(req.body?.alternatives) ? req.body.alternatives.map((a: unknown) => str(a, 100)).filter(Boolean) : [],
        isAvailable: req.body?.isAvailable !== false,
      })
      .returning();
    res.status(201).json({ item });
  } catch (err) {
    sendErr(res, 'Failed to add dish', err);
  }
});

router.patch('/mess-menu-items/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.dishName) update['dishName'] = str(req.body.dishName, 160);
    if (req.body?.servingInfo !== undefined) update['servingInfo'] = str(req.body.servingInfo, 160);
    if (Array.isArray(req.body?.alternatives)) {
      update['alternatives'] = req.body.alternatives.map((a: unknown) => str(a, 100)).filter(Boolean);
    }
    if (typeof req.body?.isAvailable === 'boolean') update['isAvailable'] = req.body.isAvailable;
    if (req.body?.foodItemId !== undefined) update['foodItemId'] = req.body.foodItemId ? str(req.body.foodItemId, 80) : null;
    const [updated] = await db
      .update(messMenuItems)
      .set(update)
      .where(and(eq(messMenuItems.id, String(req.params['id'])), eq(messMenuItems.userId, req.user!.uid)))
      .returning();
    res.json({ item: updated });
  } catch (err) {
    sendErr(res, 'Failed to update dish', err);
  }
});

router.delete('/mess-menu-items/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(messMenuItems)
      .where(and(eq(messMenuItems.id, String(req.params['id'])), eq(messMenuItems.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to delete dish', err);
  }
});

// ---------------------------------------------------------------------------
// MEAL LOGGING, NATURAL-LANGUAGE PARSE, SAVED MEALS & SKIPPED MEALS
// ---------------------------------------------------------------------------

router.post('/parse-meal', async (req: AuthRequest, res) => {
  try {
    const text = str(req.body?.text, 800);
    if (!text) {
      res.status(400).json({ error: 'Describe what you ate first.' });
      return;
    }
    const foods = await loadFoodsWithMeta(req.user!.uid);
    const catalogHints = foods.slice(0, 35).map((f) => `${f.name} (${f.defaultServingSize} ${f.defaultServingUnit} ~ ${f.defaultEquivalentValue}${f.defaultEquivalentUnit})`);
    const parsed = await aiProvider.parseNaturalMeal(text, catalogHints);
    res.json({ parsed });
  } catch (err) {
    sendErr(res, 'Could not parse meal description', err);
  }
});

router.post('/meals', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const logId = str(req.body?.id, 80) || genId('ml');
    const date = validDate(req.body?.date);
    const mealType = (MEAL_TYPES as readonly string[]).includes(req.body?.mealType) ? String(req.body.mealType) : 'lunch';
    const source = ['mess', 'outside', 'home', 'saved_meal'].includes(req.body?.source) ? String(req.body.source) : 'mess';
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Add at least one food item to log this meal.' });
      return;
    }

    const sanitizedItems: Array<{
      foodItemId: string | null;
      itemName: string;
      quantity: number;
      unit: string;
      gramsOrMl: number | null;
      caloriesKcal: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      fibreG: number;
      sugarG: number | null;
      sodiumMg: number | null;
      sourceLabel: string;
      confidence: string;
    }> = (rawItems as Array<Record<string, unknown>>).slice(0, 30).map((i) => ({
      foodItemId: i?.['foodItemId'] ? str(i['foodItemId'], 80) : null,
      itemName: str(i?.['itemName'], 160) || 'Food item',
      quantity: Math.max(0.05, num(i?.['quantity'], 1)),
      unit: str(i?.['unit'], 30) || 'serving',
      gramsOrMl: i?.['gramsOrMl'] !== undefined && i['gramsOrMl'] !== null ? Math.max(0, num(i['gramsOrMl'])) : null,
      caloriesKcal: Math.max(0, +num(i?.['caloriesKcal']).toFixed(1)),
      proteinG: Math.max(0, +num(i?.['proteinG']).toFixed(1)),
      carbsG: Math.max(0, +num(i?.['carbsG']).toFixed(1)),
      fatG: Math.max(0, +num(i?.['fatG']).toFixed(1)),
      fibreG: Math.max(0, +num(i?.['fibreG']).toFixed(1)),
      sugarG: i?.['sugarG'] !== undefined && i['sugarG'] !== null ? Math.max(0, +num(i['sugarG']).toFixed(1)) : null,
      sodiumMg: i?.['sodiumMg'] !== undefined && i['sodiumMg'] !== null ? Math.max(0, +num(i['sodiumMg']).toFixed(1)) : null,
      sourceLabel: ['verified', 'recipe_estimate', 'ai_estimate', 'user_entered'].includes(String(i?.['sourceLabel'] || ''))
        ? String(i['sourceLabel'])
        : 'recipe_estimate',
      confidence: ['high', 'medium', 'low'].includes(String(i?.['confidence'] || '')) ? String(i['confidence']) : 'medium',
    }));

    const totals = sumMealItems(sanitizedItems);
    const nowTime = str(req.body?.loggedAt, 10) || new Date().toTimeString().slice(0, 5);

    // Clear any skipped record for the same slot (user actually ate!)
    await db
      .delete(skippedMeals)
      .where(and(eq(skippedMeals.userId, uid), eq(skippedMeals.date, date), eq(skippedMeals.mealType, mealType)));

    // Idempotent upsert by stable client/server ID to avoid offline sync duplicates
    const [existing] = await db
      .select()
      .from(mealLogs)
      .where(and(eq(mealLogs.id, logId), eq(mealLogs.userId, uid)))
      .limit(1);

    let savedLog;
    if (existing) {
      [savedLog] = await db
        .update(mealLogs)
        .set({
          date,
          mealType,
          source,
          messMenuId: req.body?.messMenuId ? str(req.body.messMenuId, 80) : null,
          totalCaloriesKcal: totals.totalCaloriesKcal.toFixed(1),
          totalProteinG: totals.totalProteinG.toFixed(1),
          totalCarbsG: totals.totalCarbsG.toFixed(1),
          totalFatG: totals.totalFatG.toFixed(1),
          totalFibreG: totals.totalFibreG.toFixed(1),
          loggedAt: nowTime,
          notes: str(req.body?.notes, 500),
          clientUpdatedAt: str(req.body?.clientUpdatedAt, 50) || new Date().toISOString(),
          updatedAt: new Date(),
        })
        .where(eq(mealLogs.id, logId))
        .returning();
      await db.delete(mealLogItems).where(eq(mealLogItems.mealLogId, logId));
    } else {
      [savedLog] = await db
        .insert(mealLogs)
        .values({
          id: logId,
          userId: uid,
          date,
          mealType,
          source,
          messMenuId: req.body?.messMenuId ? str(req.body.messMenuId, 80) : null,
          totalCaloriesKcal: totals.totalCaloriesKcal.toFixed(1),
          totalProteinG: totals.totalProteinG.toFixed(1),
          totalCarbsG: totals.totalCarbsG.toFixed(1),
          totalFatG: totals.totalFatG.toFixed(1),
          totalFibreG: totals.totalFibreG.toFixed(1),
          loggedAt: nowTime,
          notes: str(req.body?.notes, 500),
          clientUpdatedAt: str(req.body?.clientUpdatedAt, 50) || new Date().toISOString(),
        })
        .returning();
    }

    const createdItems = await db
      .insert(mealLogItems)
      .values(
        sanitizedItems.map((it) => ({
          id: genId('mli'),
          userId: uid,
          mealLogId: savedLog.id,
          foodItemId: it.foodItemId,
          itemName: it.itemName,
          quantity: it.quantity.toFixed(2),
          unit: it.unit,
          gramsOrMl: it.gramsOrMl !== null ? it.gramsOrMl.toFixed(2) : null,
          caloriesKcal: it.caloriesKcal.toFixed(1),
          proteinG: it.proteinG.toFixed(1),
          carbsG: it.carbsG.toFixed(1),
          fatG: it.fatG.toFixed(1),
          fibreG: it.fibreG.toFixed(1),
          sugarG: it.sugarG !== null ? it.sugarG.toFixed(1) : null,
          sodiumMg: it.sodiumMg !== null ? it.sodiumMg.toFixed(1) : null,
          sourceLabel: it.sourceLabel,
          confidence: it.confidence,
        })),
      )
      .returning();

    res.status(201).json({ mealLog: { ...savedLog, items: createdItems } });
  } catch (err) {
    sendErr(res, 'Failed to log meal', err);
  }
});

router.delete('/meals/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(mealLogs)
      .where(and(eq(mealLogs.id, String(req.params['id'])), eq(mealLogs.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to delete meal log', err);
  }
});

// Skipped meals — strictly stored separately and NEVER rewarded with XP/achievements!
router.post('/skipped-meals', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = validDate(req.body?.date);
    const mealType = (MEAL_TYPES as readonly string[]).includes(req.body?.mealType) ? String(req.body.mealType) : 'lunch';
    const reason = (SKIP_REASONS as readonly string[]).includes(req.body?.reason) ? String(req.body.reason) : 'other';

    const [record] = await db
      .insert(skippedMeals)
      .values({
        id: str(req.body?.id, 80) || genId('skp'),
        userId: uid,
        date,
        mealType,
        reason,
        notes: str(req.body?.notes, 500),
      })
      .onConflictDoUpdate({
        target: [skippedMeals.userId, skippedMeals.date, skippedMeals.mealType],
        set: { reason, notes: str(req.body?.notes, 500), updatedAt: new Date() },
      })
      .returning();

    res.status(201).json({ skippedMeal: record });
  } catch (err) {
    sendErr(res, 'Failed to record skipped meal', err);
  }
});

router.delete('/skipped-meals/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(skippedMeals)
      .where(and(eq(skippedMeals.id, String(req.params['id'])), eq(skippedMeals.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to remove skipped meal record', err);
  }
});

// Saved favorite meals
router.post('/saved-meals', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const name = str(req.body?.name, 140);
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!name || rawItems.length === 0) {
      res.status(400).json({ error: 'Meal name and items are required.' });
      return;
    }
    const items = rawItems.slice(0, 25).map((i: Record<string, unknown>) => ({
      foodItemId: i?.['foodItemId'] ? str(i['foodItemId'], 80) : null,
      itemName: str(i?.['itemName'], 160) || 'Item',
      quantity: Math.max(0.05, num(i?.['quantity'], 1)),
      unit: str(i?.['unit'], 30) || 'serving',
      gramsOrMl: i?.['gramsOrMl'] !== undefined && i['gramsOrMl'] !== null ? num(i['gramsOrMl']) : null,
      caloriesKcal: Math.max(0, +num(i?.['caloriesKcal']).toFixed(1)),
      proteinG: Math.max(0, +num(i?.['proteinG']).toFixed(1)),
      carbsG: Math.max(0, +num(i?.['carbsG']).toFixed(1)),
      fatG: Math.max(0, +num(i?.['fatG']).toFixed(1)),
      fibreG: Math.max(0, +num(i?.['fibreG']).toFixed(1)),
      sourceLabel: str(i?.['sourceLabel'], 30) || 'recipe_estimate',
      confidence: str(i?.['confidence'], 20) || 'medium',
    }));
    const totals = sumMealItems(items);
    const [created] = await db
      .insert(savedMeals)
      .values({
        id: genId('svm'),
        userId: uid,
        name,
        defaultMealType: (MEAL_TYPES as readonly string[]).includes(req.body?.defaultMealType) ? String(req.body.defaultMealType) : 'lunch',
        items,
        totalCaloriesKcal: totals.totalCaloriesKcal.toFixed(1),
        totalProteinG: totals.totalProteinG.toFixed(1),
        totalCarbsG: totals.totalCarbsG.toFixed(1),
        totalFatG: totals.totalFatG.toFixed(1),
        totalFibreG: totals.totalFibreG.toFixed(1),
      })
      .returning();
    res.status(201).json({ savedMeal: created });
  } catch (err) {
    sendErr(res, 'Failed to save meal preset', err);
  }
});

router.delete('/saved-meals/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(savedMeals)
      .where(and(eq(savedMeals.id, String(req.params['id'])), eq(savedMeals.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to delete saved meal', err);
  }
});

// ---------------------------------------------------------------------------
// HYDRATION TRACKING (reuses notifications with dedupeKey & quiet hours)
// ---------------------------------------------------------------------------

router.post('/hydration', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const amountMl = Math.round(num(req.body?.amountMl));
    if (amountMl < 25 || amountMl > 3000) {
      res.status(400).json({ error: 'Enter a valid water amount between 25 ml and 3000 ml.' });
      return;
    }
    const logId = str(req.body?.id, 80) || genId('hyd');
    const date = validDate(req.body?.date);
    const [created] = await db
      .insert(hydrationLogs)
      .values({
        id: logId,
        userId: uid,
        date,
        amountMl,
        containerLabel: str(req.body?.containerLabel, 50) || 'Glass',
        loggedAt: str(req.body?.loggedAt, 10) || new Date().toTimeString().slice(0, 5),
        notes: str(req.body?.notes, 200),
      })
      .onConflictDoNothing()
      .returning();
    const row = created ?? (await db.select().from(hydrationLogs).where(eq(hydrationLogs.id, logId)).limit(1))[0];
    res.status(201).json({ log: row });
  } catch (err) {
    sendErr(res, 'Failed to log water intake', err);
  }
});

router.delete('/hydration/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(hydrationLogs)
      .where(and(eq(hydrationLogs.id, String(req.params['id'])), eq(hydrationLogs.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 'Failed to delete hydration log', err);
  }
});

// Schedule a deduped nutrition/hydration reminder honoring quiet hours
router.post('/reminders/check', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = validDate(req.body?.date);
    const [notifPref] = await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, uid)).limit(1);
    if (!notifPref) {
      res.json({ created: [] });
      return;
    }
    const enabled = (notifPref.enabledCategories as string[]) || [];
    const created = [];
    const nowTime = new Date().toTimeString().slice(0, 5);
    const inQuietHours =
      notifPref.quietHoursStart > notifPref.quietHoursEnd
        ? nowTime >= notifPref.quietHoursStart || nowTime <= notifPref.quietHoursEnd
        : nowTime >= notifPref.quietHoursStart && nowTime <= notifPref.quietHoursEnd;

    if (!inQuietHours && enabled.includes('Hydration')) {
      const todayWater = await db.select().from(hydrationLogs).where(and(eq(hydrationLogs.userId, uid), eq(hydrationLogs.date, date)));
      const totalMl = todayWater.reduce((a, w) => a + w.amountMl, 0);
      const dedupeKey = `hydration_${date}_${nowTime.slice(0, 2)}`;
      if (totalMl < 1000) {
        const exists = await db
          .select({ id: notifications.id })
          .from(notifications)
          .where(and(eq(notifications.userId, uid), eq(notifications.dedupeKey, dedupeKey)))
          .limit(1);
        if (exists.length === 0) {
          const [n] = await db
            .insert(notifications)
            .values({
              id: genId('ntf'),
              userId: uid,
              title: 'Hydration check-in',
              body: `You have logged ${totalMl} ml so far today. Have a glass of water when convenient.`,
              category: 'Hydration',
              dedupeKey,
            })
            .returning();
          created.push(n);
        }
      }
    }
    res.json({ created });
  } catch (err) {
    sendErr(res, 'Failed to check nutrition reminders', err);
  }
});

// ---------------------------------------------------------------------------
// MEAL PORTION RECOMMENDATIONS (from actual active mess menu + saved targets)
// ---------------------------------------------------------------------------

router.post('/recommendations', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = validDate(req.body?.date);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();

    const [profRows, targetRows, menus, menuItems, todayLogs] = await Promise.all([
      db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, uid)).limit(1),
      db
        .select()
        .from(nutritionalTargets)
        .where(and(eq(nutritionalTargets.userId, uid), eq(nutritionalTargets.isActive, true)))
        .limit(1),
      db.select().from(messMenus).where(eq(messMenus.userId, uid)),
      db.select().from(messMenuItems).where(eq(messMenuItems.userId, uid)),
      db.select().from(mealLogs).where(and(eq(mealLogs.userId, uid), eq(mealLogs.date, date))),
    ]);

    const activeMenu = findActiveMenuForDate(menus, date);
    const todayDishes = activeMenu
      ? menuItems.filter((i) => i.menuId === activeMenu.id && i.weekday === weekday && i.isAvailable)
      : [];

    if (!targetRows[0]) {
      res.status(400).json({ error: 'Set up your nutrition profile and targets first so portion suggestions match your real needs.' });
      return;
    }

    const rec = await aiProvider.suggestPortionsFromMenu({
      date,
      target: {
        caloriesKcal: targetRows[0].caloriesKcal,
        proteinG: targetRows[0].proteinG ? Number(targetRows[0].proteinG) : null,
        carbsG: targetRows[0].carbsG ? Number(targetRows[0].carbsG) : null,
        fatG: targetRows[0].fatG ? Number(targetRows[0].fatG) : null,
        fibreG: targetRows[0].fibreG ? Number(targetRows[0].fibreG) : null,
      },
      profile: profRows[0]
        ? {
            dietaryPreference: profRows[0].dietaryPreference,
            allergies: (profRows[0].allergies as string[]) || [],
            intolerances: (profRows[0].intolerances as string[]) || [],
            restrictions: (profRows[0].restrictions as string[]) || [],
          }
        : null,
      todayDishes: todayDishes.map((d) => ({
        mealType: d.mealType,
        dishName: d.dishName,
        servingInfo: d.servingInfo,
        alternatives: (d.alternatives as string[]) || [],
      })),
      consumedToday: {
        caloriesKcal: todayLogs.reduce((a, l) => a + Number(l.totalCaloriesKcal), 0),
        proteinG: todayLogs.reduce((a, l) => a + Number(l.totalProteinG), 0),
      },
    });

    // Save flexible plan into meal_plans / meal_plan_items
    const [existingPlan] = await db
      .select()
      .from(mealPlans)
      .where(and(eq(mealPlans.userId, uid), eq(mealPlans.date, date)))
      .limit(1);
    const planId = existingPlan?.id || genId('mpl');
    if (!existingPlan) {
      await db.insert(mealPlans).values({
        id: planId,
        userId: uid,
        date,
        menuId: activeMenu?.id ?? null,
        source: 'ai_suggestion',
        notes: rec.note,
      });
    } else {
      await db
        .update(mealPlans)
        .set({ menuId: activeMenu?.id ?? null, source: 'ai_suggestion', notes: rec.note, updatedAt: new Date() })
        .where(eq(mealPlans.id, planId));
      await db.delete(mealPlanItems).where(eq(mealPlanItems.planId, planId));
    }

    const flatItems = [];
    for (const meal of rec.meals) {
      for (const it of meal.items) {
        flatItems.push({
          id: genId('mpi'),
          userId: uid,
          planId,
          mealType: meal.mealType,
          itemName: str(it.itemName, 160),
          quantity: Math.max(0.25, num(it.quantity, 1)).toFixed(2),
          unit: str(it.unit, 30) || 'serving',
          caloriesKcal: Math.max(0, num(it.caloriesKcal)).toFixed(1),
          proteinG: Math.max(0, num(it.proteinG)).toFixed(1),
          carbsG: Math.max(0, num(it.carbsG)).toFixed(1),
          fatG: Math.max(0, num(it.fatG)).toFixed(1),
          fibreG: Math.max(0, num(it.fibreG)).toFixed(1),
          sourceLabel: 'ai_estimate',
          notes: str(it.note, 200),
        });
      }
    }
    if (flatItems.length > 0) {
      await db.insert(mealPlanItems).values(flatItems);
    }

    res.json({
      plan: { id: planId, date, notes: rec.note, items: flatItems },
      hasActiveMenu: todayDishes.length > 0,
    });
  } catch (err) {
    sendErr(res, 'Could not generate meal portion suggestions', err);
  }
});

// ---------------------------------------------------------------------------
// ANALYTICS AGGREGATION (strictly real logged records; no fake data)
// ---------------------------------------------------------------------------

router.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const days = Math.min(90, Math.max(7, Math.round(num(req.query['days'], 14))));
    const dateKeys: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dateKeys.push(d.toISOString().slice(0, 10));
    }
    const daySet = new Set(dateKeys);

    const [logs, skips, hydrations, weights] = await Promise.all([
      db.select().from(mealLogs).where(eq(mealLogs.userId, uid)),
      db.select().from(skippedMeals).where(eq(skippedMeals.userId, uid)),
      db.select().from(hydrationLogs).where(eq(hydrationLogs.userId, uid)),
      db.select().from(weightLogs).where(eq(weightLogs.userId, uid)).orderBy(asc(weightLogs.date)),
    ]);

    const weightMap = new Map(weights.map((w) => [w.date, Number(w.weightKg)]));
    const daily = dateKeys.map((date) => {
      const dLogs = logs.filter((l) => l.date === date);
      const dSkips = skips.filter((s) => s.date === date);
      const dHyd = hydrations.filter((h) => h.date === date);
      return {
        date,
        label: formatDate(date),
        calories: +dLogs.reduce((a, l) => a + Number(l.totalCaloriesKcal), 0).toFixed(0),
        protein: +dLogs.reduce((a, l) => a + Number(l.totalProteinG), 0).toFixed(1),
        carbs: +dLogs.reduce((a, l) => a + Number(l.totalCarbsG), 0).toFixed(1),
        fat: +dLogs.reduce((a, l) => a + Number(l.totalFatG), 0).toFixed(1),
        fibre: +dLogs.reduce((a, l) => a + Number(l.totalFibreG), 0).toFixed(1),
        waterMl: dHyd.reduce((a, h) => a + h.amountMl, 0),
        mealsLogged: new Set(dLogs.map((l) => l.mealType)).size,
        outsideCount: dLogs.filter((l) => l.source === 'outside').length,
        messCount: dLogs.filter((l) => l.source === 'mess').length,
        skippedCount: dSkips.length,
        weightKg: weightMap.get(date) ?? null,
      };
    });

    const recentLogs = logs.filter((l) => daySet.has(l.date));
    const loggedDays = daily.filter((d) => d.mealsLogged > 0);
    const divisor = loggedDays.length || 1;
    const avgCalories = loggedDays.length ? Math.round(loggedDays.reduce((a, d) => a + d.calories, 0) / divisor) : 0;
    const avgProtein = loggedDays.length ? +(loggedDays.reduce((a, d) => a + d.protein, 0) / divisor).toFixed(1) : 0;
    const avgFibre = loggedDays.length ? +(loggedDays.reduce((a, d) => a + d.fibre, 0) / divisor).toFixed(1) : 0;
    const avgWaterMl = daily.filter((d) => d.waterMl > 0).length
      ? Math.round(daily.filter((d) => d.waterMl > 0).reduce((a, d) => a + d.waterMl, 0) / daily.filter((d) => d.waterMl > 0).length)
      : 0;

    res.json({
      days,
      daily,
      summary: {
        loggedDaysCount: loggedDays.length,
        avgCalories,
        avgProtein,
        avgFibre,
        avgWaterMl,
        totalMealsLogged: recentLogs.length,
        outsideMealsCount: recentLogs.filter((l) => l.source === 'outside').length,
        skippedMealsCount: skips.filter((s) => daySet.has(s.date)).length,
        mealConsistencyPct: Math.round((loggedDays.length / days) * 100),
      },
    });
  } catch (err) {
    sendErr(res, 'Failed to load nutrition analytics', err);
  }
});

// Export user's own nutrition records
router.get('/export', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [p, t, mm, mmi, ml, mli, sm, h, svm] = await Promise.all([
      db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, uid)),
      db.select().from(nutritionalTargets).where(eq(nutritionalTargets.userId, uid)),
      db.select().from(messMenus).where(eq(messMenus.userId, uid)),
      db.select().from(messMenuItems).where(eq(messMenuItems.userId, uid)),
      db.select().from(mealLogs).where(eq(mealLogs.userId, uid)),
      db.select().from(mealLogItems).where(eq(mealLogItems.userId, uid)),
      db.select().from(skippedMeals).where(eq(skippedMeals.userId, uid)),
      db.select().from(hydrationLogs).where(eq(hydrationLogs.userId, uid)),
      db.select().from(savedMeals).where(eq(savedMeals.userId, uid)),
    ]);
    res.setHeader('Content-Disposition', 'attachment; filename="lifeos-nutrition-export.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      nutritionProfile: p[0] ?? null,
      nutritionalTargets: t,
      messMenus: mm,
      messMenuItems: mmi,
      mealLogs: ml,
      mealLogItems: mli,
      skippedMeals: sm,
      hydrationLogs: h,
      savedMeals: svm,
    });
  } catch (err) {
    sendErr(res, 'Failed to export nutrition data', err);
  }
});

// Keep imported helper reference check clean
void inArray;

export default router;
