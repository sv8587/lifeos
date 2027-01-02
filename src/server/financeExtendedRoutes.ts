import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  financeBudgets,
  financeCollegeExpenses,
  financeInvestments,
  financeLargePurchases,
  financeLiabilities,
  financeMonthlySavingsLogs,
  financeNetWorthSnapshots,
  financePreferences,
  financeTransactionSplits,
  financeTransactions,
  financeTravelExpenses,
} from '../db/schema.ts';
import {
  INITIAL_MONTHLY_ALLOWANCE,
  INITIAL_MONTHLY_SAVINGS_TARGET,
  computeBudgetUtilization,
  computeCollegeTotals,
  computeFinanceMonthSummary,
  computeFinanceObservations,
  computeNetWorth,
  expandExpenseAllocations,
  getMonthLabel,
  getMonthRangeKeys,
  isSafeHttpUrl,
  isTransferTransaction,
  type TransactionSplitLite,
} from '../lib/financeHelpers.ts';
import { getTodayIsoIst, isValidIsoDateString } from '../lib/dateTimeFormat.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDateString, 'Invalid date');
const nonNegAmountSchema = z.coerce.number().finite().min(0).max(500_000_000);
const positiveAmountSchema = z.coerce.number().finite().positive().max(500_000_000);
const safeUrlSchema = z
  .string()
  .max(500)
  .refine((v) => isSafeHttpUrl(v), 'URL must start with http:// or https://')
  .optional()
  .default('');

// ---------------------------------------------------------------------------
// College Expenses (separate from ₹5,000 monthly allowance)
// ---------------------------------------------------------------------------

const collegeSchema = z.object({
  academicYear: z.string().trim().min(1).max(30),
  semester: z.string().trim().min(1).max(30).optional().default('Annual'),
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1).max(240),
  amount: nonNegAmountSchema.nullable().optional(),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
  status: z.enum(['paid', 'pending', 'overdue', 'not_recorded']).optional().default('paid'),
  paymentDate: isoDateSchema.nullable().optional(),
  dueDate: isoDateSchema.nullable().optional(),
  isTravelAggregate: z.boolean().optional().default(false),
  receiptUrl: safeUrlSchema,
  notes: z.string().max(1000).optional().default(''),
});

router.get('/college-expenses', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [rows, travelRows] = await Promise.all([
      db.select().from(financeCollegeExpenses).where(eq(financeCollegeExpenses.userId, uid)).orderBy(financeCollegeExpenses.academicYear, financeCollegeExpenses.category),
      db.select().from(financeTravelExpenses).where(eq(financeTravelExpenses.userId, uid)),
    ]);
    res.json({ rows, totals: computeCollegeTotals(rows, travelRows) });
  } catch (err) {
    console.error('[finance-ext] GET /college-expenses error:', err);
    res.status(500).json({ error: 'Failed to load college expenses' });
  }
});

router.post('/college-expenses', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = collegeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid college expense payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const amountVal = d.status === 'not_recorded' || d.amount === null || d.amount === undefined ? null : d.amount.toFixed(2);
    const [created] = await db
      .insert(financeCollegeExpenses)
      .values({
        id: genId('fcol'),
        userId: uid,
        academicYear: d.academicYear,
        semester: d.semester,
        category: d.category,
        description: d.description,
        amount: amountVal,
        currency: d.currency,
        status: d.status,
        paymentDate: d.paymentDate || null,
        dueDate: d.dueDate || null,
        isTravelAggregate: d.isTravelAggregate || d.category === 'Travel',
        receiptUrl: d.receiptUrl,
        notes: d.notes,
        sourceRef: 'manual',
      })
      .returning();
    res.status(201).json({ row: created });
  } catch (err) {
    console.error('[finance-ext] POST /college-expenses error:', err);
    res.status(500).json({ error: 'Failed to add college expense' });
  }
});

router.patch('/college-expenses/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = collegeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const updates: Partial<typeof financeCollegeExpenses.$inferInsert> = { updatedAt: new Date() };
    if (d.academicYear !== undefined) updates.academicYear = d.academicYear;
    if (d.semester !== undefined) updates.semester = d.semester;
    if (d.category !== undefined) updates.category = d.category;
    if (d.description !== undefined) updates.description = d.description;
    if (d.status !== undefined) updates.status = d.status;
    if (d.status === 'not_recorded') {
      updates.amount = null;
    } else if (d.amount !== undefined) {
      updates.amount = d.amount === null ? null : d.amount.toFixed(2);
    }
    if (d.paymentDate !== undefined) updates.paymentDate = d.paymentDate;
    if (d.dueDate !== undefined) updates.dueDate = d.dueDate;
    if (d.isTravelAggregate !== undefined) updates.isTravelAggregate = d.isTravelAggregate;
    if (d.receiptUrl !== undefined) updates.receiptUrl = d.receiptUrl;
    if (d.notes !== undefined) updates.notes = d.notes;

    const [row] = await db
      .update(financeCollegeExpenses)
      .set(updates)
      .where(and(eq(financeCollegeExpenses.id, id), eq(financeCollegeExpenses.userId, uid)))
      .returning();
    if (!row) {
      res.status(404).json({ error: 'College expense not found' });
      return;
    }
    res.json({ row });
  } catch (err) {
    console.error('[finance-ext] PATCH /college-expenses/:id error:', err);
    res.status(500).json({ error: 'Failed to update college expense' });
  }
});

router.delete('/college-expenses/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeCollegeExpenses)
      .where(and(eq(financeCollegeExpenses.id, id), eq(financeCollegeExpenses.userId, uid)))
      .returning({ id: financeCollegeExpenses.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'College expense not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance-ext] DELETE /college-expenses/:id error:', err);
    res.status(500).json({ error: 'Failed to delete college expense' });
  }
});

// ---------------------------------------------------------------------------
// Travel — Hometown Flights (separate from local transportation & allowance)
// ---------------------------------------------------------------------------

const travelSchema = z.object({
  academicYear: z.string().trim().min(1).max(30),
  route: z.string().trim().min(1).max(60),
  origin: z.string().trim().min(2).max(10).optional().default('AMD'),
  destination: z.string().trim().min(2).max(10).optional().default('MAA'),
  airline: z.string().trim().max(80).optional().default(''),
  bookingDate: isoDateSchema.nullable().optional(),
  travelDate: isoDateSchema.nullable().optional(),
  amount: positiveAmountSchema,
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
  status: z.enum(['booked', 'completed', 'cancelled', 'summary']).optional().default('completed'),
  tripGroupId: z.string().trim().max(80).optional().default(''),
  receiptUrl: safeUrlSchema,
  notes: z.string().max(1000).optional().default(''),
});

router.get('/travel', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(financeTravelExpenses)
      .where(eq(financeTravelExpenses.userId, uid))
      .orderBy(desc(financeTravelExpenses.travelDate), financeTravelExpenses.academicYear);
    res.json({ rows });
  } catch (err) {
    console.error('[finance-ext] GET /travel error:', err);
    res.status(500).json({ error: 'Failed to load travel expenses' });
  }
});

router.post('/travel', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = travelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid travel entry payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const [row] = await db
      .insert(financeTravelExpenses)
      .values({
        id: genId('ftrv'),
        userId: uid,
        academicYear: d.academicYear,
        route: d.route,
        origin: d.origin.toUpperCase(),
        destination: d.destination.toUpperCase(),
        airline: d.airline,
        bookingDate: d.bookingDate || null,
        travelDate: d.travelDate || null,
        amount: d.amount.toFixed(2),
        currency: d.currency,
        status: d.status,
        tripGroupId: d.tripGroupId,
        receiptUrl: d.receiptUrl,
        notes: d.notes,
        sourceRef: 'manual',
      })
      .returning();
    res.status(201).json({ row });
  } catch (err) {
    console.error('[finance-ext] POST /travel error:', err);
    res.status(500).json({ error: 'Failed to create travel entry' });
  }
});

router.patch('/travel/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = travelSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid travel update payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const updates: Partial<typeof financeTravelExpenses.$inferInsert> = { updatedAt: new Date() };
    if (d.academicYear !== undefined) updates.academicYear = d.academicYear;
    if (d.route !== undefined) updates.route = d.route;
    if (d.origin !== undefined) updates.origin = d.origin.toUpperCase();
    if (d.destination !== undefined) updates.destination = d.destination.toUpperCase();
    if (d.airline !== undefined) updates.airline = d.airline;
    if (d.bookingDate !== undefined) updates.bookingDate = d.bookingDate;
    if (d.travelDate !== undefined) updates.travelDate = d.travelDate;
    if (d.amount !== undefined) updates.amount = d.amount.toFixed(2);
    if (d.status !== undefined) updates.status = d.status;
    if (d.tripGroupId !== undefined) updates.tripGroupId = d.tripGroupId;
    if (d.receiptUrl !== undefined) updates.receiptUrl = d.receiptUrl;
    if (d.notes !== undefined) updates.notes = d.notes;

    const [row] = await db
      .update(financeTravelExpenses)
      .set(updates)
      .where(and(eq(financeTravelExpenses.id, id), eq(financeTravelExpenses.userId, uid)))
      .returning();
    if (!row) {
      res.status(404).json({ error: 'Travel entry not found' });
      return;
    }
    res.json({ row });
  } catch (err) {
    console.error('[finance-ext] PATCH /travel/:id error:', err);
    res.status(500).json({ error: 'Failed to update travel entry' });
  }
});

router.delete('/travel/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeTravelExpenses)
      .where(and(eq(financeTravelExpenses.id, id), eq(financeTravelExpenses.userId, uid)))
      .returning({ id: financeTravelExpenses.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Travel entry not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance-ext] DELETE /travel/:id error:', err);
    res.status(500).json({ error: 'Failed to delete travel entry' });
  }
});

// ---------------------------------------------------------------------------
// Investments, Liabilities & Net Worth Snapshots (Manual Valuation)
// ---------------------------------------------------------------------------

const investmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  symbol: z.string().trim().max(24).optional().default(''),
  assetType: z.enum(['stock', 'mutual_fund', 'crypto', 'fixed_deposit', 'bank_balance', 'cash', 'other']),
  quantity: z.coerce.number().finite().min(0).max(1_000_000_000).optional().default(1),
  purchaseAmount: nonNegAmountSchema.optional().default(0),
  currentValue: nonNegAmountSchema,
  purchaseDate: isoDateSchema.nullable().optional(),
  saleDate: isoDateSchema.nullable().optional(),
  realizedGainLoss: z.coerce.number().finite().min(-500_000_000).max(500_000_000).optional().default(0),
  institution: z.string().trim().max(80).optional().default(''),
  lastValuatedAt: isoDateSchema.nullable().optional(),
  notes: z.string().max(1000).optional().default(''),
});

const liabilitySchema = z.object({
  name: z.string().trim().min(1).max(120),
  liabilityType: z.enum(['loan', 'credit_card', 'payable', 'other']).optional().default('other'),
  amount: nonNegAmountSchema,
  interestRate: z.coerce.number().finite().min(0).max(100).optional().default(0),
  dueDate: isoDateSchema.nullable().optional(),
  notes: z.string().max(1000).optional().default(''),
});

router.get('/investments', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [investments, liabilities, snapshots] = await Promise.all([
      db.select().from(financeInvestments).where(eq(financeInvestments.userId, uid)).orderBy(desc(financeInvestments.currentValue)),
      db.select().from(financeLiabilities).where(eq(financeLiabilities.userId, uid)).orderBy(desc(financeLiabilities.amount)),
      db.select().from(financeNetWorthSnapshots).where(eq(financeNetWorthSnapshots.userId, uid)).orderBy(financeNetWorthSnapshots.date),
    ]);
    res.json({ investments, liabilities, snapshots, netWorth: computeNetWorth(investments, liabilities) });
  } catch (err) {
    console.error('[finance-ext] GET /investments error:', err);
    res.status(500).json({ error: 'Failed to load investments and net worth' });
  }
});

router.post('/investments', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = investmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investment payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const [row] = await db
      .insert(financeInvestments)
      .values({
        id: genId('finv'),
        userId: uid,
        name: d.name,
        symbol: d.symbol.toUpperCase(),
        assetType: d.assetType,
        quantity: String(d.quantity),
        purchaseAmount: d.purchaseAmount.toFixed(2),
        currentValue: d.currentValue.toFixed(2),
        purchaseDate: d.purchaseDate || null,
        saleDate: d.saleDate || null,
        realizedGainLoss: d.realizedGainLoss.toFixed(2),
        institution: d.institution,
        lastValuatedAt: d.lastValuatedAt || getTodayIsoIst(),
        notes: d.notes,
        sourceRef: 'manual',
      })
      .returning();
    res.status(201).json({ investment: row });
  } catch (err) {
    console.error('[finance-ext] POST /investments error:', err);
    res.status(500).json({ error: 'Failed to add investment/asset' });
  }
});

router.patch('/investments/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = investmentSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investment update', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const updates: Partial<typeof financeInvestments.$inferInsert> = {
      updatedAt: new Date(),
      lastValuatedAt: d.lastValuatedAt || getTodayIsoIst(),
    };
    if (d.name !== undefined) updates.name = d.name;
    if (d.symbol !== undefined) updates.symbol = d.symbol.toUpperCase();
    if (d.assetType !== undefined) updates.assetType = d.assetType;
    if (d.quantity !== undefined) updates.quantity = String(d.quantity);
    if (d.purchaseAmount !== undefined) updates.purchaseAmount = d.purchaseAmount.toFixed(2);
    if (d.currentValue !== undefined) updates.currentValue = d.currentValue.toFixed(2);
    if (d.purchaseDate !== undefined) updates.purchaseDate = d.purchaseDate;
    if (d.saleDate !== undefined) updates.saleDate = d.saleDate;
    if (d.realizedGainLoss !== undefined) updates.realizedGainLoss = d.realizedGainLoss.toFixed(2);
    if (d.institution !== undefined) updates.institution = d.institution;
    if (d.notes !== undefined) updates.notes = d.notes;

    const [row] = await db
      .update(financeInvestments)
      .set(updates)
      .where(and(eq(financeInvestments.id, id), eq(financeInvestments.userId, uid)))
      .returning();
    if (!row) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    res.json({ investment: row });
  } catch (err) {
    console.error('[finance-ext] PATCH /investments/:id error:', err);
    res.status(500).json({ error: 'Failed to update asset' });
  }
});

router.delete('/investments/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeInvestments)
      .where(and(eq(financeInvestments.id, id), eq(financeInvestments.userId, uid)))
      .returning({ id: financeInvestments.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance-ext] DELETE /investments/:id error:', err);
    res.status(500).json({ error: 'Failed to delete asset' });
  }
});

router.post('/liabilities', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = liabilitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid liability payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const [row] = await db
      .insert(financeLiabilities)
      .values({
        id: genId('flia'),
        userId: uid,
        name: d.name,
        liabilityType: d.liabilityType,
        amount: d.amount.toFixed(2),
        interestRate: d.interestRate.toFixed(2),
        dueDate: d.dueDate || null,
        lastUpdatedAt: getTodayIsoIst(),
        notes: d.notes,
      })
      .returning();
    res.status(201).json({ liability: row });
  } catch (err) {
    console.error('[finance-ext] POST /liabilities error:', err);
    res.status(500).json({ error: 'Failed to add liability' });
  }
});

router.patch('/liabilities/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = liabilitySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid liability update', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const updates: Partial<typeof financeLiabilities.$inferInsert> = {
      updatedAt: new Date(),
      lastUpdatedAt: getTodayIsoIst(),
    };
    if (d.name !== undefined) updates.name = d.name;
    if (d.liabilityType !== undefined) updates.liabilityType = d.liabilityType;
    if (d.amount !== undefined) updates.amount = d.amount.toFixed(2);
    if (d.interestRate !== undefined) updates.interestRate = d.interestRate.toFixed(2);
    if (d.dueDate !== undefined) updates.dueDate = d.dueDate;
    if (d.notes !== undefined) updates.notes = d.notes;

    const [row] = await db
      .update(financeLiabilities)
      .set(updates)
      .where(and(eq(financeLiabilities.id, id), eq(financeLiabilities.userId, uid)))
      .returning();
    if (!row) {
      res.status(404).json({ error: 'Liability not found' });
      return;
    }
    res.json({ liability: row });
  } catch (err) {
    console.error('[finance-ext] PATCH /liabilities/:id error:', err);
    res.status(500).json({ error: 'Failed to update liability' });
  }
});

router.delete('/liabilities/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeLiabilities)
      .where(and(eq(financeLiabilities.id, id), eq(financeLiabilities.userId, uid)))
      .returning({ id: financeLiabilities.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Liability not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance-ext] DELETE /liabilities/:id error:', err);
    res.status(500).json({ error: 'Failed to delete liability' });
  }
});

router.post('/net-worth/snapshots', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = typeof req.body?.date === 'string' && isValidIsoDateString(req.body.date) ? req.body.date : getTodayIsoIst();
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 400) : '';

    const [investments, liabilities] = await Promise.all([
      db.select().from(financeInvestments).where(eq(financeInvestments.userId, uid)),
      db.select().from(financeLiabilities).where(eq(financeLiabilities.userId, uid)),
    ]);
    const nw = computeNetWorth(investments, liabilities);

    const existing = await db
      .select()
      .from(financeNetWorthSnapshots)
      .where(and(eq(financeNetWorthSnapshots.userId, uid), eq(financeNetWorthSnapshots.date, date)))
      .limit(1);

    let snapshot;
    if (existing[0]) {
      [snapshot] = await db
        .update(financeNetWorthSnapshots)
        .set({
          totalAssets: nw.totalAssets.toFixed(2),
          totalLiabilities: nw.totalLiabilities.toFixed(2),
          netWorth: nw.netWorth.toFixed(2),
          investmentsValue: nw.investmentsValue.toFixed(2),
          cashAndBank: nw.cashAndBank.toFixed(2),
          notes,
        })
        .where(and(eq(financeNetWorthSnapshots.id, existing[0].id), eq(financeNetWorthSnapshots.userId, uid)))
        .returning();
    } else {
      [snapshot] = await db
        .insert(financeNetWorthSnapshots)
        .values({
          id: genId('fnws'),
          userId: uid,
          date,
          totalAssets: nw.totalAssets.toFixed(2),
          totalLiabilities: nw.totalLiabilities.toFixed(2),
          netWorth: nw.netWorth.toFixed(2),
          investmentsValue: nw.investmentsValue.toFixed(2),
          cashAndBank: nw.cashAndBank.toFixed(2),
          notes,
        })
        .returning();
    }
    res.status(201).json({ snapshot });
  } catch (err) {
    console.error('[finance-ext] POST /net-worth/snapshots error:', err);
    res.status(500).json({ error: 'Failed to save net worth snapshot' });
  }
});

// ---------------------------------------------------------------------------
// Large Purchases (case-by-case inclusion toggle)
// ---------------------------------------------------------------------------

const largePurchaseSchema = z.object({
  name: z.string().trim().min(1).max(160),
  amount: positiveAmountSchema,
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
  purchaseDate: isoDateSchema,
  category: z.string().trim().min(1).max(60).optional().default('Electronics'),
  reason: z.string().max(400).optional().default(''),
  paymentSource: z.string().trim().max(60).optional().default('Bank Transfer'),
  includedInAllowance: z.boolean().optional().default(false),
  receiptUrl: safeUrlSchema,
  notes: z.string().max(1000).optional().default(''),
});

router.get('/large-purchases', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(financeLargePurchases)
      .where(eq(financeLargePurchases.userId, uid))
      .orderBy(desc(financeLargePurchases.purchaseDate));
    res.json({ rows });
  } catch (err) {
    console.error('[finance-ext] GET /large-purchases error:', err);
    res.status(500).json({ error: 'Failed to load large purchases' });
  }
});

router.post('/large-purchases', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = largePurchaseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid large purchase payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const [row] = await db
      .insert(financeLargePurchases)
      .values({
        id: genId('flp'),
        userId: uid,
        name: d.name,
        amount: d.amount.toFixed(2),
        currency: d.currency,
        purchaseDate: d.purchaseDate,
        category: d.category,
        reason: d.reason,
        paymentSource: d.paymentSource,
        includedInAllowance: d.includedInAllowance,
        receiptUrl: d.receiptUrl,
        notes: d.notes,
        sourceRef: 'manual',
      })
      .returning();
    res.status(201).json({ row });
  } catch (err) {
    console.error('[finance-ext] POST /large-purchases error:', err);
    res.status(500).json({ error: 'Failed to add large purchase' });
  }
});

router.patch('/large-purchases/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const parsed = largePurchaseSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const updates: Partial<typeof financeLargePurchases.$inferInsert> = { updatedAt: new Date() };
    if (d.name !== undefined) updates.name = d.name;
    if (d.amount !== undefined) updates.amount = d.amount.toFixed(2);
    if (d.purchaseDate !== undefined) updates.purchaseDate = d.purchaseDate;
    if (d.category !== undefined) updates.category = d.category;
    if (d.reason !== undefined) updates.reason = d.reason;
    if (d.paymentSource !== undefined) updates.paymentSource = d.paymentSource;
    if (d.includedInAllowance !== undefined) updates.includedInAllowance = d.includedInAllowance;
    if (d.receiptUrl !== undefined) updates.receiptUrl = d.receiptUrl;
    if (d.notes !== undefined) updates.notes = d.notes;

    const [row] = await db
      .update(financeLargePurchases)
      .set(updates)
      .where(and(eq(financeLargePurchases.id, id), eq(financeLargePurchases.userId, uid)))
      .returning();
    if (!row) {
      res.status(404).json({ error: 'Large purchase not found' });
      return;
    }
    res.json({ row });
  } catch (err) {
    console.error('[finance-ext] PATCH /large-purchases/:id error:', err);
    res.status(500).json({ error: 'Failed to update large purchase' });
  }
});

router.delete('/large-purchases/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = req.params['id'];
    const deleted = await db
      .delete(financeLargePurchases)
      .where(and(eq(financeLargePurchases.id, id), eq(financeLargePurchases.userId, uid)))
      .returning({ id: financeLargePurchases.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Large purchase not found' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err) {
    console.error('[finance-ext] DELETE /large-purchases/:id error:', err);
    res.status(500).json({ error: 'Failed to delete large purchase' });
  }
});

// ---------------------------------------------------------------------------
// Monthly 3-Bucket Savings Logs (Planned vs Actual Cash vs Investments)
// ---------------------------------------------------------------------------

router.put('/monthly-savings/:month', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const month = req.params['month'];
    if (!/^\d{4}-\d{2}$/.test(month)) {
      res.status(400).json({ error: 'Month must be YYYY-MM' });
      return;
    }
    const schema = z.object({
      plannedAmount: nonNegAmountSchema,
      actualSetAside: nonNegAmountSchema,
      investmentContribution: nonNegAmountSchema.optional().default(0),
      notes: z.string().max(600).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid monthly savings log payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const existing = await db
      .select()
      .from(financeMonthlySavingsLogs)
      .where(and(eq(financeMonthlySavingsLogs.userId, uid), eq(financeMonthlySavingsLogs.month, month)))
      .limit(1);

    let row;
    if (existing[0]) {
      [row] = await db
        .update(financeMonthlySavingsLogs)
        .set({
          plannedAmount: d.plannedAmount.toFixed(2),
          actualSetAside: d.actualSetAside.toFixed(2),
          investmentContribution: d.investmentContribution.toFixed(2),
          notes: d.notes,
          updatedAt: new Date(),
        })
        .where(and(eq(financeMonthlySavingsLogs.id, existing[0].id), eq(financeMonthlySavingsLogs.userId, uid)))
        .returning();
    } else {
      [row] = await db
        .insert(financeMonthlySavingsLogs)
        .values({
          id: genId('fmsl'),
          userId: uid,
          month,
          plannedAmount: d.plannedAmount.toFixed(2),
          actualSetAside: d.actualSetAside.toFixed(2),
          investmentContribution: d.investmentContribution.toFixed(2),
          notes: d.notes,
        })
        .returning();
    }
    res.json({ log: row });
  } catch (err) {
    console.error('[finance-ext] PUT /monthly-savings/:month error:', err);
    res.status(500).json({ error: 'Failed to save monthly savings log' });
  }
});

// ---------------------------------------------------------------------------
// Analytics Endpoint (filterable by month, year, academicYear, category, type)
// ---------------------------------------------------------------------------

router.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const todayIso = getTodayIsoIst();
    const monthFilter = typeof req.query['month'] === 'string' && /^\d{4}-\d{2}$/.test(req.query['month'])
      ? req.query['month']
      : todayIso.slice(0, 7);
    const yearFilter = typeof req.query['year'] === 'string' && /^\d{4}$/.test(req.query['year'])
      ? req.query['year']
      : monthFilter.slice(0, 4);
    const academicYearFilter = typeof req.query['academicYear'] === 'string' ? req.query['academicYear'] : '';
    const categoryFilter = typeof req.query['category'] === 'string' ? req.query['category'] : '';
    const expenseTypeFilter = typeof req.query['expenseType'] === 'string' ? req.query['expenseType'] : '';

    const [prefsRows, txs, splits, budgets, collegeRows, travelRows, largePurchases] = await Promise.all([
      db.select().from(financePreferences).where(eq(financePreferences.userId, uid)).limit(1),
      db.select().from(financeTransactions).where(eq(financeTransactions.userId, uid)),
      db.select().from(financeTransactionSplits).where(eq(financeTransactionSplits.userId, uid)),
      db.select().from(financeBudgets).where(eq(financeBudgets.userId, uid)),
      db.select().from(financeCollegeExpenses).where(eq(financeCollegeExpenses.userId, uid)),
      db.select().from(financeTravelExpenses).where(eq(financeTravelExpenses.userId, uid)),
      db.select().from(financeLargePurchases).where(eq(financeLargePurchases.userId, uid)),
    ]);
    const prefs = prefsRows[0];
    const allowance = Number(prefs?.monthlyAllowance ?? INITIAL_MONTHLY_ALLOWANCE) || INITIAL_MONTHLY_ALLOWANCE;
    const savingsTarget = Number(prefs?.monthlySavingsTarget ?? INITIAL_MONTHLY_SAVINGS_TARGET) || INITIAL_MONTHLY_SAVINGS_TARGET;

    const splitsByTx = new Map<string, TransactionSplitLite[]>();
    for (const s of splits) {
      const list = splitsByTx.get(s.transactionId) || [];
      list.push({
        id: s.id,
        transactionId: s.transactionId,
        category: s.category,
        subcategory: s.subcategory,
        amount: s.amount,
        classification: s.classification,
        notes: s.notes,
      });
      splitsByTx.set(s.transactionId, list);
    }

    const enriched = txs.map((t) => ({ ...t, splits: splitsByTx.get(t.id) || [] }));
    const yearTxs = enriched.filter((t) => t.date.startsWith(`${yearFilter}-`) && !isTransferTransaction(t));
    const allocations = expandExpenseAllocations(yearTxs, splitsByTx).filter((a) => {
      if (categoryFilter && a.category !== categoryFilter) return false;
      if (expenseTypeFilter && a.classification !== expenseTypeFilter) return false;
      return true;
    });

    const catMap = new Map<string, number>();
    let essentialTotal = 0;
    let discretionaryTotal = 0;
    for (const a of allocations) {
      catMap.set(a.category, (catMap.get(a.category) || 0) + a.amount);
      if (a.classification === 'essential') essentialTotal += a.amount;
      else discretionaryTotal += a.amount;
    }

    const rankedCategories = Array.from(catMap.entries())
      .map(([category, total]) => ({ category, total: +total.toFixed(2) }))
      .sort((a, b) => b.total - a.total);

    const monthKeys = getMonthRangeKeys(`${yearFilter}-12`, 12);
    const monthlySeries = monthKeys.map((key) => {
      const monthAllocs = allocations.filter((a) => a.date.startsWith(`${key}-`));
      const exp = monthAllocs.reduce((s, a) => s + a.amount, 0);
      const txCount = new Set(monthAllocs.map((a) => a.txId)).size;
      return { month: key, label: getMonthLabel(key), expense: +exp.toFixed(2), count: txCount };
    });

    const populatedMonths = monthlySeries.filter((m) => m.count > 0);
    const avgMonthlySpend = populatedMonths.length > 0
      ? +(populatedMonths.reduce((s, m) => s + m.expense, 0) / populatedMonths.length).toFixed(2)
      : 0;

    const filteredCollege = academicYearFilter ? collegeRows.filter((r) => r.academicYear === academicYearFilter) : collegeRows;
    const filteredTravel = academicYearFilter ? travelRows.filter((r) => r.academicYear === academicYearFilter) : travelRows;
    const collegeTotals = computeCollegeTotals(filteredCollege, filteredTravel);

    const monthSummary = computeFinanceMonthSummary(enriched, monthFilter, todayIso, splitsByTx, allowance, savingsTarget);
    const budgetUtil = computeBudgetUtilization(enriched, budgets, monthFilter, prefs?.lowBudgetWarnPct ?? 80, allowance, 0, splitsByTx);
    const observations = computeFinanceObservations({
      monthSummary,
      budgets: budgetUtil.categories,
      monthlySeries,
      currency: prefs?.defaultCurrency || 'INR',
    });

    const yearLargePurchases = largePurchases.filter((p) => p.purchaseDate.startsWith(`${yearFilter}-`));

    res.json({
      filters: { month: monthFilter, year: yearFilter, academicYear: academicYearFilter, category: categoryFilter, expenseType: expenseTypeFilter },
      avgMonthlySpend,
      totalYearSpend: +allocations.reduce((s, a) => s + a.amount, 0).toFixed(2),
      essentialTotal: +essentialTotal.toFixed(2),
      discretionaryTotal: +discretionaryTotal.toFixed(2),
      highestCategory: rankedCategories[0] || null,
      lowestCategory: rankedCategories.length > 1 ? rankedCategories[rankedCategories.length - 1] : null,
      rankedCategories,
      monthlySeries,
      collegeTotals,
      largePurchaseImpact: {
        count: yearLargePurchases.length,
        total: +yearLargePurchases.reduce((s, p) => s + (Number(p.amount) || 0), 0).toFixed(2),
        includedCount: yearLargePurchases.filter((p) => p.includedInAllowance).length,
        includedTotal: +yearLargePurchases.filter((p) => p.includedInAllowance).reduce((s, p) => s + (Number(p.amount) || 0), 0).toFixed(2),
      },
      observations,
    });
  } catch (err) {
    console.error('[finance-ext] GET /analytics error:', err);
    res.status(500).json({ error: 'Failed to load finance analytics' });
  }
});

export default router;
