import assert from 'node:assert/strict';
import {
  OVERALL_BUDGET_KEY,
  buildTransactionsCsv,
  computeBudgetUtilization,
  computeFinanceMonthSummary,
  escapeCsvCell,
  formatMoney,
  parseCsvLine,
} from '../../lib/financeHelpers.ts';
import { computeReadingInsights, computeReadingStreak } from '../../lib/readingHelpers.ts';
import {
  CURRICULUM_2027,
  SUGGESTED_SKILLS_LIBRARY,
  buildSeededWeeks,
  computeLearningStreak,
  computeMonthlyTrackProgress,
} from '../../lib/growthCurriculum2027.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

// ---------- Finance helpers ----------
test('formatMoney formats INR with ₹ symbol and supports USD', () => {
  const inr = formatMoney(12500, 'INR');
  assert.match(inr, /₹/);
  assert.match(inr, /12,500/);
  const usd = formatMoney(42.5, 'USD');
  assert.match(usd, /\$/);
});

test('escapeCsvCell neutralizes CSV formula injection characters', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd'), "'+cmd");
  assert.equal(escapeCsvCell('@evil'), "'@evil");
  assert.equal(escapeCsvCell('Normal text'), 'Normal text');
});

test('buildTransactionsCsv + parseCsvLine round-trip quoted values cleanly', () => {
  const csv = buildTransactionsCsv([
    {
      id: 't1',
      date: '2027-01-05',
      type: 'expense',
      amount: 450,
      currency: 'INR',
      category: 'Food & Groceries',
      description: 'Lunch, canteen',
      paymentMethod: 'UPI',
      notes: 'Hostel',
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  const header = parseCsvLine(lines[0]);
  const cols = parseCsvLine(lines[1]);
  assert.equal(cols[0], '2027-01-05');
  assert.equal(cols[header.indexOf('Description')], 'Lunch, canteen');
});

test('computeBudgetUtilization calculates warnings, exceeded status, and carry-over', () => {
  const res = computeBudgetUtilization(
    [
      { id: 't1', type: 'expense', amount: 4800, currency: 'INR', category: 'Other', description: 'Rent share', date: '2027-01-03' },
      { id: 't2', type: 'expense', amount: 2500, currency: 'INR', category: 'Food', description: 'Mess', date: '2027-01-05' },
      { id: 't3', type: 'expense', amount: 1200, currency: 'INR', category: 'Books', description: 'Textbooks', date: '2027-01-07' },
    ],
    [
      { month: '2027-01', category: OVERALL_BUDGET_KEY, limitAmount: 10000 },
      { month: '2027-01', category: 'Food', limitAmount: 3000 },
      { month: '2027-01', category: 'Books', limitAmount: 1000 },
    ],
    '2027-01',
    80,
    0,
    500,
  );
  assert.ok(res.overall);
  assert.equal(res.overall.limit, 10500);
  assert.equal(res.overall.remaining, 2000);
  assert.equal(res.overall.status, 'warning');
  const books = res.categories.find((c) => c.category === 'Books');
  assert.equal(books?.status, 'exceeded');
});

test('computeFinanceMonthSummary calculates income, expenses, savings rate, and MoM delta', () => {
  const sum = computeFinanceMonthSummary(
    [
      { id: '1', type: 'income', amount: 20000, currency: 'INR', category: 'Income', description: 'Stipend', date: '2027-01-01', paymentMethod: 'UPI', isRecurring: false, recurrenceInterval: 'none' },
      { id: '2', type: 'expense', amount: 5000, currency: 'INR', category: 'Food', description: 'Mess', date: '2027-01-02', paymentMethod: 'UPI', isRecurring: true, recurrenceInterval: 'monthly' },
      { id: 'p1', type: 'expense', amount: 4000, currency: 'INR', category: 'Food', description: 'Prev', date: '2026-12-10', paymentMethod: 'UPI', isRecurring: false, recurrenceInterval: 'none' },
    ],
    '2027-01',
    '2027-01-10',
  );
  assert.equal(sum.income, 20000);
  assert.equal(sum.expense, 5000);
  assert.equal(sum.savings, 15000);
  assert.equal(sum.savingsRatePct, 75);
  assert.equal(sum.expenseDeltaPct, 25);
  assert.equal(sum.recurringExpenses.length, 1);
});

// ---------- Reading helpers ----------
test('computeReadingStreak tracks consecutive days ending today or yesterday', () => {
  assert.equal(computeReadingStreak(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01'), 3);
  assert.equal(computeReadingStreak(['2026-12-31', '2026-12-30'], '2027-01-01'), 2);
  assert.equal(computeReadingStreak(['2026-12-28'], '2027-01-01'), 0);
});

test('computeReadingInsights aggregates pages, hours, completion days, and genres', () => {
  const insights = computeReadingInsights(
    [
      { id: 'b1', title: 'Book A', author: 'Author X', genre: 'Science', totalPages: 200, currentPage: 200, status: 'completed', startDate: '2027-01-01', completionDate: '2027-01-10', rating: 4.5 },
      { id: 'b2', title: 'Book B', author: 'Author Y', genre: 'Fiction', totalPages: 300, currentPage: 50, status: 'currently_reading', startDate: '2027-01-05', completionDate: null, rating: null },
    ],
    [
      { id: 's1', bookId: 'b1', date: '2027-01-09', pagesRead: 40, durationMinutes: 60 },
      { id: 's2', bookId: 'b1', date: '2027-01-10', pagesRead: 60, durationMinutes: 90 },
    ],
    '2027-01-10',
    2027,
  );
  assert.equal(insights.completedThisYearCount, 1);
  assert.equal(insights.currentlyReadingCount, 1);
  assert.equal(insights.totalPagesRead, 100);
  assert.equal(insights.totalHours, 2.5);
  assert.equal(insights.streakDays, 2);
  assert.equal(insights.avgCompletionDays, 10);
});

// ---------- Two-track 2027 Skills & Growth curriculum ----------
test('CURRICULUM_2027 contains exactly 24 tracks: 1 academic + 1 non_academic per month', () => {
  assert.equal(CURRICULUM_2027.length, 24);
  for (let m = 1; m <= 12; m++) {
    const forMonth = CURRICULUM_2027.filter((t) => t.month === m);
    assert.equal(forMonth.length, 2, `Month ${m} should have exactly 2 tracks`);
    assert.ok(forMonth.some((t) => t.trackKind === 'academic'), `Month ${m} missing academic track`);
    assert.ok(forMonth.some((t) => t.trackKind === 'non_academic'), `Month ${m} missing non_academic track`);
    for (const track of forMonth) {
      assert.equal(track.weeks.length, 4, `${track.title} must have 4 weeks`);
      assert.ok(track.finalProjectTitle.length > 0);
      assert.ok(track.finalAssessmentPrompt.length > 0);
      assert.ok(track.reflectionQuestions.length >= 1);
      for (const wk of track.weeks) {
        assert.ok(wk.activities.length >= 1, `${track.title} week ${wk.weekNumber} needs activities`);
        assert.ok(wk.milestone.length > 0, `${track.title} week ${wk.weekNumber} needs a milestone`);
      }
    }
  }
});

test('computeMonthlyTrackProgress computes strictly from completed items and final project', () => {
  const weeks = buildSeededWeeks(CURRICULUM_2027[0]);
  assert.equal(computeMonthlyTrackProgress(weeks, false), 0);
  weeks[0].activities[0].completed = true;
  const partial = computeMonthlyTrackProgress(weeks, false);
  assert.ok(partial > 0 && partial < 100);
  weeks.forEach((w) => {
    w.milestoneCompleted = true;
    w.activities.forEach((a) => { a.completed = true; });
  });
  assert.equal(computeMonthlyTrackProgress(weeks, true), 100);
});

test('SUGGESTED_SKILLS_LIBRARY links all 5 existing languages without duplicates', () => {
  const langs = SUGGESTED_SKILLS_LIBRARY.filter((s) => s.category === 'Languages').map((s) => s.languageLink);
  assert.deepEqual(langs.sort(), ['French', 'German', 'Sanskrit', 'Spanish', 'Tamil']);
});

test('computeLearningStreak counts consecutive learning days', () => {
  assert.equal(computeLearningStreak(['2027-01-01', '2026-12-31', '2026-12-29'], '2027-01-01'), 2);
});

console.log(`\nAll ${passed} finance/reading/growth tests passed!`);
