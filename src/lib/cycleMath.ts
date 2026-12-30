export type CycleRegularity = 'regular' | 'irregular' | 'unsure';
export type BleedingFlow = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type PredictionConfidence = 'high' | 'medium' | 'low' | 'insufficient_data';

export interface CyclePeriodInput {
  id?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null;
}

export interface CycleLogInput {
  date: string; // YYYY-MM-DD
  bleedingFlow: BleedingFlow | string;
  physicalSymptoms?: string[];
  customSymptoms?: string[];
  mood?: string;
  irritability?: number | null;
  anxiety?: number | null;
  stress?: number | null;
  energyLevel?: number | null;
  sleepQuality?: number | null;
}

export interface CycleSettingsInput {
  lastPeriodStartDate?: string | null;
  lastPeriodEndDate?: string | null;
  averageCycleLengthDays?: number | null;
  averagePeriodDurationDays?: number | null;
  regularity?: CycleRegularity | string;
  enableOvulationEstimate?: boolean;
}

export interface NormalizedPeriodEpisode {
  startDate: string;
  endDate: string;
  durationDays: number;
  source: 'recorded_period' | 'flow_logs' | 'settings';
}

export interface CycleHistoryEntry {
  startDate: string;
  endDate: string;
  durationDays: number;
  cycleLengthDays: number | null;
}

export interface CycleInsightsResult {
  today: string;
  currentCycleDay: number | null;
  lastPeriodStartDate: string | null;
  lastPeriodEndDate: string | null;
  periodStatus: 'period_logged' | 'predicted_period' | 'no_prediction';
  averageCycleLengthDays: number | null;
  averageCycleLengthSource: 'historical' | 'user_estimate' | 'none';
  averagePeriodDurationDays: number | null;
  averagePeriodDurationSource: 'historical' | 'user_estimate' | 'none';
  cycleLengthVariationDays: number | null; // max - min when >= 2 intervals
  minCycleLengthDays: number | null;
  maxCycleLengthDays: number | null;
  recordedCyclesCount: number;
  predictedNextPeriodStart: string | null;
  predictedNextPeriodEnd: string | null;
  predictionWindowStart: string | null;
  predictionWindowEnd: string | null;
  predictionConfidence: PredictionConfidence;
  predictionNote: string;
  daysUntilNextPeriod: number | null;
  ovulationEstimateEnabled: boolean;
  estimatedOvulationDate: string | null;
  estimatedFertileStart: string | null;
  estimatedFertileEnd: string | null;
  periodDays: string[]; // actual period dates (flow light/medium/heavy or recorded period range)
  spottingDays: string[];
  predictedPeriodDays: string[];
  fertileWindowDays: string[];
  cycleHistory: CycleHistoryEntry[];
  symptomFrequency: Array<{ symptom: string; count: number }>;
  moodFrequency: Array<{ mood: string; count: number }>;
  averageEnergy: number | null;
  disclaimer: string;
}

const MS_PER_DAY = 86_400_000;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T12:00:00Z`);
  const b = Date.parse(`${toIso}T12:00:00Z`);
  return Math.round((b - a) / MS_PER_DAY);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function expandRangeIso(startIso: string, endIso: string, maxDays = 21): string[] {
  if (!isValidIsoDate(startIso) || !isValidIsoDate(endIso) || endIso < startIso) return [];
  const total = Math.min(maxDays, diffDaysIso(startIso, endIso) + 1);
  const out: string[] = [];
  for (let i = 0; i < total; i++) {
    out.push(addDaysIso(startIso, i));
  }
  return out;
}

function isPeriodFlow(flow: string): boolean {
  return flow === 'light' || flow === 'medium' || flow === 'heavy';
}

export function buildPeriodEpisodes(
  periods: CyclePeriodInput[],
  dailyLogs: CycleLogInput[],
  settings: CycleSettingsInput | null,
): NormalizedPeriodEpisode[] {
  const flowDays = Array.from(
    new Set(dailyLogs.filter((l) => isValidIsoDate(l.date) && isPeriodFlow(l.bleedingFlow)).map((l) => l.date)),
  ).sort();

  const episodes: NormalizedPeriodEpisode[] = [];
  const coveredDates = new Set<string>();

  for (const p of periods) {
    if (!isValidIsoDate(p.startDate)) continue;
    const endIso = p.endDate && isValidIsoDate(p.endDate) && p.endDate >= p.startDate ? p.endDate : p.startDate;
    const days = expandRangeIso(p.startDate, endIso, 21);
    if (days.length === 0) continue;
    days.forEach((d) => coveredDates.add(d));
    episodes.push({
      startDate: p.startDate,
      endDate: days[days.length - 1],
      durationDays: days.length,
      source: 'recorded_period',
    });
  }

  // Group contiguous daily flow logs (allowing a 1-day gap within the same period episode)
  let currentStart: string | null = null;
  let currentEnd: string | null = null;
  const flushFlow = () => {
    if (!currentStart || !currentEnd) return;
    const days = expandRangeIso(currentStart, currentEnd, 21);
    const overlapsExisting = episodes.some((ep) => {
      const gapBefore = diffDaysIso(ep.endDate, currentStart!);
      const gapAfter = diffDaysIso(currentEnd!, ep.startDate);
      return gapBefore <= 1 && gapAfter <= 1;
    });
    if (overlapsExisting) {
      for (const ep of episodes) {
        const gapBefore = diffDaysIso(ep.endDate, currentStart);
        const gapAfter = diffDaysIso(currentEnd, ep.startDate);
        if (gapBefore <= 1 && gapAfter <= 1) {
          if (currentStart < ep.startDate) ep.startDate = currentStart;
          if (currentEnd > ep.endDate) ep.endDate = currentEnd;
          ep.durationDays = Math.min(21, diffDaysIso(ep.startDate, ep.endDate) + 1);
          break;
        }
      }
    } else {
      episodes.push({
        startDate: currentStart,
        endDate: currentEnd,
        durationDays: days.length,
        source: 'flow_logs',
      });
    }
    currentStart = null;
    currentEnd = null;
  };

  for (const day of flowDays) {
    if (!currentStart || !currentEnd) {
      currentStart = day;
      currentEnd = day;
    } else if (diffDaysIso(currentEnd, day) <= 2) {
      currentEnd = day;
    } else {
      flushFlow();
      currentStart = day;
      currentEnd = day;
    }
  }
  flushFlow();

  // Merge episodes that are within 1 day of each other and deduplicate by startDate
  episodes.sort((a, b) => a.startDate.localeCompare(b.startDate));
  const merged: NormalizedPeriodEpisode[] = [];
  for (const ep of episodes) {
    const prev = merged[merged.length - 1];
    if (prev && diffDaysIso(prev.endDate, ep.startDate) <= 1) {
      if (ep.endDate > prev.endDate) prev.endDate = ep.endDate;
      prev.durationDays = Math.min(21, diffDaysIso(prev.startDate, prev.endDate) + 1);
    } else {
      merged.push({ ...ep });
    }
  }

  // Fallback to settings.lastPeriodStartDate if no explicit episodes overlap or precede it
  if (settings?.lastPeriodStartDate && isValidIsoDate(settings.lastPeriodStartDate)) {
    const sStart = settings.lastPeriodStartDate;
    const alreadyPresent = merged.some((ep) => Math.abs(diffDaysIso(ep.startDate, sStart)) <= 3);
    if (!alreadyPresent) {
      const sEnd =
        settings.lastPeriodEndDate && isValidIsoDate(settings.lastPeriodEndDate) && settings.lastPeriodEndDate >= sStart
          ? settings.lastPeriodEndDate
          : settings.averagePeriodDurationDays && settings.averagePeriodDurationDays >= 1
            ? addDaysIso(sStart, Math.min(14, settings.averagePeriodDurationDays) - 1)
            : sStart;
      merged.push({
        startDate: sStart,
        endDate: sEnd,
        durationDays: Math.min(21, diffDaysIso(sStart, sEnd) + 1),
        source: 'settings',
      });
      merged.sort((a, b) => a.startDate.localeCompare(b.startDate));
    }
  }

  return merged;
}

export const CYCLE_DISCLAIMER =
  'Cycle estimates are informational only, not medical advice, and must never be used for contraception or pregnancy prevention.';

export function calculateCycleInsights(params: {
  today: string;
  settings: CycleSettingsInput | null;
  periods: CyclePeriodInput[];
  dailyLogs: CycleLogInput[];
}): CycleInsightsResult {
  const { today, settings, periods, dailyLogs } = params;
  const safeToday = isValidIsoDate(today) ? today : new Date().toISOString().slice(0, 10);
  const regularity: CycleRegularity =
    settings?.regularity === 'regular' || settings?.regularity === 'irregular' ? settings.regularity : 'unsure';

  const episodes = buildPeriodEpisodes(periods, dailyLogs, settings);
  const actualPeriodDaySet = new Set<string>();
  const spottingDays: string[] = [];

  for (const ep of episodes) {
    // Only mark days from recorded periods / flow logs as actual period days (settings start date alone adds that range)
    expandRangeIso(ep.startDate, ep.endDate, 21).forEach((d) => {
      if (ep.source !== 'settings' || d === ep.startDate || (settings?.lastPeriodEndDate && d <= settings.lastPeriodEndDate)) {
        actualPeriodDaySet.add(d);
      }
    });
  }

  for (const log of dailyLogs) {
    if (!isValidIsoDate(log.date)) continue;
    if (isPeriodFlow(log.bleedingFlow)) actualPeriodDaySet.add(log.date);
    if (log.bleedingFlow === 'spotting') spottingDays.push(log.date);
  }

  const periodDays = Array.from(actualPeriodDaySet).sort();
  const sortedSpotting = Array.from(new Set(spottingDays)).sort();

  // Compute cycle lengths between consecutive episode starts (keep plausible biological intervals 15..90 days for average)
  const validIntervals: number[] = [];
  const cycleHistory: CycleHistoryEntry[] = [];
  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const nextEp = episodes[i + 1];
    let cycleLen: number | null = null;
    if (nextEp) {
      const gap = diffDaysIso(ep.startDate, nextEp.startDate);
      if (gap >= 15 && gap <= 90) {
        validIntervals.push(gap);
        cycleLen = gap;
      }
    }
    cycleHistory.push({
      startDate: ep.startDate,
      endDate: ep.endDate,
      durationDays: ep.durationDays,
      cycleLengthDays: cycleLen,
    });
  }

  const lastEpisode = episodes.length > 0 ? episodes[episodes.length - 1] : null;
  const lastPeriodStartDate = lastEpisode?.startDate ?? null;
  const lastPeriodEndDate = lastEpisode ? (lastEpisode.source === 'settings' && !settings?.lastPeriodEndDate ? null : lastEpisode.endDate) : null;

  // Current cycle day: Day 1 is the most recent recorded period start date on or before today
  let currentCycleDay: number | null = null;
  const pastEpisodes = episodes.filter((ep) => ep.startDate <= safeToday);
  const currentEpisode = pastEpisodes.length > 0 ? pastEpisodes[pastEpisodes.length - 1] : null;
  if (currentEpisode) {
    const diff = diffDaysIso(currentEpisode.startDate, safeToday);
    if (diff >= 0 && diff <= 120) {
      currentCycleDay = diff + 1;
    }
  }

  // Average cycle length (never invented)
  let averageCycleLengthDays: number | null = null;
  let averageCycleLengthSource: 'historical' | 'user_estimate' | 'none' = 'none';
  let minCycleLengthDays: number | null = null;
  let maxCycleLengthDays: number | null = null;
  let cycleLengthVariationDays: number | null = null;

  if (validIntervals.length > 0) {
    averageCycleLengthDays = Math.round(validIntervals.reduce((a, b) => a + b, 0) / validIntervals.length);
    averageCycleLengthSource = 'historical';
    minCycleLengthDays = Math.min(...validIntervals);
    maxCycleLengthDays = Math.max(...validIntervals);
    cycleLengthVariationDays = validIntervals.length >= 2 ? maxCycleLengthDays - minCycleLengthDays : null;
  } else if (
    typeof settings?.averageCycleLengthDays === 'number' &&
    settings.averageCycleLengthDays >= 18 &&
    settings.averageCycleLengthDays <= 60
  ) {
    averageCycleLengthDays = Math.round(settings.averageCycleLengthDays);
    averageCycleLengthSource = 'user_estimate';
  }

  // Average period duration (never invented)
  const measuredDurations = episodes
    .filter((ep) => ep.source !== 'settings' || Boolean(settings?.lastPeriodEndDate))
    .map((ep) => ep.durationDays)
    .filter((d) => d >= 1 && d <= 14);
  let averagePeriodDurationDays: number | null = null;
  let averagePeriodDurationSource: 'historical' | 'user_estimate' | 'none' = 'none';
  if (measuredDurations.length > 0) {
    averagePeriodDurationDays = Math.round(measuredDurations.reduce((a, b) => a + b, 0) / measuredDurations.length);
    averagePeriodDurationSource = 'historical';
  } else if (
    typeof settings?.averagePeriodDurationDays === 'number' &&
    settings.averagePeriodDurationDays >= 1 &&
    settings.averagePeriodDurationDays <= 14
  ) {
    averagePeriodDurationDays = Math.round(settings.averagePeriodDurationDays);
    averagePeriodDurationSource = 'user_estimate';
  }

  // Prediction logic — conservative, honest, never assumes regularity
  let predictedNextPeriodStart: string | null = null;
  let predictedNextPeriodEnd: string | null = null;
  let predictionWindowStart: string | null = null;
  let predictionWindowEnd: string | null = null;
  let predictionConfidence: PredictionConfidence = 'insufficient_data';
  let predictionNote = 'Log at least two period start dates (or enter your typical cycle length if regular) to see estimates.';
  let daysUntilNextPeriod: number | null = null;
  let predictedPeriodDays: string[] = [];

  if (!currentEpisode) {
    predictionNote = 'No period start date logged yet. Add your last period start date to begin tracking.';
  } else if (regularity === 'irregular') {
    predictionConfidence = 'insufficient_data';
    predictionNote = 'Marked as irregular cycle. Predictions are intentionally paused to avoid misleading dates.';
  } else if (averageCycleLengthSource === 'none' || averageCycleLengthDays === null) {
    predictionConfidence = 'insufficient_data';
    predictionNote = 'Insufficient data to estimate your next period. Log another cycle or enter your typical cycle length if known.';
  } else if (regularity === 'unsure' && validIntervals.length < 2) {
    predictionConfidence = 'insufficient_data';
    predictionNote = 'Need at least two historical cycle intervals to estimate when your cycle regularity is unsure.';
  } else if (validIntervals.length >= 2 && cycleLengthVariationDays !== null && cycleLengthVariationDays > 10) {
    predictionConfidence = 'insufficient_data';
    predictionNote = `Recorded cycle lengths vary by ${cycleLengthVariationDays} days. Estimates are hidden until patterns stabilize.`;
  } else {
    const estDuration = averagePeriodDurationDays ?? 5;
    predictedNextPeriodStart = addDaysIso(currentEpisode.startDate, averageCycleLengthDays);
    predictedNextPeriodEnd = addDaysIso(predictedNextPeriodStart, estDuration - 1);
    const margin =
      validIntervals.length >= 3 && (cycleLengthVariationDays ?? 0) <= 3
        ? 1
        : validIntervals.length >= 2 && (cycleLengthVariationDays ?? 0) <= 5
          ? 2
          : 3;
    predictionWindowStart = addDaysIso(predictedNextPeriodStart, -margin);
    predictionWindowEnd = addDaysIso(predictedNextPeriodStart, margin);
    daysUntilNextPeriod = diffDaysIso(safeToday, predictedNextPeriodStart);
    predictedPeriodDays = expandRangeIso(predictedNextPeriodStart, predictedNextPeriodEnd, 14).filter(
      (d) => !actualPeriodDaySet.has(d),
    );

    if (validIntervals.length >= 4 && (cycleLengthVariationDays ?? 99) <= 3) {
      predictionConfidence = 'high';
      predictionNote = `Estimate based on ${validIntervals.length} recorded cycles (±${margin} day window).`;
    } else if (validIntervals.length >= 2 && (cycleLengthVariationDays ?? 99) <= 6) {
      predictionConfidence = 'medium';
      predictionNote = `Estimate based on ${validIntervals.length} recorded cycles (±${margin} day window).`;
    } else {
      predictionConfidence = 'low';
      predictionNote =
        averageCycleLengthSource === 'user_estimate'
          ? 'Low-confidence estimate using your entered typical cycle length. Accuracy improves as you log cycles.'
          : 'Low-confidence estimate based on limited cycle history.';
    }
  }

  // Optional estimated ovulation / fertile window (NEVER shown unless user opts in AND prediction is reliable enough)
  const ovulationEstimateEnabled = Boolean(settings?.enableOvulationEstimate);
  let estimatedOvulationDate: string | null = null;
  let estimatedFertileStart: string | null = null;
  let estimatedFertileEnd: string | null = null;
  let fertileWindowDays: string[] = [];

  if (ovulationEstimateEnabled && predictedNextPeriodStart && predictionConfidence !== 'insufficient_data') {
    estimatedOvulationDate = addDaysIso(predictedNextPeriodStart, -14);
    estimatedFertileStart = addDaysIso(estimatedOvulationDate, -4);
    estimatedFertileEnd = addDaysIso(estimatedOvulationDate, 1);
    fertileWindowDays = expandRangeIso(estimatedFertileStart, estimatedFertileEnd, 8).filter(
      (d) => !actualPeriodDaySet.has(d),
    );
  }

  const periodStatus: 'period_logged' | 'predicted_period' | 'no_prediction' = actualPeriodDaySet.has(safeToday)
    ? 'period_logged'
    : predictedPeriodDays.includes(safeToday)
      ? 'predicted_period'
      : 'no_prediction';

  // Aggregate symptom, mood, and energy patterns from actual logs
  const symptomCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  let energySum = 0;
  let energyCount = 0;

  for (const log of dailyLogs) {
    for (const s of log.physicalSymptoms || []) {
      const clean = s.trim();
      if (clean) symptomCounts.set(clean, (symptomCounts.get(clean) || 0) + 1);
    }
    for (const s of log.customSymptoms || []) {
      const clean = s.trim();
      if (clean) symptomCounts.set(clean, (symptomCounts.get(clean) || 0) + 1);
    }
    if (log.mood && log.mood.trim()) {
      const m = log.mood.trim();
      moodCounts.set(m, (moodCounts.get(m) || 0) + 1);
    }
    if (typeof log.energyLevel === 'number' && log.energyLevel >= 1 && log.energyLevel <= 5) {
      energySum += log.energyLevel;
      energyCount += 1;
    }
  }

  return {
    today: safeToday,
    currentCycleDay,
    lastPeriodStartDate,
    lastPeriodEndDate,
    periodStatus,
    averageCycleLengthDays,
    averageCycleLengthSource,
    averagePeriodDurationDays,
    averagePeriodDurationSource,
    cycleLengthVariationDays,
    minCycleLengthDays,
    maxCycleLengthDays,
    recordedCyclesCount: episodes.length,
    predictedNextPeriodStart,
    predictedNextPeriodEnd,
    predictionWindowStart,
    predictionWindowEnd,
    predictionConfidence,
    predictionNote,
    daysUntilNextPeriod,
    ovulationEstimateEnabled,
    estimatedOvulationDate,
    estimatedFertileStart,
    estimatedFertileEnd,
    periodDays,
    spottingDays: sortedSpotting,
    predictedPeriodDays,
    fertileWindowDays,
    cycleHistory: [...cycleHistory].reverse(),
    symptomFrequency: Array.from(symptomCounts.entries())
      .map(([symptom, count]) => ({ symptom, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    moodFrequency: Array.from(moodCounts.entries())
      .map(([mood, count]) => ({ mood, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    averageEnergy: energyCount > 0 ? +(energySum / energyCount).toFixed(1) : null,
    disclaimer: CYCLE_DISCLAIMER,
  };
}
