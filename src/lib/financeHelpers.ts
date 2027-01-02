export const INITIAL_MONTHLY_ALLOWANCE = 5000;
export const INITIAL_MONTHLY_SAVINGS_TARGET = 750;
export const SAVINGS_BUDGET_KEY = 'Savings target';
export const OVERALL_BUDGET_KEY = '__monthly_overall__';

export const DEFAULT_ALLOWANCE_BUDGETS: ReadonlyArray<{
  category: string;
  limit: number;
  classification: 'essential' | 'discretionary' | 'savings';
  notes: string;
}> = [
  { category: 'Food outside mess', limit: 900, classification: 'discretionary', notes: 'Snacks, cafes, delivery, eating out' },
  { category: 'Groceries & essentials', limit: 650, classification: 'essential', notes: 'Daily groceries, milk, quick-commerce essentials' },
  { category: 'Local transportation', limit: 750, classification: 'essential', notes: 'Auto, cab, metro, bus, local commute' },
  { category: 'Personal care', limit: 550, classification: 'essential', notes: 'Skincare, toiletries, grooming, pharmacy' },
  { category: 'College supplies', limit: 300, classification: 'essential', notes: 'Xerox, printing, stationery, notebooks' },
  { category: 'Entertainment & social', limit: 450, classification: 'discretionary', notes: 'Movies, games, outings, events' },
  { category: 'Mobile & subscriptions', limit: 350, classification: 'essential', notes: 'Jio/mobile recharge, digital subscriptions' },
  { category: 'Miscellaneous', limit: 300, classification: 'discretionary', notes: 'Unplanned everyday small spends' },
  { category: SAVINGS_BUDGET_KEY, limit: 750, classification: 'savings', notes: 'Planned monthly savings target' },
];

export const FINANCE_EXPENSE_CATEGORIES = [
  'Food outside mess',
  'Groceries & essentials',
  'Local transportation',
  'Personal care',
  'College supplies',
  'Entertainment & social',
  'Mobile & subscriptions',
  'Miscellaneous',
] as const;

export const FINANCE_DEFAULT_CATEGORIES = [
  ...FINANCE_EXPENSE_CATEGORIES,
  'Allowance',
  'Income & Stipend',
  'Healthcare',
  'Gifts & Family',
  'Refund',
] as const;

export const FINANCE_PAYMENT_METHODS = [
  'UPI',
  'Debit Card',
  'Credit Card',
  'Cash',
  'Bank Transfer',
  'Wallet',
  'Other',
] as const;

export const FINANCE_CLASSIFICATIONS = ['essential', 'discretionary', 'transfer'] as const;
export type FinanceClassification = (typeof FINANCE_CLASSIFICATIONS)[number];

export const FINANCE_SAVINGS_CATEGORIES = [
  'Emergency Fund',
  'Electronics',
  'Travel',
  'Education',
  'Personal Purchases',
  'Investment Reserve',
  'Custom',
] as const;

export const COLLEGE_EXPENSE_CATEGORIES = [
  'Tuition',
  'Exams',
  'Hostel',
  'Laundry',
  'Travel',
  'Personal',
  'Books & Materials',
  'Lab & Club Fees',
  'Other',
] as const;

export const COLLEGE_ACADEMIC_YEARS = ['Year 1', 'Year 2', 'Year 3', 'Year 4'] as const;

export const INVESTMENT_ASSET_TYPES = [
  { id: 'stock', label: 'Stocks', isCash: false },
  { id: 'mutual_fund', label: 'Mutual Funds', isCash: false },
  { id: 'crypto', label: 'Crypto', isCash: false },
  { id: 'fixed_deposit', label: 'Fixed Deposit', isCash: false },
  { id: 'bank_balance', label: 'Bank Balance', isCash: true },
  { id: 'cash', label: 'Cash', isCash: true },
  { id: 'other', label: 'Other Assets', isCash: false },
] as const;

export const LIABILITY_TYPES = [
  { id: 'loan', label: 'Loan' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'payable', label: 'Money Owed' },
  { id: 'other', label: 'Other Liability' },
] as const;

export const LARGE_PURCHASE_CATEGORIES = [
  'Electronics',
  'Furniture & Room',
  'Apparel & Gear',
  'Education Hardware',
  'Health & Medical',
  'Travel Package',
  'Gift',
  'Other',
] as const;

export const FINANCE_CURRENCIES: Array<{ code: string; symbol: string; locale: string; label: string }> = [
  { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', symbol: '$', locale: 'en-US', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', locale: 'en-IE', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'GBP (£) — British Pound' },
];

export const HISTORICAL_COLLEGE_SEED: ReadonlyArray<{
  key: string;
  academicYear: string;
  semester: string;
  category: string;
  description: string;
  amount: number | null;
  status: 'paid' | 'pending' | 'overdue' | 'not_recorded';
  isTravelAggregate: boolean;
  notes: string;
}> = [
  {
    key: 'college_y1_tuition',
    academicYear: 'Year 1',
    semester: 'Annual',
    category: 'Tuition',
    description: 'Year 1 Tuition Fees (Historical Summary)',
    amount: 425000,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 1.',
  },
  {
    key: 'college_y1_exams',
    academicYear: 'Year 1',
    semester: 'Annual',
    category: 'Exams',
    description: 'Year 1 Exam Fees (Historical Summary)',
    amount: 7000,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 1.',
  },
  {
    key: 'college_y1_hostel',
    academicYear: 'Year 1',
    semester: 'Annual',
    category: 'Hostel',
    description: 'Year 1 Hostel Fees (Historical Summary)',
    amount: 213000,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 1.',
  },
  {
    key: 'college_y1_laundry',
    academicYear: 'Year 1',
    semester: 'Annual',
    category: 'Laundry',
    description: 'Year 1 Laundry Fees (Historical Summary)',
    amount: 8500,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 1.',
  },
  {
    key: 'college_y1_travel',
    academicYear: 'Year 1',
    semester: 'Annual',
    category: 'Travel',
    description: 'Year 1 Hometown Travel Total (Linked to Travel tab)',
    amount: 60625,
    status: 'paid',
    isTravelAggregate: true,
    notes: 'Linked aggregate of Year 1 hometown flights. Excluded from combined College + Travel totals to prevent double-counting.',
  },
  {
    key: 'college_y1_personal',
    academicYear: 'Year 1',
    semester: 'Annual',
    category: 'Personal',
    description: 'Year 1 Personal Expenses Summary',
    amount: 52458.05,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary total for Year 1 personal expenses. Granular itemised rows pending CSV import.',
  },
  {
    key: 'college_y2_tuition',
    academicYear: 'Year 2',
    semester: 'Annual',
    category: 'Tuition',
    description: 'Year 2 Tuition Fees (Historical Summary)',
    amount: 425000,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 2.',
  },
  {
    key: 'college_y2_exams',
    academicYear: 'Year 2',
    semester: 'Annual',
    category: 'Exams',
    description: 'Year 2 Exam Fees (Historical Summary)',
    amount: 3150,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 2.',
  },
  {
    key: 'college_y2_hostel',
    academicYear: 'Year 2',
    semester: 'Annual',
    category: 'Hostel',
    description: 'Year 2 Hostel Fees (Historical Summary)',
    amount: 165000,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 2.',
  },
  {
    key: 'college_y2_laundry',
    academicYear: 'Year 2',
    semester: 'Annual',
    category: 'Laundry',
    description: 'Year 2 Laundry Fees (Historical Summary)',
    amount: 8500,
    status: 'paid',
    isTravelAggregate: false,
    notes: 'Historical summary record for Academic Year 2.',
  },
  {
    key: 'college_y2_travel',
    academicYear: 'Year 2',
    semester: 'Annual',
    category: 'Travel',
    description: 'Year 2 College Travel Entry (Not recorded here — see Travel tab)',
    amount: null,
    status: 'not_recorded',
    isTravelAggregate: true,
    notes: 'Marked not recorded in the college ledger. Hometown flights for Year 2 (₹41,822) are tracked in the Travel tab.',
  },
  {
    key: 'college_y2_personal',
    academicYear: 'Year 2',
    semester: 'Annual',
    category: 'Personal',
    description: 'Year 2 Personal Expenses Summary (Not recorded yet)',
    amount: null,
    status: 'not_recorded',
    isTravelAggregate: false,
    notes: 'Not yet recorded — kept blank rather than assuming ₹0. Update once receipts/statements are reconciled.',
  },
];

export const HISTORICAL_TRAVEL_SEED: ReadonlyArray<{
  key: string;
  academicYear: string;
  route: string;
  origin: string;
  destination: string;
  airline: string;
  amount: number;
  status: 'summary' | 'completed' | 'booked' | 'cancelled';
  notes: string;
}> = [
  {
    key: 'travel_y1_summary',
    academicYear: 'Year 1',
    route: 'AMD-MAA / MAA-AMD',
    origin: 'AMD',
    destination: 'MAA',
    airline: 'Various (Annual Summary)',
    amount: 60625,
    status: 'summary',
    notes: 'Historical hometown flight expenditure total for Academic Year 1. Individual ticket details can be added as itemized rows.',
  },
  {
    key: 'travel_y2_summary',
    academicYear: 'Year 2',
    route: 'AMD-MAA / MAA-AMD',
    origin: 'AMD',
    destination: 'MAA',
    airline: 'Various (Annual Summary)',
    amount: 41822,
    status: 'summary',
    notes: 'Historical hometown flight expenditure total for Academic Year 2. Individual ticket details can be added as itemized rows.',
  },
];

export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatMoney(
  amount: number | string | null | undefined,
  currencyCode = 'INR',
  options?: { compact?: boolean; decimals?: number },
): string {
  const num = typeof amount === 'number' ? amount : Number(amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  const meta = FINANCE_CURRENCIES.find((c) => c.code === currencyCode) || FINANCE_CURRENCIES[0];
  const maxFrac = options?.decimals ?? (Math.abs(safe % 1) > 0.004 ? 2 : 0);
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      notation: options?.compact ? 'compact' : 'standard',
      minimumFractionDigits: maxFrac,
      maximumFractionDigits: maxFrac,
    }).format(safe);
  } catch {
    return `${meta.symbol}${safe.toFixed(maxFrac)}`;
  }
}

export function formatDateIndian(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return monthKey;
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function getMonthRangeKeys(endMonthKey: string, count: number): string[] {
  const out: string[] = [];
  let cur = endMonthKey;
  for (let i = 0; i < count; i += 1) {
    out.unshift(cur);
    cur = getPreviousMonthKey(cur);
  }
  return out;
}

export function getMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return monthKey;
  return `${String(m).padStart(2, '0')}-${y}`;
}

export function daysInMonthKey(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 30;
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export interface CategorySuggestion {
  category: string;
  classification: 'essential' | 'discretionary';
  confidence: 'high' | 'medium' | 'low';
  needsReview: boolean;
  isLikelyMixed: boolean;
  reason: string;
}

const SUGGEST_CATEGORY_RULES: ReadonlyArray<{
  category: string;
  classification: 'essential' | 'discretionary';
  confidence: 'high' | 'medium';
  keywords: RegExp;
  reason: string;
}> = [
  {
    category: 'Food outside mess',
    classification: 'discretionary',
    confidence: 'high',
    keywords: /\b(domino'?s?|mcdonald'?s?|mcd|kfc|pizza|burger|subway|swiggy|zomato|cafe|coffee|starbucks|canteen|snack|snacks|momos|biryani|dosa|chai|tea|juice|lunch|dinner|breakfast|bakery|ice\s*cream|chocolate|chips|maggi|noodles|mess\s*out|restaurant|food)\b/i,
    reason: 'Matches food outside mess / dining keywords',
  },
  {
    category: 'Groceries & essentials',
    classification: 'essential',
    confidence: 'medium',
    keywords: /\b(blinkit|zepto|instamart|bigbasket|grocery|groceries|milk|bread|eggs|fruits?|vegetables?|supermarket|dmart|kirana|water\s*bottle|ration|curd|paneer)\b/i,
    reason: 'Quick-commerce / grocery merchant — review if it included snacks or takeout',
  },
  {
    category: 'Local transportation',
    classification: 'essential',
    confidence: 'high',
    keywords: /\b(auto|rickshaw|cab|uber|ola|rapido|metro|bus|local\s*train|train\s*pass|shuttle|commute|petrol|diesel|fuel|parking|toll|bmtc|mtc|amts)\b/i,
    reason: 'Matches local commute / transport keywords',
  },
  {
    category: 'Personal care',
    classification: 'essential',
    confidence: 'high',
    keywords: /\b(shampoo|conditioner|sunscreen|skincare|face\s*wash|moisturizer|soap|toothpaste|toothbrush|deodorant|perfume|salon|haircut|barber|razor|pharmacy|apollo|medicine|tablet|cream|lotion|detergent|toiletries|nykaa|mamaearth)\b/i,
    reason: 'Matches personal care / grooming / pharmacy keywords',
  },
  {
    category: 'College supplies',
    classification: 'essential',
    confidence: 'high',
    keywords: /\b(xerox|print|printing|photocopy|stationery|notebook|register|pen|pencil|assignment|spiral|binding|folder|file|textbook|bookshop|lab\s*manual|calculator|chart)\b/i,
    reason: 'Matches college supplies / stationery keywords',
  },
  {
    category: 'Mobile & subscriptions',
    classification: 'essential',
    confidence: 'high',
    keywords: /\b(jio|airtel|vi\s*recharge|vodafone|bsnl|recharge|mobile\s*bill|wifi|broadband|netflix|spotify|youtube\s*premium|prime|icloud|google\s*one|chatgpt|notion|github|subscription|hotstar|plan)\b/i,
    reason: 'Matches mobile recharge or digital subscription keywords',
  },
  {
    category: 'Entertainment & social',
    classification: 'discretionary',
    confidence: 'high',
    keywords: /\b(movie|cinema|pvr|inox|bookmyshow|game|gaming|steam|playstation|outing|concert|party|hangout|bowling|trip|gift|birthday|treat|friends|club)\b/i,
    reason: 'Matches entertainment or social outing keywords',
  },
];

export function suggestCategoryAndType(description: string): CategorySuggestion {
  const clean = (description || '').trim();
  if (!clean) {
    return {
      category: 'Miscellaneous',
      classification: 'discretionary',
      confidence: 'low',
      needsReview: true,
      isLikelyMixed: false,
      reason: 'Empty description — select category manually',
    };
  }

  const matched = SUGGEST_CATEGORY_RULES.filter((rule) => rule.keywords.test(clean));
  const hasMixedSeparator = /(\+|&|\band\b|\/|,)/i.test(clean);

  if (matched.length >= 2) {
    return {
      category: matched[0].category,
      classification: matched[0].classification,
      confidence: 'low',
      needsReview: true,
      isLikelyMixed: true,
      reason: `Looks like a mixed spend (${matched.map((m) => m.category).join(' + ')}). Consider splitting it.`,
    };
  }

  if (matched.length === 1) {
    const m = matched[0];
    const quickCommerce = /\b(blinkit|zepto|instamart)\b/i.test(clean);
    return {
      category: m.category,
      classification: m.classification,
      confidence: m.confidence,
      needsReview: quickCommerce || hasMixedSeparator,
      isLikelyMixed: false,
      reason: m.reason,
    };
  }

  return {
    category: 'Miscellaneous',
    classification: 'discretionary',
    confidence: 'low',
    needsReview: true,
    isLikelyMixed: false,
    reason: 'No matching rule — flagged for manual review',
  };
}

export interface TransactionSplitLite {
  id?: string;
  transactionId?: string;
  category: string;
  subcategory?: string;
  amount: string | number;
  classification?: string;
  notes?: string;
}

export interface TransactionLite {
  id: string;
  type: string; // 'income' | 'expense'
  amount: string | number;
  currency: string;
  category: string;
  subcategory?: string;
  classification?: string; // 'essential' | 'discretionary' | 'transfer'
  description: string;
  originalDescription?: string;
  notes?: string;
  date: string; // YYYY-MM-DD
  paymentMethod?: string;
  isRecurring?: boolean;
  recurrenceInterval?: string;
  isSplit?: boolean;
  accountTransfer?: boolean;
  needsReview?: boolean;
  receiptUrl?: string;
  sourceRef?: string;
  splits?: TransactionSplitLite[];
}

export interface BudgetLite {
  id?: string;
  month: string;
  category: string;
  limitAmount: string | number;
  notes?: string;
}

export interface BudgetUtilizationItem {
  category: string;
  limit: number;
  spent: number;
  remaining: number;
  pct: number;
  status: 'safe' | 'warning' | 'exceeded';
  isSavingsTarget?: boolean;
}

export function validateSplits(
  totalAmount: number,
  splits: ReadonlyArray<{ category: string; amount: number | string }>,
): { valid: boolean; sum: number; remaining: number; error?: string } {
  const safeTotal = Number(totalAmount);
  if (!Number.isFinite(safeTotal) || safeTotal <= 0) {
    return { valid: false, sum: 0, remaining: 0, error: 'Parent transaction amount must be greater than 0.' };
  }
  if (!Array.isArray(splits) || splits.length < 2) {
    return { valid: false, sum: 0, remaining: safeTotal, error: 'Add at least 2 split lines to divide a transaction.' };
  }
  let sum = 0;
  for (const s of splits) {
    if (!s.category || !s.category.trim()) {
      return { valid: false, sum, remaining: +(safeTotal - sum).toFixed(2), error: 'Every split line needs a category.' };
    }
    const amt = Number(s.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return { valid: false, sum, remaining: +(safeTotal - sum).toFixed(2), error: 'Every split line amount must be greater than 0.' };
    }
    sum += amt;
  }
  const roundedSum = +sum.toFixed(2);
  const remaining = +(safeTotal - roundedSum).toFixed(2);
  if (Math.abs(remaining) > 0.01) {
    return {
      valid: false,
      sum: roundedSum,
      remaining,
      error: `Split total (${formatMoney(roundedSum)}) must equal transaction total (${formatMoney(safeTotal)}).`,
    };
  }
  return { valid: true, sum: roundedSum, remaining: 0 };
}

export function isTransferTransaction(t: TransactionLite): boolean {
  return Boolean(t.accountTransfer) || t.classification === 'transfer';
}

export function expandExpenseAllocations(
  transactions: TransactionLite[],
  splitsByTx?: Map<string, TransactionSplitLite[]>,
): Array<{
  txId: string;
  date: string;
  category: string;
  subcategory: string;
  amount: number;
  classification: 'essential' | 'discretionary';
  isSplitPart: boolean;
}> {
  const out: Array<{
    txId: string;
    date: string;
    category: string;
    subcategory: string;
    amount: number;
    classification: 'essential' | 'discretionary';
    isSplitPart: boolean;
  }> = [];

  for (const t of transactions) {
    if (t.type !== 'expense' || isTransferTransaction(t)) continue;
    const inlineSplits = t.splits && t.splits.length > 0 ? t.splits : undefined;
    const mapSplits = splitsByTx?.get(t.id);
    const activeSplits = t.isSplit && (mapSplits?.length || inlineSplits?.length) ? (mapSplits || inlineSplits)! : null;

    if (activeSplits && activeSplits.length > 0) {
      for (const s of activeSplits) {
        const amt = Number(s.amount) || 0;
        if (amt <= 0) continue;
        out.push({
          txId: t.id,
          date: t.date,
          category: s.category,
          subcategory: s.subcategory || '',
          amount: amt,
          classification: s.classification === 'essential' ? 'essential' : 'discretionary',
          isSplitPart: true,
        });
      }
    } else {
      const amt = Number(t.amount) || 0;
      if (amt <= 0) continue;
      out.push({
        txId: t.id,
        date: t.date,
        category: t.category,
        subcategory: t.subcategory || '',
        amount: amt,
        classification: t.classification === 'essential' ? 'essential' : 'discretionary',
        isSplitPart: false,
      });
    }
  }
  return out;
}

export function computeBudgetUtilization(
  transactions: TransactionLite[],
  budgets: BudgetLite[],
  monthKey: string,
  warnPct = 80,
  fallbackOverallLimit = INITIAL_MONTHLY_ALLOWANCE,
  carryOverAmount = 0,
  splitsByTx?: Map<string, TransactionSplitLite[]>,
): {
  overall: BudgetUtilizationItem | null;
  categories: BudgetUtilizationItem[];
  expenseBudgetTotal: number;
  savingsTargetFromBudget: number;
} {
  const monthTxs = transactions.filter((t) => t.date.startsWith(`${monthKey}-`));
  const allocations = expandExpenseAllocations(monthTxs, splitsByTx);
  const spentByCat = new Map<string, number>();
  let totalSpent = 0;

  for (const a of allocations) {
    totalSpent += a.amount;
    spentByCat.set(a.category, (spentByCat.get(a.category) || 0) + a.amount);
  }

  const monthBudgets = budgets.filter((b) => b.month === monthKey);
  const overallRow = monthBudgets.find((b) => b.category === OVERALL_BUDGET_KEY);
  const savingsRow = monthBudgets.find((b) => b.category === SAVINGS_BUDGET_KEY);
  const savingsTargetFromBudget = savingsRow ? Number(savingsRow.limitAmount) || 0 : 0;

  const baseLimit = overallRow ? Number(overallRow.limitAmount) || 0 : Number(fallbackOverallLimit) || 0;
  const effectiveLimit = baseLimit > 0 ? Math.max(0, baseLimit + (carryOverAmount > 0 ? carryOverAmount : 0)) : 0;

  const statusFor = (pct: number): 'safe' | 'warning' | 'exceeded' => {
    if (pct >= 100) return 'exceeded';
    if (pct >= warnPct) return 'warning';
    return 'safe';
  };

  const overall: BudgetUtilizationItem | null =
    effectiveLimit > 0
      ? {
          category: 'Monthly Allowance',
          limit: +effectiveLimit.toFixed(2),
          spent: +totalSpent.toFixed(2),
          remaining: +(effectiveLimit - totalSpent).toFixed(2),
          pct: Math.round((totalSpent / effectiveLimit) * 100),
          status: statusFor((totalSpent / effectiveLimit) * 100),
        }
      : null;

  let expenseBudgetTotal = 0;
  const categories: BudgetUtilizationItem[] = monthBudgets
    .filter((b) => b.category !== OVERALL_BUDGET_KEY && Number(b.limitAmount) >= 0)
    .map((b) => {
      const limit = Number(b.limitAmount) || 0;
      const isSavingsTarget = b.category === SAVINGS_BUDGET_KEY;
      if (!isSavingsTarget) expenseBudgetTotal += limit;
      const spent = isSavingsTarget ? 0 : spentByCat.get(b.category) || 0;
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      return {
        category: b.category,
        limit: +limit.toFixed(2),
        spent: +spent.toFixed(2),
        remaining: +(limit - spent).toFixed(2),
        pct,
        status: isSavingsTarget ? 'safe' : statusFor(pct),
        isSavingsTarget,
      };
    })
    .sort((a, b) => {
      if (a.isSavingsTarget && !b.isSavingsTarget) return 1;
      if (!a.isSavingsTarget && b.isSavingsTarget) return -1;
      return b.pct - a.pct;
    });

  return { overall, categories, expenseBudgetTotal: +expenseBudgetTotal.toFixed(2), savingsTargetFromBudget: +savingsTargetFromBudget.toFixed(2) };
}

export function computeFinanceMonthSummary(
  transactions: TransactionLite[],
  monthKey: string,
  todayIso: string,
  splitsByTx?: Map<string, TransactionSplitLite[]>,
  monthlyAllowance = INITIAL_MONTHLY_ALLOWANCE,
  monthlySavingsTarget = INITIAL_MONTHLY_SAVINGS_TARGET,
  actualSavingsSetAside?: number,
  extraLargePurchaseSpend = 0,
) {
  const inMonth = transactions.filter((t) => t.date.startsWith(`${monthKey}-`) && !isTransferTransaction(t));
  const prevKey = getPreviousMonthKey(monthKey);
  const inPrev = transactions.filter((t) => t.date.startsWith(`${prevKey}-`) && !isTransferTransaction(t));

  let income = 0;
  let expense = 0;
  for (const t of inMonth) {
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') income += amt;
    else expense += amt;
  }

  const effectiveExpense = expense + (Number(extraLargePurchaseSpend) || 0);
  const allocations = expandExpenseAllocations(inMonth, splitsByTx);
  const categoryTotals = new Map<string, number>();
  let essentialSpend = 0;
  let discretionarySpend = 0;
  for (const a of allocations) {
    categoryTotals.set(a.category, (categoryTotals.get(a.category) || 0) + a.amount);
    if (a.classification === 'essential') essentialSpend += a.amount;
    else discretionarySpend += a.amount;
  }

  let prevIncome = 0;
  let prevExpense = 0;
  for (const t of inPrev) {
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') prevIncome += amt;
    else prevExpense += amt;
  }

  const allowance = Number(monthlyAllowance) || INITIAL_MONTHLY_ALLOWANCE;
  const remainingAllowance = allowance - effectiveExpense;
  const allowanceUsedPct = allowance > 0 ? Math.round((effectiveExpense / allowance) * 100) : 0;
  const netCashFlow = income - effectiveExpense;
  const hasExplicitActualSavings = actualSavingsSetAside !== undefined;
  const resolvedActualSavings = hasExplicitActualSavings ? Number(actualSavingsSetAside) || 0 : 0;
  const savingsBase = hasExplicitActualSavings ? (income > 0 ? income : allowance) : income;
  const savingsNumerator = hasExplicitActualSavings ? resolvedActualSavings : netCashFlow;
  const savingsRatePct = savingsBase > 0 ? Math.round((savingsNumerator / savingsBase) * 100) : 0;

  const currentMonthPrefix = todayIso.slice(0, 7);
  const elapsedDays =
    monthKey === currentMonthPrefix
      ? Math.max(1, Math.min(daysInMonthKey(monthKey), Number(todayIso.slice(8, 10)) || 1))
      : daysInMonthKey(monthKey);
  const avgDailySpending = +(effectiveExpense / elapsedDays).toFixed(2);

  const expenseDeltaPct =
    prevExpense > 0 ? Math.round(((effectiveExpense - prevExpense) / prevExpense) * 100) : null;

  const categoryBreakdown = Array.from(categoryTotals.entries())
    .map(([category, total]) => ({
      category,
      total: +total.toFixed(2),
      pct: expense > 0 ? Math.round((total / expense) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const recurringExpenses = transactions
    .filter((t) => t.type === 'expense' && t.isRecurring && !isTransferTransaction(t))
    .reduce<TransactionLite[]>((acc, item) => {
      const key = `${item.description.trim().toLowerCase()}|${item.category}`;
      if (!acc.some((x) => `${x.description.trim().toLowerCase()}|${x.category}` === key)) {
        acc.push(item);
      }
      return acc;
    }, []);

  const reviewCount = transactions.filter((t) => t.needsReview && t.date.startsWith(`${monthKey}-`)).length;

  return {
    month: monthKey,
    previousMonth: prevKey,
    allowance: +allowance.toFixed(2),
    savingsTarget: +(Number(monthlySavingsTarget) || INITIAL_MONTHLY_SAVINGS_TARGET).toFixed(2),
    actualSavings: +(Number(actualSavingsSetAside) || 0).toFixed(2),
    income: +income.toFixed(2),
    expense: +effectiveExpense.toFixed(2),
    everydayExpense: +expense.toFixed(2),
    includedLargePurchases: +(Number(extraLargePurchaseSpend) || 0).toFixed(2),
    remainingAllowance: +remainingAllowance.toFixed(2),
    allowanceUsedPct,
    essentialSpend: +essentialSpend.toFixed(2),
    discretionarySpend: +discretionarySpend.toFixed(2),
    savings: +netCashFlow.toFixed(2),
    savingsRatePct,
    avgDailySpending,
    prevIncome: +prevIncome.toFixed(2),
    prevExpense: +prevExpense.toFixed(2),
    prevSavings: +(prevIncome - prevExpense).toFixed(2),
    expenseDeltaPct,
    categoryBreakdown,
    recurringExpenses,
    transactionCount: inMonth.length,
    reviewCount,
  };
}

export interface CollegeExpenseLite {
  id: string;
  academicYear: string;
  category: string;
  amount: string | number | null;
  status: string; // paid | pending | overdue | not_recorded
  isTravelAggregate?: boolean;
}

export interface TravelExpenseLite {
  id: string;
  academicYear: string;
  amount: string | number;
  status: string; // booked | completed | cancelled | summary
}

export function computeCollegeTotals(
  collegeRows: CollegeExpenseLite[],
  travelRows: TravelExpenseLite[],
) {
  const byYear = new Map<
    string,
    {
      academicYear: string;
      recordedCollegeTotal: number;
      collegeExcludingTravel: number;
      travelInCollegeLedger: number;
      travelTabTotal: number;
      combinedNoDoubleCount: number;
      notRecordedCount: number;
      pendingCount: number;
      overdueCount: number;
      categories: Record<string, { amount: number | null; status: string }>;
    }
  >();

  const ensure = (year: string) => {
    if (!byYear.has(year)) {
      byYear.set(year, {
        academicYear: year,
        recordedCollegeTotal: 0,
        collegeExcludingTravel: 0,
        travelInCollegeLedger: 0,
        travelTabTotal: 0,
        combinedNoDoubleCount: 0,
        notRecordedCount: 0,
        pendingCount: 0,
        overdueCount: 0,
        categories: {},
      });
    }
    return byYear.get(year)!;
  };

  for (const r of collegeRows) {
    const bucket = ensure(r.academicYear);
    if (r.status === 'pending') bucket.pendingCount += 1;
    if (r.status === 'overdue') bucket.overdueCount += 1;
    if (r.status === 'not_recorded' || r.amount === null || r.amount === undefined) {
      bucket.notRecordedCount += 1;
      bucket.categories[r.category] = { amount: null, status: 'not_recorded' };
      continue;
    }
    const amt = Number(r.amount) || 0;
    bucket.recordedCollegeTotal += amt;
    if (r.isTravelAggregate || r.category === 'Travel') {
      bucket.travelInCollegeLedger += amt;
    } else {
      bucket.collegeExcludingTravel += amt;
    }
    const existing = bucket.categories[r.category];
    bucket.categories[r.category] = {
      amount: +((existing?.amount ?? 0) + amt).toFixed(2),
      status: r.status,
    };
  }

  for (const tr of travelRows) {
    if (tr.status === 'cancelled') continue;
    const bucket = ensure(tr.academicYear);
    bucket.travelTabTotal += Number(tr.amount) || 0;
  }

  const years = Array.from(byYear.values())
    .map((b) => {
      const authoritativeTravel = b.travelTabTotal > 0 ? b.travelTabTotal : b.travelInCollegeLedger;
      return {
        ...b,
        recordedCollegeTotal: +b.recordedCollegeTotal.toFixed(2),
        collegeExcludingTravel: +b.collegeExcludingTravel.toFixed(2),
        travelInCollegeLedger: +b.travelInCollegeLedger.toFixed(2),
        travelTabTotal: +b.travelTabTotal.toFixed(2),
        combinedNoDoubleCount: +(b.collegeExcludingTravel + authoritativeTravel).toFixed(2),
      };
    })
    .sort((a, b) => a.academicYear.localeCompare(b.academicYear));

  const grandCollegeRecorded = +years.reduce((s, y) => s + y.recordedCollegeTotal, 0).toFixed(2);
  const grandTravelTab = +years.reduce((s, y) => s + y.travelTabTotal, 0).toFixed(2);
  const grandCombinedNoDoubleCount = +years.reduce((s, y) => s + y.combinedNoDoubleCount, 0).toFixed(2);
  const totalNotRecorded = years.reduce((s, y) => s + y.notRecordedCount, 0);

  return {
    years,
    grandCollegeRecorded,
    grandTravelTab,
    grandCombinedNoDoubleCount,
    totalNotRecorded,
  };
}

export interface InvestmentLite {
  id: string;
  name: string;
  assetType: string;
  purchaseAmount: string | number;
  currentValue: string | number;
  realizedGainLoss?: string | number;
  saleDate?: string | null;
}

export interface LiabilityLite {
  id: string;
  name: string;
  amount: string | number;
}

export function computeNetWorth(investments: InvestmentLite[], liabilities: LiabilityLite[]) {
  let totalAssets = 0;
  let investmentsValue = 0;
  let cashAndBank = 0;
  let totalCostBasis = 0;
  let totalRealizedGainLoss = 0;
  const allocMap = new Map<string, number>();

  for (const inv of investments) {
    const val = Number(inv.currentValue) || 0;
    const cost = Number(inv.purchaseAmount) || 0;
    const realized = Number(inv.realizedGainLoss) || 0;
    totalRealizedGainLoss += realized;
    if (inv.saleDate && val === 0) continue;
    totalAssets += val;
    totalCostBasis += cost;
    if (inv.assetType === 'bank_balance' || inv.assetType === 'cash') {
      cashAndBank += val;
    } else {
      investmentsValue += val;
    }
    allocMap.set(inv.assetType, (allocMap.get(inv.assetType) || 0) + val);
  }

  let totalLiabilities = 0;
  for (const liab of liabilities) {
    totalLiabilities += Number(liab.amount) || 0;
  }

  const totalUnrealizedGainLoss = +(totalAssets - totalCostBasis).toFixed(2);
  const netWorth = +(totalAssets - totalLiabilities).toFixed(2);

  const allocation = Array.from(allocMap.entries())
    .map(([assetType, value]) => ({
      assetType,
      label: INVESTMENT_ASSET_TYPES.find((t) => t.id === assetType)?.label || assetType,
      value: +value.toFixed(2),
      pct: totalAssets > 0 ? Math.round((value / totalAssets) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  return {
    totalAssets: +totalAssets.toFixed(2),
    investmentsValue: +investmentsValue.toFixed(2),
    cashAndBank: +cashAndBank.toFixed(2),
    totalCostBasis: +totalCostBasis.toFixed(2),
    totalUnrealizedGainLoss,
    totalRealizedGainLoss: +totalRealizedGainLoss.toFixed(2),
    totalLiabilities: +totalLiabilities.toFixed(2),
    netWorth,
    allocation,
  };
}

export interface FinanceObservation {
  id: string;
  tone: 'info' | 'warning' | 'positive';
  title: string;
  detail: string;
}

export function computeFinanceObservations(params: {
  monthSummary: ReturnType<typeof computeFinanceMonthSummary>;
  budgets: BudgetUtilizationItem[];
  monthlySeries: Array<{ month: string; expense: number; count: number }>;
  currency?: string;
}): FinanceObservation[] {
  const { monthSummary, budgets, monthlySeries, currency = 'INR' } = params;
  const obs: FinanceObservation[] = [];

  if (monthSummary.transactionCount === 0) {
    obs.push({
      id: 'no_data',
      tone: 'info',
      title: 'No everyday transactions recorded for this month yet',
      detail: 'Add expenses manually or import a CSV statement to unlock category insights, budget alerts, and trend comparisons.',
    });
    return obs;
  }

  const exceeded = budgets.filter((b) => !b.isSavingsTarget && b.status === 'exceeded');
  if (exceeded.length > 0) {
    const top = exceeded[0];
    obs.push({
      id: 'over_budget',
      tone: 'warning',
      title: `${exceeded.length} ${exceeded.length === 1 ? 'category is' : 'categories are'} over budget`,
      detail: `${top.category} has reached ${top.pct}% (${formatMoney(top.spent, currency)} of ${formatMoney(top.limit, currency)}).`,
    });
  } else if (monthSummary.remainingAllowance >= 0 && monthSummary.allowance > 0) {
    obs.push({
      id: 'within_allowance',
      tone: 'positive',
      title: `Within the ${formatMoney(monthSummary.allowance, currency)} allowance`,
      detail: `${formatMoney(monthSummary.remainingAllowance, currency)} remaining (${monthSummary.allowanceUsedPct}% used so far).`,
    });
  }

  if (monthSummary.discretionarySpend > 0) {
    const tenPctSave = Math.round(monthSummary.discretionarySpend * 0.15);
    const total = monthSummary.essentialSpend + monthSummary.discretionarySpend;
    const discPct = total > 0 ? Math.round((monthSummary.discretionarySpend / total) * 100) : 0;
    obs.push({
      id: 'discretionary_potential',
      tone: 'info',
      title: `Discretionary spending is ${discPct}% of recorded spends`,
      detail: `Trimming discretionary expenses (${formatMoney(monthSummary.discretionarySpend, currency)}) by 15% would save about ${formatMoney(tenPctSave, currency)} this month.`,
    });
  }

  if (monthSummary.recurringExpenses.length > 0) {
    obs.push({
      id: 'recurring_active',
      tone: 'info',
      title: `${monthSummary.recurringExpenses.length} recurring expense${monthSummary.recurringExpenses.length === 1 ? '' : 's'} tracked`,
      detail: `Examples: ${monthSummary.recurringExpenses.slice(0, 3).map((r) => r.description).join(', ')}.`,
    });
  }

  if (monthSummary.reviewCount > 0) {
    obs.push({
      id: 'review_pending',
      tone: 'warning',
      title: `${monthSummary.reviewCount} imported or mixed transaction${monthSummary.reviewCount === 1 ? '' : 's'} need review`,
      detail: 'Open Everyday Expenses and filter by "Needs Review" to confirm categories or split combined bills.',
    });
  }

  const populatedMonths = monthlySeries.filter((m) => m.count > 0);
  if (populatedMonths.length >= 2) {
    const avg = populatedMonths.reduce((s, m) => s + m.expense, 0) / populatedMonths.length;
    const peak = populatedMonths.reduce((best, m) => (m.expense > best.expense ? m : best), populatedMonths[0]);
    if (peak.expense > avg * 1.25) {
      obs.push({
        id: 'spike_month',
        tone: 'info',
        title: `Highest spending month: ${getMonthLabel(peak.month)}`,
        detail: `${formatMoney(peak.expense, currency)} spent, compared to your recorded monthly average of ${formatMoney(avg, currency)}.`,
      });
    }
  }

  return obs;
}

/**
 * Neutralizes spreadsheet formula injection for exported CSV cells.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildTransactionsCsv(rows: TransactionLite[]): string {
  const headers = [
    'Date',
    'Type',
    'Amount',
    'Currency',
    'Category',
    'Subcategory',
    'Classification',
    'Description',
    'Payment Method',
    'Recurring',
    'Recurrence Interval',
    'Split',
    'Needs Review',
    'Notes',
  ];
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        escapeCsvCell(r.date),
        escapeCsvCell(r.type),
        escapeCsvCell(Number(r.amount || 0).toFixed(2)),
        escapeCsvCell(r.currency || 'INR'),
        escapeCsvCell(r.category),
        escapeCsvCell(r.subcategory || ''),
        escapeCsvCell(r.classification || 'discretionary'),
        escapeCsvCell(r.description),
        escapeCsvCell(r.paymentMethod || ''),
        escapeCsvCell(r.isRecurring ? 'yes' : 'no'),
        escapeCsvCell(r.recurrenceInterval || 'none'),
        escapeCsvCell(r.isSplit ? 'yes' : 'no'),
        escapeCsvCell(r.needsReview ? 'yes' : 'no'),
        escapeCsvCell(r.notes || ''),
      ].join(','),
    ),
  ];
  return lines.join('\n');
}

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}
