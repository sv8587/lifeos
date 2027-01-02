import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  GraduationCap,
  Languages,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { GROWTH_CATEGORIES, GROWTH_STAGES, MONTH_NAMES } from '../lib/growthCurriculum2027';
import type { MonthlyTrackResource, MonthlyWeekPlan } from '../db/schema';
import { DateInput, TimeInput } from '../components/ui/DateTimeInputs';
import { ModalShell, ProgressBar } from '../components/ui/LifePrimitives';
import { EditorialTooltip } from '../components/ui/LifeCharts';
import { AnimatedNumber, useSectionMotion } from '../components/ui/MotionPrimitives';
import { LIFEOS_BRAND, resolveBrandPrimary } from '../lib/theme';
import { useAppStore } from '../store/useAppStore';

type GrowthTab = 'month' | 'roadmap' | 'library' | 'analytics';
type TrackKind = 'academic' | 'non_academic';
type SkillStatus = 'not_started' | 'in_progress' | 'paused' | 'completed' | 'abandoned';
type TrackStatus = 'upcoming' | 'active' | 'paused' | 'completed' | 'carried_forward';

interface LinkedLang {
  id: string;
  language: string;
  currentLevel: string;
  streakDays: number;
  dailyGoalMinutes: number;
}

interface SkillRow {
  id: string;
  name: string;
  category: string;
  trackKind: TrackKind;
  linkedLanguageTrackId: string | null;
  linkedLanguage: LinkedLang | null;
  linkedGoalId: string | null;
  currentLevel: string;
  targetLevel: string;
  status: SkillStatus;
  stage: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  startDate: string | null;
  targetDate: string | null;
  plannedHours: number;
  actualHours: number;
  lessonsTotal: number;
  lessonsCompleted: number;
  progressPercent: number;
  completionEvidence: string;
  certifications: string;
  assessmentNotes: string;
  selfAssessedProficiency: number | null;
  notes: string;
  updatedAt: string;
}

interface MonthlyTrackRow {
  id: string;
  year: number;
  month: number;
  trackKind: TrackKind;
  title: string;
  category: string;
  learningObjective: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  weeklyTargetHours: number;
  plannedHours: number;
  actualHours: number;
  status: TrackStatus;
  carriedFromMonth: string | null;
  finalProjectTitle: string;
  finalProjectDescription: string;
  finalProjectCompleted: boolean;
  finalProjectEvidence: string;
  finalAssessmentPrompt: string;
  finalAssessmentResponse: string;
  selfAssessedProficiency: number | null;
  reflectionQuestions: string[];
  reflectionNotes: string;
  completionCriteria: string;
  weeks: MonthlyWeekPlan[];
  resources: MonthlyTrackResource[];
  progressPercent: number;
}

interface LogRow {
  id: string;
  skillId: string | null;
  monthlyTrackId: string | null;
  trackKind: TrackKind;
  date: string;
  durationMinutes: number;
  topic: string;
  notes: string;
}

interface MilestoneRow {
  id: string;
  skillId: string;
  stage: string;
  title: string;
  description: string;
  itemType: string;
  dueDate: string | null;
  weekNumber: number | null;
  completed: boolean;
  evidenceUrl: string;
  skillName?: string;
}

interface ResourceRow {
  id: string;
  skillId: string;
  title: string;
  resourceType: string;
  url: string;
  notes: string;
  completed: boolean;
}

interface GrowthOverviewPayload {
  year: number;
  month: number;
  categories: string[];
  kpis: {
    activeTracksCount: number;
    totalLearningHours: number;
    skillsInProgress: number;
    skillsCompleted: number;
    skillsPaused: number;
    monthlyTracksCompleted: number;
    totalMilestonesCompleted: number;
    streakDays: number;
    consistencyPct: number;
  };
  activeMonth: {
    month: number;
    monthName: string;
    academic: MonthlyTrackRow | null;
    nonAcademic: MonthlyTrackRow | null;
  };
  monthlyTracks: MonthlyTrackRow[];
  skills: SkillRow[];
  recentLogs: LogRow[];
  upcomingMilestones: MilestoneRow[];
  monthlyChart: Array<{
    month: number;
    label: string;
    plannedHours: number;
    actualHours: number;
    academicPct: number;
    nonAcademicPct: number;
  }>;
  activityMap: Record<string, number>;
}

const isSafeUrl = (url: string) => /^https?:\/\//i.test(url.trim());

const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Upcoming',
  active: 'Active',
  not_started: 'Not started',
  in_progress: 'In progress',
  paused: 'Paused',
  completed: 'Completed',
  abandoned: 'Abandoned',
  carried_forward: 'Carried forward',
};

const addDaysIso = (iso: string, delta: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

export const GrowthView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const rootRef = useRef<HTMLDivElement>(null);
  const today = getTodayIsoIst();

  const [year] = useState(2027);
  const [month, setMonth] = useState<number>(() => {
    const m = Number(today.slice(5, 7));
    return m >= 1 && m <= 12 ? m : 1;
  });
  const [tab, setTab] = useState<GrowthTab>('month');
  const [data, setData] = useState<GrowthOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Selected sub-workspaces
  const [openTrackId, setOpenTrackId] = useState<string | null>(null);
  const [openTrack, setOpenTrack] = useState<MonthlyTrackRow | null>(null);
  const [openTrackLogs, setOpenTrackLogs] = useState<LogRow[]>([]);
  const [expandedWeek, setExpandedWeek] = useState<number>(1);
  const [newActivityText, setNewActivityText] = useState<Record<number, string>>({});
  const [newTrackResource, setNewTrackResource] = useState({ title: '', url: '', type: 'doc' as MonthlyTrackResource['type'] });
  const [trackSaving, setTrackSaving] = useState(false);

  const [openSkillId, setOpenSkillId] = useState<string | null>(null);
  const [skillDetail, setSkillDetail] = useState<{
    skill: SkillRow;
    milestones: MilestoneRow[];
    resources: ResourceRow[];
    logs: LogRow[];
    linkedLanguage: LinkedLang | null;
  } | null>(null);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneStage, setNewMilestoneStage] = useState('Beginner');
  const [newSkillRes, setNewSkillRes] = useState({ title: '', url: '', resourceType: 'doc' });

  // Library filters
  const [catFilter, setCatFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState<'all' | TrackKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SkillStatus>('all');
  const [searchQ, setSearchQ] = useState('');

  // Modals
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [skillForm, setSkillForm] = useState({
    name: '',
    category: 'Software Development',
    trackKind: 'academic' as TrackKind,
    targetLevel: 'Intermediate',
    difficulty: 'foundational' as 'foundational' | 'intermediate' | 'advanced',
    plannedHours: '16',
    notes: '',
  });
  const [confirmDeleteSkill, setConfirmDeleteSkill] = useState<SkillRow | null>(null);

  const [logModalTarget, setLogModalTarget] = useState<{
    title: string;
    trackKind: TrackKind;
    monthlyTrackId?: string | null;
    skillId?: string | null;
  } | null>(null);
  const [logForm, setLogForm] = useState({ date: today, durationMinutes: '45', topic: '', notes: '' });

  const [scheduleTrack, setScheduleTrack] = useState<MonthlyTrackRow | null>(null);
  const [scheduleForm, setScheduleForm] = useState({ startDate: today, startTime: '20:00', durationMinutes: '60' });

  useSectionMotion(rootRef, [tab, Boolean(data), openTrackId, openSkillId]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/growth/overview?year=${year}&month=${month}`);
      if (!res.ok) throw new Error();
      const json = (await res.json()) as GrowthOverviewPayload;
      setData(json);
    } catch {
      pushToast('Could not load Skills & Personal Growth.', 'error');
    } finally {
      setLoading(false);
    }
  }, [year, month, pushToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const loadTrackWorkspace = useCallback(async (id: string) => {
    const res = await authFetch(`/api/growth/monthly-tracks/${id}`);
    if (!res.ok) {
      pushToast('Could not open track workspace.', 'error');
      return;
    }
    const json = (await res.json()) as { track: MonthlyTrackRow; logs: LogRow[] };
    setOpenTrackId(id);
    setOpenTrack(json.track);
    setOpenTrackLogs(json.logs);
    setOpenSkillId(null);
    setSkillDetail(null);
  }, [pushToast]);

  const loadSkillWorkspace = useCallback(async (id: string) => {
    const res = await authFetch(`/api/growth/skills/${id}`);
    if (!res.ok) {
      pushToast('Could not open skill workspace.', 'error');
      return;
    }
    const json = (await res.json()) as {
      skill: SkillRow;
      milestones: MilestoneRow[];
      resources: ResourceRow[];
      logs: LogRow[];
      linkedLanguage: LinkedLang | null;
    };
    setOpenSkillId(id);
    setSkillDetail(json);
    setOpenTrackId(null);
    setOpenTrack(null);
  }, [pushToast]);

  const patchTrack = async (id: string, body: Record<string, unknown>, quiet = false) => {
    setTrackSaving(true);
    try {
      const res = await authFetch(`/api/growth/monthly-tracks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as { track: MonthlyTrackRow };
      if (openTrackId === id) setOpenTrack(json.track);
      if (!quiet) pushToast('Track updated.', 'success');
      await loadOverview();
    } catch {
      pushToast('Could not update track.', 'error');
    } finally {
      setTrackSaving(false);
    }
  };

  const toggleWeekActivity = (weekNum: number, activityId: string) => {
    if (!openTrack) return;
    const nextWeeks = openTrack.weeks.map((w) =>
      w.weekNumber !== weekNum
        ? w
        : {
            ...w,
            activities: w.activities.map((a) => (a.id === activityId ? { ...a, completed: !a.completed } : a)),
          },
    );
    setOpenTrack({ ...openTrack, weeks: nextWeeks });
    void patchTrack(openTrack.id, { weeks: nextWeeks }, true);
  };

  const toggleWeekMilestone = (weekNum: number) => {
    if (!openTrack) return;
    const nextWeeks = openTrack.weeks.map((w) =>
      w.weekNumber !== weekNum ? w : { ...w, milestoneCompleted: !w.milestoneCompleted },
    );
    setOpenTrack({ ...openTrack, weeks: nextWeeks });
    void patchTrack(openTrack.id, { weeks: nextWeeks }, true);
  };

  const addWeekActivity = (weekNum: number) => {
    if (!openTrack) return;
    const text = (newActivityText[weekNum] || '').trim();
    if (!text) return;
    const nextWeeks = openTrack.weeks.map((w) =>
      w.weekNumber !== weekNum
        ? w
        : {
            ...w,
            activities: [
              ...w.activities,
              { id: `act_${Date.now()}`, title: text, kind: 'exercise' as const, estimatedMinutes: 30, completed: false },
            ],
          },
    );
    setNewActivityText((prev) => ({ ...prev, [weekNum]: '' }));
    setOpenTrack({ ...openTrack, weeks: nextWeeks });
    void patchTrack(openTrack.id, { weeks: nextWeeks }, true);
  };

  const removeWeekActivity = (weekNum: number, activityId: string) => {
    if (!openTrack) return;
    const nextWeeks = openTrack.weeks.map((w) =>
      w.weekNumber !== weekNum
        ? w
        : { ...w, activities: w.activities.filter((a) => a.id !== activityId) },
    );
    setOpenTrack({ ...openTrack, weeks: nextWeeks });
    void patchTrack(openTrack.id, { weeks: nextWeeks }, true);
  };

  const addTrackResource = () => {
    if (!openTrack || !newTrackResource.title.trim()) return;
    const nextResources: MonthlyTrackResource[] = [
      ...openTrack.resources,
      {
        id: `res_${Date.now()}`,
        title: newTrackResource.title.trim(),
        url: newTrackResource.url.trim(),
        type: newTrackResource.type,
        completed: false,
        notes: '',
      },
    ];
    setNewTrackResource({ title: '', url: '', type: 'doc' });
    setOpenTrack({ ...openTrack, resources: nextResources });
    void patchTrack(openTrack.id, { resources: nextResources }, true);
  };

  const toggleTrackResource = (rid: string) => {
    if (!openTrack) return;
    const nextResources = openTrack.resources.map((r) => (r.id === rid ? { ...r, completed: !r.completed } : r));
    setOpenTrack({ ...openTrack, resources: nextResources });
    void patchTrack(openTrack.id, { resources: nextResources }, true);
  };

  const removeTrackResource = (rid: string) => {
    if (!openTrack) return;
    const nextResources = openTrack.resources.filter((r) => r.id !== rid);
    setOpenTrack({ ...openTrack, resources: nextResources });
    void patchTrack(openTrack.id, { resources: nextResources }, true);
  };

  const carryForwardTrack = async (t: MonthlyTrackRow) => {
    const res = await authFetch(`/api/growth/monthly-tracks/${t.id}/carry-forward`, {
      method: 'POST',
      body: JSON.stringify({ targetMonth: t.month < 12 ? t.month + 1 : 12 }),
    });
    if (!res.ok) {
      pushToast('Could not carry forward track.', 'error');
      return;
    }
    pushToast(`Carried forward to ${MONTH_NAMES[Math.min(11, t.month)]} while preserving history.`, 'success');
    await loadOverview();
    if (openTrackId === t.id) await loadTrackWorkspace(t.id);
  };

  const scheduleWeekSessions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTrack) return;
    const res = await authFetch(`/api/growth/monthly-tracks/${scheduleTrack.id}/schedule-week`, {
      method: 'POST',
      body: JSON.stringify({
        startDate: scheduleForm.startDate,
        startTime: scheduleForm.startTime,
        durationMinutes: Number(scheduleForm.durationMinutes) || 45,
      }),
    });
    if (!res.ok) {
      pushToast('Could not schedule sessions.', 'error');
      return;
    }
    pushToast(
      scheduleTrack.trackKind === 'academic'
        ? 'Scheduled 2 balanced Academic sessions (Mon/Thu pattern).'
        : 'Scheduled 2 balanced Enrichment sessions (Wed/Sat pattern).',
      'success',
    );
    setScheduleTrack(null);
  };

  const createSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillForm.name.trim()) return;
    const res = await authFetch('/api/growth/skills', {
      method: 'POST',
      body: JSON.stringify({
        name: skillForm.name.trim(),
        category: skillForm.category,
        trackKind: skillForm.trackKind,
        targetLevel: skillForm.targetLevel,
        difficulty: skillForm.difficulty,
        plannedHours: Number(skillForm.plannedHours) || 12,
        notes: skillForm.notes,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      pushToast(json.error || 'Could not add skill.', 'error');
      return;
    }
    pushToast('Skill added to your library.', 'success');
    setSkillModalOpen(false);
    setSkillForm({ name: '', category: 'Software Development', trackKind: 'academic', targetLevel: 'Intermediate', difficulty: 'foundational', plannedHours: '16', notes: '' });
    await loadOverview();
  };

  const deleteSkill = async (sk: SkillRow) => {
    const res = await authFetch(`/api/growth/skills/${sk.id}`, { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Could not delete skill.', 'error');
      return;
    }
    pushToast('Skill removed.', 'info');
    setConfirmDeleteSkill(null);
    if (openSkillId === sk.id) {
      setOpenSkillId(null);
      setSkillDetail(null);
    }
    await loadOverview();
  };

  const saveLearningLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logModalTarget) return;
    const res = await authFetch('/api/growth/logs', {
      method: 'POST',
      body: JSON.stringify({
        monthlyTrackId: logModalTarget.monthlyTrackId || null,
        skillId: logModalTarget.skillId || null,
        trackKind: logModalTarget.trackKind,
        date: logForm.date,
        durationMinutes: Number(logForm.durationMinutes) || 45,
        topic: logForm.topic.trim(),
        notes: logForm.notes.trim(),
      }),
    });
    if (!res.ok) {
      pushToast('Could not log learning session.', 'error');
      return;
    }
    pushToast('Learning session logged.', 'success');
    const targetTrack = logModalTarget.monthlyTrackId;
    const targetSkill = logModalTarget.skillId;
    setLogModalTarget(null);
    await loadOverview();
    if (targetTrack && openTrackId === targetTrack) await loadTrackWorkspace(targetTrack);
    if (targetSkill && openSkillId === targetSkill) await loadSkillWorkspace(targetSkill);
  };

  const updateSkillField = async (id: string, body: Record<string, unknown>) => {
    const res = await authFetch(`/api/growth/skills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      pushToast('Could not update skill.', 'error');
      return;
    }
    pushToast('Skill saved.', 'success');
    await loadSkillWorkspace(id);
    await loadOverview();
  };

  const addSkillMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillDetail || !newMilestoneTitle.trim()) return;
    const res = await authFetch(`/api/growth/skills/${skillDetail.skill.id}/milestones`, {
      method: 'POST',
      body: JSON.stringify({ title: newMilestoneTitle.trim(), stage: newMilestoneStage, itemType: 'milestone' }),
    });
    if (!res.ok) {
      pushToast('Could not add milestone.', 'error');
      return;
    }
    setNewMilestoneTitle('');
    await loadSkillWorkspace(skillDetail.skill.id);
    await loadOverview();
  };

  const toggleSkillMilestone = async (m: MilestoneRow) => {
    if (!skillDetail) return;
    await authFetch(`/api/growth/milestones/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed: !m.completed }),
    });
    await loadSkillWorkspace(skillDetail.skill.id);
    await loadOverview();
  };

  const deleteSkillMilestone = async (id: string) => {
    if (!skillDetail) return;
    await authFetch(`/api/growth/milestones/${id}`, { method: 'DELETE' });
    await loadSkillWorkspace(skillDetail.skill.id);
    await loadOverview();
  };

  const addSkillResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillDetail || !newSkillRes.title.trim()) return;
    const res = await authFetch(`/api/growth/skills/${skillDetail.skill.id}/resources`, {
      method: 'POST',
      body: JSON.stringify(newSkillRes),
    });
    if (!res.ok) {
      pushToast('Could not add resource.', 'error');
      return;
    }
    setNewSkillRes({ title: '', url: '', resourceType: 'doc' });
    await loadSkillWorkspace(skillDetail.skill.id);
  };

  const linkSkillToGoals = async (id: string) => {
    const res = await authFetch(`/api/growth/skills/${id}/link-goal`, { method: 'POST' });
    if (!res.ok) {
      pushToast('Could not link to Goals.', 'error');
      return;
    }
    pushToast('Linked to LifeOS Goals.', 'success');
    await loadSkillWorkspace(id);
    await loadOverview();
  };

  const filteredSkills = useMemo(() => {
    if (!data) return [];
    const q = searchQ.trim().toLowerCase();
    return data.skills.filter((s) => {
      if (catFilter !== 'all' && s.category !== catFilter) return false;
      if (kindFilter !== 'all' && s.trackKind !== kindFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, catFilter, kindFilter, statusFilter, searchQ]);

  // 90-day activity heatmap cells
  const heatmapDays = useMemo(() => {
    const arr: Array<{ date: string; mins: number }> = [];
    for (let i = 89; i >= 0; i--) {
      const iso = addDaysIso(today, -i);
      arr.push({ date: iso, mins: data?.activityMap[iso] || 0 });
    }
    return arr;
  }, [data, today]);

  const trackCard = (track: MonthlyTrackRow | null, kind: TrackKind) => {
    if (!track) return null;
    const isAcademic = kind === 'academic';
    const cardTone = isAcademic ? 'editorial-slate' : 'editorial-champagne';
    const badgeCls = isAcademic
      ? 'bg-[var(--accent-sky-soft)] text-[var(--accent-sky)]'
      : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]';

    const doneActivities = track.weeks.reduce((s, w) => s + w.activities.filter((a) => a.completed).length, 0);
    const totalActivities = track.weeks.reduce((s, w) => s + w.activities.length, 0);
    const doneMilestones = track.weeks.filter((w) => w.milestoneCompleted).length;

    return (
      <div className={`surface-card ${cardTone} rounded-2xl p-5 flex flex-col justify-between gap-4`}>
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ${badgeCls}`}>
              {isAcademic ? <GraduationCap className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
              {isAcademic ? 'Academic Track' : 'Non-Academic Enrichment'}
            </span>
            <select
              value={track.status}
              onChange={(e) => void patchTrack(track.id, { status: e.target.value })}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 text-[11px]"
              aria-label="Track status"
            >
              <option value="upcoming">Upcoming</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
              <option value="carried_forward">Carried Forward</option>
            </select>
          </div>

          <div>
            <p className="text-[11px] text-[var(--text-muted)]">{track.category} · {track.difficulty}</p>
            <h3 className="font-display text-xl font-medium mt-0.5 leading-snug">{track.title}</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">{track.learningObjective}</p>
            {track.carriedFromMonth && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
                Carrying context from {track.carriedFromMonth}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Real progress</span>
              <span className="font-mono-num font-semibold">{track.progressPercent}%</span>
            </div>
            <ProgressBar percent={track.progressPercent} />
            <div className="flex flex-wrap justify-between gap-2 text-[11px] font-mono-num text-[var(--text-muted)]">
              <span>{doneActivities}/{totalActivities} activities · {doneMilestones}/4 milestones</span>
              <span>{track.actualHours}h / {track.plannedHours}h</span>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-xs">
            <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Final Project</p>
            <p className="font-medium mt-0.5 flex items-center gap-1.5">
              {track.finalProjectCompleted && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
              <span className="truncate">{track.finalProjectTitle}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button type="button" onClick={() => void loadTrackWorkspace(track.id)} className="life-btn-primary !text-xs flex-1 justify-center">
            Open 4-week workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setLogModalTarget({ title: track.title, trackKind: track.trackKind, monthlyTrackId: track.id });
              setLogForm({ date: today, durationMinutes: '45', topic: '', notes: '' });
            }}
            className="life-btn-secondary !text-xs"
            title="Log learning hours"
          >
            <Clock className="h-3.5 w-3.5" />
            Log
          </button>
          <button
            type="button"
            onClick={() => {
              setScheduleTrack(track);
              setScheduleForm({
                startDate: today,
                startTime: isAcademic ? '20:00' : '18:30',
                durationMinutes: isAcademic ? '60' : '45',
              });
            }}
            className="life-btn-secondary !text-xs"
            title="Schedule flexible weekly sessions"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // ===================== MONTHLY TRACK WORKSPACE =====================
  if (openTrack) {
    const isAcademic = openTrack.trackKind === 'academic';
    return (
      <div ref={rootRef} className="space-y-6">
        <div data-gsap-header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => { setOpenTrackId(null); setOpenTrack(null); }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to {MONTH_NAMES[openTrack.month - 1]} {openTrack.year}
            </button>
            <p className={`text-xs font-medium ${isAcademic ? 'text-brand' : 'text-amber-600 dark:text-amber-400'}`}>
              {MONTH_NAMES[openTrack.month - 1]} {openTrack.year} · {isAcademic ? 'Academic Track' : 'Non-Academic Enrichment'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight">{openTrack.title}</h1>
            <p className="text-xs text-[var(--text-secondary)] max-w-2xl">{openTrack.learningObjective}</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLogModalTarget({ title: openTrack.title, trackKind: openTrack.trackKind, monthlyTrackId: openTrack.id });
                setLogForm({ date: today, durationMinutes: '45', topic: '', notes: '' });
              }}
              className="life-btn-secondary !text-xs"
            >
              <Clock className="h-3.5 w-3.5" /> Log hours
            </button>
            <button
              type="button"
              onClick={() => {
                setScheduleTrack(openTrack);
                setScheduleForm({ startDate: today, startTime: isAcademic ? '20:00' : '18:30', durationMinutes: isAcademic ? '60' : '45' });
              }}
              className="life-btn-secondary !text-xs"
            >
              <CalendarPlus className="h-3.5 w-3.5" /> Schedule week
            </button>
            <button type="button" onClick={() => void carryForwardTrack(openTrack)} className="life-btn-secondary !text-xs">
              Carry forward
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="surface-card rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-semibold">
              Progress: <span className="font-mono-num">{openTrack.progressPercent}%</span>
              {trackSaving && <span className="ml-2 text-[var(--text-muted)] font-normal">Saving...</span>}
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono-num text-[var(--text-muted)]">
              <span>Logged: {openTrack.actualHours}h / {openTrack.plannedHours}h</span>
              <label className="inline-flex items-center gap-1.5">
                <span>Weekly hrs:</span>
                <input
                  key={`wk-${openTrack.weeklyTargetHours}`}
                  type="number"
                  min={0.5}
                  max={25}
                  step={0.5}
                  defaultValue={openTrack.weeklyTargetHours}
                  onBlur={(e) => {
                    const num = Math.max(0.5, Math.min(25, Number(e.target.value) || openTrack.weeklyTargetHours));
                    if (num !== openTrack.weeklyTargetHours) void patchTrack(openTrack.id, { weeklyTargetHours: num });
                  }}
                  className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 text-xs"
                />
              </label>
              <select
                value={openTrack.difficulty}
                onChange={(e) => void patchTrack(openTrack.id, { difficulty: e.target.value })}
                className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 text-xs"
              >
                <option value="foundational">Foundational</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>
          <ProgressBar percent={openTrack.progressPercent} />
          <p className="text-[11px] text-[var(--text-muted)]">Completion criteria: {openTrack.completionCriteria}</p>
        </div>

        {/* 4-Week Editable Curriculum */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">4-Week Curriculum Breakdown</h2>
          {openTrack.weeks.map((wk) => {
            const expanded = expandedWeek === wk.weekNumber;
            const doneCount = wk.activities.filter((a) => a.completed).length;
            return (
              <div key={wk.weekNumber} className="surface-card rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedWeek(expanded ? 0 : wk.weekNumber)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-brand">Week {wk.weekNumber}</p>
                    <h3 className="text-sm font-semibold truncate">{wk.title}</h3>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">{wk.objective}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs font-mono-num">
                    <span className="text-[var(--text-muted)]">{doneCount}/{wk.activities.length}</span>
                    {wk.milestoneCompleted && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                    {expanded ? <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" /> : <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-[var(--border-subtle)] px-5 py-4 space-y-4 text-xs">
                    {wk.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {wk.topics.map((topic, idx) => (
                          <span key={`${topic}-${idx}`} className="rounded-md bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px]">
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      <p className="font-medium">Activities & Practice</p>
                      {wk.activities.map((act) => (
                        <div key={act.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
                          <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={act.completed}
                              onChange={() => toggleWeekActivity(wk.weekNumber, act.id)}
                              className="accent-brand shrink-0"
                            />
                            <span className={act.completed ? 'line-through text-[var(--text-muted)]' : ''}>{act.title}</span>
                          </label>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-mono-num text-[var(--text-muted)]">{act.estimatedMinutes}m</span>
                            <button type="button" onClick={() => removeWeekActivity(wk.weekNumber, act.id)} className="text-[var(--text-muted)] hover:text-rose-500" aria-label="Remove activity">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          value={newActivityText[wk.weekNumber] || ''}
                          onChange={(e) => setNewActivityText((p) => ({ ...p, [wk.weekNumber]: e.target.value }))}
                          placeholder="Add custom activity for this week..."
                          className="life-input text-xs"
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addWeekActivity(wk.weekNumber); } }}
                        />
                        <button type="button" onClick={() => addWeekActivity(wk.weekNumber)} className="life-btn-secondary !text-xs shrink-0">
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-[var(--border-subtle)] p-3 space-y-1">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">Practical exercise</p>
                      <p className="text-[var(--text-secondary)]">{wk.practicalExercise}</p>
                    </div>

                    <label className="flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-lavender-soft)]/50 px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={wk.milestoneCompleted}
                        onChange={() => toggleWeekMilestone(wk.weekNumber)}
                        className="accent-brand"
                      />
                      <span className="font-medium">Weekly milestone: {wk.milestone}</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Final Project, Resources, Self-Assessment & Reflection */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="surface-card rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Final Practical Project</h2>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={openTrack.finalProjectCompleted}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOpenTrack({ ...openTrack, finalProjectCompleted: checked });
                    void patchTrack(openTrack.id, { finalProjectCompleted: checked });
                  }}
                  className="accent-brand"
                />
                Completed
              </label>
            </div>
            <p className="font-medium">{openTrack.finalProjectTitle}</p>
            <p className="text-[var(--text-secondary)]">{openTrack.finalProjectDescription}</p>
            <label className="block pt-1">
              <span className="text-[var(--text-muted)]">Evidence link or summary</span>
              <textarea
                rows={2}
                defaultValue={openTrack.finalProjectEvidence}
                onBlur={(e) => {
                  if (e.target.value !== openTrack.finalProjectEvidence) {
                    void patchTrack(openTrack.id, { finalProjectEvidence: e.target.value }, true);
                  }
                }}
                placeholder="GitHub repo URL, notes link, or short proof of completion..."
                className="life-input mt-1"
              />
            </label>
          </div>

          <div className="surface-card rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Curated Resources</h2>
            <div className="space-y-2">
              {openTrack.resources.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <input type="checkbox" checked={r.completed} onChange={() => toggleTrackResource(r.id)} className="accent-brand" />
                    <span className={`truncate ${r.completed ? 'line-through text-[var(--text-muted)]' : ''}`}>{r.title}</span>
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.url && isSafeUrl(r.url) && (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline" aria-label="Open resource">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button type="button" onClick={() => removeTrackResource(r.id)} className="text-[var(--text-muted)] hover:text-rose-500">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <input value={newTrackResource.title} onChange={(e) => setNewTrackResource((f) => ({ ...f, title: e.target.value }))} placeholder="Resource title" className="life-input" />
              <div className="flex gap-1.5">
                <input value={newTrackResource.url} onChange={(e) => setNewTrackResource((f) => ({ ...f, url: e.target.value }))} placeholder="https://..." className="life-input" />
                <button type="button" onClick={addTrackResource} className="life-btn-secondary !text-xs shrink-0">Add</button>
              </div>
            </div>
          </div>

          <div className="surface-card rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Final Self-Assessment</h2>
            <p className="text-[var(--text-secondary)]">{openTrack.finalAssessmentPrompt}</p>
            <textarea
              rows={3}
              defaultValue={openTrack.finalAssessmentResponse}
              onBlur={(e) => {
                if (e.target.value !== openTrack.finalAssessmentResponse) {
                  void patchTrack(openTrack.id, { finalAssessmentResponse: e.target.value }, true);
                }
              }}
              placeholder="Write your assessment response..."
              className="life-input"
            />
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]">Self-rated proficiency:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => void patchTrack(openTrack.id, { selfAssessedProficiency: n })}
                  className={`h-7 w-7 rounded-md border font-mono-num text-xs ${
                    openTrack.selfAssessedProficiency === n
                      ? 'border-brand bg-[var(--accent-lavender-soft)] text-brand font-semibold'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="surface-card rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Reflection Questions</h2>
            <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
              {openTrack.reflectionQuestions.map((q, i) => <li key={i}>{q}</li>)}
            </ul>
            <textarea
              rows={3}
              defaultValue={openTrack.reflectionNotes}
              onBlur={(e) => {
                if (e.target.value !== openTrack.reflectionNotes) {
                  void patchTrack(openTrack.id, { reflectionNotes: e.target.value }, true);
                }
              }}
              placeholder="Capture honest reflections on pacing, energy, and takeaways..."
              className="life-input"
            />
          </div>
        </div>

        {/* Logs */}
        {openTrackLogs.length > 0 && (
          <div className="surface-card rounded-xl p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-semibold">Logged Learning Sessions</h2>
            {openTrackLogs.map((l) => (
              <div key={l.id} className="flex justify-between border-b border-[var(--border-subtle)] pb-1.5 last:border-0">
                <span><span className="font-mono-num text-[var(--text-muted)]">{formatDate(l.date)}</span> · {l.topic || 'Study session'}</span>
                <span className="font-mono-num font-medium">{l.durationMinutes}m</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ===================== SKILL WORKSPACE =====================
  if (skillDetail) {
    const sk = skillDetail.skill;
    return (
      <div ref={rootRef} className="space-y-6">
        <div data-gsap-header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => { setOpenSkillId(null); setSkillDetail(null); }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Skill Library
            </button>
            <p className="text-xs text-[var(--text-muted)]">{sk.category} · {sk.trackKind === 'academic' ? 'Academic' : 'Non-Academic'}</p>
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight">{sk.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setLogModalTarget({ title: sk.name, trackKind: sk.trackKind, skillId: sk.id });
                setLogForm({ date: today, durationMinutes: '45', topic: '', notes: '' });
              }}
              className="life-btn-secondary !text-xs"
            >
              <Clock className="h-3.5 w-3.5" /> Log session
            </button>
            <button type="button" onClick={() => void linkSkillToGoals(sk.id)} className="life-btn-secondary !text-xs">
              <Target className="h-3.5 w-3.5" /> {sk.linkedGoalId ? 'Linked to Goals' : 'Link to Goals'}
            </button>
            <button type="button" onClick={() => setConfirmDeleteSkill(sk)} className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10">
              Delete
            </button>
          </div>
        </div>

        {skillDetail.linkedLanguage && (
          <div className="surface-card editorial-lavender rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <Languages className="h-5 w-5 text-brand shrink-0" />
              <div>
                <p className="font-semibold">Synced with Languages Hub — {skillDetail.linkedLanguage.language}</p>
                <p className="text-[var(--text-muted)]">
                  Level {skillDetail.linkedLanguage.currentLevel} · {skillDetail.linkedLanguage.streakDays}d streak · {skillDetail.linkedLanguage.dailyGoalMinutes}m daily goal
                </p>
              </div>
            </div>
            <button type="button" onClick={() => setActiveNav('languages')} className="life-btn-primary !text-xs shrink-0">
              Open Languages
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 surface-card rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Skill Settings & Stage</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[var(--text-muted)]">Status</span>
                <select value={sk.status} onChange={(e) => void updateSkillField(sk.id, { status: e.target.value })} className="life-input mt-1">
                  <option value="not_started">Not Started</option>
                  <option value="in_progress">In Progress</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="abandoned">Abandoned</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Stage</span>
                <select value={sk.stage} onChange={(e) => void updateSkillField(sk.id, { stage: e.target.value })} className="life-input mt-1">
                  {GROWTH_STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Current level</span>
                <input key={`cl-${sk.currentLevel}`} defaultValue={sk.currentLevel} onBlur={(e) => e.target.value !== sk.currentLevel && void updateSkillField(sk.id, { currentLevel: e.target.value })} className="life-input mt-1" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Target level</span>
                <input key={`tl-${sk.targetLevel}`} defaultValue={sk.targetLevel} onBlur={(e) => e.target.value !== sk.targetLevel && void updateSkillField(sk.id, { targetLevel: e.target.value })} className="life-input mt-1" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Planned hours</span>
                <input key={`ph-${sk.plannedHours}`} type="number" step="0.5" min="0.5" defaultValue={sk.plannedHours} onBlur={(e) => Number(e.target.value) !== sk.plannedHours && void updateSkillField(sk.id, { plannedHours: Number(e.target.value) })} className="life-input mt-1 font-mono-num" />
              </label>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5 flex flex-col justify-center">
                <span className="text-[var(--text-muted)]">Actual hours</span>
                <span className="font-mono-num font-semibold text-sm mt-0.5">{sk.actualHours}h</span>
              </div>
            </div>
            <div className="space-y-1 pt-1">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Milestone progress</span>
                <span className="font-mono-num font-semibold">{sk.progressPercent}% ({sk.lessonsCompleted}/{sk.lessonsTotal})</span>
              </div>
              <ProgressBar percent={sk.progressPercent} />
            </div>
            <label className="block">
              <span className="text-[var(--text-muted)]">Completion evidence / certifications</span>
              <textarea rows={2} defaultValue={sk.completionEvidence} onBlur={(e) => e.target.value !== sk.completionEvidence && void updateSkillField(sk.id, { completionEvidence: e.target.value })} className="life-input mt-1" placeholder="Repos, certificates, demos..." />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Notes</span>
              <textarea rows={3} defaultValue={sk.notes} onBlur={(e) => e.target.value !== sk.notes && void updateSkillField(sk.id, { notes: e.target.value })} className="life-input mt-1" />
            </label>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="surface-card rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold">Milestones & Lessons</h2>
              <form onSubmit={addSkillMilestone} className="flex flex-col sm:flex-row gap-2">
                <input value={newMilestoneTitle} onChange={(e) => setNewMilestoneTitle(e.target.value)} placeholder="Add milestone, lesson, or project..." className="life-input flex-1" />
                <select value={newMilestoneStage} onChange={(e) => setNewMilestoneStage(e.target.value)} className="life-input !w-auto">
                  {GROWTH_STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <button type="submit" className="life-btn-primary !text-xs shrink-0">Add</button>
              </form>
              {skillDetail.milestones.length === 0 ? (
                <p className="text-[var(--text-muted)] py-3">No milestones yet. Add steps to track real progress.</p>
              ) : (
                <div className="space-y-1.5">
                  {skillDetail.milestones.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                      <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                        <input type="checkbox" checked={m.completed} onChange={() => void toggleSkillMilestone(m)} className="accent-brand" />
                        <span className={m.completed ? 'line-through text-[var(--text-muted)]' : ''}>{m.title}</span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-[var(--text-muted)]">{m.stage}</span>
                        <button type="button" onClick={() => void deleteSkillMilestone(m.id)} className="text-[var(--text-muted)] hover:text-rose-500">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface-card rounded-xl p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold">Resources</h2>
              <form onSubmit={addSkillResource} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={newSkillRes.title} onChange={(e) => setNewSkillRes((f) => ({ ...f, title: e.target.value }))} placeholder="Resource title" className="life-input" />
                <input value={newSkillRes.url} onChange={(e) => setNewSkillRes((f) => ({ ...f, url: e.target.value }))} placeholder="https://..." className="life-input" />
                <button type="submit" className="life-btn-secondary !text-xs">Add resource</button>
              </form>
              {skillDetail.resources.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                  <span className="truncate">{r.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.url && isSafeUrl(r.url) && (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-brand"><ExternalLink className="h-3.5 w-3.5" /></a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/growth/resources/${r.id}`, { method: 'DELETE' });
                        await loadSkillWorkspace(sk.id);
                      }}
                      className="text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">Growth · Two-Track System</p>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight mt-0.5">
            Skills & Personal Growth
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            2 independent tracks every month in 2027 — 1 Academic/Career skill + 1 Non-Academic Enrichment skill.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="life-input !w-auto !py-1.5 text-xs"
            aria-label="Select month"
          >
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>{m} 2027</option>
            ))}
          </select>
          <button type="button" onClick={() => setSkillModalOpen(true)} className="life-btn-primary !text-xs">
            <Plus className="h-3.5 w-3.5" />
            Add skill
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: 'month', label: `This Month (${MONTH_NAMES[month - 1].slice(0, 3)})` },
            { id: 'roadmap', label: '2027 Roadmap (24)' },
            { id: 'library', label: 'Skill Library' },
            { id: 'analytics', label: 'Analytics' },
          ] as Array<{ id: GrowthTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === t.id
                ? 'bg-[var(--accent-lavender-soft)] text-brand'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="surface-card rounded-xl p-10 text-center text-xs text-[var(--text-muted)]">
          Loading your two-track growth system...
        </div>
      ) : null}

      {/* THIS MONTH — TWO TRACKS */}
      {data && tab === 'month' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Active tracks</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num"><AnimatedNumber value={data.kpis.activeTracksCount} /></p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{data.kpis.monthlyTracksCompleted}/24 done</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Learning hours</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num"><AnimatedNumber value={data.kpis.totalLearningHours} decimals={1} suffix="h" /></p>
              <p className="text-[11px] text-[var(--text-muted)]">Logged total</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Skills in progress</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num text-brand"><AnimatedNumber value={data.kpis.skillsInProgress} /></p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{data.kpis.skillsCompleted} completed</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Milestones done</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num"><AnimatedNumber value={data.kpis.totalMilestonesCompleted} /></p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{data.kpis.skillsPaused} paused</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4 col-span-2 lg:col-span-1">
              <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1"><Flame className="h-3.5 w-3.5 text-amber-500" /> Streak</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num"><AnimatedNumber value={data.kpis.streakDays} suffix="d" /></p>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{data.kpis.consistencyPct}% monthly</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {trackCard(data.activeMonth.academic, 'academic')}
            {trackCard(data.activeMonth.nonAcademic, 'non_academic')}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="surface-card rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold">Balanced Weekly Cadence</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                To respect your college schedule and prevent burnout, LifeOS avoids stacking both tracks daily.
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-lavender-soft)]/50 p-3">
                  <p className="font-semibold text-brand">Academic Track</p>
                  <p className="text-[var(--text-secondary)] mt-0.5">Mon & Thu · evening deep focus</p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-amber-50/70 dark:bg-amber-950/30 p-3">
                  <p className="font-semibold text-amber-700 dark:text-amber-400">Non-Academic Track</p>
                  <p className="text-[var(--text-secondary)] mt-0.5">Wed & Sat · lighter creative pace</p>
                </div>
              </div>
            </div>

            <div className="surface-card rounded-xl p-5 space-y-2.5 text-xs">
              <h2 className="text-sm font-semibold">Recent Learning Sessions</h2>
              {data.recentLogs.length === 0 ? (
                <p className="text-[var(--text-muted)] py-3">Log your first study session from either track above.</p>
              ) : (
                data.recentLogs.slice(0, 6).map((l) => (
                  <div key={l.id} className="flex justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5 last:border-0">
                    <span className="truncate">
                      <span className="font-mono-num text-[var(--text-muted)]">{formatDate(l.date)}</span> · {l.topic || (l.trackKind === 'academic' ? 'Academic study' : 'Enrichment')}
                    </span>
                    <span className="font-mono-num font-medium shrink-0">{l.durationMinutes}m</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2027 ROADMAP — 12 MONTHS x 2 TRACKS = 24 */}
      {data && tab === 'roadmap' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {MONTH_NAMES.map((mName, idx) => {
            const mNum = idx + 1;
            const acad = data.monthlyTracks.find((t) => t.month === mNum && t.trackKind === 'academic');
            const nonAcad = data.monthlyTracks.find((t) => t.month === mNum && t.trackKind === 'non_academic');
            const isCurrent = mNum === month;
            return (
              <div key={mName} className={`surface-card rounded-xl p-4 space-y-3 ${isCurrent ? 'ring-1 ring-brand' : ''}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-medium">{mName}</h3>
                  <button type="button" onClick={() => { setMonth(mNum); setTab('month'); }} className="text-[11px] text-brand hover:underline">
                    {isCurrent ? 'Current view' : 'Set active'}
                  </button>
                </div>
                {acad && (
                  <button
                    type="button"
                    onClick={() => void loadTrackWorkspace(acad.id)}
                    className="w-full text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--card-slate)] p-2.5 space-y-1.5 hover:border-[var(--editorial-slate)] transition-colors"
                  >
                    <div className="flex justify-between gap-2 text-[10px] text-brand font-medium">
                      <span>Academic</span>
                      <span className="font-mono-num">{acad.progressPercent}%</span>
                    </div>
                    <p className="text-xs font-semibold truncate">{acad.title}</p>
                    <ProgressBar percent={acad.progressPercent} />
                  </button>
                )}
                {nonAcad && (
                  <button
                    type="button"
                    onClick={() => void loadTrackWorkspace(nonAcad.id)}
                    className="w-full text-left rounded-lg border border-[var(--border-subtle)] border-l-2 border-l-[#d97706] bg-[var(--surface-sunken)] p-2.5 space-y-1.5 hover:border-amber-500 transition-colors"
                  >
                    <div className="flex justify-between gap-2 text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                      <span>Enrichment</span>
                      <span className="font-mono-num">{nonAcad.progressPercent}%</span>
                    </div>
                    <p className="text-xs font-semibold truncate">{nonAcad.title}</p>
                    <ProgressBar percent={nonAcad.progressPercent} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SKILL LIBRARY */}
      {data && tab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Search skills..." className="life-input pl-9 text-xs" />
            </div>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="life-input !w-auto text-xs">
              <option value="all">All 12 categories</option>
              {GROWTH_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as 'all' | TrackKind)} className="life-input !w-auto text-xs">
              <option value="all">Both tracks</option>
              <option value="academic">Academic / Career</option>
              <option value="non_academic">Non-Academic</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | SkillStatus)} className="life-input !w-auto text-xs">
              <option value="all">All statuses</option>
              <option value="in_progress">In Progress</option>
              <option value="not_started">Not Started</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredSkills.map((sk) => (
              <div key={sk.id} className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${sk.trackKind === 'academic' ? 'bg-[var(--accent-lavender-soft)] text-brand' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'}`}>
                      {sk.trackKind === 'academic' ? 'Academic' : 'Enrichment'}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">{STATUS_LABELS[sk.status] || sk.status}</span>
                  </div>
                  <h3 className="text-sm font-semibold">{sk.name}</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">{sk.category} · {sk.stage}</p>
                  {sk.linkedLanguage && (
                    <p className="text-[11px] text-brand flex items-center gap-1">
                      <Languages className="h-3 w-3" /> Linked to Languages ({sk.linkedLanguage.currentLevel} · {sk.linkedLanguage.streakDays}d streak)
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <ProgressBar percent={sk.progressPercent} />
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-muted)]">
                    <span>{sk.actualHours}h / {sk.plannedHours}h</span>
                    <button type="button" onClick={() => void loadSkillWorkspace(sk.id)} className="text-brand font-sans font-medium hover:underline">
                      Open workspace →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ANALYTICS */}
      {data && tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold">Planned vs Actual Learning Hours (2027)</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip unit="h" />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="plannedHours" name="Planned (h)" fill={LIFEOS_BRAND.champagne} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actualHours" name="Actual (h)" fill={resolveBrandPrimary(useAppStore.getState().preferences?.primaryColor, useAppStore.getState().preferences?.themeMode === 'dark')} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-semibold">Dual-Track Progress Comparison (%)</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip unit="%" />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="academicPct" name="Academic %" fill={LIFEOS_BRAND.slateBlue} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="nonAcademicPct" name="Enrichment %" fill={LIFEOS_BRAND.terracotta} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">90-Day Learning Consistency Heatmap</h2>
              <span className="text-xs font-mono-num text-[var(--text-muted)]">Streak: {data.kpis.streakDays}d</span>
            </div>
            <div className="grid grid-cols-15 sm:grid-cols-18 lg:grid-cols-30 gap-1">
              {heatmapDays.map((d) => {
                const cls =
                  d.mins >= 90
                    ? 'bg-[var(--brand-primary)]'
                    : d.mins >= 45
                      ? 'bg-[var(--brand-primary)]/70'
                      : d.mins > 0
                        ? 'bg-[var(--brand-primary)]/35'
                        : 'bg-[var(--surface-sunken)] border border-[var(--border-subtle)]';
                return (
                  <div
                    key={d.date}
                    title={`${formatDate(d.date)} · ${d.mins} min`}
                    className={`aspect-square rounded-sm ${cls}`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add Skill Modal */}
      <ModalShell open={skillModalOpen} onClose={() => setSkillModalOpen(false)} title="Add custom skill">
        <form onSubmit={createSkill} className="space-y-3 text-xs">
          <label className="block">
            <span className="text-[var(--text-muted)]">Skill name</span>
            <input required value={skillForm.name} onChange={(e) => setSkillForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Rust Systems Programming" className="life-input mt-1" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[var(--text-muted)]">Category</span>
              <select value={skillForm.category} onChange={(e) => setSkillForm((f) => ({ ...f, category: e.target.value }))} className="life-input mt-1">
                {GROWTH_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Track type</span>
              <select value={skillForm.trackKind} onChange={(e) => setSkillForm((f) => ({ ...f, trackKind: e.target.value as TrackKind }))} className="life-input mt-1">
                <option value="academic">Academic / Career</option>
                <option value="non_academic">Non-Academic Enrichment</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="text-[var(--text-muted)]">Target level</span>
              <input value={skillForm.targetLevel} onChange={(e) => setSkillForm((f) => ({ ...f, targetLevel: e.target.value }))} className="life-input mt-1" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Difficulty</span>
              <select value={skillForm.difficulty} onChange={(e) => setSkillForm((f) => ({ ...f, difficulty: e.target.value as 'foundational' | 'intermediate' | 'advanced' }))} className="life-input mt-1">
                <option value="foundational">Foundational</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Planned hrs</span>
              <input type="number" min={0.5} step={0.5} value={skillForm.plannedHours} onChange={(e) => setSkillForm((f) => ({ ...f, plannedHours: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
          </div>
          <label className="block">
            <span className="text-[var(--text-muted)]">Notes</span>
            <textarea rows={2} value={skillForm.notes} onChange={(e) => setSkillForm((f) => ({ ...f, notes: e.target.value }))} className="life-input mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSkillModalOpen(false)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="submit" className="life-btn-primary !text-xs">Add skill</button>
          </div>
        </form>
      </ModalShell>

      {/* Log Hours Modal */}
      <ModalShell open={Boolean(logModalTarget)} onClose={() => setLogModalTarget(null)} title={`Log learning — ${logModalTarget?.title || ''}`}>
        <form onSubmit={saveLearningLog} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[var(--text-muted)]">Date</span>
              <DateInput value={logForm.date} onChange={(v) => setLogForm((f) => ({ ...f, date: v }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Minutes</span>
              <input type="number" required min={5} max={600} value={logForm.durationMinutes} onChange={(e) => setLogForm((f) => ({ ...f, durationMinutes: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
          </div>
          <label className="block">
            <span className="text-[var(--text-muted)]">Topic / focus</span>
            <input value={logForm.topic} onChange={(e) => setLogForm((f) => ({ ...f, topic: e.target.value }))} placeholder="e.g. Week 2 practical exercise" className="life-input mt-1" />
          </label>
          <label className="block">
            <span className="text-[var(--text-muted)]">Notes</span>
            <textarea rows={2} value={logForm.notes} onChange={(e) => setLogForm((f) => ({ ...f, notes: e.target.value }))} className="life-input mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLogModalTarget(null)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="submit" className="life-btn-primary !text-xs">Log session</button>
          </div>
        </form>
      </ModalShell>

      {/* Schedule Balanced Week Modal */}
      <ModalShell open={Boolean(scheduleTrack)} onClose={() => setScheduleTrack(null)} title={`Schedule week — ${scheduleTrack?.title || ''}`}>
        <form onSubmit={scheduleWeekSessions} className="space-y-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            Creates 2 flexible blocks this week ({scheduleTrack?.trackKind === 'academic' ? 'day 1 & day 4 — Mon/Thu rhythm' : 'day 3 & day 6 — Wed/Sat rhythm'}) so both tracks stay balanced.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="text-[var(--text-muted)]">Week start</span>
              <DateInput value={scheduleForm.startDate} onChange={(v) => setScheduleForm((f) => ({ ...f, startDate: v }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Time (24h)</span>
              <TimeInput value={scheduleForm.startTime} onChange={(v) => setScheduleForm((f) => ({ ...f, startTime: v }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Minutes</span>
              <input type="number" min={20} max={120} value={scheduleForm.durationMinutes} onChange={(e) => setScheduleForm((f) => ({ ...f, durationMinutes: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setScheduleTrack(null)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="submit" className="life-btn-primary !text-xs">Add to Calendar</button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Skill Confirmation */}
      <ModalShell open={Boolean(confirmDeleteSkill)} onClose={() => setConfirmDeleteSkill(null)} title="Delete skill?">
        <div className="space-y-4 text-xs">
          <p className="text-[var(--text-secondary)]">
            Permanently remove <strong>{confirmDeleteSkill?.name}</strong> and its milestones/resources?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmDeleteSkill(null)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="button" onClick={() => confirmDeleteSkill && void deleteSkill(confirmDeleteSkill)} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-700">
              Delete
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
};
