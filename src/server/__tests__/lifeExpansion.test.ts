import assert from 'node:assert/strict';
import {
  addDaysIso,
  buildDefaultVisionPillars,
  buildResetChecklist,
  computeChallengeStreaks,
  daysUntilBirthday,
  isSafeWebUrl,
} from '../../lib/lifeExpansionHelpers.ts';

// 1. Reset checklist templates
const weeklyChecklist = buildResetChecklist('weekly');
assert.ok(weeklyChecklist.length >= 5, 'weekly checklist should have multiple items');
assert.ok(weeklyChecklist.every((i) => !i.done && i.label.length > 0 && i.id.length > 0));
assert.ok(buildResetChecklist('emergency').length >= 4);

// 2. Default vision pillars
const pillars = buildDefaultVisionPillars();
assert.equal(pillars.length, 7, 'should initialize 7 life pillars');
assert.ok(pillars.every((p) => p.progressPercent === 0 && p.linkedGoalId === null));

// 3. Date addition (UTC safe)
assert.equal(addDaysIso('2027-01-01', 29), '2027-01-30');
assert.equal(addDaysIso('2026-12-30', 3), '2027-01-02');
assert.equal(addDaysIso('2027-01-01', -1), '2026-12-31');

// 4. Challenge streak calculation
const emptyStreak = computeChallengeStreaks([], '2027-01-10');
assert.deepEqual(emptyStreak, { currentStreak: 0, bestStreak: 0, completedDaysCount: 0 });

const streaks = computeChallengeStreaks(
  ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-08', '2027-01-09', '2027-01-10'],
  '2027-01-10',
);
assert.equal(streaks.currentStreak, 3);
assert.equal(streaks.bestStreak, 4);
assert.equal(streaks.completedDaysCount, 7);

// Yesterday counts toward current streak if today not checked in yet
const yesterdayStreak = computeChallengeStreaks(['2027-01-08', '2027-01-09'], '2027-01-10');
assert.equal(yesterdayStreak.currentStreak, 2);

// 5. Safe web URL check
assert.equal(isSafeWebUrl(''), true);
assert.equal(isSafeWebUrl('https://example.com/article'), true);
assert.equal(isSafeWebUrl('http://localhost:3000/docs'), true);
assert.equal(isSafeWebUrl('javascript:alert(1)'), false);
assert.equal(isSafeWebUrl('data:text/html,hi'), false);
assert.equal(isSafeWebUrl('ftp://files.example.com'), false);

// 6. Birthday countdown
assert.equal(daysUntilBirthday('2005-01-10', '2027-01-10'), 0);
assert.equal(daysUntilBirthday('2005-01-15', '2027-01-10'), 5);
assert.equal(daysUntilBirthday('2005-01-05', '2027-01-10'), 360);
assert.equal(daysUntilBirthday(null, '2027-01-10'), null);

console.log('lifeExpansion.test.ts: all assertions passed');
