import assert from 'node:assert/strict';
import {
  buildPeriodEpisodes,
  calculateCycleInsights,
  CYCLE_DISCLAIMER,
  isValidIsoDate,
} from '../../lib/cycleMath';
import {
  cycleDailyLogSchema,
  cyclePeriodSchema,
  cycleSettingsSchema,
  dailyCheckInSchema,
} from '../validation';
import { DEFAULT_CYCLE_REMINDER_PREFS, DEFAULT_CYCLE_TRACKING_PREFS } from '../../db/schema';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. Date validation
test('isValidIsoDate accepts real calendar dates and rejects invalid ones', () => {
  assert.equal(isValidIsoDate('2026-12-29'), true);
  assert.equal(isValidIsoDate('2024-02-29'), true);
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('2026-13-01'), false);
  assert.equal(isValidIsoDate('29-12-2026'), false);
  assert.equal(isValidIsoDate(''), false);
  assert.equal(isValidIsoDate(null), false);
});

// 2. Empty state — never invent predictions or averages
test('calculateCycleInsights returns insufficient_data with no invented averages on empty state', () => {
  const result = calculateCycleInsights({
    today: '2026-12-29',
    settings: null,
    periods: [],
    dailyLogs: [],
  });
  assert.equal(result.predictionConfidence, 'insufficient_data');
  assert.equal(result.currentCycleDay, null);
  assert.equal(result.averageCycleLengthDays, null);
  assert.equal(result.averageCycleLengthSource, 'none');
  assert.equal(result.averagePeriodDurationDays, null);
  assert.equal(result.predictedNextPeriodStart, null);
  assert.equal(result.estimatedOvulationDate, null);
  assert.equal(result.fertileWindowDays.length, 0);
  assert.match(result.disclaimer, /not medical advice/i);
  assert.match(result.disclaimer, /contraception/i);
});

// 3. Single period with unsure regularity — no invented predictions
test('single period with unsure regularity stays insufficient_data', () => {
  const result = calculateCycleInsights({
    today: '2026-12-29',
    settings: {
      regularity: 'unsure',
      averageCycleLengthDays: 28,
      lastPeriodStartDate: '2026-12-10',
    },
    periods: [{ startDate: '2026-12-10', endDate: '2026-12-14' }],
    dailyLogs: [],
  });
  assert.equal(result.currentCycleDay, 20);
  assert.equal(result.predictionConfidence, 'insufficient_data');
  assert.equal(result.predictedNextPeriodStart, null);
  assert.equal(result.periodStatus, 'no_prediction');
});

// 4. Single period with regular + user estimate -> low confidence
test('single period with regular cycle and user estimate yields low confidence estimate', () => {
  const result = calculateCycleInsights({
    today: '2026-12-20',
    settings: {
      regularity: 'regular',
      averageCycleLengthDays: 28,
      averagePeriodDurationDays: 5,
      enableOvulationEstimate: false,
    },
    periods: [{ startDate: '2026-12-10', endDate: '2026-12-14' }],
    dailyLogs: [],
  });
  assert.equal(result.predictionConfidence, 'low');
  assert.equal(result.averageCycleLengthSource, 'user_estimate');
  assert.equal(result.predictedNextPeriodStart, '2027-01-07');
  assert.equal(result.predictedNextPeriodEnd, '2027-01-11');
  assert.equal(result.daysUntilNextPeriod, 18);
  // Ovulation estimate must stay hidden unless opted in
  assert.equal(result.estimatedOvulationDate, null);
  assert.equal(result.fertileWindowDays.length, 0);
});

// 5. Multi-cycle regular -> high confidence and accurate historical averages
test('multi-cycle regular history yields high confidence and historical averages', () => {
  const result = calculateCycleInsights({
    today: '2026-12-20',
    settings: { regularity: 'regular', enableOvulationEstimate: false },
    periods: [
      { startDate: '2026-07-23', endDate: '2026-07-27' },
      { startDate: '2026-08-20', endDate: '2026-08-24' }, // 28d
      { startDate: '2026-09-18', endDate: '2026-09-22' }, // 29d
      { startDate: '2026-10-16', endDate: '2026-10-20' }, // 28d
      { startDate: '2026-11-13', endDate: '2026-11-17' }, // 28d
      { startDate: '2026-12-11', endDate: '2026-12-15' }, // 28d
    ],
    dailyLogs: [],
  });
  assert.equal(result.averageCycleLengthSource, 'historical');
  assert.equal(result.averageCycleLengthDays, 28);
  assert.equal(result.cycleLengthVariationDays, 1);
  assert.equal(result.predictionConfidence, 'high');
  assert.equal(result.predictedNextPeriodStart, '2027-01-08');
  assert.equal(result.averagePeriodDurationDays, 5);
  assert.equal(result.averagePeriodDurationSource, 'historical');
  assert.equal(result.currentCycleDay, 10);
  // Opt-in is false, so ovulation stays null even with high confidence
  assert.equal(result.estimatedOvulationDate, null);
});

// 6. Medium confidence (2–3 cycles with low variation)
test('three cycles with small variation yields medium confidence', () => {
  const result = calculateCycleInsights({
    today: '2026-12-20',
    settings: { regularity: 'unsure' },
    periods: [
      { startDate: '2026-09-15', endDate: '2026-09-19' },
      { startDate: '2026-10-14', endDate: '2026-10-18' }, // 29d
      { startDate: '2026-11-10', endDate: '2026-11-14' }, // 27d
      { startDate: '2026-12-10', endDate: '2026-12-14' }, // 30d
    ],
    dailyLogs: [],
  });
  assert.equal(result.predictionConfidence, 'medium');
  assert.equal(result.cycleLengthVariationDays, 3);
  assert.equal(result.averageCycleLengthDays, 29);
});

// 7. High variation (>10 days) hides predictions
test('high cycle length variation (>10d) hides predictions', () => {
  const result = calculateCycleInsights({
    today: '2026-12-20',
    settings: { regularity: 'regular' },
    periods: [
      { startDate: '2026-08-01', endDate: '2026-08-05' },
      { startDate: '2026-08-25', endDate: '2026-08-29' }, // 24d
      { startDate: '2026-10-04', endDate: '2026-10-08' }, // 40d -> variation 16d
    ],
    dailyLogs: [],
  });
  assert.equal(result.cycleLengthVariationDays, 16);
  assert.equal(result.predictionConfidence, 'insufficient_data');
  assert.equal(result.predictedNextPeriodStart, null);
  assert.match(result.predictionNote, /vary by 16 days/i);
});

// 8. Irregular regularity pauses predictions even with multiple periods
test('irregular regularity pauses predictions and hides ovulation estimate', () => {
  const result = calculateCycleInsights({
    today: '2026-12-20',
    settings: { regularity: 'irregular', enableOvulationEstimate: true },
    periods: [
      { startDate: '2026-10-01', endDate: '2026-10-05' },
      { startDate: '2026-10-29', endDate: '2026-11-02' },
      { startDate: '2026-11-26', endDate: '2026-11-30' },
    ],
    dailyLogs: [],
  });
  assert.equal(result.predictionConfidence, 'insufficient_data');
  assert.equal(result.predictedNextPeriodStart, null);
  assert.equal(result.estimatedOvulationDate, null);
  assert.equal(result.fertileWindowDays.length, 0);
  assert.match(result.predictionNote, /paused/i);
});

// 9. Contiguous flow log grouping & spotting exclusion
test('contiguous flow logs group into period episodes and spotting is excluded from periodDays', () => {
  const episodes = buildPeriodEpisodes(
    [],
    [
      { date: '2026-11-01', bleedingFlow: 'light' },
      { date: '2026-11-02', bleedingFlow: 'medium' },
      { date: '2026-11-03', bleedingFlow: 'heavy' },
      { date: '2026-11-15', bleedingFlow: 'spotting' },
      { date: '2026-12-01', bleedingFlow: 'medium' },
      { date: '2026-12-02', bleedingFlow: 'light' },
    ],
    null,
  );
  assert.equal(episodes.length, 2);
  assert.equal(episodes[0].startDate, '2026-11-01');
  assert.equal(episodes[0].endDate, '2026-11-03');
  assert.equal(episodes[0].durationDays, 3);
  assert.equal(episodes[1].startDate, '2026-12-01');

  const insights = calculateCycleInsights({
    today: '2026-12-10',
    settings: { regularity: 'unsure' },
    periods: [],
    dailyLogs: [
      { date: '2026-11-01', bleedingFlow: 'light', physicalSymptoms: ['cramps'], energyLevel: 2, mood: 'tired' },
      { date: '2026-11-15', bleedingFlow: 'spotting', physicalSymptoms: ['fatigue'], energyLevel: 4, mood: 'calm' },
    ],
  });
  assert.equal(insights.periodDays.includes('2026-11-01'), true);
  assert.equal(insights.periodDays.includes('2026-11-15'), false);
  assert.deepEqual(insights.spottingDays, ['2026-11-15']);
  assert.equal(insights.averageEnergy, 3);
  assert.equal(insights.symptomFrequency[0].count, 1);
});

// 10. Opt-in ovulation estimate only appears when enabled AND prediction is reliable
test('enableOvulationEstimate reveals rough window only when opted in and reliable', () => {
  const result = calculateCycleInsights({
    today: '2026-12-20',
    settings: { regularity: 'regular', averageCycleLengthDays: 28, enableOvulationEstimate: true },
    periods: [{ startDate: '2026-12-10', endDate: '2026-12-14' }],
    dailyLogs: [],
  });
  assert.equal(result.ovulationEstimateEnabled, true);
  assert.equal(result.predictedNextPeriodStart, '2027-01-07');
  assert.equal(result.estimatedOvulationDate, '2026-12-24');
  assert.equal(result.estimatedFertileStart, '2026-12-20');
  assert.equal(result.estimatedFertileEnd, '2026-12-25');
  assert.equal(result.fertileWindowDays.length, 6);
});

// 11. Disclaimer text & privacy defaults
test('CYCLE_DISCLAIMER and default reminder preferences enforce safety & discretion', () => {
  assert.match(CYCLE_DISCLAIMER, /informational only/i);
  assert.match(CYCLE_DISCLAIMER, /not medical advice/i);
  assert.match(CYCLE_DISCLAIMER, /contraception/i);
  assert.equal(DEFAULT_CYCLE_REMINDER_PREFS.discreetPreviews, true);
  assert.equal(DEFAULT_CYCLE_TRACKING_PREFS.trackDischarge, false);
});

// 12. Zod validation schemas
test('cycleSettingsSchema validates bounds and rejects invalid values', () => {
  const valid = cycleSettingsSchema.safeParse({
    lastPeriodStartDate: '2026-12-10',
    averageCycleLengthDays: 28,
    averagePeriodDurationDays: 5,
    regularity: 'regular',
    enableOvulationEstimate: false,
    allowAiContext: true,
    showDashboardWidget: true,
  });
  assert.equal(valid.success, true);

  assert.equal(cycleSettingsSchema.safeParse({ averageCycleLengthDays: 10 }).success, false);
  assert.equal(cycleSettingsSchema.safeParse({ averageCycleLengthDays: 99 }).success, false);
  assert.equal(cycleSettingsSchema.safeParse({ averagePeriodDurationDays: 20 }).success, false);
  assert.equal(cycleSettingsSchema.safeParse({ lastPeriodStartDate: '12/10/2026' }).success, false);
  assert.equal(cycleSettingsSchema.safeParse({ regularity: 'always_regular' }).success, false);
});

test('cyclePeriodSchema validates dates and rejects malformed input', () => {
  assert.equal(cyclePeriodSchema.safeParse({ startDate: '2026-12-01', endDate: '2026-12-05' }).success, true);
  assert.equal(cyclePeriodSchema.safeParse({ startDate: '2026-12-01', endDate: null }).success, true);
  assert.equal(cyclePeriodSchema.safeParse({ startDate: 'bad-date' }).success, false);
});

test('cycleDailyLogSchema validates flow, moods, and numeric scales', () => {
  const valid = cycleDailyLogSchema.safeParse({
    bleedingFlow: 'medium',
    physicalSymptoms: ['cramps', 'fatigue'],
    customSymptoms: ['jaw tension'],
    mood: 'calm',
    irritability: 0,
    anxiety: 3,
    stress: 5,
    energyLevel: 4,
    sleepQuality: 4,
    appetite: 'increased',
    notes: 'Private note',
  });
  assert.equal(valid.success, true);

  assert.equal(cycleDailyLogSchema.safeParse({ bleedingFlow: 'extreme' }).success, false);
  assert.equal(cycleDailyLogSchema.safeParse({ energyLevel: 0 }).success, false);
  assert.equal(cycleDailyLogSchema.safeParse({ energyLevel: 6 }).success, false);
  assert.equal(cycleDailyLogSchema.safeParse({ stress: 7 }).success, false);
  assert.equal(cycleDailyLogSchema.safeParse({ appetite: 'huge' }).success, false);
});

test('dailyCheckInSchema validates payload and rejects invalid scale/date', () => {
  assert.equal(
    dailyCheckInSchema.safeParse({ date: '2026-12-29', intention: 'Steady focus', mood: 'calm', energyLevel: 4 })
      .success,
    true,
  );
  assert.equal(dailyCheckInSchema.safeParse({ energyLevel: 9 }).success, false);
  assert.equal(dailyCheckInSchema.safeParse({ date: '2026/12/29' }).success, false);
});

console.log(`\nAll ${passed} tests passed.`);
