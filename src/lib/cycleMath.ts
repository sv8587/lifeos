import { formatDate, formatMonthYear } from './dateTimeFormat';

export type CycleRegularity = 'regular' | 'irregular' | 'unsure';
export type BleedingFlow = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type PredictionConfidence = 'high' | 'medium' | 'low' | 'insufficient_data';

export type IrregularityReason =
  | ''
  | 'normal'
  | 'longer_than_usual'
  | 'shorter_than_usual'
  | 'period_delayed'
  | 'came_earlier'
  | 'unusual_duration'
  | 'unusual_flow'
  | 'other';

export type ReliabilityStatus =
  | 'not_enough_history'
  | 'early_pattern'
  | 'variable_pattern'
  | 'user_reported_irregular'
  | 'becoming_consistent'
  | 'more_history_needed'
  | 'consistent_pattern';

export type RecentCycleTrend = 'longer' | 'shorter' | 'steady' | 'variable' | 'insufficient_data';
export type VariabilityTrend = 'more_variable' | 'more_consistent' | 'steady' | 'insufficient_data';

export const IRREGULARITY_REASON_OPTIONS: Array<{
  value: Exclude<IrregularityReason, ''>;
  label: string;
  shortLabel: string;
  isIrregular: boolean;
}> = [
  { value: 'normal', label: 'No, this cycle was normal.', shortLabel: 'Normal', isIrregular: false },
  { value: 'longer_than_usual', label: 'Yes, my cycle was longer than usual.', shortLabel: 'Longer cycle', isIrregular: true },
  { value: 'shorter_than_usual', label: 'Yes, my cycle was shorter than usual.', shortLabel: 'Shorter cycle', isIrregular: true },
  { value: 'period_delayed', label: 'Yes, my period was delayed.', shortLabel: 'Delayed period', isIrregular: true },
  { value: 'came_earlier', label: 'Yes, my period came earlier than expected.', shortLabel: 'Earlier than expected', isIrregular: true },
  { value: 'unusual_duration', label: 'Yes, bleeding duration was unusual.', shortLabel: 'Unusual duration', isIrregular: true },
  { value: 'unusual_flow', label: 'Yes, flow was unusually heavy or light.', shortLabel: 'Unusual flow', isIrregular: true },
  { value: 'other', label: 'Other / Not sure.', shortLabel: 'Other / Not sure', isIrregular: true },
];

export const RELIABILITY_STATUS_META: Record<ReliabilityStatus, { label: string; tone: 'emerald' | 'brand' | 'amber' | 'rose' | 'stone' }> = {
  not_enough_history: { label: 'Not enough recorded history', tone: 'stone' },
  early_pattern: { label: 'Early pattern emerging', tone: 'brand' },
  variable_pattern: { label: 'Variable cycle pattern', tone: 'amber' },
  user_reported_irregular: { label: 'Irregularity reported by user', tone: 'rose' },
  becoming_consistent: { label: 'Pattern becoming more consistent', tone: 'emerald' },
  more_history_needed: { label: 'More history needed for reliable estimates', tone: 'stone' },
  consistent_pattern: { label: 'Consistent cycle pattern', tone: 'emerald' },
};

export function normalizeIrregularityReason(value: unknown, isIrregular?: boolean): IrregularityReason {
  if (!isIrregular) return '';
  if (typeof value !== 'string') return 'other';
  const valid = IRREGULARITY_REASON_OPTIONS.find((opt) => opt.isIrregular && opt.value === value);
  return valid ? valid.value : 'other';
}

export function getIrregularityLabel(reason: IrregularityReason | string | null | undefined, short = true): string {
  if (!reason || reason === 'normal') return short ? 'Normal' : 'No, this cycle was normal.';
  const found = IRREGULARITY_REASON_OPTIONS.find((o) => o.value === reason);
  if (!found) return short ? 'Irregular' : 'Other / Not sure.';
  return short ? found.shortLabel : found.label;
}

export interface CyclePeriodInput {
  id?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null;
  notes?: string;
  isIrregular?: boolean;
  irregularityReason?: IrregularityReason | string;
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
  id?: string;
  startDate: string;
  endDate: string;
  hasExplicitEndDate: boolean;
  durationDays: number;
  notes: string;
  isIrregular: boolean;
  irregularityReason: IrregularityReason;
  source: 'recorded_period' | 'flow_logs' | 'settings';
}

export interface CycleHistoryEntry {
  id: string | null;
  startDate: string;
  endDate: string;
  hasExplicitEndDate: boolean;
  durationDays: number;
  cycleLengthDays: number | null;
  isGapTooLarge: boolean;
  notes: string;
  isIrregular: boolean;
  irregularityReason: IrregularityReason;
}

export interface CycleChangePoint {
  date: string;
  label: string;
  startDate: string;
  cycleLengthDays: number;
  changeDays: number | null;
  isIrregular: boolean;
  irregularityReason: IrregularityReason;
}

export interface DurationTrendPoint {
  date: string;
  label: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  isIrregular: boolean;
}

export interface MonthlyCycleHistoryPoint {
  month: string;
  label: string;
  periodCount: number;
  totalBleedingDays: number;
  irregularCount: number;
  normalCount: number;
}

export interface CycleInsightsResult {
  today: string;
  currentCycleDay: number | null;
  lastPeriodStartDate: string | null;
  lastPeriodEndDate: string | null;
  periodStatus: 'period_logged' | 'predicted_period' | 'no_prediction';
  averageCycleLengthDays: number | null;
  averageCycleLengthSource: 'historical' | 'user_estimate' | 'none';
  medianCycleLengthDays: number | null;
  weightedCycleLengthDays: number | null;
  averagePeriodDurationDays: number | null;
  averagePeriodDurationSource: 'historical' | 'user_estimate' | 'none';
  cycleLengthVariationDays: number | null; // max - min when >= 2 intervals
  cycleToCycleVariationDays: number | null; // mean absolute diff between consecutive cycles
  minCycleLengthDays: number | null;
  maxCycleLengthDays: number | null;
  recordedCyclesCount: number;
  validIntervalsCount: number;
  irregularCyclesCount: number;
  normalCyclesCount: number;
  recentCycleTrend: RecentCycleTrend;
  recentCycleTrendLabel: string;
  variabilityTrend: VariabilityTrend;
  predictedNextPeriodStart: string | null;
  predictedNextPeriodEnd: string | null;
  predictionWindowStart: string | null;
  predictionWindowEnd: string | null;
  predictionConfidence: PredictionConfidence;
  predictionNote: string;
  reliabilityStatus: ReliabilityStatus;
  reliabilityLabel: string;
  reliabilityExplanation: string;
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
  cycleChangeOverTime: CycleChangePoint[];
  durationTrend: DurationTrendPoint[];
  monthlyHistory: MonthlyCycleHistoryPoint[];
  irregularitySummary: Array<{ reason: IrregularityReason; label: string; count: number }>;
  personalizedObservations: string[];
  concerningSymptomNotice: string | null;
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

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

function computeWeightedRecentMean(values: number[]): number | null {
  if (values.length === 0) return null;
  // Give gentle extra context to recent cycles without ignoring older history.
  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < values.length; i++) {
    const distanceFromLatest = values.length - 1 - i;
    const weight = distanceFromLatest === 0 ? 1.6 : distanceFromLatest === 1 ? 1.3 : distanceFromLatest === 2 ? 1.15 : 1.0;
    weightedSum += values[i] * weight;
    weightTotal += weight;
  }
  return Math.round(weightedSum / weightTotal);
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

  for (const p of periods) {
    if (!isValidIsoDate(p.startDate)) continue;
    const hasExplicitEnd = Boolean(p.endDate && isValidIsoDate(p.endDate) && p.endDate >= p.startDate);
    const endIso = hasExplicitEnd ? p.endDate! : p.startDate;
    const days = expandRangeIso(p.startDate, endIso, 21);
    if (days.length === 0) continue;
    const isIrreg = Boolean(p.isIrregular);
    episodes.push({
      id: p.id,
      startDate: p.startDate,
      endDate: days[days.length - 1],
      hasExplicitEndDate: hasExplicitEnd,
      durationDays: days.length,
      notes: typeof p.notes === 'string' ? p.notes : '',
      isIrregular: isIrreg,
      irregularityReason: normalizeIrregularityReason(p.irregularityReason, isIrreg),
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
          if (currentEnd > ep.endDate) {
            ep.endDate = currentEnd;
            ep.hasExplicitEndDate = true;
          }
          ep.durationDays = Math.min(21, diffDaysIso(ep.startDate, ep.endDate) + 1);
          break;
        }
      }
    } else {
      episodes.push({
        startDate: currentStart,
        endDate: currentEnd,
        hasExplicitEndDate: true,
        durationDays: days.length,
        notes: '',
        isIrregular: false,
        irregularityReason: '',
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
      prev.hasExplicitEndDate = prev.hasExplicitEndDate || ep.hasExplicitEndDate;
      prev.durationDays = Math.min(21, diffDaysIso(prev.startDate, prev.endDate) + 1);
      if (!prev.id && ep.id) prev.id = ep.id;
      if (!prev.notes && ep.notes) prev.notes = ep.notes;
      if (ep.isIrregular) {
        prev.isIrregular = true;
        if (!prev.irregularityReason && ep.irregularityReason) {
          prev.irregularityReason = ep.irregularityReason;
        }
      }
      if (prev.source !== 'recorded_period' && ep.source === 'recorded_period') {
        prev.source = 'recorded_period';
      }
    } else {
      merged.push({ ...ep });
    }
  }

  // Fallback to settings.lastPeriodStartDate if no explicit episodes overlap or precede it
  if (settings?.lastPeriodStartDate && isValidIsoDate(settings.lastPeriodStartDate)) {
    const sStart = settings.lastPeriodStartDate;
    const alreadyPresent = merged.some((ep) => Math.abs(diffDaysIso(ep.startDate, sStart)) <= 3);
    if (!alreadyPresent) {
      const hasSettingsEnd = Boolean(
        settings.lastPeriodEndDate &&
          isValidIsoDate(settings.lastPeriodEndDate) &&
          settings.lastPeriodEndDate >= sStart,
      );
      const sEnd = hasSettingsEnd
        ? settings.lastPeriodEndDate!
        : settings.averagePeriodDurationDays && settings.averagePeriodDurationDays >= 1
          ? addDaysIso(sStart, Math.min(14, settings.averagePeriodDurationDays) - 1)
          : sStart;
      merged.push({
        startDate: sStart,
        endDate: sEnd,
        hasExplicitEndDate: hasSettingsEnd,
        durationDays: Math.min(21, diffDaysIso(sStart, sEnd) + 1),
        notes: '',
        isIrregular: false,
        irregularityReason: '',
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

  // Compute cycle lengths strictly between consecutive actual period start dates.
  // Never use bleeding duration. Gaps > 90 days are treated as potentially missing records, not missed periods.
  const validIntervals: number[] = [];
  const cycleHistory: CycleHistoryEntry[] = [];
  const cycleChangeOverTime: CycleChangePoint[] = [];
  let hasLargeGap = false;
  let prevValidLength: number | null = null;
  let shortOrLongFlagCount = 0;

  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const nextEp = episodes[i + 1];
    let cycleLen: number | null = null;
    let isGapTooLarge = false;
    if (nextEp) {
      const gap = diffDaysIso(ep.startDate, nextEp.startDate);
      if (gap >= 15 && gap <= 90) {
        validIntervals.push(gap);
        cycleLen = gap;
        if (gap < 21 || gap > 45) shortOrLongFlagCount += 1;
        cycleChangeOverTime.push({
          date: ep.startDate,
          label: formatDate(ep.startDate),
          startDate: ep.startDate,
          cycleLengthDays: gap,
          changeDays: prevValidLength !== null ? gap - prevValidLength : null,
          isIrregular: ep.isIrregular,
          irregularityReason: ep.irregularityReason,
        });
        prevValidLength = gap;
      } else if (gap > 90) {
        isGapTooLarge = true;
        hasLargeGap = true;
      }
    }
    cycleHistory.push({
      id: ep.id ?? null,
      startDate: ep.startDate,
      endDate: ep.endDate,
      hasExplicitEndDate: ep.hasExplicitEndDate,
      durationDays: ep.durationDays,
      cycleLengthDays: cycleLen,
      isGapTooLarge,
      notes: ep.notes,
      isIrregular: ep.isIrregular,
      irregularityReason: ep.irregularityReason,
    });
  }

  // User-reported irregularity counts (strictly user-reported — never inferred from averages)
  const irregularEpisodes = episodes.filter((ep) => ep.isIrregular);
  const irregularCyclesCount = irregularEpisodes.length;
  const normalCyclesCount = Math.max(0, episodes.length - irregularCyclesCount);

  const reasonCounts = new Map<IrregularityReason, number>();
  for (const ep of irregularEpisodes) {
    const r = normalizeIrregularityReason(ep.irregularityReason, true);
    reasonCounts.set(r, (reasonCounts.get(r) || 0) + 1);
  }
  const irregularitySummary = Array.from(reasonCounts.entries())
    .map(([reason, count]) => ({ reason, label: getIrregularityLabel(reason, true), count }))
    .sort((a, b) => b.count - a.count);

  const lastEpisode = episodes.length > 0 ? episodes[episodes.length - 1] : null;
  const lastPeriodStartDate = lastEpisode?.startDate ?? null;
  const lastPeriodEndDate = lastEpisode
    ? lastEpisode.source === 'settings' && !settings?.lastPeriodEndDate
      ? null
      : lastEpisode.hasExplicitEndDate
        ? lastEpisode.endDate
        : null
    : null;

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

  // Historical cycle length statistics (never invented)
  let averageCycleLengthDays: number | null = null;
  let averageCycleLengthSource: 'historical' | 'user_estimate' | 'none' = 'none';
  let medianCycleLengthDays: number | null = null;
  let weightedCycleLengthDays: number | null = null;
  let minCycleLengthDays: number | null = null;
  let maxCycleLengthDays: number | null = null;
  let cycleLengthVariationDays: number | null = null;
  let cycleToCycleVariationDays: number | null = null;

  if (validIntervals.length > 0) {
    averageCycleLengthDays = Math.round(validIntervals.reduce((a, b) => a + b, 0) / validIntervals.length);
    averageCycleLengthSource = 'historical';
    medianCycleLengthDays = computeMedian(validIntervals);
    weightedCycleLengthDays = computeWeightedRecentMean(validIntervals);
    minCycleLengthDays = Math.min(...validIntervals);
    maxCycleLengthDays = Math.max(...validIntervals);
    cycleLengthVariationDays = validIntervals.length >= 2 ? maxCycleLengthDays - minCycleLengthDays : null;
    if (validIntervals.length >= 2) {
      let absDiffSum = 0;
      for (let i = 1; i < validIntervals.length; i++) {
        absDiffSum += Math.abs(validIntervals[i] - validIntervals[i - 1]);
      }
      cycleToCycleVariationDays = Math.round((absDiffSum / (validIntervals.length - 1)) * 10) / 10;
    }
  } else if (
    typeof settings?.averageCycleLengthDays === 'number' &&
    settings.averageCycleLengthDays >= 18 &&
    settings.averageCycleLengthDays <= 60
  ) {
    averageCycleLengthDays = Math.round(settings.averageCycleLengthDays);
    averageCycleLengthSource = 'user_estimate';
  }

  // Bleeding duration statistics (only use explicit end dates or flow-log episodes)
  const durationEpisodes = episodes.filter(
    (ep) => (ep.source === 'flow_logs' || ep.hasExplicitEndDate) && ep.durationDays >= 1 && ep.durationDays <= 14,
  );
  const measuredDurations = durationEpisodes.map((ep) => ep.durationDays);
  const durationTrend: DurationTrendPoint[] = durationEpisodes.map((ep) => ({
    date: ep.startDate,
    label: formatDate(ep.startDate),
    startDate: ep.startDate,
    endDate: ep.endDate,
    durationDays: ep.durationDays,
    isIrregular: ep.isIrregular,
  }));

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

  // Monthly period history aggregation (actual recorded/flow days only)
  const monthlyMap = new Map<string, MonthlyCycleHistoryPoint>();
  for (const ep of episodes) {
    const ym = ep.startDate.slice(0, 7);
    const existing = monthlyMap.get(ym) ?? {
      month: ym,
      label: formatMonthYear(ym),
      periodCount: 0,
      totalBleedingDays: 0,
      irregularCount: 0,
      normalCount: 0,
    };
    existing.periodCount += 1;
    existing.totalBleedingDays += ep.hasExplicitEndDate || ep.source === 'flow_logs' ? ep.durationDays : 0;
    if (ep.isIrregular) existing.irregularCount += 1;
    else existing.normalCount += 1;
    monthlyMap.set(ym, existing);
  }
  const monthlyHistory = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  // Adaptive rule-based trend analysis
  let recentCycleTrend: RecentCycleTrend = 'insufficient_data';
  let recentCycleTrendLabel = 'Need more recorded intervals';
  let variabilityTrend: VariabilityTrend = 'insufficient_data';

  if (validIntervals.length >= 2) {
    if (validIntervals.length >= 4) {
      const splitIdx = Math.max(2, validIntervals.length - 3);
      const earlier = validIntervals.slice(0, splitIdx);
      const recent = validIntervals.slice(splitIdx);
      const earlierRange = Math.max(...earlier) - Math.min(...earlier);
      const recentRange = Math.max(...recent) - Math.min(...recent);
      if (earlierRange - recentRange >= 3 && recentRange <= 6) {
        variabilityTrend = 'more_consistent';
      } else if (recentRange - earlierRange >= 3) {
        variabilityTrend = 'more_variable';
      } else {
        variabilityTrend = 'steady';
      }
    } else {
      variabilityTrend = 'steady';
    }

    const lastThree = validIntervals.slice(-3);
    const median = medianCycleLengthDays ?? averageCycleLengthDays ?? 0;
    if (lastThree.length === 3 && lastThree.every((v) => v > median)) {
      recentCycleTrend = 'longer';
      recentCycleTrendLabel = 'Recent cycles trending longer';
    } else if (lastThree.length === 3 && lastThree.every((v) => v < median)) {
      recentCycleTrend = 'shorter';
      recentCycleTrendLabel = 'Recent cycles trending shorter';
    } else if ((cycleLengthVariationDays ?? 0) > 8) {
      recentCycleTrend = 'variable';
      recentCycleTrendLabel = 'Variable cycle lengths';
    } else if (lastThree.length >= 2 && Math.abs(lastThree[lastThree.length - 1] - lastThree[0]) >= 5) {
      recentCycleTrend = lastThree[lastThree.length - 1] > lastThree[0] ? 'longer' : 'shorter';
      recentCycleTrendLabel =
        recentCycleTrend === 'longer' ? 'Slightly lengthening recently' : 'Slightly shortening recently';
    } else {
      recentCycleTrend = 'steady';
      recentCycleTrendLabel = 'Relatively steady pattern';
    }
  }

  // Transparent Estimate Reliability & Adaptive Prediction Engine
  let predictedNextPeriodStart: string | null = null;
  let predictedNextPeriodEnd: string | null = null;
  let predictionWindowStart: string | null = null;
  let predictionWindowEnd: string | null = null;
  let predictionConfidence: PredictionConfidence = 'insufficient_data';
  let reliabilityStatus: ReliabilityStatus = 'not_enough_history';
  let predictionNote = 'Log at least two period start dates (or enter your typical cycle length if regular) to see estimates.';
  let daysUntilNextPeriod: number | null = null;
  let predictedPeriodDays: string[] = [];

  const recentThreeEpisodes = episodes.slice(-3);
  const recentIrregularCount = recentThreeEpisodes.filter((ep) => ep.isIrregular).length;
  const recentRangeDays =
    validIntervals.length >= 3
      ? Math.max(...validIntervals.slice(-3)) - Math.min(...validIntervals.slice(-3))
      : cycleLengthVariationDays;

  const computeEstimate = (basisDays: number, marginDays: number) => {
    const estDuration = averagePeriodDurationDays ?? 5;
    predictedNextPeriodStart = addDaysIso(currentEpisode!.startDate, basisDays);
    predictedNextPeriodEnd = addDaysIso(predictedNextPeriodStart, estDuration - 1);
    predictionWindowStart = addDaysIso(predictedNextPeriodStart, -marginDays);
    predictionWindowEnd = addDaysIso(predictedNextPeriodStart, marginDays);
    daysUntilNextPeriod = diffDaysIso(safeToday, predictedNextPeriodStart);
    predictedPeriodDays = expandRangeIso(predictedNextPeriodStart, predictedNextPeriodEnd, 14).filter(
      (d) => !actualPeriodDaySet.has(d),
    );
  };

  if (!currentEpisode) {
    reliabilityStatus = 'not_enough_history';
    predictionConfidence = 'insufficient_data';
    predictionNote = 'No period start date logged yet. Add your last period start date to begin tracking.';
  } else if (regularity === 'irregular') {
    reliabilityStatus = 'user_reported_irregular';
    predictionConfidence = 'insufficient_data';
    predictionNote =
      'Marked as irregular cycle. Predictions are intentionally paused to avoid misleading dates, while all historical statistics and trends remain available.';
  } else if (averageCycleLengthSource === 'none' || averageCycleLengthDays === null) {
    reliabilityStatus = 'not_enough_history';
    predictionConfidence = 'insufficient_data';
    predictionNote =
      'Not enough recorded history to estimate your next period yet. Log another period start date or enter your typical cycle length if known.';
  } else if (regularity === 'unsure' && validIntervals.length < 2) {
    reliabilityStatus = 'more_history_needed';
    predictionConfidence = 'insufficient_data';
    predictionNote =
      'More history needed for reliable estimates. Log at least two cycle intervals (three start dates) when cycle regularity is unsure.';
  } else if (validIntervals.length >= 2 && cycleLengthVariationDays !== null && cycleLengthVariationDays > 10) {
    reliabilityStatus = 'variable_pattern';
    predictionConfidence = 'insufficient_data';
    predictionNote = `Recorded cycle lengths vary by ${cycleLengthVariationDays} days. LifeOS has identified a variable pattern, so the next-period estimate is paused until patterns stabilize. Historical statistics and trends remain available.`;
  } else if (validIntervals.length >= 2 && recentIrregularCount >= 2 && (cycleLengthVariationDays ?? 0) > 8) {
    reliabilityStatus = 'user_reported_irregular';
    predictionConfidence = 'insufficient_data';
    predictionNote = `You marked ${recentIrregularCount} recent cycles as irregular with ${cycleLengthVariationDays} days of variation. Estimates are paused to avoid misleading dates.`;
  } else if (validIntervals.length >= 4 && variabilityTrend === 'more_consistent' && (recentRangeDays ?? 99) <= 6) {
    const basis = weightedCycleLengthDays ?? averageCycleLengthDays;
    const margin = (recentRangeDays ?? 99) <= 3 ? 2 : 3;
    computeEstimate(basis, margin);
    reliabilityStatus = 'becoming_consistent';
    predictionConfidence = (recentRangeDays ?? 99) <= 3 ? 'high' : 'medium';
    predictionNote = `Recent cycles are becoming more consistent. Estimate uses your recency-weighted history (±${margin} day window).`;
  } else if (validIntervals.length >= 2 && recentIrregularCount >= 2) {
    const basis = weightedCycleLengthDays ?? averageCycleLengthDays;
    computeEstimate(basis, 4);
    reliabilityStatus = 'user_reported_irregular';
    predictionConfidence = 'low';
    predictionNote = `You marked ${recentIrregularCount} recent cycles as irregular. Showing a cautious wide estimate (±4 day window).`;
  } else if (validIntervals.length >= 2 && (cycleLengthVariationDays ?? 0) >= 7) {
    const basis = weightedCycleLengthDays ?? averageCycleLengthDays;
    computeEstimate(basis, 4);
    reliabilityStatus = 'variable_pattern';
    predictionConfidence = 'low';
    predictionNote = `Your recorded cycles vary by ${cycleLengthVariationDays} days. Showing a cautious wide estimate (±4 day window).`;
  } else if (validIntervals.length >= 4 && (cycleLengthVariationDays ?? 99) <= 3) {
    computeEstimate(averageCycleLengthDays, 1);
    reliabilityStatus = 'consistent_pattern';
    predictionConfidence = 'high';
    predictionNote = `Estimate based on ${validIntervals.length} recorded cycles (±1 day window).`;
  } else if (validIntervals.length >= 2 && (cycleLengthVariationDays ?? 99) <= 6) {
    const margin = validIntervals.length >= 3 && (cycleLengthVariationDays ?? 0) <= 3 ? 1 : 2;
    computeEstimate(averageCycleLengthDays, margin);
    reliabilityStatus = validIntervals.length >= 3 ? 'consistent_pattern' : 'early_pattern';
    predictionConfidence = 'medium';
    predictionNote = `Estimate based on ${validIntervals.length} recorded cycles (±${margin} day window).`;
  } else {
    computeEstimate(averageCycleLengthDays, 3);
    reliabilityStatus = 'early_pattern';
    predictionConfidence = 'low';
    predictionNote =
      averageCycleLengthSource === 'user_estimate'
        ? 'Low-confidence estimate using your entered typical cycle length. Accuracy improves as you log cycles.'
        : 'Early pattern emerging from limited cycle history (±3 day window).';
  }

  const reliabilityMeta = RELIABILITY_STATUS_META[reliabilityStatus];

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

  // Personalized observations generated strictly from actual user records
  const personalizedObservations: string[] = [];

  if (validIntervals.length >= 3 && medianCycleLengthDays !== null) {
    const lastThree = validIntervals.slice(-3);
    if (lastThree.every((v) => v > medianCycleLengthDays!)) {
      personalizedObservations.push(
        `Your last three recorded cycles were longer than your historical median (${medianCycleLengthDays} days).`,
      );
    } else if (lastThree.every((v) => v < medianCycleLengthDays!)) {
      personalizedObservations.push(
        `Your last three recorded cycles were shorter than your historical median (${medianCycleLengthDays} days).`,
      );
    }
  }

  if (cycleLengthVariationDays !== null) {
    if (cycleLengthVariationDays > 10) {
      personalizedObservations.push(
        `Your cycle lengths have varied considerably (${minCycleLengthDays}–${maxCycleLengthDays} days, a ${cycleLengthVariationDays}-day spread) across ${validIntervals.length} recorded intervals.`,
      );
    } else if (cycleLengthVariationDays <= 3 && validIntervals.length >= 3) {
      personalizedObservations.push(
        `Your recorded cycle lengths have stayed within a narrow ${cycleLengthVariationDays}-day range (${minCycleLengthDays}–${maxCycleLengthDays} days).`,
      );
    }
  }

  if (variabilityTrend === 'more_consistent') {
    personalizedObservations.push(
      'Your more recent recorded cycles are less variable than your earlier history.',
    );
  } else if (variabilityTrend === 'more_variable') {
    personalizedObservations.push(
      'Your recent cycles show greater cycle-to-cycle variation than your earlier recorded history.',
    );
  }

  if (irregularCyclesCount > 0) {
    const topReason = irregularitySummary[0];
    const reasonText =
      topReason && topReason.count > 0
        ? ` Most commonly noted: ${topReason.label.toLowerCase()} (${topReason.count}).`
        : '';
    personalizedObservations.push(
      `You have marked ${irregularCyclesCount} ${irregularCyclesCount === 1 ? 'cycle' : 'cycles'} as irregular.${reasonText}`,
    );
  } else if (episodes.length >= 2) {
    personalizedObservations.push(
      'None of your recorded cycles are currently marked irregular. You can edit any historical record to add an irregularity label anytime.',
    );
  }

  if (durationTrend.length >= 4) {
    const earlierDur = durationTrend.slice(0, -2).map((d) => d.durationDays);
    const recentDur = durationTrend.slice(-2).map((d) => d.durationDays);
    const eAvg = earlierDur.reduce((a, b) => a + b, 0) / earlierDur.length;
    const rAvg = recentDur.reduce((a, b) => a + b, 0) / recentDur.length;
    if (rAvg - eAvg >= 1.5) {
      personalizedObservations.push(
        `Your two most recent recorded bleeding durations averaged ${Math.round(rAvg * 10) / 10} days, longer than your earlier average of ${Math.round(eAvg * 10) / 10} days.`,
      );
    } else if (eAvg - rAvg >= 1.5) {
      personalizedObservations.push(
        `Your two most recent recorded bleeding durations averaged ${Math.round(rAvg * 10) / 10} days, shorter than your earlier average of ${Math.round(eAvg * 10) / 10} days.`,
      );
    }
  }

  if (hasLargeGap) {
    personalizedObservations.push(
      'Gaps longer than 90 days between recorded start dates are excluded from averages so missing logs are never treated as missed periods.',
    );
  }

  if (personalizedObservations.length === 0) {
    personalizedObservations.push(
      'Keep logging period start dates as they happen. LifeOS builds statistics strictly from your recorded history without assuming a 28-day cycle.',
    );
  }

  // Aggregate symptom, mood, and energy patterns from actual logs
  const symptomCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  let energySum = 0;
  let energyCount = 0;
  const recentCutoff = addDaysIso(safeToday, -30);
  let recentHeavyFlowDays = 0;

  for (const log of dailyLogs) {
    if (log.bleedingFlow === 'heavy' && log.date >= recentCutoff && log.date <= safeToday) {
      recentHeavyFlowDays += 1;
    }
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

  const unusualFlowOrDurationCount = irregularEpisodes.filter(
    (ep) => ep.irregularityReason === 'unusual_flow' || ep.irregularityReason === 'unusual_duration',
  ).length;

  const concerningSymptomNotice =
    unusualFlowOrDurationCount >= 2 || recentHeavyFlowDays >= 5 || shortOrLongFlagCount >= 2
      ? 'You have logged repeated unusual flow/duration changes or intervals well outside your usual range. LifeOS does not diagnose medical conditions — if these changes are new, persistent, or uncomfortable, consider discussing them with a qualified healthcare professional.'
      : null;

  return {
    today: safeToday,
    currentCycleDay,
    lastPeriodStartDate,
    lastPeriodEndDate,
    periodStatus,
    averageCycleLengthDays,
    averageCycleLengthSource,
    medianCycleLengthDays,
    weightedCycleLengthDays,
    averagePeriodDurationDays,
    averagePeriodDurationSource,
    cycleLengthVariationDays,
    cycleToCycleVariationDays,
    minCycleLengthDays,
    maxCycleLengthDays,
    recordedCyclesCount: episodes.length,
    validIntervalsCount: validIntervals.length,
    irregularCyclesCount,
    normalCyclesCount,
    recentCycleTrend,
    recentCycleTrendLabel,
    variabilityTrend,
    predictedNextPeriodStart,
    predictedNextPeriodEnd,
    predictionWindowStart,
    predictionWindowEnd,
    predictionConfidence,
    predictionNote,
    reliabilityStatus,
    reliabilityLabel: reliabilityMeta.label,
    reliabilityExplanation: predictionNote,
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
    cycleChangeOverTime,
    durationTrend,
    monthlyHistory,
    irregularitySummary,
    personalizedObservations,
    concerningSymptomNotice,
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
