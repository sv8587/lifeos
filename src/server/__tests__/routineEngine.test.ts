import assert from 'node:assert/strict';
import {
  buildWeeklyAdaptationAnalysis,
  DEFAULT_LIFESTYLE_PROFILE,
  evaluateDermSafetyFlag,
  generatePersonalizedRoutine,
  getKathakFocusForDate,
} from '../../lib/routineEngine.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('DEFAULT_LIFESTYLE_PROFILE matches exact user baseline specifications', () => {
  const p = DEFAULT_LIFESTYLE_PROFILE;
  assert.equal(p.scheduleProfile.collegeWakeEarly, '06:00');
  assert.equal(p.scheduleProfile.collegeWakeLate, '09:00');
  assert.equal(p.scheduleProfile.commuteMinutes, 10);
  assert.equal(p.scheduleProfile.schedulePreference, 'flexible');

  assert.equal(p.skinProfile.age, 20);
  assert.equal(p.skinProfile.skinType, 'dry');
  assert.equal(p.skinProfile.monthlyBudgetInr, 1000);
  assert.ok(p.skinProfile.existingProducts.some((x) => /Dot & Key/i.test(x)));
  assert.ok(p.skinProfile.existingProducts.some((x) => /Himalaya/i.test(x)));
  assert.ok(p.skinProfile.existingProducts.some((x) => /Hyphen/i.test(x)));

  assert.equal(p.hairProfile.monthlyBudgetInr, 1000);
  assert.equal(p.hairProfile.preferredWashTime, 'morning');
  assert.ok(p.hairProfile.existingProducts.some((x) => /TRESemm/i.test(x)));
  assert.ok(p.hairProfile.existingProducts.some((x) => /Sunsilk/i.test(x)));
  assert.ok(p.hairProfile.existingProducts.some((x) => /Oréal/i.test(x)));
  assert.ok(p.hairProfile.existingProducts.some((x) => /Livon/i.test(x)));
  assert.ok(p.hairProfile.existingProducts.some((x) => /castor/i.test(x)));
  assert.equal(evaluateDermSafetyFlag(p.hairProfile), true);

  assert.deepEqual(p.fitnessProfile.priorities, ['flexibility', 'strength', 'weight_management']);
  assert.equal(p.fitnessProfile.level, 'beginner');
  assert.equal(p.fitnessProfile.dailyShortYogaOnGymDays, true);

  assert.deepEqual(p.hobbiesProfile.kathakDays, [3, 5]);
  assert.equal(p.hobbiesProfile.videoEditingMinutes, 45);
  assert.equal(p.adaptationMode, 'hybrid');
});

test('generatePersonalizedRoutine covers all 9 domains and exact weekly template', () => {
  const items = generatePersonalizedRoutine(DEFAULT_LIFESTYLE_PROFILE);
  const domains = new Set(items.map((i) => i.domain));
  for (const expected of [
    'skincare',
    'haircare',
    'yoga',
    'fitness',
    'kathak',
    'creative',
    'reading',
    'journaling',
    'grooming',
  ]) {
    assert.ok(domains.has(expected as typeof items[number]['domain']), `Missing domain ${expected}`);
  }

  // Exact weekly fitness template
  const byTitle = (re: RegExp) => items.find((i) => re.test(i.title));
  assert.deepEqual(byTitle(/Strength Training A/i)?.weekdays, [1]); // Mon
  assert.deepEqual(byTitle(/Yoga & Pilates/i)?.weekdays, [2]); // Tue
  assert.deepEqual(byTitle(/Kathak Practice/i)?.weekdays, [3, 5]); // Wed & Fri
  assert.deepEqual(byTitle(/Strength Training B/i)?.weekdays, [4]); // Thu
  assert.deepEqual(byTitle(/Walking \/ Active Recovery/i)?.weekdays, [6]); // Sat
  assert.deepEqual(byTitle(/Rest & Gentle/i)?.weekdays, [0]); // Sun

  // Beginner exercises include sets, reps, rest, cues, and progression
  const strengthA = byTitle(/Strength Training A/i)!;
  assert.ok(strengthA.beginnerExercises.length >= 4);
  for (const ex of strengthA.beginnerExercises) {
    assert.ok(ex.sets && ex.reps && ex.restSeconds > 0 && ex.cues && ex.progression);
  }

  // Daily short yoga covers all 7 days with a short minimum version
  const yoga = byTitle(/Daily Yoga & Dance Mobility/i)!;
  assert.deepEqual(yoga.weekdays, [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(yoga.minimumDurationMinutes <= 7);

  // Every item has at least one minimum step and flexible window label
  for (const item of items) {
    assert.ok(item.minimumSteps.length >= 1, `Missing minimum steps on ${item.title}`);
    assert.ok(item.windowLabel.length > 0, `Missing windowLabel on ${item.title}`);
  }
});

test('evaluateDermSafetyFlag flags concerning symptoms and stays false when calm', () => {
  assert.equal(
    evaluateDermSafetyFlag({
      ...DEFAULT_LIFESTYLE_PROFILE.hairProfile,
      dermAssessmentFlag: false,
      regularDandruff: false,
      significantFlakes: false,
      scalpItching: false,
      hairFallThroughoutDay: false,
      noticeableThinning: false,
    }),
    false,
  );
  assert.equal(
    evaluateDermSafetyFlag({
      ...DEFAULT_LIFESTYLE_PROFILE.hairProfile,
      dermAssessmentFlag: false,
      regularDandruff: true,
      scalpItching: true,
      significantFlakes: false,
      hairFallThroughoutDay: false,
      noticeableThinning: false,
    }),
    true,
  );
});

test('getKathakFocusForDate rotates cleanly across practice topics', () => {
  const rot = DEFAULT_LIFESTYLE_PROFILE.hobbiesProfile.kathakFocusRotation;
  const f1 = getKathakFocusForDate('2026-12-30', rot);
  const f2 = getKathakFocusForDate('2027-01-02', rot);
  assert.ok(rot.includes(f1));
  assert.ok(rot.includes(f2));
  assert.notEqual(f1, f2);
});

test('buildWeeklyAdaptationAnalysis counts minimum wins and creates approval-gated suggestions', () => {
  const items = [
    { id: 'fit_1', domain: 'fitness', title: 'Strength A', durationMinutes: 30, minimumDurationMinutes: 12, weekdays: [1], isActive: true },
    { id: 'yog_1', domain: 'yoga', title: 'Daily Yoga', durationMinutes: 12, minimumDurationMinutes: 6, weekdays: [0, 1, 2, 3, 4, 5, 6], isActive: true },
    { id: 'sk_1', domain: 'skincare', title: 'AM Care', durationMinutes: 15, minimumDurationMinutes: 3, weekdays: [0, 1, 2, 3, 4, 5, 6], isActive: true },
  ];
  const instances = [
    { itemId: 'yog_1', date: '2026-12-28', status: 'minimum', skipReason: '', actualMinutes: 6 },
    { itemId: 'yog_1', date: '2026-12-29', status: 'completed', skipReason: '', actualMinutes: 12 },
    { itemId: 'fit_1', date: '2026-12-28', status: 'skipped', skipReason: 'Low energy', actualMinutes: null },
    { itemId: 'fit_1', date: '2026-12-29', status: 'skipped', skipReason: 'College workload', actualMinutes: null },
  ];
  const feedbacks = [
    { date: '2026-12-28', energy: 2, stress: 4, sleepQuality: 2, soreness: 4, skinCondition: 'tight dry', scalpCondition: 'itchy flakes', hairFallPerception: 'moderate' },
    { date: '2026-12-29', energy: 2, stress: 4, sleepQuality: 3, soreness: 4, skinCondition: 'tight', scalpCondition: 'dandruff flakes', hairFallPerception: 'moderate' },
  ];

  const report = buildWeeklyAdaptationAnalysis({
    items,
    instances,
    dailyFeedbacks: feedbacks,
    weekAnswers: { exhausting: 'Late college lab', nextWeekPriorities: 'Keep yoga gentle, prioritize sleep' },
    hairProfile: DEFAULT_LIFESTYLE_PROFILE.hairProfile,
  });

  // 2 done/min out of 4 tracked = 50%
  assert.equal(report.completionPct, 50);
  assert.equal(report.minimumCount, 1);
  assert.ok(report.suggestedAdjustments.some((s) => s.proposedChange['action'] === 'reduce_domain_duration'));
  assert.ok(report.suggestedAdjustments.some((s) => s.proposedChange['action'] === 'flag_minimum_skincare'));
  assert.ok(report.suggestedAdjustments.some((s) => s.proposedChange['action'] === 'note_derm_review'));
  assert.ok(/not medical advice|do not guarantee/i.test(report.disclaimer));
});

test('buildWeeklyAdaptationAnalysis suggests gentle progression when recovery is strong', () => {
  const items = [
    { id: 'fit_1', domain: 'fitness', title: 'Strength A', durationMinutes: 25, minimumDurationMinutes: 10, weekdays: [1, 2, 4], isActive: true },
  ];
  const instances = [
    { itemId: 'fit_1', date: '2026-12-28', status: 'completed', skipReason: '', actualMinutes: 25 },
    { itemId: 'fit_1', date: '2026-12-29', status: 'completed', skipReason: '', actualMinutes: 25 },
    { itemId: 'fit_1', date: '2026-12-30', status: 'completed', skipReason: '', actualMinutes: 25 },
  ];
  const feedbacks = [
    { date: '2026-12-28', energy: 4, stress: 2, sleepQuality: 4, soreness: 2, skinCondition: 'calm', scalpCondition: 'calm', hairFallPerception: 'low' },
    { date: '2026-12-29', energy: 5, stress: 2, sleepQuality: 4, soreness: 1, skinCondition: 'calm', scalpCondition: 'calm', hairFallPerception: 'low' },
  ];

  const report = buildWeeklyAdaptationAnalysis({
    items,
    instances,
    dailyFeedbacks: feedbacks,
    weekAnswers: {},
    hairProfile: {
      ...DEFAULT_LIFESTYLE_PROFILE.hairProfile,
      dermAssessmentFlag: false,
      regularDandruff: false,
      significantFlakes: false,
      scalpItching: false,
      hairFallThroughoutDay: false,
      noticeableThinning: false,
    },
  });

  assert.equal(report.completionPct, 100);
  assert.ok(report.suggestedAdjustments.some((s) => s.proposedChange['action'] === 'gentle_fitness_progression'));
  assert.equal(report.suggestedAdjustments.some((s) => s.proposedChange['action'] === 'note_derm_review'), false);
});

console.log(`\nALL ${passed} ROUTINE ENGINE TESTS PASSED.`);
