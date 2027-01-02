import type { BudgetUtilizationItem, FinanceObservation } from '../../lib/financeHelpers';

export type FinanceTabId =
  | 'overview'
  | 'expenses'
  | 'budgets'
  | 'college'
  | 'travel'
  | 'investments'
  | 'large_purchases'
  | 'savings'
  | 'analytics';

export const FINANCE_TABS: ReadonlyArray<{ id: FinanceTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'expenses', label: 'Everyday Expenses' },
  { id: 'budgets', label: 'Budgets' },
  { id: 'college', label: 'College Expenses' },
  { id: 'travel', label: 'Travel' },
  { id: 'investments', label: 'Investments & Net Worth' },
  { id: 'large_purchases', label: 'Large Purchases' },
  { id: 'savings', label: 'Savings Goals' },
  { id: 'analytics', label: 'Analytics' },
];

export interface FinancePrefs {
  defaultCurrency: string;
  monthlySpendingLimit: string | number;
  monthlyAllowance: string | number;
  monthlySavingsTarget: string | number;
  carryOverSavings: boolean;
  carryOverCategories: boolean;
  countInvestmentsAsSavings: boolean;
  lowBudgetWarnPct: number;
  customCategories: string[];
  monthlyReviewDay: number;
}

export interface TransactionSplitRow {
  id?: string;
  transactionId?: string;
  category: string;
  subcategory?: string;
  amount: string | number;
  classification: 'essential' | 'discretionary';
  notes?: string;
}

export interface TransactionRow {
  id: string;
  type: 'income' | 'expense';
  amount: string | number;
  currency: string;
  category: string;
  subcategory: string;
  classification: 'essential' | 'discretionary' | 'transfer';
  description: string;
  originalDescription: string;
  notes: string;
  date: string;
  paymentMethod: string;
  isRecurring: boolean;
  recurrenceInterval: string;
  isSplit: boolean;
  accountTransfer: boolean;
  needsReview: boolean;
  receiptUrl: string;
  sourceRef: string;
  splits?: TransactionSplitRow[];
}

export interface BudgetRow {
  id: string;
  month: string;
  category: string;
  limitAmount: string | number;
  notes: string;
}

export interface SavingsContribution {
  id: string;
  amount: string | number;
  date: string;
  note: string;
}

export interface SavingsGoalRow {
  id: string;
  goalId: string | null;
  title: string;
  category: string;
  targetAmount: string | number;
  currentAmount: string | number;
  currency: string;
  targetDate: string | null;
  notes: string;
  status: string;
  contributions: SavingsContribution[];
}

export interface CollegeExpenseRow {
  id: string;
  academicYear: string;
  semester: string;
  category: string;
  description: string;
  amount: string | number | null;
  currency: string;
  status: 'paid' | 'pending' | 'overdue' | 'not_recorded';
  paymentDate: string | null;
  dueDate: string | null;
  isTravelAggregate: boolean;
  receiptUrl: string;
  notes: string;
  sourceRef: string;
}

export interface TravelExpenseRow {
  id: string;
  academicYear: string;
  route: string;
  origin: string;
  destination: string;
  airline: string;
  bookingDate: string | null;
  travelDate: string | null;
  amount: string | number;
  currency: string;
  status: 'booked' | 'completed' | 'cancelled' | 'summary';
  tripGroupId: string;
  receiptUrl: string;
  notes: string;
  sourceRef: string;
}

export interface InvestmentRow {
  id: string;
  name: string;
  symbol: string;
  assetType: 'stock' | 'mutual_fund' | 'crypto' | 'fixed_deposit' | 'bank_balance' | 'cash' | 'other';
  quantity: string | number;
  purchaseAmount: string | number;
  currentValue: string | number;
  purchaseDate: string | null;
  saleDate: string | null;
  realizedGainLoss: string | number;
  institution: string;
  lastValuatedAt: string | null;
  notes: string;
}

export interface LiabilityRow {
  id: string;
  name: string;
  liabilityType: 'loan' | 'credit_card' | 'payable' | 'other';
  amount: string | number;
  interestRate: string | number;
  dueDate: string | null;
  lastUpdatedAt: string | null;
  notes: string;
}

export interface NetWorthSnapshotRow {
  id: string;
  date: string;
  totalAssets: string | number;
  totalLiabilities: string | number;
  netWorth: string | number;
  investmentsValue: string | number;
  cashAndBank: string | number;
  notes: string;
}

export interface LargePurchaseRow {
  id: string;
  name: string;
  amount: string | number;
  currency: string;
  purchaseDate: string;
  category: string;
  reason: string;
  paymentSource: string;
  includedInAllowance: boolean;
  receiptUrl: string;
  notes: string;
}

export interface MonthlySavingsLogRow {
  id: string;
  month: string;
  plannedAmount: string | number;
  actualSetAside: string | number;
  investmentContribution: string | number;
  notes: string;
}

export interface FinanceOverviewPayload {
  month: string;
  preferences: FinancePrefs;
  categories: string[];
  summary: {
    month: string;
    previousMonth: string;
    allowance: number;
    savingsTarget: number;
    actualSavings: number;
    income: number;
    expense: number;
    everydayExpense: number;
    includedLargePurchases: number;
    remainingAllowance: number;
    allowanceUsedPct: number;
    essentialSpend: number;
    discretionarySpend: number;
    savings: number;
    savingsRatePct: number;
    avgDailySpending: number;
    prevIncome: number;
    prevExpense: number;
    expenseDeltaPct: number | null;
    categoryBreakdown: Array<{ category: string; total: number; pct: number }>;
    recurringExpenses: TransactionRow[];
    transactionCount: number;
    reviewCount: number;
  };
  carryOverAmount: number;
  budgetUtilization: {
    overall: BudgetUtilizationItem | null;
    categories: BudgetUtilizationItem[];
    expenseBudgetTotal: number;
    savingsTargetFromBudget: number;
  };
  monthlySeries: Array<{
    month: string;
    label: string;
    income: number;
    expense: number;
    savings: number;
    actualSavings: number;
    allowance: number;
    count: number;
  }>;
  transactions: TransactionRow[];
  monthTransactions: TransactionRow[];
  budgets: BudgetRow[];
  savingsGoals: SavingsGoalRow[];
  savingsSummary: {
    totalSaved: number;
    totalTarget: number;
    overallPct: number;
    activeCount: number;
    plannedThisMonth: number;
    actualThisMonth: number;
    investmentContributionThisMonth: number;
    goalContribsThisMonth: number;
    hasExplicitMonthlyLog: boolean;
    monthlyLogNotes: string;
  };
  monthlySavingsLogs: MonthlySavingsLogRow[];
  collegeExpenses: CollegeExpenseRow[];
  collegeTotals: {
    years: Array<{
      academicYear: string;
      recordedCollegeTotal: number;
      collegeExcludingTravel: number;
      travelInCollegeLedger: number;
      travelTabTotal: number;
      combinedNoDoubleCount: number;
      notRecordedCount: number;
      pendingCount: number;
      overdueCount: number;
    }>;
    grandCollegeRecorded: number;
    grandTravelTab: number;
    grandCombinedNoDoubleCount: number;
    totalNotRecorded: number;
  };
  travelExpenses: TravelExpenseRow[];
  investments: InvestmentRow[];
  liabilities: LiabilityRow[];
  netWorth: {
    totalAssets: number;
    investmentsValue: number;
    cashAndBank: number;
    totalCostBasis: number;
    totalUnrealizedGainLoss: number;
    totalRealizedGainLoss: number;
    totalLiabilities: number;
    netWorth: number;
    allocation: Array<{ assetType: string; label: string; value: number; pct: number }>;
  };
  netWorthSnapshots: NetWorthSnapshotRow[];
  largePurchases: LargePurchaseRow[];
  largePurchaseTotal: number;
  observations: FinanceObservation[];
  dataGaps: {
    historicalDailyExpensesMissing: boolean;
    investmentsEmpty: boolean;
    collegeNotRecordedCount: number;
  };
}
