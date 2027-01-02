import type { ResetChecklistItem, VisionPillar } from '../db/schema.ts';

export const RESET_TEMPLATES: Record<
  'weekly' | 'monthly' | 'seasonal' | 'emergency',
  { label: string; description: string; items: Array<{ label: string; category: string }> }
> = {
  weekly: {
    label: 'Weekly Reset',
    description: 'Clear mental clutter, review habits and routines, and set next week’s priorities.',
    items: [
      { label: 'Clear task inbox and reschedule overdue items', category: 'Tasks' },
      { label: 'Review next 7 days of calendar events & deadlines', category: 'Calendar' },
      { label: 'Check habit streaks & adjust minimum versions if overloaded', category: 'Habits' },
      { label: 'Verify skincare, haircare & yoga routine slots', category: 'Routines' },
      { label: 'Tidy desk, room, and laundry backlog', category: 'Household' },
      { label: 'Log weekly expenses and check ₹5,000 allowance balance', category: 'Finance' },
      { label: 'Choose top 3 outcomes for the coming week', category: 'Planning' },
    ],
  },
  monthly: {
    label: 'Monthly Reset',
    description: 'Close out the month across finances, vision milestones, learning, and relationships.',
    items: [
      { label: 'Reconcile monthly budget, savings target & receipts', category: 'Finance' },
      { label: 'Update Annual Vision pillar & milestone progress', category: 'Vision' },
      { label: 'Review academic attendance, assignments & exam prep', category: 'Academics' },
      { label: 'Review language learning hours & vocabulary backlog', category: 'Learning' },
      { label: 'Check in with key family, mentors & friends', category: 'People' },
      { label: 'Archive finished notes, completed tasks & unused tabs', category: 'Notes' },
    ],
  },
  seasonal: {
    label: 'Seasonal / Semester Reset',
    description: 'Step back every quarter or semester to realign routines, goals, and projects.',
    items: [
      { label: 'Audit active goals & retire stale commitments', category: 'Vision' },
      { label: 'Plan upcoming semester courses, travel & major fees', category: 'Planning' },
      { label: 'Refresh wardrobe, toiletries & room supplies inventory', category: 'Household' },
      { label: 'Review active projects and GitHub milestones', category: 'Projects' },
      { label: 'Pick one Bucket List item to move into Planned', category: 'Bucket List' },
    ],
  },
  emergency: {
    label: 'Gentle Emergency Reset',
    description: 'When energy is low or days feel chaotic — protect sleep, essentials, and restart calmly.',
    items: [
      { label: 'Drink water & eat one proper meal', category: 'Care' },
      { label: 'Protect sleep time tonight and drop non-essentials', category: 'Care' },
      { label: 'Switch habits to minimum versions for 48 hours', category: 'Habits' },
      { label: 'Pick ONLY 1 must-do task for tomorrow', category: 'Tasks' },
      { label: 'Clear desk surface and open curtains/fresh air', category: 'Household' },
    ],
  },
};

export const DEFAULT_VISION_PILLARS: Array<{ area: string; intention: string; target: string }> = [
  { area: 'Academics', intention: 'Deep mastery and calm exam prep', target: '' },
  { area: 'Career & Projects', intention: 'Ship meaningful engineering work', target: '' },
  { area: 'Health & Energy', intention: 'Consistent sleep, movement & care', target: '' },
  { area: 'Finance', intention: 'Stay mindful of allowance & savings', target: '' },
  { area: 'Learning & Languages', intention: 'Steady daily practice without burnout', target: '' },
  { area: 'Relationships', intention: 'Stay present with family & friends', target: '' },
  { area: 'Joy & Adventure', intention: 'Make space for travel, dance & curiosity', target: '' },
];

export function buildResetChecklist(type: 'weekly' | 'monthly' | 'seasonal' | 'emergency'): ResetChecklistItem[] {
  const tpl = RESET_TEMPLATES[type] || RESET_TEMPLATES.weekly;
  return tpl.items.map((item, idx) => ({
    id: `chk_${idx + 1}`,
    label: item.label,
    category: item.category,
    done: false,
  }));
}

export function buildDefaultVisionPillars(): VisionPillar[] {
  return DEFAULT_VISION_PILLARS.map((p, idx) => ({
    id: `pil_${idx + 1}`,
    area: p.area,
    intention: p.intention,
    target: p.target,
    progressPercent: 0,
    linkedGoalId: null,
  }));
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function computeChallengeStreaks(completedDates: string[], todayIso: string): {
  currentStreak: number;
  bestStreak: number;
  completedDaysCount: number;
} {
  const unique = Array.from(new Set(completedDates.filter(Boolean))).sort();
  if (unique.length === 0) return { currentStreak: 0, bestStreak: 0, completedDaysCount: 0 };

  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i += 1) {
    const expected = addDaysIso(unique[i - 1], 1);
    if (unique[i] === expected) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  const dateSet = new Set(unique);
  let cur = 0;
  let probe = dateSet.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  while (dateSet.has(probe)) {
    cur += 1;
    probe = addDaysIso(probe, -1);
  }

  return { currentStreak: cur, bestStreak: best, completedDaysCount: unique.length };
}

export function isSafeWebUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function daysUntilBirthday(birthdayIso: string | null | undefined, todayIso: string): number | null {
  if (!birthdayIso) return null;
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(birthdayIso);
  if (!match) return null;
  const ty = Number(todayIso.slice(0, 4));
  const tm = Number(todayIso.slice(5, 7));
  const td = Number(todayIso.slice(8, 10));
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const bm = Number(match[1]);
  const bd = Number(match[2]);
  let nextUtc = Date.UTC(ty, bm - 1, bd);
  if (nextUtc < todayUtc) {
    nextUtc = Date.UTC(ty + 1, bm - 1, bd);
  }
  return Math.round((nextUtc - todayUtc) / 86_400_000);
}
