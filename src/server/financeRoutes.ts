import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  calendarEvents,
  financeBudgets,
  financeCollegeExpenses,
  financeInvestments,
  financeLargePurchases,
  financeLiabilities,
  financeMonthlySavingsLogs,
  financeNetWorthSnapshots,
  financePreferences,
  financeSavingsContributions,
  financeSavingsGoals,
  financeTransactionSplits,
  financeTransactions,
  financeTravelExpenses,
  goals,
} from '../db/schema.ts';
import {
  DEFAULT_ALLOWANCE_BUDGETS,
  FINANCE_DEFAULT_CATEGORIES,
  HISTORICAL_COLLEGE_SEED,
  HISTORICAL_TRAVEL_SEED,
  INITIAL_MONTHLY_ALLOWANCE,
  INITIAL_MONTHLY_SAVINGS_TARGET,
  OVERALL_BUDGET_KEY,
  buildTransactionsCsv,
  computeBudgetUtilization,
  computeCollegeTotals,
  computeFinanceMonthSummary,
  computeFinanceObservations,
  computeNetWorth,
  getMonthLabel,
  getMonthRangeKeys,
  getPreviousMonthKey,
  isSafeHttpUrl,
  isTransferTransaction,
  parseCsvLine,
  suggestCategoryAndType,
  validateSplits,
  type TransactionSplitLite,
} from '../lib/financeHelpers.ts';
import { getTodayIsoIst, isValidIsoDateString } from '../lib/dateTimeFormat.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDateString, 'Invalid date');
const monthKeySchema = z.string().regex(/^\d{4}-\d{2}$/);
const positiveAmountSchema = z.coerce.number().finite().positive().max(100_000_000);
const nonNegAmountSchema = z.coerce.number().finite().min(0).max(100_000_000);
const safeUrlSchema = z
  .string()
  .max(500)
  .refine((v) => isSafeHttpUrl(v), 'Receipt URL must use http:// or https://')
  .optional()
  .default('');

const prefPatchSchema = z.object({
  defaultCurrency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  monthlySpendingLimit: nonNegAmountSchema.optional(),
  monthlyAllowance: nonNegAmountSchema.optional(),
  monthlySavingsTarget: nonNegAmountSchema.optional(),
  carryOverSavings: z.boolean().optional(),
  carryOverCategories: z.boolean().optional(),
  countInvestmentsAsSavings: z.boolean().optional(),
  lowBudgetWarnPct: z.coerce.number().int().min(50).max(99).optional(),
  customCategories: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  monthlyReviewDay: z.coerce.number().int().min(1).max(28).optional(),
});

const splitLineSchema = z.object({
  category: z.string().trim().min(1).max(60),
  subcategory: z.string().trim().max(60).optional().default(''),
  amount: positiveAmountSchema,
  classification: z.enum(['essential', 'discretionary']).optional().default('discretionary'),
  notes: z.string().max(400).optional().default(''),
});

const txCreateSchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: positiveAmountSchema,
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  category: z.string().trim().min(1).max(60),
  subcategory: z.string().trim().max(60).optional().default(''),
  classification: z.enum(['essential', 'discretionary', 'transfer']).optional().default('discretionary'),
  description: z.string().trim().min(1).max(240),
  originalDescription: z.string().max(240).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
  date: isoDateSchema,
  paymentMethod: z.string().trim().min(1).max(40).optional().default('UPI'),
  isRecurring: z.boolean().optional().default(false),
  recurrenceInterval: z.enum(['none', 'weekly', 'monthly', 'yearly']).optional().default('none'),
  accountTransfer: z.boolean().optional().default(false),
  needsReview: z.boolean().optional().default(false),
  receiptUrl: safeUrlSchema,
  sourceRef: z.string().max(80).optional().default('manual'),
  splits: z.array(splitLineSchema).optional(),
});

const txUpdateSchema = txCreateSchema.partial();

const budgetUpsertSchema = z.object({
  month: monthKeySchema,
  category: z.string().trim().min(1).max(60),
  limitAmount: nonNegAmountSchema,
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  notes: z.string().max(400).optional().default(''),
});

const savingsGoalCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  category: z.string().trim().min(1).max(60).optional().default('Custom'),
  targetAmount: positiveAmountSchema,
  currentAmount: nonNegAmountSchema.optional().default(0),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  targetDate: isoDateSchema.nullable().optional(),
  notes: z.string().max(1000).optional().default(''),
  syncToGoals: z.boolean().optional().default(true),
});

const savingsGoalUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  targetAmount: positiveAmountSchema.optional(),
  targetDate: isoDateSchema.nullable().optional(),
  notes: z.string().max(1000).optional(),
  status: z.enum(['active', 'completed', 'paused']).optional(),
});

const contribCreateSchema = z.object({
  amount: positiveAmountSchema,
  date: isoDateSchema,
  note: z.string().max(400).optional().default(''),
});

export async function ensurePreferencesAndSeed(uid: string, currentMonth: string) {
  let [prefs] = await db.select().from(financePreferences).where(eq(financePreferences.userId, uid)).limit(1);
  if (!prefs) {
    await db
      .insert(financePreferences)
      .values({
        userId: uid,
        defaultCurrency: 'INR',
        monthlySpendingLimit: String(INITIAL_MONTHLY_ALLOWANCE),
        monthlyAllowance: String(INITIAL_MONTHLY_ALLOWANCE),
        monthlySavingsTarget: String(INITIAL_MONTHLY_SAVINGS_TARGET),
      })
      .onConflictDoNothing();
    [prefs] = await db.select().from(financePreferences).where(eq(financePreferences.userId, uid)).limit(1);
  }

  if (prefs && !prefs.historicalSeeded) {
    await seedHistoricalFinanceData(uid, currentMonth);
    [prefs] = await db.select().from(financePreferences).where(eq(financePreferences.userId, uid)).limit(1);
  }

  return prefs;
}

export async function seedHistoricalFinanceData(uid: string, currentMonth: string) {
  // 1. Seed College Year 1 & Year 2 historical summary rows (idempotent via unique importHash)
  for (const row of HISTORICAL_COLLEGE_SEED) {
    const hash = crypto.createHash('sha256').update(`${uid}|${row.key}`).digest('hex').slice(0, 32);
    await db
      .insert(financeCollegeExpenses)
      .values({
        id: genId('fcol'),
        userId: uid,
        academicYear: row.academicYear,
        semester: row.semester,
        category: row.category,
        description: row.description,
        amount: row.amount === null ? null : String(row.amount),
        currency: 'INR',
        status: row.status,
        isTravelAggregate: row.isTravelAggregate,
        notes: row.notes,
        sourceRef: 'historical_seed_v1',
        importHash: hash,
      })
      .onConflictDoNothing();
  }

  // 2. Seed Hometown Flight Year 1 & Year 2 summary rows (idempotent via unique importHash)
  for (const row of HISTORICAL_TRAVEL_SEED) {
    const hash = crypto.createHash('sha256').update(`${uid}|${row.key}`).digest('hex').slice(0, 32);
    await db
      .insert(financeTravelExpenses)
      .values({
        id: genId('ftrv'),
        userId: uid,
        academicYear: row.academicYear,
        route: row.route,
        origin: row.origin,
        destination: row.destination,
        airline: row.airline,
        amount: String(row.amount),
        currency: 'INR',
        status: row.status,
        notes: row.notes,
        sourceRef: 'historical_seed_v1',
        importHash: hash,
      })
      .onConflictDoNothing();
  }

  // 3. Seed default ₹5,000 monthly budget rows if none exist yet for current month
  const existingBudgets = await db
    .select({ id: financeBudgets.id })
    .from(financeBudgets)
    .where(and(eq(financeBudgets.userId, uid), eq(financeBudgets.month, currentMonth)))
    .limit(1);

  if (existingBudgets.length === 0) {
    await db
      .insert(financeBudgets)
      .values({
        id: genId('fbg'),
        userId: uid,
        month: currentMonth,
        category: OVERALL_BUDGET_KEY,
        limitAmount: String(INITIAL_MONTHLY_ALLOWANCE),
        currency: 'INR',
        notes: 'Initial monthly allowance target',
      })
      .onConflictDoNothing();

    for (const item of DEFAULT_ALLOWANCE_BUDGETS) {
      await db
        .insert(financeBudgets)
        .values({
          id: genId('fbg'),
          userId: uid,
          month: currentMonth,
          category: item.category,
          limitAmount: String(item.limit),
          currency: 'INR',
          notes: item.notes,
        })
        .onConflictDoNothing();
    }
  }

  // 4. Mark preferences seeded & set initial allowance/target if still 0
  const [curPref] = await db.select().from(financePreferences).where(eq(financePreferences.userId, uid)).limit(1);
  const existingLimit = Number(curPref?.monthlySpendingLimit ?? 0);
  await db
    .update(financePreferences)
    .set({
      historicalSeeded: true,
      monthlyAllowance: Number(curPref?.monthlyAllowance ?? 0) > 0 ? curPref!.monthlyAllowance : String(INITIAL_MONTHLY_ALLOWANCE),
      monthlySpendingLimit: existingLimit > 0 ? curPref!.monthlySpendingLimit : String(INITIAL_MONTHLY_ALLOWANCE),
      monthlySavingsTarget: Number(curPref?.monthlySavingsTarget ?? 0) > 0 ? curPref!.monthlySavingsTarget : String(INITIAL_MONTHLY_SAVINGS_TARGET),
      updatedAt: new Date(),
    })
    .where(eq(financePreferences.userId, uid));
}

function buildSplitsMap(splits: Array<typeof financeTransactionSplits.$inferSelect>) {
  const map = new Map<string, TransactionSplitLite[]>();
  for (const s of splits) {
    const arr = map.get(s.transactionId) || [];
    arr.push({
      id: s.id,
      transactionId: s.transactionId,
      category: s.category,
      subcategory: s.subcategory,
      amount: s.amount,
      classification: s.classification,
      notes: s.notes,
    });
    map.set(s.transactionId, arr);
  }
  return map;
}

// POST /api/finance/seed-historical (idempotent)
router.post('/seed-historical', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const month = typeof req.body?.month === 'string' && /^\d{4}-\d{2}$/.test(req.body.month)
      ? req.body.month
      : getTodayIsoIst().slice(0, 7);
    await ensurePreferencesAndSeed(uid, month);
    await seedHistoricalFinanceData(uid, month);
    res.json({ ok: true });
  } catch (err) {
    console.error('[finance] POST /seed-historical error:', err);
    res.status(500).json({ error: 'Failed to seed initial finance records' });
  }
});

// GET /api/finance/overview?month=YYYY-MM
router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const todayIso = getTodayIsoIst();
    const rawMonth = typeof req.query['month'] === 'string' ? req.query['month'] : todayIso.slice(0, 7);
    const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : todayIso.slice(0, 7);

    const [prefs] = await Promise.all([ensurePreferencesAndSeed(uid, month)]);
    const [
      txs,
      allSplits,
      budgets,
      savingsGoals,
      contributions,
      monthlySavingsLogs,
      collegeExpenses,
      travelExpenses,
      investments,
      liabilities,
      netWorthSnapshots,
      largePurchases,
    ] = await Promise.all([
      db.select().from(financeTransactions).where(eq(financeTransactions.userId, uid)).orderBy(desc(financeTransactions.date), desc(financeTransactions.createdAt)),
      db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.userId, uid)),
      db.select().from(financeBudgets).where(eq(financeBudgets.userId, uid)),
      db.select().from(financeSavingsGoals).where(eq(financeSavingsGoals.userId, uid)).orderBy(desc(financeSavingsGoals.createdAt)),
      db.select().from(financeSavingsContributions).where(eq(financeSavingsContributions.userId, uid)).orderBy(desc(financeSavingsContributions.date)),
      db.select().from(financeMonthlySavingsLogs).where(eq(financeMonthlySavingsLogs.userId, uid)).orderBy(desc(financeMonthlySavingsLogs.month)),
      db.select().from(financeCollegeExpenses).where(eq(financeCollegeExpenses.userId, uid)).orderBy(financeCollegeExpenses.academicYear, financeCollegeExpenses.category),
      db.select().from(financeTravelExpenses).where(eq(financeTravelExpenses.userId, uid)).orderBy(desc(financeTravelExpenses.travelDate), financeTravelExpenses.academicYear),
      db.select().from(financeInvestments).where(eq(financeInvestments.userId, uid)).orderBy(desc(financeInvestments.currentValue)),
      db.select().from(financeLiabilities).where(eq(financeLiabilities.userId, uid)).orderBy(desc(financeLiabilities.amount)),
      db.select().from(financeNetWorthSnapshots).where(eq(financeNetWorthSnapshots.userId, uid)).orderBy(financeNetWorthSnapshots.date),
      db.select().from(financeLargePurchases).where(eq(financeLargePurchases.userId, uid)).orderBy(desc(financeLargePurchases.purchaseDate)),
    ]);

    const splitsByTx = buildSplitsMap(allSplits);
    const enrichedTxs = txs.map((t) => ({
      ...t,
      splits: splitsByTx.get(t.id) || [],
    }));

    const monthlyAllowance = Number(prefs?.monthlyAllowance ?? INITIAL_MONTHLY_ALLOWANCE) || INITIAL_MONTHLY_ALLOWANCE;
    const monthlySavingsTarget = Number(prefs?.monthlySavingsTarget ?? INITIAL_MONTHLY_SAVINGS_TARGET) || INITIAL_MONTHLY_SAVINGS_TARGET;
    const monthlySavingsRow = monthlySavingsLogs.find((r) => r.month === month);
    const goalContribsThisMonth = contributions
      .filter((c) => c.date.startsWith(`${month}-`))
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const actualSavingsSetAside = monthlySavingsRow ? Number(monthlySavingsRow.actualSetAside) || 0 : +goalContribsThisMonth.toFixed(2);
    const investmentContributionThisMonth = monthlySavingsRow ? Number(monthlySavingsRow.investmentContribution) || 0 : 0;
    const countedSavings = prefs?.countInvestmentsAsSavings
      ? actualSavingsSetAside + investmentContributionThisMonth
      : actualSavingsSetAside;

    const includedLargePurchasesMonth = largePurchases
      .filter((p) => p.includedInAllowance && p.purchaseDate.startsWith(`${month}-`))
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);

    const summary = computeFinanceMonthSummary(
      enrichedTxs,
      month,
      todayIso,
      splitsByTx,
      monthlyAllowance,
      monthlySavingsTarget,
      countedSavings,
      includedLargePurchasesMonth,
    );

    // Compute carry-over from previous month if enabled
    let carryOverAmount = 0;
    if (prefs?.carryOverSavings) {
      const prevMonth = getPreviousMonthKey(month);
      const prevOverall = budgets.find((b) => b.month === prevMonth && b.category === OVERALL_BUDGET_KEY);
      const prevLimit = prevOverall ? Number(prevOverall.limitAmount) || 0 : monthlyAllowance;
      if (prevLimit > 0) {
        const prevSpent = txs
          .filter((t) => t.type === 'expense' && !isTransferTransaction(t) && t.date.startsWith(`${prevMonth}-`))
          .reduce((s, t) => s + (Number(t.amount) || 0), 0);
        if (prevLimit > prevSpent) {
          carryOverAmount = +(prevLimit - prevSpent).toFixed(2);
        }
      }
    }

    const budgetUtilization = computeBudgetUtilization(
      enrichedTxs,
      budgets,
      month,
      prefs?.lowBudgetWarnPct ?? 80,
      monthlyAllowance,
      carryOverAmount,
      splitsByTx,
    );

    // 6-month trend ending at selected month
    const monthKeys = getMonthRangeKeys(month, 6);
    const monthlySeries = monthKeys.map((key) => {
      let inc = 0;
      let exp = 0;
      let count = 0;
      for (const t of txs) {
        if (!t.date.startsWith(`${key}-`) || isTransferTransaction(t)) continue;
        count += 1;
        const amt = Number(t.amount) || 0;
        if (t.type === 'income') inc += amt;
        else exp += amt;
      }
      const lpInc = largePurchases
        .filter((p) => p.includedInAllowance && p.purchaseDate.startsWith(`${key}-`))
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      exp += lpInc;
      const log = monthlySavingsLogs.find((r) => r.month === key);
      const actualSav = log
        ? Number(log.actualSetAside) || 0
        : contributions.filter((c) => c.date.startsWith(`${key}-`)).reduce((s, c) => s + (Number(c.amount) || 0), 0);
      return {
        month: key,
        label: getMonthLabel(key),
        income: +inc.toFixed(2),
        expense: +exp.toFixed(2),
        savings: +(inc - exp).toFixed(2),
        actualSavings: +actualSav.toFixed(2),
        allowance: monthlyAllowance,
        count,
      };
    });

    const contribByGoal = new Map<string, typeof contributions>();
    for (const c of contributions) {
      const list = contribByGoal.get(c.savingsGoalId) || [];
      list.push(c);
      contribByGoal.set(c.savingsGoalId, list);
    }

    const totalSavedInGoals = savingsGoals.reduce((s, g) => s + (Number(g.currentAmount) || 0), 0);
    const totalGoalTarget = savingsGoals.reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);

    const collegeTotals = computeCollegeTotals(collegeExpenses, travelExpenses);
    const netWorth = computeNetWorth(investments, liabilities);
    const observations = computeFinanceObservations({
      monthSummary: summary,
      budgets: budgetUtilization.categories,
      monthlySeries,
      currency: prefs?.defaultCurrency || 'INR',
    });

    const allCategories = Array.from(
      new Set([...FINANCE_DEFAULT_CATEGORIES, ...(prefs?.customCategories || [])]),
    );

    const largePurchaseTotal = largePurchases.reduce((s, p) => s + (Number(p.amount) || 0), 0);

    res.json({
      month,
      preferences: prefs,
      categories: allCategories,
      summary,
      carryOverAmount,
      budgetUtilization,
      monthlySeries,
      transactions: enrichedTxs,
      monthTransactions: enrichedTxs.filter((t) => t.date.startsWith(`${month}-`)),
      budgets: budgets.filter((b) => b.month === month),
      allBudgets: budgets,
      savingsGoals: savingsGoals.map((g) => ({
        ...g,
        contributions: contribByGoal.get(g.id) || [],
      })),
      savingsSummary: {
        totalSaved: +totalSavedInGoals.toFixed(2),
        totalTarget: +totalGoalTarget.toFixed(2),
        overallPct: totalGoalTarget > 0 ? Math.min(100, Math.round((totalSavedInGoals / totalGoalTarget) * 100)) : 0,
        activeCount: savingsGoals.filter((g) => g.status === 'active').length,
        plannedThisMonth: monthlySavingsRow ? Number(monthlySavingsRow.plannedAmount) || monthlySavingsTarget : monthlySavingsTarget,
        actualThisMonth: +actualSavingsSetAside.toFixed(2),
        investmentContributionThisMonth: +investmentContributionThisMonth.toFixed(2),
        goalContribsThisMonth: +goalContribsThisMonth.toFixed(2),
        hasExplicitMonthlyLog: Boolean(monthlySavingsRow),
        monthlyLogNotes: monthlySavingsRow?.notes || '',
      },
      monthlySavingsLogs,
      collegeExpenses,
      collegeTotals,
      travelExpenses,
      investments,
      liabilities,
      netWorth,
      netWorthSnapshots,
      largePurchases,
      largePurchaseTotal: +largePurchaseTotal.toFixed(2),
      observations,
      dataGaps: {
        historicalDailyExpensesMissing: txs.filter((t) => t.date >= '2025-08-01' && t.date <= '2026-12-31').length === 0,
        investmentsEmpty: investments.length === 0 && liabilities.length === 0,
        collegeNotRecordedCount: collegeTotals.totalNotRecorded,
      },
    });
  } catch (err) {
    console.error('[finance] GET /overview error:', err);
    res.status(500).json({ error: 'Failed to load finance overview' });
  }
});

// PATCH /api/finance/preferences
router.patch('/preferences', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = prefPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preferences payload', details: parsed.error.flatten() });
      return;
    }
    await ensurePreferencesAndSeed(uid, getTodayIsoIst().slice(0, 7));
    const updates: Partial<typeof financePreferences.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.defaultCurrency !== undefined) updates.defaultCurrency = parsed.data.defaultCurrency;
    if (parsed.data.monthlyAllowance !== undefined) {
      updates.monthlyAllowance = String(parsed.data.monthlyAllowance);
      updates.monthlySpendingLimit = String(parsed.data.monthlyAllowance);
    } else if (parsed.data.monthlySpendingLimit !== undefined) {
      updates.monthlySpendingLimit = String(parsed.data.monthlySpendingLimit);
      updates.monthlyAllowance = String(parsed.data.monthlySpendingLimit);
    }
    if (parsed.data.monthlySavingsTarget !== undefined) updates.monthlySavingsTarget = String(parsed.data.monthlySavingsTarget);
    if (parsed.data.carryOverSavings !== undefined) updates.carryOverSavings = parsed.data.carryOverSavings;
    if (parsed.data.carryOverCategories !== undefined) updates.carryOverCategories = parsed.data.carryOverCategories;
    if (parsed.data.countInvestmentsAsSavings !== undefined) updates.countInvestmentsAsSavings = parsed.data.countInvestmentsAsSavings;
    if (parsed.data.lowBudgetWarnPct !== undefined) updates.lowBudgetWarnPct = parsed.data.lowBudgetWarnPct;
    if (parsed.data.customCategories !== undefined) updates.customCategories = parsed.data.customCategories;
    if (parsed.data.monthlyReviewDay !== undefined) updates.monthlyReviewDay = parsed.data.monthlyReviewDay;

    const [row] = await db
      .update(financePreferences)
      .set(updates)
      .where(eq(financePreferences.userId, uid))
      .returning();
    res.json({ preferences: row });
  } catch (err) {
    console.error('[finance] PATCH /preferences error:', err);
    res.status(500).json({ error: 'Failed to update finance preferences' });
  }
});

// POST /api/finance/transactions
router.post('/transactions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = txCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transaction payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    if (d.splits && d.splits.length > 0) {
      const check = validateSplits(d.amount, d.splits);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    const prefs = await ensurePreferencesAndSeed(uid, d.date.slice(0, 7));
    const txId = genId('ftx');
    const isSplit = Boolean(d.splits && d.splits.length >= 2);

    await db.transaction(async (tx) => {
      await tx.insert(financeTransactions).values({
        id: txId,
        userId: uid,
        type: d.type,
        amount: d.amount.toFixed(2),
        currency: d.currency || prefs?.defaultCurrency || 'INR',
        category: d.category,
        subcategory: d.subcategory || '',
        classification: d.accountTransfer ? 'transfer' : d.classification,
        description: d.description,
        originalDescription: d.originalDescription || d.description,
        notes: d.notes || '',
        date: d.date,
        paymentMethod: d.paymentMethod || 'UPI',
        isRecurring: d.isRecurring,
        recurrenceInterval: d.isRecurring ? d.recurrenceInterval : 'none',
        isSplit,
        accountTransfer: d.accountTransfer,
        needsReview: d.needsReview,
        receiptUrl: d.receiptUrl || '',
        sourceRef: d.sourceRef || 'manual',
      });

      if (isSplit && d.splits) {
        for (const s of d.splits) {
          await tx.insert(financeTransactionSplits).values({
            id: genId('fspl'),
            userId: uid,
            transactionId: txId,
            category: s.category,
            subcategory: s.subcategory || '',
            amount: s.amount.toFixed(2),
            classification: s.classification,
            notes: s.notes || '',
          });
        }
      }
    });

    const [created] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, txId));
    const splits = isSplit
      ? await db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.transactionId, txId))
      : [];
    res.status(201).json({ transaction: { ...created, splits } });
  } catch (err) {
    console.error('[finance] POST /transactions error:', err);
    res.status(500).json({ error: 'Failed to create transaction' });
  }
});

// PATCH /api/finance/transactions/:id
router.patch('/transactions/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = txUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
      return;
    }

    const [existing] = await db
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }

    const d = parsed.data;
    const targetAmount = d.amount !== undefined ? d.amount : Number(existing.amount);
    if (d.splits && d.splits.length > 0) {
      const check = validateSplits(targetAmount, d.splits);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    await db.transaction(async (tx) => {
      const updates: Partial<typeof financeTransactions.$inferInsert> = { updatedAt: new Date() };
      if (d.type !== undefined) updates.type = d.type;
      if (d.amount !== undefined) updates.amount = d.amount.toFixed(2);
      if (d.currency !== undefined) updates.currency = d.currency;
      if (d.category !== undefined) updates.category = d.category;
      if (d.subcategory !== undefined) updates.subcategory = d.subcategory;
      if (d.classification !== undefined) updates.classification = d.classification;
      if (d.accountTransfer !== undefined) {
        updates.accountTransfer = d.accountTransfer;
        if (d.accountTransfer) updates.classification = 'transfer';
      }
      if (d.description !== undefined) updates.description = d.description;
      if (d.notes !== undefined) updates.notes = d.notes;
      if (d.date !== undefined) updates.date = d.date;
      if (d.paymentMethod !== undefined) updates.paymentMethod = d.paymentMethod;
      if (d.isRecurring !== undefined) updates.isRecurring = d.isRecurring;
      if (d.recurrenceInterval !== undefined) updates.recurrenceInterval = d.recurrenceInterval;
      if (d.needsReview !== undefined) updates.needsReview = d.needsReview;
      if (d.receiptUrl !== undefined) updates.receiptUrl = d.receiptUrl;

      if (d.splits !== undefined) {
        await tx.delete(financeTransactionSplits).where(and(eq(financeTransactionSplits.transactionId, id), eq(financeTransactionSplits.userId, uid)));
        if (d.splits.length >= 2) {
          updates.isSplit = true;
          for (const s of d.splits) {
            await tx.insert(financeTransactionSplits).values({
              id: genId('fspl'),
              userId: uid,
              transactionId: id,
              category: s.category,
              subcategory: s.subcategory || '',
              amount: s.amount.toFixed(2),
              classification: s.classification,
              notes: s.notes || '',
            });
          }
        } else {
          updates.isSplit = false;
        }
      }

      await tx
        .update(financeTransactions)
        .set(updates)
        .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, uid)));
    });

    const [updated] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, id));
    const splits = await db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.transactionId, id));
    res.json({ transaction: { ...updated, splits } });
  } catch (err) {
    console.error('[finance] PATCH /transactions/:id error:', err);
    res.status(500).json({ error: 'Failed to update transaction' });
  }
});

// PUT /api/finance/transactions/:id/splits
router.put('/transactions/:id/splits', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const bodySchema = z.object({ splits: z.array(splitLineSchema) });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid split lines payload', details: parsed.error.flatten() });
      return;
    }

    const [existing] = await db
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }

    if (parsed.data.splits.length > 0) {
      const check = validateSplits(Number(existing.amount), parsed.data.splits);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    await db.transaction(async (tx) => {
      await tx.delete(financeTransactionSplits).where(and(eq(financeTransactionSplits.transactionId, id), eq(financeTransactionSplits.userId, uid)));
      const hasSplits = parsed.data.splits.length >= 2;
      if (hasSplits) {
        for (const s of parsed.data.splits) {
          await tx.insert(financeTransactionSplits).values({
            id: genId('fspl'),
            userId: uid,
            transactionId: id,
            category: s.category,
            subcategory: s.subcategory || '',
            amount: s.amount.toFixed(2),
            classification: s.classification,
            notes: s.notes || '',
          });
        }
      }
      await tx
        .update(financeTransactions)
        .set({ isSplit: hasSplits, needsReview: false, updatedAt: new Date() })
        .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, uid)));
    });

    const splits = await db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.transactionId, id));
    res.json({ ok: true, isSplit: splits.length >= 2, splits });
  } catch (err) {
    console.error('[finance] PUT /transactions/:id/splits error:', err);
    res.status(500).json({ error: 'Failed to save split allocations' });
  }
});

// POST /api/finance/transactions/:id/duplicate
router.post('/transactions/:id/duplicate', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const [existing] = await db
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }

    const oldSplits = existing.isSplit
      ? await db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.transactionId, id))
      : [];
    const newId = genId('ftx');
    const newDate = typeof req.body?.date === 'string' && isValidIsoDateString(req.body.date) ? req.body.date : getTodayIsoIst();

    await db.transaction(async (tx) => {
      await tx.insert(financeTransactions).values({
        id: newId,
        userId: uid,
        type: existing.type,
        amount: existing.amount,
        currency: existing.currency,
        category: existing.category,
        subcategory: existing.subcategory,
        classification: existing.classification,
        description: existing.description,
        originalDescription: existing.originalDescription,
        notes: existing.notes,
        date: newDate,
        paymentMethod: existing.paymentMethod,
        isRecurring: existing.isRecurring,
        recurrenceInterval: existing.recurrenceInterval,
        isSplit: existing.isSplit && oldSplits.length >= 2,
        accountTransfer: existing.accountTransfer,
        needsReview: false,
        receiptUrl: '',
        sourceRef: 'duplicate',
      });
      for (const s of oldSplits) {
        await tx.insert(financeTransactionSplits).values({
          id: genId('fspl'),
          userId: uid,
          transactionId: newId,
          category: s.category,
          subcategory: s.subcategory,
          amount: s.amount,
          classification: s.classification,
          notes: s.notes,
        });
      }
    });

    const [dup] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, newId));
    const dupSplits = await db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.transactionId, newId));
    res.status(201).json({ transaction: { ...dup, splits: dupSplits } });
  } catch (err) {
    console.error('[finance] POST /transactions/:id/duplicate error:', err);
    res.status(500).json({ error: 'Failed to duplicate transaction' });
  }
});

// DELETE /api/finance/transactions/:id
router.delete('/transactions/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeTransactions)
      .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, uid)))
      .returning({ id: financeTransactions.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance] DELETE /transactions/:id error:', err);
    res.status(500).json({ error: 'Failed to delete transaction' });
  }
});

// POST /api/finance/transactions/import-csv
router.post('/transactions/import-csv', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const csv = typeof req.body?.csv === 'string' ? req.body.csv : '';
    if (!csv.trim()) {
      res.status(400).json({ error: 'CSV content is empty' });
      return;
    }
    if (csv.length > 500_000) {
      res.status(400).json({ error: 'CSV file is too large (max 500 KB)' });
      return;
    }

    const lines = csv
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      res.status(400).json({ error: 'CSV must include a header row and at least one transaction row' });
      return;
    }

    const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const findIdx = (names: string[]) => header.findIndex((h) => names.includes(h));

    const dateIdx = findIdx(['date', 'txdate', 'transactiondate']);
    const typeIdx = findIdx(['type', 'txtype', 'direction']);
    const amountIdx = findIdx(['amount', 'value', 'sum', 'debit']);
    const currencyIdx = findIdx(['currency']);
    const catIdx = findIdx(['category', 'cat']);
    const subcatIdx = findIdx(['subcategory', 'subcat']);
    const classIdx = findIdx(['classification', 'expensetype', 'kind']);
    const descIdx = findIdx(['description', 'desc', 'title', 'merchant', 'narration']);
    const methodIdx = findIdx(['paymentmethod', 'method', 'payment']);
    const recIdx = findIdx(['recurring', 'isrecurring']);
    const intervalIdx = findIdx(['recurrenceinterval', 'interval']);
    const notesIdx = findIdx(['notes', 'note', 'memo']);

    if (dateIdx < 0 || amountIdx < 0) {
      res.status(400).json({ error: 'CSV requires at least Date and Amount columns' });
      return;
    }

    const prefs = await ensurePreferencesAndSeed(uid, getTodayIsoIst().slice(0, 7));
    const defaultCurrency = prefs?.defaultCurrency || 'INR';

    let imported = 0;
    let skipped = 0;
    let flaggedForReview = 0;
    const errors: string[] = [];

    for (let i = 1; i < Math.min(lines.length, 1001); i += 1) {
      const cols = parseCsvLine(lines[i]);
      const rawDate = (cols[dateIdx] || '').trim();
      let isoDate = rawDate;
      const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(rawDate);
      if (dmy) isoDate = `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
      if (!isValidIsoDateString(isoDate)) {
        errors.push(`Row ${i + 1}: invalid date "${rawDate}"`);
        continue;
      }

      const rawAmount = Number((cols[amountIdx] || '').replace(/[₹$€£,\s]/g, ''));
      if (!Number.isFinite(rawAmount) || rawAmount === 0) {
        errors.push(`Row ${i + 1}: invalid amount`);
        continue;
      }
      const absAmount = Math.abs(rawAmount);
      const rawType = typeIdx >= 0 ? (cols[typeIdx] || '').toLowerCase() : rawAmount < 0 ? 'expense' : 'expense';
      const type: 'income' | 'expense' = rawType.includes('inc') || rawType.includes('credit') ? 'income' : 'expense';
      const rawDescription = (descIdx >= 0 ? cols[descIdx] : '') || 'Imported transaction';
      const description = rawDescription.slice(0, 240);

      const suggestion = suggestCategoryAndType(description);
      const explicitCat = catIdx >= 0 ? (cols[catIdx] || '').trim() : '';
      const category = (explicitCat || suggestion.category).slice(0, 60);
      const explicitClass = classIdx >= 0 ? (cols[classIdx] || '').toLowerCase() : '';
      const classification: 'essential' | 'discretionary' | 'transfer' =
        explicitClass === 'transfer'
          ? 'transfer'
          : explicitClass === 'essential'
            ? 'essential'
            : explicitClass === 'discretionary'
              ? 'discretionary'
              : suggestion.classification;
      const needsReview = !explicitCat ? suggestion.needsReview : suggestion.isLikelyMixed;

      const currencyRaw = currencyIdx >= 0 ? (cols[currencyIdx] || defaultCurrency).toUpperCase() : defaultCurrency;
      const currency = ['INR', 'USD', 'EUR', 'GBP'].includes(currencyRaw) ? currencyRaw : defaultCurrency;
      const paymentMethod = ((methodIdx >= 0 ? cols[methodIdx] : 'UPI') || 'UPI').slice(0, 40);
      const isRecurring = recIdx >= 0 && /^(yes|true|1)$/i.test(cols[recIdx] || '');
      const rawInt = intervalIdx >= 0 ? (cols[intervalIdx] || 'none').toLowerCase() : 'none';
      const recurrenceInterval = ['none', 'weekly', 'monthly', 'yearly'].includes(rawInt) ? rawInt : 'none';
      const notes = ((notesIdx >= 0 ? cols[notesIdx] : '') || '').slice(0, 1000);
      const subcategory = ((subcatIdx >= 0 ? cols[subcatIdx] : '') || '').slice(0, 60);

      const hash = crypto
        .createHash('sha256')
        .update(`${uid}|${isoDate}|${type}|${absAmount.toFixed(2)}|${description.toLowerCase()}`)
        .digest('hex')
        .slice(0, 32);

      const inserted = await db
        .insert(financeTransactions)
        .values({
          id: genId('ftx'),
          userId: uid,
          type,
          amount: absAmount.toFixed(2),
          currency,
          category,
          subcategory,
          classification,
          description,
          originalDescription: rawDescription.slice(0, 240),
          notes,
          date: isoDate,
          paymentMethod,
          isRecurring,
          recurrenceInterval: isRecurring ? recurrenceInterval : 'none',
          isSplit: false,
          accountTransfer: classification === 'transfer',
          needsReview,
          sourceRef: 'csv_import',
          importHash: hash,
        })
        .onConflictDoNothing()
        .returning({ id: financeTransactions.id });

      if (inserted.length > 0) {
        imported += 1;
        if (needsReview) flaggedForReview += 1;
      } else {
        skipped += 1;
      }
    }

    res.json({ imported, skipped, flaggedForReview, errors: errors.slice(0, 20) });
  } catch (err) {
    console.error('[finance] POST /transactions/import-csv error:', err);
    res.status(500).json({ error: 'Failed to import CSV' });
  }
});

// GET /api/finance/transactions/export-csv
router.get('/transactions/export-csv', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(financeTransactions)
      .where(eq(financeTransactions.userId, uid))
      .orderBy(desc(financeTransactions.date), desc(financeTransactions.createdAt));

    const csv = buildTransactionsCsv(rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lifeos-finance-transactions.csv"');
    res.send(csv);
  } catch (err) {
    console.error('[finance] GET /transactions/export-csv error:', err);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
});

// POST /api/finance/budgets
router.post('/budgets', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = budgetUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid budget payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const prefs = await ensurePreferencesAndSeed(uid, d.month);
    const currency = d.currency || prefs?.defaultCurrency || 'INR';

    const existing = await db
      .select()
      .from(financeBudgets)
      .where(and(eq(financeBudgets.userId, uid), eq(financeBudgets.month, d.month), eq(financeBudgets.category, d.category)))
      .limit(1);

    let row;
    if (existing[0]) {
      [row] = await db
        .update(financeBudgets)
        .set({ limitAmount: d.limitAmount.toFixed(2), currency, notes: d.notes || '', updatedAt: new Date() })
        .where(and(eq(financeBudgets.id, existing[0].id), eq(financeBudgets.userId, uid)))
        .returning();
    } else {
      [row] = await db
        .insert(financeBudgets)
        .values({
          id: genId('fbg'),
          userId: uid,
          month: d.month,
          category: d.category,
          limitAmount: d.limitAmount.toFixed(2),
          currency,
          notes: d.notes || '',
        })
        .returning();
    }

    if (d.category === OVERALL_BUDGET_KEY) {
      await db
        .update(financePreferences)
        .set({
          monthlyAllowance: d.limitAmount.toFixed(2),
          monthlySpendingLimit: d.limitAmount.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(financePreferences.userId, uid));
    }

    res.json({ budget: row });
  } catch (err) {
    console.error('[finance] POST /budgets error:', err);
    res.status(500).json({ error: 'Failed to save budget' });
  }
});

// POST /api/finance/budgets/seed-defaults
router.post('/budgets/seed-defaults', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const month = typeof req.body?.month === 'string' && /^\d{4}-\d{2}$/.test(req.body.month)
      ? req.body.month
      : getTodayIsoIst().slice(0, 7);
    const overwrite = Boolean(req.body?.overwrite);

    if (overwrite) {
      await db
        .delete(financeBudgets)
        .where(and(eq(financeBudgets.userId, uid), eq(financeBudgets.month, month)));
    }

    await db
      .insert(financeBudgets)
      .values({
        id: genId('fbg'),
        userId: uid,
        month,
        category: OVERALL_BUDGET_KEY,
        limitAmount: String(INITIAL_MONTHLY_ALLOWANCE),
        currency: 'INR',
        notes: 'Initial monthly allowance target',
      })
      .onConflictDoNothing();

    for (const item of DEFAULT_ALLOWANCE_BUDGETS) {
      await db
        .insert(financeBudgets)
        .values({
          id: genId('fbg'),
          userId: uid,
          month,
          category: item.category,
          limitAmount: String(item.limit),
          currency: 'INR',
          notes: item.notes,
        })
        .onConflictDoNothing();
    }

    const rows = await db
      .select()
      .from(financeBudgets)
      .where(and(eq(financeBudgets.userId, uid), eq(financeBudgets.month, month)));
    res.json({ ok: true, budgets: rows });
  } catch (err) {
    console.error('[finance] POST /budgets/seed-defaults error:', err);
    res.status(500).json({ error: 'Failed to apply default ₹5,000 allocation' });
  }
});

// DELETE /api/finance/budgets/:id
router.delete('/budgets/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeBudgets)
      .where(and(eq(financeBudgets.id, id), eq(financeBudgets.userId, uid)))
      .returning({ id: financeBudgets.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Budget not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance] DELETE /budgets/:id error:', err);
    res.status(500).json({ error: 'Failed to delete budget' });
  }
});

// POST /api/finance/savings-goals
router.post('/savings-goals', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = savingsGoalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid savings goal payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const prefs = await ensurePreferencesAndSeed(uid, getTodayIsoIst().slice(0, 7));
    const currency = d.currency || prefs?.defaultCurrency || 'INR';
    const progressPct = Math.min(100, Math.round((d.currentAmount / d.targetAmount) * 100));
    const savingsId = genId('fsg');
    let linkedGoalId: string | null = null;

    if (d.syncToGoals) {
      linkedGoalId = genId('goal');
      await db.insert(goals).values({
        id: linkedGoalId,
        userId: uid,
        title: `Save for ${d.title}`,
        category: 'Finance',
        priority: 'medium',
        targetDate: d.targetDate || null,
        targetValue: d.targetAmount.toFixed(2),
        currentValue: d.currentAmount.toFixed(2),
        unit: currency,
        progressPercent: progressPct,
        status: progressPct >= 100 ? 'completed' : 'active',
        description: `Savings goal target: ${d.targetAmount} ${currency}`,
      });
    }

    const [created] = await db
      .insert(financeSavingsGoals)
      .values({
        id: savingsId,
        userId: uid,
        goalId: linkedGoalId,
        title: d.title,
        category: d.category,
        targetAmount: d.targetAmount.toFixed(2),
        currentAmount: d.currentAmount.toFixed(2),
        currency,
        targetDate: d.targetDate || null,
        notes: d.notes || '',
        status: progressPct >= 100 ? 'completed' : 'active',
      })
      .returning();

    if (d.currentAmount > 0) {
      await db.insert(financeSavingsContributions).values({
        id: genId('fsc'),
        userId: uid,
        savingsGoalId: savingsId,
        amount: d.currentAmount.toFixed(2),
        date: getTodayIsoIst(),
        note: 'Initial balance',
      });
    }

    res.status(201).json({ savingsGoal: created });
  } catch (err) {
    console.error('[finance] POST /savings-goals error:', err);
    res.status(500).json({ error: 'Failed to create savings goal' });
  }
});

// PATCH /api/finance/savings-goals/:id
router.patch('/savings-goals/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = savingsGoalUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid savings goal update', details: parsed.error.flatten() });
      return;
    }

    const [existing] = await db
      .select()
      .from(financeSavingsGoals)
      .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Savings goal not found' });
      return;
    }

    const d = parsed.data;
    const newTarget = d.targetAmount ?? Number(existing.targetAmount);
    const current = Number(existing.currentAmount);
    const computedStatus = d.status ?? (current >= newTarget ? 'completed' : existing.status);

    const [updated] = await db
      .update(financeSavingsGoals)
      .set({
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.category !== undefined ? { category: d.category } : {}),
        ...(d.targetAmount !== undefined ? { targetAmount: d.targetAmount.toFixed(2) } : {}),
        ...(d.targetDate !== undefined ? { targetDate: d.targetDate } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        status: computedStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)))
      .returning();

    if (existing.goalId) {
      const pct = newTarget > 0 ? Math.min(100, Math.round((current / newTarget) * 100)) : 0;
      await db
        .update(goals)
        .set({
          title: `Save for ${updated.title}`,
          targetDate: updated.targetDate,
          targetValue: newTarget.toFixed(2),
          currentValue: current.toFixed(2),
          progressPercent: pct,
          status: computedStatus === 'completed' ? 'completed' : 'active',
          updatedAt: new Date(),
        })
        .where(and(eq(goals.id, existing.goalId), eq(goals.userId, uid)));
    }

    res.json({ savingsGoal: updated });
  } catch (err) {
    console.error('[finance] PATCH /savings-goals/:id error:', err);
    res.status(500).json({ error: 'Failed to update savings goal' });
  }
});

// DELETE /api/finance/savings-goals/:id
router.delete('/savings-goals/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeSavingsGoals)
      .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)))
      .returning({ id: financeSavingsGoals.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Savings goal not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance] DELETE /savings-goals/:id error:', err);
    res.status(500).json({ error: 'Failed to delete savings goal' });
  }
});

// POST /api/finance/savings-goals/:id/contributions
router.post('/savings-goals/:id/contributions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = contribCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid contribution payload', details: parsed.error.flatten() });
      return;
    }

    const [goal] = await db
      .select()
      .from(financeSavingsGoals)
      .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)))
      .limit(1);
    if (!goal) {
      res.status(404).json({ error: 'Savings goal not found' });
      return;
    }

    const d = parsed.data;
    const [contrib] = await db
      .insert(financeSavingsContributions)
      .values({
        id: genId('fsc'),
        userId: uid,
        savingsGoalId: id,
        amount: d.amount.toFixed(2),
        date: d.date,
        note: d.note || '',
      })
      .returning();

    const allContribs = await db
      .select()
      .from(financeSavingsContributions)
      .where(and(eq(financeSavingsContributions.savingsGoalId, id), eq(financeSavingsContributions.userId, uid)));
    const total = allContribs.reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const target = Number(goal.targetAmount) || 0;
    const status = target > 0 && total >= target ? 'completed' : 'active';

    const [updatedGoal] = await db
      .update(financeSavingsGoals)
      .set({ currentAmount: total.toFixed(2), status, updatedAt: new Date() })
      .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)))
      .returning();

    if (goal.goalId) {
      const pct = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : 0;
      await db
        .update(goals)
        .set({
          currentValue: total.toFixed(2),
          progressPercent: pct,
          status: status === 'completed' ? 'completed' : 'active',
          updatedAt: new Date(),
        })
        .where(and(eq(goals.id, goal.goalId), eq(goals.userId, uid)));
    }

    res.status(201).json({ contribution: contrib, savingsGoal: updatedGoal });
  } catch (err) {
    console.error('[finance] POST /savings-goals/:id/contributions error:', err);
    res.status(500).json({ error: 'Failed to add contribution' });
  }
});

// DELETE /api/finance/savings-goals/:id/contributions/:contribId
router.delete('/savings-goals/:id/contributions/:contribId', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const contribId = req.params['contribId'];

    const deleted = await db
      .delete(financeSavingsContributions)
      .where(
        and(
          eq(financeSavingsContributions.id, contribId),
          eq(financeSavingsContributions.savingsGoalId, id),
          eq(financeSavingsContributions.userId, uid),
        ),
      )
      .returning({ id: financeSavingsContributions.id });

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Contribution not found' });
      return;
    }

    const [goal] = await db
      .select()
      .from(financeSavingsGoals)
      .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)))
      .limit(1);

    if (goal) {
      const allContribs = await db
        .select()
        .from(financeSavingsContributions)
        .where(and(eq(financeSavingsContributions.savingsGoalId, id), eq(financeSavingsContributions.userId, uid)));
      const total = allContribs.reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const target = Number(goal.targetAmount) || 0;
      const status = target > 0 && total >= target ? 'completed' : 'active';
      await db
        .update(financeSavingsGoals)
        .set({ currentAmount: total.toFixed(2), status, updatedAt: new Date() })
        .where(and(eq(financeSavingsGoals.id, id), eq(financeSavingsGoals.userId, uid)));
      if (goal.goalId) {
        const pct = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : 0;
        await db
          .update(goals)
          .set({ currentValue: total.toFixed(2), progressPercent: pct, status, updatedAt: new Date() })
          .where(and(eq(goals.id, goal.goalId), eq(goals.userId, uid)));
      }
    }

    res.json({ ok: true, id: contribId });
  } catch (err) {
    console.error('[finance] DELETE contribution error:', err);
    res.status(500).json({ error: 'Failed to delete contribution' });
  }
});

// POST /api/finance/review-reminder
router.post('/review-reminder', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = typeof req.body?.date === 'string' && isValidIsoDateString(req.body.date) ? req.body.date : getTodayIsoIst();
    const id = genId('ev');
    const [event] = await db
      .insert(calendarEvents)
      .values({
        id,
        userId: uid,
        title: 'Monthly Finance Review',
        date,
        startTime: '20:00',
        endTime: '20:30',
        category: 'Finance',
        description: 'Review ₹5,000 allowance spend, split/review flags, actual savings set aside, and upcoming college fees.',
      })
      .returning();
    res.status(201).json({ event });
  } catch (err) {
    console.error('[finance] POST /review-reminder error:', err);
    res.status(500).json({ error: 'Failed to schedule monthly review reminder' });
  }
});

// Suppress unused import warning cleanly if needed
void inArray;

export default router;
