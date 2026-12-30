export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface SrsCardState {
  easeFactor: number | string;
  intervalDays: number;
  repetitions: number;
}

export interface SrsUpdateResult {
  rating: SrsRating;
  quality: number;
  confidenceRating: number;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string;
  lastReviewedDate: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export function ratingToQuality(rating: SrsRating): { quality: number; confidence: number } {
  switch (rating) {
    case 'again':
      return { quality: 1, confidence: 1 };
    case 'hard':
      return { quality: 3, confidence: 2 };
    case 'good':
      return { quality: 4, confidence: 3 };
    case 'easy':
      return { quality: 5, confidence: 4 };
  }
}

export function addDaysIsoDate(baseIso: string, days: number): string {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(baseIso) ? baseIso : new Date().toISOString().slice(0, 10);
  const d = new Date(`${safe}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function computeNextSrs(card: SrsCardState, rating: SrsRating, todayIso: string): SrsUpdateResult {
  const { quality, confidence } = ratingToQuality(rating);
  let reps = Math.max(0, Number(card.repetitions) || 0);
  let interval = Math.max(1, Number(card.intervalDays) || 1);
  let ease = Number(card.easeFactor) || 2.5;

  if (rating === 'again') {
    reps = 0;
    interval = 1;
  } else if (rating === 'hard') {
    reps = Math.max(1, reps);
    interval = reps === 1 ? 1 : Math.max(2, Math.round(interval * 1.2));
  } else if (rating === 'good') {
    reps += 1;
    interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.max(4, Math.round(interval * ease));
  } else {
    // easy
    reps += 1;
    interval = reps === 1 ? 4 : reps === 2 ? 7 : Math.max(7, Math.round(interval * ease * 1.3));
  }

  ease = Math.max(1.3, +(ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2));
  const difficulty: 'easy' | 'medium' | 'hard' =
    rating === 'again' || rating === 'hard' ? 'hard' : rating === 'easy' ? 'easy' : 'medium';

  return {
    rating,
    quality,
    confidenceRating: confidence,
    easeFactor: ease,
    intervalDays: interval,
    repetitions: reps,
    nextReviewDate: addDaysIsoDate(todayIso, interval),
    lastReviewedDate: todayIso,
    difficulty,
  };
}

export function isVocabMastered(card: { repetitions: number; intervalDays: number }): boolean {
  return (card.repetitions || 0) >= 3 && (card.intervalDays || 0) >= 14;
}

export function computeLanguageStreak(dates: string[], todayIso: string): number {
  const unique = new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (unique.size === 0) return 0;

  let cursor = todayIso;
  if (!unique.has(cursor)) {
    // Allow streak to remain alive if practiced yesterday
    cursor = addDaysIsoDate(todayIso, -1);
    if (!unique.has(cursor)) return 0;
  }

  let streak = 0;
  while (unique.has(cursor) && streak < 3650) {
    streak += 1;
    cursor = addDaysIsoDate(cursor, -1);
  }
  return streak;
}

export type LearningFilterStatus = 'not_started' | 'learning' | 'consistent' | 'needs_revision';

export function computeLearningStatus(params: {
  totalMinutes: number;
  lessonsCompleted: number;
  vocabCount: number;
  streakDays: number;
  dueCardsCount: number;
  revisionLessonsCount: number;
  daysSinceLastPractice: number | null;
}): LearningFilterStatus {
  const hasAny =
    params.totalMinutes > 0 || params.lessonsCompleted > 0 || params.vocabCount > 0;
  if (!hasAny) return 'not_started';
  if (
    params.revisionLessonsCount > 0 ||
    params.dueCardsCount >= 5 ||
    (params.daysSinceLastPractice !== null && params.daysSinceLastPractice >= 7)
  ) {
    return 'needs_revision';
  }
  if (params.streakDays >= 4) return 'consistent';
  return 'learning';
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T12:00:00Z`);
  const b = Date.parse(`${toIso}T12:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}
