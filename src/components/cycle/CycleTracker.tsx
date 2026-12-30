import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  FileText,
  Lock,
  Pencil,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import {
  CYCLE_DISCLAIMER,
  getIrregularityLabel,
  IRREGULARITY_REASON_OPTIONS,
  RELIABILITY_STATUS_META,
  type IrregularityReason,
  type ReliabilityStatus,
} from '../../lib/cycleMath';
import { formatDate, formatMonthYear, getTodayIsoIst } from '../../lib/dateTimeFormat';
import { DateInput } from '../ui/DateTimeInputs';

interface CycleTrackingPrefs {
  trackDischarge: boolean;
  trackSleep: boolean;
  trackExercise: boolean;
  trackAppetite: boolean;
  customSymptoms: string[];
}

interface CycleReminderPrefs {
  periodApproaching: boolean;
  daysBefore: number;
  periodLogging: boolean;
  dailyCheckIn: boolean;
  personalReminder: boolean;
  personalReminderTime: string;
  personalReminderLabel: string;
  discreetPreviews: boolean;
}

interface CycleSettings {
  onboardingCompleted: boolean;
  lastPeriodStartDate: string | null;
  lastPeriodEndDate: string | null;
  averageCycleLengthDays: number | null;
  averagePeriodDurationDays: number | null;
  regularity: 'regular' | 'irregular' | 'unsure';
  enableOvulationEstimate: boolean;
  allowAiContext: boolean;
  showDashboardWidget: boolean;
  trackingPreferences: CycleTrackingPrefs;
  reminderPreferences: CycleReminderPrefs;
}

interface CyclePeriod {
  id: string;
  startDate: string;
  endDate: string | null;
  notes: string;
  isIrregular?: boolean;
  irregularityReason?: IrregularityReason;
}

interface CycleDailyLog {
  id?: string;
  date: string;
  bleedingFlow: 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
  physicalSymptoms: string[];
  customSymptoms: string[];
  mood: string;
  irritability: number | null;
  anxiety: number | null;
  stress: number | null;
  energyLevel: number | null;
  sleepQuality: number | null;
  appetite: '' | 'low' | 'normal' | 'increased' | 'variable';
  cravings: string;
  exercise: string;
  discharge: string;
  notes: string;
}

interface CycleInsights {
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
  cycleLengthVariationDays: number | null;
  cycleToCycleVariationDays: number | null;
  minCycleLengthDays: number | null;
  maxCycleLengthDays: number | null;
  recordedCyclesCount: number;
  validIntervalsCount: number;
  irregularCyclesCount: number;
  normalCyclesCount: number;
  recentCycleTrend: 'longer' | 'shorter' | 'steady' | 'variable' | 'insufficient_data';
  recentCycleTrendLabel: string;
  variabilityTrend: 'more_variable' | 'more_consistent' | 'steady' | 'insufficient_data';
  predictedNextPeriodStart: string | null;
  predictedNextPeriodEnd: string | null;
  predictionWindowStart: string | null;
  predictionWindowEnd: string | null;
  predictionConfidence: 'high' | 'medium' | 'low' | 'insufficient_data';
  predictionNote: string;
  reliabilityStatus: ReliabilityStatus;
  reliabilityLabel: string;
  reliabilityExplanation: string;
  daysUntilNextPeriod: number | null;
  ovulationEstimateEnabled: boolean;
  estimatedOvulationDate: string | null;
  estimatedFertileStart: string | null;
  estimatedFertileEnd: string | null;
  periodDays: string[];
  spottingDays: string[];
  predictedPeriodDays: string[];
  fertileWindowDays: string[];
  cycleHistory: Array<{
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
  }>;
  cycleChangeOverTime: Array<{
    date: string;
    label: string;
    startDate: string;
    cycleLengthDays: number;
    changeDays: number | null;
    isIrregular: boolean;
    irregularityReason: IrregularityReason;
  }>;
  durationTrend: Array<{
    date: string;
    label: string;
    startDate: string;
    endDate: string;
    durationDays: number;
    isIrregular: boolean;
  }>;
  monthlyHistory: Array<{
    month: string;
    label: string;
    periodCount: number;
    totalBleedingDays: number;
    irregularCount: number;
    normalCount: number;
  }>;
  irregularitySummary: Array<{ reason: IrregularityReason; label: string; count: number }>;
  personalizedObservations: string[];
  concerningSymptomNotice: string | null;
  symptomFrequency: Array<{ symptom: string; count: number }>;
  moodFrequency: Array<{ mood: string; count: number }>;
  averageEnergy: number | null;
  disclaimer: string;
}

interface CrossTrendPoint {
  date: string;
  bleedingFlow: string;
  isPeriodDay: boolean;
  energyLevel: number | null;
  sleepHours: number | null;
  activityMinutes: number;
  caloriesKcal: number | null;
  waterMl: number | null;
}

const FLOW_OPTIONS: Array<{ value: CycleDailyLog['bleedingFlow']; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
];

const PHYSICAL_SYMPTOMS = [
  'Cramps',
  'Fatigue',
  'Headache',
  'Bloating',
  'Back pain',
  'Breast tenderness',
  'Acne',
  'Nausea',
  'Dizziness',
  'Muscle aches',
];

const MOOD_OPTIONS = [
  'Calm',
  'Balanced',
  'Energized',
  'Tired',
  'Low',
  'Anxious',
  'Irritable',
  'Overwhelmed',
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function todayIso() {
  return getTodayIsoIst();
}

function monthLabel(ym: string) {
  return formatMonthYear(ym);
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function buildMonthGrid(ym: string): Array<{ date: string; inMonth: boolean }> {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const startOffset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: Array<{ date: string; inMonth: boolean }> = [];

  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1, -i));
    cells.push({ date: d.toISOString().slice(0, 10), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(Date.UTC(y, m - 1, day));
    cells.push({ date: d.toISOString().slice(0, 10), inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1];
    const d = new Date(`${last.date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    cells.push({ date: d.toISOString().slice(0, 10), inMonth: false });
  }
  return cells;
}

function emptyLog(date: string): CycleDailyLog {
  return {
    date,
    bleedingFlow: 'none',
    physicalSymptoms: [],
    customSymptoms: [],
    mood: '',
    irritability: null,
    anxiety: null,
    stress: null,
    energyLevel: null,
    sleepQuality: null,
    appetite: '',
    cravings: '',
    exercise: '',
    discharge: '',
    notes: '',
  };
}

function reliabilityBadge(status: ReliabilityStatus | undefined) {
  const safeStatus: ReliabilityStatus = status && RELIABILITY_STATUS_META[status] ? status : 'not_enough_history';
  const meta = RELIABILITY_STATUS_META[safeStatus];
  switch (meta.tone) {
    case 'emerald':
      return { label: meta.label, cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
    case 'brand':
      return { label: meta.label, cls: 'bg-brand/15 text-brand border-brand/30' };
    case 'amber':
      return { label: meta.label, cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' };
    case 'rose':
      return { label: meta.label, cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' };
    default:
      return { label: meta.label, cls: 'bg-stone-200/70 dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-stone-300 dark:border-stone-700' };
  }
}

export const CycleTracker: React.FC<{ onDataChanged?: () => void }> = ({ onDataChanged }) => {
  const pushToast = useAppStore((s) => s.pushToast);

  const [subTab, setSubTab] = useState<'calendar' | 'insights' | 'history' | 'settings'>('calendar');
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => todayIso());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState<CycleSettings | null>(null);
  const [periods, setPeriods] = useState<CyclePeriod[]>([]);
  const [monthLogs, setMonthLogs] = useState<CycleDailyLog[]>([]);
  const [insights, setInsights] = useState<CycleInsights | null>(null);
  const [trends, setTrends] = useState<{
    dailyTrends: CrossTrendPoint[];
    hasSufficientCrossData: boolean;
    correlationNote: string;
  } | null>(null);

  const [draft, setDraft] = useState<CycleDailyLog>(() => emptyLog(todayIso()));
  const [customSymptomInput, setCustomSymptomInput] = useState('');

  // Period quick-add form
  const [newPeriodStart, setNewPeriodStart] = useState(() => todayIso());
  const [newPeriodEnd, setNewPeriodEnd] = useState('');
  const [newPeriodNotes, setNewPeriodNotes] = useState('');
  const [newPeriodIrregularChoice, setNewPeriodIrregularChoice] = useState<Exclude<IrregularityReason, ''>>('normal');
  const [newPeriodError, setNewPeriodError] = useState('');

  // History filters
  const [historyFilter, setHistoryFilter] = useState<'all' | 'normal' | 'irregular'>('all');
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');

  // Edit period modal state
  const [editingPeriod, setEditingPeriod] = useState<CyclePeriod | null>(null);
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editIrregularChoice, setEditIrregularChoice] = useState<Exclude<IrregularityReason, ''>>('normal');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<CyclePeriod | null>(null);
  const [deletingPeriod, setDeletingPeriod] = useState(false);

  // Settings form state
  const [settingsDraft, setSettingsDraft] = useState<CycleSettings | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const loadOverview = useCallback(async (targetMonth = month) => {
    setLoading(true);
    try {
      const today = todayIso();
      const res = await authFetch(`/api/cycle/overview?month=${targetMonth}&date=${today}`);
      if (!res.ok) {
        pushToast('Could not load cycle tracker.', 'error');
        return;
      }
      const data = await res.json();
      setSettings(data.settings);
      setSettingsDraft((prev) => prev ?? data.settings);
      setPeriods(data.periods || []);
      setMonthLogs(data.monthLogs || []);
      setInsights(data.insights || null);
    } finally {
      setLoading(false);
    }
  }, [month, pushToast]);

  const loadAnalytics = useCallback(async () => {
    const res = await authFetch(`/api/cycle/analytics?range=30d&date=${todayIso()}`);
    if (res.ok) {
      const data = await res.json();
      setTrends({
        dailyTrends: data.dailyTrends || [],
        hasSufficientCrossData: Boolean(data.hasSufficientCrossData),
        correlationNote: data.correlationNote || '',
      });
    }
  }, []);

  const loadDailyLog = useCallback(async (date: string) => {
    const res = await authFetch(`/api/cycle/daily/${date}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.log) {
      setDraft({
        ...emptyLog(date),
        ...data.log,
        physicalSymptoms: data.log.physicalSymptoms || [],
        customSymptoms: data.log.customSymptoms || [],
      });
    } else {
      setDraft(emptyLog(date));
    }
  }, []);

  useEffect(() => {
    loadOverview(month);
  }, [month, loadOverview]);

  useEffect(() => {
    loadDailyLog(selectedDate);
  }, [selectedDate, loadDailyLog]);

  useEffect(() => {
    if (subTab === 'insights') {
      loadAnalytics();
    }
  }, [subTab, loadAnalytics]);

  const monthGrid = useMemo(() => buildMonthGrid(month), [month]);
  const periodDaySet = useMemo(() => new Set(insights?.periodDays || []), [insights]);
  const spottingDaySet = useMemo(() => new Set(insights?.spottingDays || []), [insights]);
  const predictedDaySet = useMemo(() => new Set(insights?.predictedPeriodDays || []), [insights]);
  const fertileDaySet = useMemo(() => new Set(insights?.fertileWindowDays || []), [insights]);
  const logByDate = useMemo(() => {
    const m = new Map<string, CycleDailyLog>();
    for (const l of monthLogs) m.set(l.date, l);
    return m;
  }, [monthLogs]);

  const toggleSymptom = (sym: string, field: 'physicalSymptoms' | 'customSymptoms') => {
    setDraft((d) => {
      const exists = d[field].includes(sym);
      return {
        ...d,
        [field]: exists ? d[field].filter((x) => x !== sym) : [...d[field], sym],
      };
    });
  };

  const addCustomSymptom = () => {
    const clean = customSymptomInput.trim();
    if (!clean) return;
    if (!draft.customSymptoms.includes(clean)) {
      setDraft((d) => ({ ...d, customSymptoms: [...d.customSymptoms, clean] }));
    }
    setCustomSymptomInput('');
  };

  const saveDailyLog = async () => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/cycle/daily/${selectedDate}`, {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        pushToast(b.error || 'Could not save daily log.', 'error');
        return;
      }
      pushToast(`Saved check-in for ${formatDate(selectedDate)}.`, 'success');
      await loadOverview(month);
      onDataChanged?.();
    } finally {
      setSaving(false);
    }
  };

  const deleteDailyLog = async () => {
    const res = await authFetch(`/api/cycle/daily/${selectedDate}`, { method: 'DELETE' });
    if (res.ok) {
      setDraft(emptyLog(selectedDate));
      pushToast('Daily entry removed.', 'info');
      await loadOverview(month);
      onDataChanged?.();
    }
  };

  const savePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewPeriodError('');
    if (!newPeriodStart) {
      setNewPeriodError('Please enter a valid start date.');
      return;
    }
    if (newPeriodEnd && newPeriodEnd < newPeriodStart) {
      setNewPeriodError('End date cannot be earlier than start date.');
      return;
    }
    const isIrregular = newPeriodIrregularChoice !== 'normal';
    const res = await authFetch('/api/cycle/periods', {
      method: 'POST',
      body: JSON.stringify({
        startDate: newPeriodStart,
        endDate: newPeriodEnd || null,
        notes: newPeriodNotes.trim(),
        isIrregular,
        irregularityReason: isIrregular ? newPeriodIrregularChoice : '',
      }),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      const msg = b.error || 'Could not save period dates.';
      setNewPeriodError(msg);
      pushToast(msg, 'error');
      return;
    }
    setNewPeriodEnd('');
    setNewPeriodNotes('');
    setNewPeriodIrregularChoice('normal');
    setNewPeriodError('');
    pushToast('Period recorded.', 'success');
    await loadOverview(month);
    if (subTab === 'insights') await loadAnalytics();
    onDataChanged?.();
  };

  const openEditPeriod = (p: CyclePeriod) => {
    setEditingPeriod(p);
    setEditStart(p.startDate);
    setEditEnd(p.endDate || '');
    setEditNotes(p.notes || '');
    const choice: Exclude<IrregularityReason, ''> = p.isIrregular
      ? (p.irregularityReason && p.irregularityReason !== 'normal' ? p.irregularityReason : 'other')
      : 'normal';
    setEditIrregularChoice(choice);
    setEditError('');
  };

  const saveEditedPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPeriod) return;
    setEditError('');
    if (!editStart) {
      setEditError('Please enter a valid start date.');
      return;
    }
    if (editEnd && editEnd < editStart) {
      setEditError('End date cannot be earlier than start date.');
      return;
    }
    setEditSaving(true);
    try {
      const isIrregular = editIrregularChoice !== 'normal';
      const res = await authFetch(`/api/cycle/periods/${editingPeriod.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          startDate: editStart,
          endDate: editEnd || null,
          notes: editNotes.trim(),
          isIrregular,
          irregularityReason: isIrregular ? editIrregularChoice : '',
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        const msg = b.error || 'Could not update period record.';
        setEditError(msg);
        return;
      }
      setEditingPeriod(null);
      pushToast('Period record updated.', 'success');
      await loadOverview(month);
      if (subTab === 'insights') await loadAnalytics();
      onDataChanged?.();
    } finally {
      setEditSaving(false);
    }
  };

  const confirmDeletePeriod = async () => {
    if (!deleteTarget) return;
    setDeletingPeriod(true);
    try {
      const res = await authFetch(`/api/cycle/periods/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        pushToast(b.error || 'Could not delete period record.', 'error');
        return;
      }
      setDeleteTarget(null);
      pushToast('Period record deleted.', 'info');
      await loadOverview(month);
      if (subTab === 'insights') await loadAnalytics();
      onDataChanged?.();
    } finally {
      setDeletingPeriod(false);
    }
  };

  const saveSettings = async (next: CycleSettings) => {
    setSaving(true);
    try {
      const res = await authFetch('/api/cycle/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...next, onboardingCompleted: true }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        pushToast(b.error || 'Could not save cycle settings.', 'error');
        return;
      }
      const data = await res.json();
      setSettings(data.settings);
      setSettingsDraft(data.settings);
      pushToast('Cycle settings saved privately.', 'success');
      await loadOverview(month);
      onDataChanged?.();
    } finally {
      setSaving(false);
    }
  };

  const exportCycleData = async () => {
    const res = await authFetch('/api/cycle/export');
    if (!res.ok) {
      pushToast('Could not export cycle data.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lifeos-cycle-export.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Cycle export downloaded.', 'success');
  };

  const deleteAllCycleData = async () => {
    const res = await authFetch('/api/cycle/data', { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Could not delete cycle records.', 'error');
      return;
    }
    setConfirmDeleteAll(false);
    setSettingsDraft(null);
    setDraft(emptyLog(selectedDate));
    pushToast('All cycle records deleted from your account.', 'info');
    await loadOverview(month);
    onDataChanged?.();
  };

  const badge = reliabilityBadge(insights?.reliabilityStatus);
  const allCustomChips = Array.from(
    new Set([...(settings?.trackingPreferences?.customSymptoms || []), ...draft.customSymptoms]),
  );

  const cycleMetaByPeriodKey = useMemo(() => {
    const byId = new Map<string, CycleInsights['cycleHistory'][number]>();
    const byStart = new Map<string, CycleInsights['cycleHistory'][number]>();
    for (const h of insights?.cycleHistory || []) {
      if (h.id) byId.set(h.id, h);
      byStart.set(h.startDate, h);
    }
    return { byId, byStart };
  }, [insights]);

  const filteredPeriods = useMemo(() => {
    return periods.filter((p) => {
      if (historyFilter === 'normal' && p.isIrregular) return false;
      if (historyFilter === 'irregular' && !p.isIrregular) return false;
      if (historyFrom && p.startDate < historyFrom) return false;
      if (historyTo && p.startDate > historyTo) return false;
      return true;
    });
  }, [periods, historyFilter, historyFrom, historyTo]);

  const normalVsIrregularData = useMemo(
    () => [
      { category: 'Normal', count: insights?.normalCyclesCount ?? 0, fill: '#10b981' },
      { category: 'Irregular (reported)', count: insights?.irregularCyclesCount ?? 0, fill: '#f43f5e' },
    ],
    [insights],
  );

  return (
    <div className="space-y-5">
      {/* Privacy Header & Summary Strip */}
      <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">Cycle & Period Tracker</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-0.5 text-[10px] font-medium text-stone-600 dark:text-stone-400">
                <Lock className="h-3 w-3" /> Private to your account
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">{CYCLE_DISCLAIMER}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'calendar', label: 'Calendar', icon: Calendar },
              { id: 'insights', label: 'Insights', icon: TrendingUp },
              { id: 'history', label: 'History', icon: Droplets },
              { id: 'settings', label: 'Setup & Privacy', icon: Settings2 },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  subTab === id
                    ? 'bg-brand text-white'
                    : 'border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Status Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Current cycle day</p>
            <p className="mt-0.5 text-lg font-semibold font-mono-num text-stone-900 dark:text-stone-50">
              {insights?.currentCycleDay ? `Day ${insights.currentCycleDay}` : 'Not started'}
            </p>
            <p className="text-[11px] text-stone-500 capitalize">
              {insights?.periodStatus === 'period_logged'
                ? 'Period logged today'
                : insights?.periodStatus === 'predicted_period'
                  ? 'Estimated period window'
                  : 'No active bleeding logged'}
            </p>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Next estimated period</p>
            <p className="mt-0.5 text-lg font-semibold font-mono-num text-stone-900 dark:text-stone-50">
              {insights?.predictedNextPeriodStart ? formatDate(insights.predictedNextPeriodStart) : 'Paused'}
            </p>
            <p className="text-[11px] text-stone-500">
              {insights?.daysUntilNextPeriod !== null && insights?.daysUntilNextPeriod !== undefined
                ? insights.daysUntilNextPeriod === 0
                  ? 'Estimated today'
                  : insights.daysUntilNextPeriod > 0
                    ? `In ~${insights.daysUntilNextPeriod} day(s)`
                    : `${Math.abs(insights.daysUntilNextPeriod)} day(s) past estimate`
                : insights?.reliabilityLabel || 'More history needed'}
            </p>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Average cycle</p>
            <p className="mt-0.5 text-lg font-semibold font-mono-num text-stone-900 dark:text-stone-50">
              {insights?.averageCycleLengthDays ? `${insights.averageCycleLengthDays} days` : '—'}
            </p>
            <p className="text-[11px] text-stone-500">
              {insights?.averageCycleLengthSource === 'historical'
                ? `Median ${insights.medianCycleLengthDays ?? insights.averageCycleLengthDays}d · ${insights.validIntervalsCount ?? 0} interval(s)`
                : insights?.averageCycleLengthSource === 'user_estimate'
                  ? 'User-entered estimate'
                  : 'No history yet'}
            </p>
          </div>
          <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-3 flex flex-col justify-between">
            <p className="text-[11px] text-stone-500">Estimate reliability</p>
            <span className={`mt-1 inline-flex w-fit items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
              {badge.label}
            </span>
            <p className="text-[10px] text-stone-500 line-clamp-2 mt-1">{insights?.reliabilityExplanation || insights?.predictionNote}</p>
          </div>
        </div>

        {/* Gentle First-Time Prompt */}
        {!loading && settings && !settings.onboardingCompleted && subTab !== 'settings' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-medium text-stone-900 dark:text-stone-100">Optional initial setup</p>
              <p className="text-stone-600 dark:text-stone-400">
                Add your last period date, typical length (if known), and privacy preferences anytime. Nothing is assumed if left blank.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSettingsDraft(settings);
                setSubTab('settings');
              }}
              className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
            >
              Configure setup
            </button>
          </div>
        )}
      </section>

      {/* CALENDAR + DAILY LOG PANEL */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive Calendar */}
          <section className="lg:col-span-7 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{monthLabel(month)}</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = todayIso();
                    setMonth(t.slice(0, 7));
                    setSelectedDate(t);
                  }}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-stone-500">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1">{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthGrid.map((cell) => {
                const isPeriod = periodDaySet.has(cell.date);
                const isSpotting = spottingDaySet.has(cell.date);
                const isPredicted = predictedDaySet.has(cell.date);
                const isFertile = fertileDaySet.has(cell.date);
                const isToday = cell.date === todayIso();
                const isSelected = cell.date === selectedDate;
                const dayLog = logByDate.get(cell.date);
                const hasSymptoms =
                  Boolean(dayLog) &&
                  ((dayLog!.physicalSymptoms?.length || 0) > 0 ||
                    (dayLog!.customSymptoms?.length || 0) > 0 ||
                    Boolean(dayLog!.mood) ||
                    Boolean(dayLog!.notes));

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    className={`relative aspect-square rounded-lg p-1 flex flex-col items-center justify-center transition-all text-xs font-mono-num ${
                      !cell.inMonth ? 'opacity-35' : ''
                    } ${
                      isPeriod
                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40 font-semibold'
                        : isPredicted
                          ? 'bg-rose-500/5 text-rose-600 dark:text-rose-400 border border-dashed border-rose-400/70'
                          : isFertile
                            ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-dotted border-teal-500/50'
                            : 'bg-stone-50 dark:bg-stone-950/60 border border-stone-200/70 dark:border-stone-800 hover:border-brand/40'
                    } ${isSelected ? 'ring-2 ring-brand ring-offset-1 ring-offset-white dark:ring-offset-stone-900' : ''} ${
                      isToday && !isSelected ? 'ring-1 ring-stone-900 dark:ring-stone-100' : ''
                    }`}
                  >
                    <span>{Number(cell.date.slice(8, 10))}</span>
                    <span className="mt-0.5 flex items-center gap-0.5 h-1.5">
                      {isSpotting && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Spotting" />}
                      {hasSymptoms && <span className="h-1.5 w-1.5 rounded-full bg-brand" title="Symptoms/mood logged" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Clear Calendar Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-rose-500/20 border border-rose-500/40" /> Period logged
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-rose-500/5 border border-dashed border-rose-400/70" /> Estimated period
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Spotting
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand" /> Symptoms / check-in
              </span>
              {settings?.enableOvulationEstimate && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-teal-500/10 border border-dotted border-teal-500/60" /> Estimated fertile window
                </span>
              )}
            </div>
          </section>

          {/* Daily Logging Panel */}
          <section className="lg:col-span-5 surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Daily log · <span className="font-mono-num">{formatDate(selectedDate)}</span>
                </h3>
                <p className="text-[11px] text-stone-500">Tap chips to log — all fields are optional.</p>
              </div>
              {draft.id && (
                <button
                  type="button"
                  onClick={deleteDailyLog}
                  className="text-xs text-stone-400 hover:text-red-500 inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </button>
              )}
            </div>

            {/* Bleeding Flow */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-stone-700 dark:text-stone-300">Bleeding flow</p>
              <div className="flex flex-wrap gap-1.5">
                {FLOW_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, bleedingFlow: opt.value }))}
                    className={`rounded-lg px-2.5 py-1.5 text-xs border transition-colors ${
                      draft.bleedingFlow === opt.value
                        ? 'bg-rose-500/15 border-rose-500/50 text-rose-700 dark:text-rose-300 font-medium'
                        : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Physical Symptoms */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-stone-700 dark:text-stone-300">Physical symptoms</p>
              <div className="flex flex-wrap gap-1.5">
                {PHYSICAL_SYMPTOMS.map((sym) => {
                  const active = draft.physicalSymptoms.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleSymptom(sym, 'physicalSymptoms')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] border transition-colors ${
                        active
                          ? 'bg-brand/15 border-brand text-brand font-medium'
                          : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
                {allCustomChips.map((sym) => {
                  const active = draft.customSymptoms.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleSymptom(sym, 'customSymptoms')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] border transition-colors ${
                        active
                          ? 'bg-brand/15 border-brand text-brand font-medium'
                          : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5 pt-1">
                <input
                  value={customSymptomInput}
                  onChange={(e) => setCustomSymptomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSymptom();
                    }
                  }}
                  placeholder="Add custom symptom"
                  className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addCustomSymptom}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Emotional Wellbeing & Energy */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-stone-700 dark:text-stone-300">Mood</p>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, mood: d.mood === m ? '' : m }))}
                    className={`rounded-lg px-2.5 py-1 text-[11px] border transition-colors ${
                      draft.mood === m
                        ? 'bg-brand text-white border-brand font-medium'
                        : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                <span>Energy (1–5)</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, energyLevel: d.energyLevel === n ? null : n }))}
                      className={`flex-1 rounded py-1 text-xs font-mono-num border ${
                        draft.energyLevel === n
                          ? 'bg-brand text-white border-brand'
                          : 'border-stone-200 dark:border-stone-700'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </label>

              {(settings?.trackingPreferences?.trackSleep ?? true) && (
                <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                  <span>Sleep quality (1–5)</span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, sleepQuality: d.sleepQuality === n ? null : n }))}
                        className={`flex-1 rounded py-1 text-xs font-mono-num border ${
                          draft.sleepQuality === n
                            ? 'bg-brand text-white border-brand'
                            : 'border-stone-200 dark:border-stone-700'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </label>
              )}
            </div>

            {/* Optional Context Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(settings?.trackingPreferences?.trackAppetite ?? true) && (
                <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                  <span>Appetite</span>
                  <select
                    value={draft.appetite}
                    onChange={(e) => setDraft((d) => ({ ...d, appetite: e.target.value as CycleDailyLog['appetite'] }))}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                  >
                    <option value="">Not logged</option>
                    <option value="low">Lower</option>
                    <option value="normal">Normal</option>
                    <option value="increased">Increased</option>
                    <option value="variable">Variable</option>
                  </select>
                </label>
              )}
              {(settings?.trackingPreferences?.trackExercise ?? true) && (
                <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                  <span>Movement / exercise</span>
                  <input
                    value={draft.exercise}
                    onChange={(e) => setDraft((d) => ({ ...d, exercise: e.target.value }))}
                    placeholder="e.g. light walk, rest"
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                  />
                </label>
              )}
            </div>

            {(settings?.trackingPreferences?.trackAppetite ?? true) && (
              <input
                value={draft.cravings}
                onChange={(e) => setDraft((d) => ({ ...d, cravings: e.target.value }))}
                placeholder="Cravings (optional)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
              />
            )}

            {settings?.trackingPreferences?.trackDischarge && (
              <input
                value={draft.discharge}
                onChange={(e) => setDraft((d) => ({ ...d, discharge: e.target.value }))}
                placeholder="Discharge observation (optional)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
              />
            )}

            <textarea
              rows={2}
              value={draft.notes}
              onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
              placeholder="Private notes (never sent to AI planner)"
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs resize-none"
            />

            <button
              type="button"
              disabled={saving}
              onClick={saveDailyLog}
              className="w-full rounded-lg bg-brand py-2 text-xs font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : `Save log for ${formatDate(selectedDate)}`}
            </button>
          </section>
        </div>
      )}

      {/* INSIGHTS TAB */}
      {subTab === 'insights' && (
        <div className="space-y-5">
          {/* Estimate Reliability Explanation */}
          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Cycle Insights & Pattern Analysis</h3>
                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <span className="text-[11px] text-stone-500">{insights?.recentCycleTrendLabel}</span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {insights?.reliabilityExplanation || insights?.predictionNote}
            </p>
            {insights?.predictionWindowStart && insights?.predictionWindowEnd && (
              <p className="text-[11px] text-stone-500">
                Estimated window (informational only, not contraception):{' '}
                <span className="font-mono-num font-medium text-stone-700 dark:text-stone-300">
                  {formatDate(insights.predictionWindowStart)} – {formatDate(insights.predictionWindowEnd)}
                </span>
              </p>
            )}
          </section>

          {/* Neutral Health Safeguard Notice (only when repeated unusual patterns are logged) */}
          {insights?.concerningSymptomNotice && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p>{insights.concerningSymptomNotice}</p>
            </div>
          )}

          {/* Historical Statistics Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Average cycle length</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">
                {insights?.averageCycleLengthDays ? `${insights.averageCycleLengthDays} days` : '—'}
              </p>
              <p className="text-[11px] text-stone-500">
                {insights?.averageCycleLengthSource === 'historical'
                  ? insights.weightedCycleLengthDays
                    ? `Recency-weighted: ${insights.weightedCycleLengthDays}d`
                    : 'From actual start dates'
                  : insights?.averageCycleLengthSource === 'user_estimate'
                    ? 'User-entered estimate'
                    : 'Need ≥ 2 start dates'}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Median cycle length</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">
                {insights?.medianCycleLengthDays ? `${insights.medianCycleLengthDays} days` : '—'}
              </p>
              <p className="text-[11px] text-stone-500">
                {insights?.validIntervalsCount
                  ? `Across ${insights.validIntervalsCount} interval(s)`
                  : 'Needs ≥ 1 interval'}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Shortest / longest cycle</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">
                {insights?.minCycleLengthDays && insights?.maxCycleLengthDays
                  ? `${insights.minCycleLengthDays}–${insights.maxCycleLengthDays} d`
                  : '—'}
              </p>
              <p className="text-[11px] text-stone-500">
                {insights?.cycleLengthVariationDays !== null && insights?.cycleLengthVariationDays !== undefined
                  ? `Total spread: ${insights.cycleLengthVariationDays} days`
                  : 'Needs ≥ 2 intervals'}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Cycle-to-cycle variation</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">
                {insights?.cycleToCycleVariationDays !== null && insights?.cycleToCycleVariationDays !== undefined
                  ? `±${insights.cycleToCycleVariationDays} days`
                  : '—'}
              </p>
              <p className="text-[11px] text-stone-500">
                {insights?.variabilityTrend === 'more_consistent'
                  ? 'Becoming more consistent'
                  : insights?.variabilityTrend === 'more_variable'
                    ? 'More variable recently'
                    : 'Avg shift between cycles'}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Avg bleeding duration</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">
                {insights?.averagePeriodDurationDays ? `${insights.averagePeriodDurationDays} days` : '—'}
              </p>
              <p className="text-[11px] text-stone-500">
                {insights?.averagePeriodDurationSource === 'historical' ? 'Measured average' : 'User estimate / unset'}
              </p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Total cycles recorded</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">{insights?.recordedCyclesCount ?? 0}</p>
              <p className="text-[11px] text-stone-500">{insights?.normalCyclesCount ?? 0} normal</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Irregular cycles reported</p>
              <p className="mt-1 text-xl font-semibold font-mono-num text-rose-600 dark:text-rose-400">
                {insights?.irregularCyclesCount ?? 0}
              </p>
              <p className="text-[11px] text-stone-500">User-reported only</p>
            </div>
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <p className="text-xs text-stone-500">Average energy</p>
              <p className="mt-1 text-xl font-semibold font-mono-num">
                {insights?.averageEnergy ? `${insights.averageEnergy} / 5` : '—'}
              </p>
              <p className="text-[11px] text-stone-500">From logged check-ins</p>
            </div>
          </div>

          {/* Personalized Observations */}
          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand" />
              <h3 className="text-sm font-semibold">Personalized observations</h3>
            </div>
            <ul className="space-y-2 text-xs text-stone-700 dark:text-stone-300">
              {(insights?.personalizedObservations || []).map((obs, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
                  <span>{obs}</span>
                </li>
              ))}
            </ul>
            {(insights?.irregularitySummary?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                {insights!.irregularitySummary.map((item) => (
                  <span
                    key={item.reason}
                    className="inline-flex items-center rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-700 dark:text-rose-300"
                  >
                    {item.label}: {item.count}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* 4 Cycle History Visualizations (DD-MM-YYYY) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Cycle length trend over time</h3>
                <p className="text-[11px] text-stone-500">Days between consecutive recorded period start dates</p>
              </div>
              {!insights?.cycleChangeOverTime?.length ? (
                <p className="text-xs text-stone-500 py-8 text-center">Record at least 2 period start dates to see cycle length trends.</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={insights.cycleChangeOverTime}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#78716c' }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10, fill: '#78716c' }} width={30} />
                      <Tooltip
                        contentStyle={{ borderRadius: 8, fontSize: 12 }}
                        formatter={(value: unknown, _name: unknown, props: { payload?: { changeDays?: number | null; isIrregular?: boolean } }) => {
                          const delta = props.payload?.changeDays;
                          const deltaStr = delta !== null && delta !== undefined ? ` (${delta >= 0 ? '+' : ''}${delta}d)` : '';
                          const irregStr = props.payload?.isIrregular ? ' · marked irregular' : '';
                          return [`${String(value)} days${deltaStr}${irregStr}`, 'Cycle length'];
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="cycleLengthDays"
                        name="Cycle length (days)"
                        stroke="#8b5cf6"
                        strokeWidth={2}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Bleeding duration trend</h3>
                <p className="text-[11px] text-stone-500">Recorded period lengths from start date to end date</p>
              </div>
              {!insights?.durationTrend?.length ? (
                <p className="text-xs text-stone-500 py-8 text-center">Add end dates to recorded periods (or daily flow logs) to view duration trends.</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.durationTrend}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#78716c' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#78716c' }} width={28} />
                      <Tooltip
                        contentStyle={{ borderRadius: 8, fontSize: 12 }}
                        formatter={(value: unknown) => [`${String(value)} day(s)`, 'Duration']}
                      />
                      <Bar dataKey="durationDays" radius={[6, 6, 0, 0]}>
                        {insights.durationTrend.map((entry, idx) => (
                          <Cell key={idx} fill={entry.isIrregular ? '#f43f5e' : '#fb7185'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Normal vs user-reported irregular cycles</h3>
                <p className="text-[11px] text-stone-500">Based strictly on your own irregularity labels</p>
              </div>
              {(insights?.recordedCyclesCount ?? 0) === 0 ? (
                <p className="text-xs text-stone-500 py-8 text-center">No recorded cycles yet.</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={normalVsIrregularData}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#78716c' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#78716c' }} width={28} />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="count" name="Cycles" radius={[6, 6, 0, 0]}>
                        {normalVsIrregularData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Monthly period history</h3>
                <p className="text-[11px] text-stone-500">Recorded period starts by month</p>
              </div>
              {!insights?.monthlyHistory?.length ? (
                <p className="text-xs text-stone-500 py-8 text-center">No monthly history yet.</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.monthlyHistory}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#78716c' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#78716c' }} width={28} />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="normalCount" stackId="a" name="Normal" fill="#10b981" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="irregularCount" stackId="a" name="Irregular" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Most frequent logged symptoms</h3>
              {!insights?.symptomFrequency?.length ? (
                <p className="text-xs text-stone-500 py-8 text-center">No symptoms logged yet.</p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={insights.symptomFrequency.slice(0, 8)} layout="vertical">
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#78716c' }} />
                      <YAxis type="category" dataKey="symptom" width={110} tick={{ fontSize: 11, fill: '#78716c' }} />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="count" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Side-by-side Health comparison (30 days)</h3>
                <p className="text-[11px] text-stone-500">{trends?.correlationNote}</p>
              </div>
              {!trends?.hasSufficientCrossData ? (
                <p className="text-xs text-stone-500 py-8 text-center">
                  Log overlapping days in Cycle Tracker and Sleep / Activity / Nutrition to compare trends.
                </p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trends.dailyTrends.map((d) => ({ ...d, label: formatDate(d.date) }))}>
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#78716c' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#78716c' }} width={28} />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      <Line type="monotone" dataKey="energyLevel" name="Energy (1-5)" stroke="#8b5cf6" strokeWidth={2} connectNulls />
                      <Line type="monotone" dataKey="sleepHours" name="Sleep (hrs)" stroke="#d97706" strokeWidth={2} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* HISTORY TAB */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <form
            onSubmit={savePeriod}
            className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <label className="text-xs text-stone-500">
                Start date
                <DateInput
                  required
                  value={newPeriodStart}
                  onChange={setNewPeriodStart}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="text-xs text-stone-500">
                End date (optional)
                <DateInput
                  value={newPeriodEnd}
                  onChange={setNewPeriodEnd}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="text-xs text-stone-500">
                Was this cycle irregular? (optional)
                <select
                  value={newPeriodIrregularChoice}
                  onChange={(e) => setNewPeriodIrregularChoice(e.target.value as Exclude<IrregularityReason, ''>)}
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                >
                  {IRREGULARITY_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-stone-500">
                Notes (optional)
                <input
                  value={newPeriodNotes}
                  onChange={(e) => setNewPeriodNotes(e.target.value)}
                  placeholder="Optional note or explanation"
                  className="mt-1 w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-red-600 dark:text-red-400">{newPeriodError}</p>
              <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">
                Add period
              </button>
            </div>
          </form>

          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Recorded period history</h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 p-0.5 text-[11px]">
                  {([
                    { id: 'all', label: 'All records' },
                    { id: 'normal', label: 'Normal cycles' },
                    { id: 'irregular', label: 'Irregular (reported)' },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        historyFilter === f.id
                          ? 'bg-brand text-white font-medium'
                          : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2 pb-2 border-b border-stone-100 dark:border-stone-800 text-xs">
              <label className="text-stone-500">
                From
                <DateInput
                  value={historyFrom}
                  onChange={setHistoryFrom}
                  className="mt-1 w-36 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="text-stone-500">
                To
                <DateInput
                  value={historyTo}
                  onChange={setHistoryTo}
                  className="mt-1 w-36 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              {(historyFrom || historyTo || historyFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('all');
                    setHistoryFrom('');
                    setHistoryTo('');
                  }}
                  className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Reset filters
                </button>
              )}
              <span className="ml-auto text-[11px] text-stone-500">
                Showing {filteredPeriods.length} of {periods.length}
              </span>
            </div>

            {filteredPeriods.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center">
                {periods.length === 0 ? 'No period episodes saved yet.' : 'No records match the selected filters.'}
              </p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {filteredPeriods.map((p) => {
                  const meta = cycleMetaByPeriodKey.byId.get(p.id) || cycleMetaByPeriodKey.byStart.get(p.startDate);
                  return (
                    <div key={p.id} className="py-3 flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium font-mono-num text-stone-900 dark:text-stone-100">
                            {formatDate(p.startDate)} {p.endDate ? `→ ${formatDate(p.endDate)}` : '(end date not set)'}
                          </p>
                          {meta?.cycleLengthDays ? (
                            <span className="inline-flex items-center rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-0.5 text-[10px] font-mono-num text-stone-600 dark:text-stone-300">
                              {meta.cycleLengthDays}-day cycle
                            </span>
                          ) : meta?.isGapTooLarge ? (
                            <span className="inline-flex items-center rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-0.5 text-[10px] text-stone-500">
                              &gt;90d gap excluded
                            </span>
                          ) : null}
                          {p.isIrregular && (
                            <span className="inline-flex items-center rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300">
                              {getIrregularityLabel(p.irregularityReason, true)}
                            </span>
                          )}
                          {p.notes && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-stone-500" title="Has notes">
                              <FileText className="h-3 w-3" /> Notes
                            </span>
                          )}
                        </div>
                        {p.notes && <p className="text-stone-500 line-clamp-2">{p.notes}</p>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditPeriod(p)}
                          className="rounded-lg p-1.5 text-stone-400 hover:text-brand hover:bg-stone-100 dark:hover:bg-stone-800"
                          aria-label="Edit period record"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="rounded-lg p-1.5 text-stone-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                          aria-label="Delete period record"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SETTINGS & PRIVACY TAB */}
      {subTab === 'settings' && settingsDraft && (
        <div className="space-y-4">
          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold">Cycle setup (all optional)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                <span>Last period start date</span>
                <DateInput
                  value={settingsDraft.lastPeriodStartDate || ''}
                  onChange={(val) => setSettingsDraft({ ...settingsDraft, lastPeriodStartDate: val || null })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                <span>Last period end date</span>
                <DateInput
                  value={settingsDraft.lastPeriodEndDate || ''}
                  onChange={(val) => setSettingsDraft({ ...settingsDraft, lastPeriodEndDate: val || null })}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                <span>Cycle regularity</span>
                <select
                  value={settingsDraft.regularity}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      regularity: e.target.value as CycleSettings['regularity'],
                    })
                  }
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                >
                  <option value="unsure">Unsure (wait for history)</option>
                  <option value="regular">Generally regular</option>
                  <option value="irregular">Irregular (pause predictions)</option>
                </select>
              </label>
              <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                <span>Typical cycle length (days, optional)</span>
                <input
                  type="number"
                  min={18}
                  max={60}
                  value={settingsDraft.averageCycleLengthDays ?? ''}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      averageCycleLengthDays: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Leave blank if unsure"
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
              <label className="text-xs text-stone-600 dark:text-stone-400 space-y-1">
                <span>Typical period duration (days, optional)</span>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={settingsDraft.averagePeriodDurationDays ?? ''}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      averagePeriodDurationDays: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Leave blank if unsure"
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
              {([
                ['showDashboardWidget', 'Show compact Cycle Overview widget on Dashboard'],
                ['allowAiContext', 'Allow AI Planner to read compact cycle & symptom status (never notes)'],
                ['enableOvulationEstimate', 'Opt in to estimated fertile window (informational only, NOT contraception)'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2.5 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft[key])}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, [key]: e.target.checked })}
                    className="rounded border-stone-300 text-brand"
                  />
                  <span className="text-stone-700 dark:text-stone-300">{label}</span>
                </label>
              ))}
              <label className="flex items-center gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={settingsDraft.reminderPreferences?.discreetPreviews ?? true}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      reminderPreferences: {
                        ...settingsDraft.reminderPreferences,
                        discreetPreviews: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-stone-300 text-brand"
                />
                <span className="text-stone-700 dark:text-stone-300">Discreet notification previews (hide symptoms)</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={settingsDraft.trackingPreferences?.trackDischarge ?? false}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      trackingPreferences: {
                        ...settingsDraft.trackingPreferences,
                        trackDischarge: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-stone-300 text-brand"
                />
                <span className="text-stone-700 dark:text-stone-300">Show optional discharge field</span>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => saveSettings(settingsDraft)}
                className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save cycle preferences'}
              </button>
            </div>
          </section>

          <section className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-brand" />
              <h3 className="text-sm font-semibold">Privacy, export & deletion</h3>
            </div>
            <p className="text-xs text-stone-500">
              Cycle entries are private to your signed-in account, excluded from logs and third-party analytics, and never shared publicly.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={exportCycleData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-2 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <Download className="h-3.5 w-3.5" /> Export cycle JSON
              </button>
              {!confirmDeleteAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-900/60 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete all cycle records
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-red-400/60 bg-red-50 dark:bg-red-950/30 px-3 py-1.5 text-xs">
                  <span className="text-red-700 dark:text-red-300">Permanently erase all cycle data?</span>
                  <button
                    type="button"
                    onClick={deleteAllCycleData}
                    className="rounded bg-red-600 px-2.5 py-1 text-white font-medium"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* EDIT PERIOD MODAL */}
      {editingPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveEditedPeriod}
            className="w-full max-w-md rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Edit period record</h3>
              <button
                type="button"
                onClick={() => setEditingPeriod(null)}
                className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                aria-label="Close edit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-stone-600 dark:text-stone-400 space-y-1">
                  <span>Start date</span>
                  <DateInput
                    required
                    value={editStart}
                    onChange={setEditStart}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                  />
                </label>
                <label className="block text-stone-600 dark:text-stone-400 space-y-1">
                  <span>End date (optional)</span>
                  <DateInput
                    value={editEnd}
                    onChange={setEditEnd}
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs font-mono-num text-stone-900 dark:text-stone-100"
                  />
                </label>
              </div>
              <label className="block text-stone-600 dark:text-stone-400 space-y-1">
                <span>Was this cycle irregular?</span>
                <select
                  value={editIrregularChoice}
                  onChange={(e) => setEditIrregularChoice(e.target.value as Exclude<IrregularityReason, ''>)}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100"
                >
                  {IRREGULARITY_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-stone-600 dark:text-stone-400 space-y-1">
                <span>Notes (optional)</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional explanation or personal notes"
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs text-stone-900 dark:text-stone-100 resize-none"
                />
              </label>
              {editError && <p className="text-red-600 dark:text-red-400">{editError}</p>}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setEditingPeriod(null)}
                className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="rounded-lg bg-brand px-4 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4 shadow-lg">
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Delete period record?</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Permanently remove the record starting{' '}
                <span className="font-mono-num font-medium text-stone-900 dark:text-stone-100">
                  {formatDate(deleteTarget.startDate)}
                </span>
                {deleteTarget.endDate ? ` to ${formatDate(deleteTarget.endDate)}` : ''}? Cycle statistics and insights will be recalculated.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPeriod}
                onClick={confirmDeletePeriod}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              >
                {deletingPeriod ? 'Deleting...' : 'Delete record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
