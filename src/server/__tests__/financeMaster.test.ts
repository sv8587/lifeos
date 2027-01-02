import assert from 'node:assert/strict';
import {
  DEFAULT_ALLOWANCE_BUDGETS,
  HISTORICAL_COLLEGE_SEED,
  HISTORICAL_TRAVEL_SEED,
  INITIAL_MONTHLY_ALLOWANCE,
  INITIAL_MONTHLY_SAVINGS_TARGET,
  SAVINGS_BUDGET_KEY,
  buildTransactionsCsv,
  computeBudgetUtilization,
  computeCollegeTotals,
  computeFinanceMonthSummary,
  computeFinanceObservations,
  computeNetWorth,
  escapeCsvCell,
  isSafeHttpUrl,
  suggestCategoryAndType,
  validateSplits,
  type TransactionLite,
  type TransactionSplitLite,
} from '../../lib/financeHelpers.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running Finance Master test suite...');

test('Default ₹5,000 allowance allocation sums accurately', () => {
  const sum = DEFAULT_ALLOWANCE_BUDGETS.reduce((s, b) => s + b.limit, 0);
  assert.equal(sum, INITIAL_MONTHLY_ALLOWANCE);
  const savRow = DEFAULT_ALLOWANCE_BUDGETS.find((b) => b.category === SAVINGS_BUDGET_KEY);
  assert.equal(savRow?.limit, INITIAL_MONTHLY_SAVINGS_TARGET);
  const expSum = DEFAULT_ALLOWANCE_BUDGETS.filter((b) => b.category !== SAVINGS_BUDGET_KEY).reduce((s, b) => s + b.limit, 0);
  assert.equal(expSum, 4250);
});

test('Auto-category classifier handles everyday merchants and flags mixed spends', () => {
  assert.equal(suggestCategoryAndType("Domino's Pizza").category, 'Food outside mess');
  assert.equal(suggestCategoryAndType('Blinkit milk & bread').category, 'Groceries & essentials');
  assert.equal(suggestCategoryAndType('Blinkit milk & bread').needsReview, true);
  assert.equal(suggestCategoryAndType('Uber auto to station').category, 'Local transportation');
  assert.equal(suggestCategoryAndType('Sunscreen and shampoo').category, 'Personal care');
  assert.equal(suggestCategoryAndType('Assignment xerox & notebooks').category, 'College supplies');
  assert.equal(suggestCategoryAndType('Jio recharge 299').category, 'Mobile & subscriptions');
  assert.equal(suggestCategoryAndType('PVR Movie outing').category, 'Entertainment & social');

  const mixed = suggestCategoryAndType('Cab + Lunch');
  assert.equal(mixed.isLikelyMixed, true);
  assert.equal(mixed.needsReview, true);
});

test('Split transaction validation strictly reconciles totals', () => {
  const ok = validateSplits(500, [
    { category: 'Local transportation', amount: 200 },
    { category: 'Food outside mess', amount: 300 },
  ]);
  assert.equal(ok.valid, true);
  assert.equal(ok.remaining, 0);

  const badSum = validateSplits(500, [
    { category: 'Local transportation', amount: 200 },
    { category: 'Food outside mess', amount: 250 },
  ]);
  assert.equal(badSum.valid, false);
  assert.equal(badSum.remaining, 50);

  const tooFew = validateSplits(500, [{ category: 'Food outside mess', amount: 500 }]);
  assert.equal(tooFew.valid, false);
});

test('Split-aware month summary counts parent once, attributes categories from splits, and excludes transfers', () => {
  const txs: TransactionLite[] = [
    {
      id: 't1',
      type: 'expense',
      amount: 500,
      currency: 'INR',
      category: 'Miscellaneous',
      classification: 'discretionary',
      description: 'Cab + Lunch',
      date: '2027-01-10',
      isSplit: true,
    },
    {
      id: 't2',
      type: 'expense',
      amount: 1000,
      currency: 'INR',
      category: 'Miscellaneous',
      classification: 'transfer',
      accountTransfer: true,
      description: 'Self transfer to FD',
      date: '2027-01-11',
    },
    {
      id: 't3',
      type: 'income',
      amount: 5000,
      currency: 'INR',
      category: 'Allowance',
      description: 'January Allowance',
      date: '2027-01-01',
    },
  ];
  const splits = new Map<string, TransactionSplitLite[]>([
    [
      't1',
      [
        { category: 'Local transportation', amount: 200, classification: 'essential' },
        { category: 'Food outside mess', amount: 300, classification: 'discretionary' },
      ],
    ],
  ]);

  const summary = computeFinanceMonthSummary(txs, '2027-01', '2027-01-15', splits, 5000, 750, 750, 0);
  assert.equal(summary.expense, 500);
  assert.equal(summary.remainingAllowance, 4500);
  assert.equal(summary.essentialSpend, 200);
  assert.equal(summary.discretionarySpend, 300);
  assert.equal(summary.actualSavings, 750);
  assert.equal(summary.categoryBreakdown.find((c) => c.category === 'Local transportation')?.total, 200);
  assert.equal(summary.categoryBreakdown.find((c) => c.category === 'Food outside mess')?.total, 300);

  const bud = computeBudgetUtilization(
    txs,
    [
      { month: '2027-01', category: 'Local transportation', limitAmount: 750 },
      { month: '2027-01', category: 'Food outside mess', limitAmount: 900 },
      { month: '2027-01', category: SAVINGS_BUDGET_KEY, limitAmount: 750 },
    ],
    '2027-01',
    80,
    5000,
    0,
    splits,
  );
  assert.equal(bud.categories.find((c) => c.category === 'Local transportation')?.spent, 200);
  assert.equal(bud.categories.find((c) => c.category === 'Food outside mess')?.spent, 300);
  assert.equal(bud.expenseBudgetTotal, 1650);
  assert.equal(bud.savingsTargetFromBudget, 750);
});

test('Large purchases only impact allowance when explicitly opted in', () => {
  const summary = computeFinanceMonthSummary([], '2027-01', '2027-01-15', undefined, 5000, 750, 0, 1200);
  assert.equal(summary.expense, 1200);
  assert.equal(summary.everydayExpense, 0);
  assert.equal(summary.includedLargePurchases, 1200);
  assert.equal(summary.remainingAllowance, 3800);
});

test('College Year 1 & Year 2 totals preserve not_recorded and NEVER double-count Year 1 Travel ₹60,625', () => {
  const totals = computeCollegeTotals(
    HISTORICAL_COLLEGE_SEED.map((r, i) => ({ id: `c${i}`, ...r })),
    HISTORICAL_TRAVEL_SEED.map((r, i) => ({ id: `tr${i}`, ...r })),
  );
  const y1 = totals.years.find((y) => y.academicYear === 'Year 1')!;
  const y2 = totals.years.find((y) => y.academicYear === 'Year 2')!;

  assert.equal(y1.recordedCollegeTotal, 766583.05);
  assert.equal(y1.collegeExcludingTravel, 705958.05);
  assert.equal(y1.travelTabTotal, 60625);
  assert.equal(y1.combinedNoDoubleCount, 766583.05); // NOT 827,208.05!

  assert.equal(y2.recordedCollegeTotal, 601650);
  assert.equal(y2.notRecordedCount, 2); // Travel & Personal kept distinct from 0
  assert.equal(y2.travelTabTotal, 41822);
  assert.equal(y2.combinedNoDoubleCount, 643472);

  assert.equal(totals.grandTravelTab, 102447);
  assert.equal(totals.grandCombinedNoDoubleCount, 1410055.05);
});

test('Net worth computes assets, liabilities, unrealized and realized gains', () => {
  const nw = computeNetWorth(
    [
      { id: '1', name: 'Index Fund', assetType: 'mutual_fund', purchaseAmount: 10000, currentValue: 12500, realizedGainLoss: 500 },
      { id: '2', name: 'Savings Bank', assetType: 'bank_balance', purchaseAmount: 5000, currentValue: 5000, realizedGainLoss: 0 },
    ],
    [{ id: 'l1', name: 'Card Due', amount: 1500 }],
  );
  assert.equal(nw.totalAssets, 17500);
  assert.equal(nw.investmentsValue, 12500);
  assert.equal(nw.cashAndBank, 5000);
  assert.equal(nw.totalUnrealizedGainLoss, 2500);
  assert.equal(nw.totalRealizedGainLoss, 500);
  assert.equal(nw.totalLiabilities, 1500);
  assert.equal(nw.netWorth, 16000);
});

test('Security helpers: receipt URL check and CSV formula injection neutralization', () => {
  assert.equal(isSafeHttpUrl('https://example.com/receipt.pdf'), true);
  assert.equal(isSafeHttpUrl('http://localhost/r.png'), true);
  assert.equal(isSafeHttpUrl(''), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);

  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  const csv = buildTransactionsCsv([
    {
      id: 'x',
      type: 'expense',
      amount: 100,
      currency: 'INR',
      category: 'Food outside mess',
      description: '=cmd|calc',
      date: '2027-01-10',
    },
  ]);
  assert.ok(csv.includes("'=cmd|calc"));
});

test('Observations stay honest when month has no transactions', () => {
  const emptySummary = computeFinanceMonthSummary([], '2027-01', '2027-01-15');
  const obs = computeFinanceObservations({ monthSummary: emptySummary, budgets: [], monthlySeries: [] });
  assert.equal(obs.length, 1);
  assert.equal(obs[0].id, 'no_data');
});

console.log(`All ${passed} Finance Master tests passed.`);
