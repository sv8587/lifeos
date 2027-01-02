import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Circle, Plus, Save, Trash2 } from 'lucide-react';
import visionBannerImg from '../assets/images/vision_editorial_banner_1798877239315.jpg';
import { authFetch } from '../lib/firebase';
import { getTodayIsoIst } from '../lib/dateTimeFormat';
import { buildDefaultVisionPillars } from '../lib/lifeExpansionHelpers';
import { useAppStore } from '../store/useAppStore';
import { EmptyState, MetricCard, ProgressBar, ProgressRing, SectionHeader } from '../components/ui/LifePrimitives';
import { ChartCard, EditorialRadarChart } from '../components/ui/LifeCharts';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface VisionPillar {
  id: string;
  area: string;
  intention: string;
  target: string;
  progressPercent: number;
  linkedGoalId: string | null;
}

interface VisionMilestone {
  id: string;
  title: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  done: boolean;
  linkedGoalId: string | null;
}

interface GoalRef {
  id: string;
  title: string;
  category: string;
  progressPercent: number;
  status: string;
}

export const AnnualVisionView: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  useSectionMotion(containerRef);
  const pushToast = useAppStore((s) => s.pushToast);

  const currentYear = Number(getTodayIsoIst().slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [wordOfYear, setWordOfYear] = useState('');
  const [theme, setTheme] = useState('');
  const [visionStatement, setVisionStatement] = useState('');
  const [pillars, setPillars] = useState<VisionPillar[]>(buildDefaultVisionPillars());
  const [quarterlyFocus, setQuarterlyFocus] = useState({ q1: '', q2: '', q3: '', q4: '' });
  const [milestones, setMilestones] = useState<VisionMilestone[]>([]);
  const [goalRefs, setGoalRefs] = useState<GoalRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneQ, setNewMilestoneQ] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');

  const loadVision = useCallback(async (yr: number) => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/life/vision/${yr}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        vision: {
          wordOfYear: string;
          theme: string;
          visionStatement: string;
          pillars: VisionPillar[];
          quarterlyFocus: { q1: string; q2: string; q3: string; q4: string };
          milestones: VisionMilestone[];
        };
        goals: GoalRef[];
      };
      setWordOfYear(data.vision.wordOfYear || '');
      setTheme(data.vision.theme || '');
      setVisionStatement(data.vision.visionStatement || '');
      setPillars(data.vision.pillars?.length ? data.vision.pillars : buildDefaultVisionPillars());
      setQuarterlyFocus(data.vision.quarterlyFocus || { q1: '', q2: '', q3: '', q4: '' });
      setMilestones(data.vision.milestones || []);
      setGoalRefs(data.goals || []);
    } catch {
      pushToast('Could not load annual vision.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadVision(year);
  }, [year, loadVision]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/life/vision/${year}`, {
        method: 'PUT',
        body: JSON.stringify({
          wordOfYear,
          theme,
          visionStatement,
          pillars,
          quarterlyFocus,
          milestones,
        }),
      });
      if (!res.ok) throw new Error();
      pushToast(`${year} vision saved.`, 'success');
    } catch {
      pushToast('Failed to save annual vision.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addMilestone = () => {
    if (!newMilestoneTitle.trim()) return;
    setMilestones((prev) => [
      ...prev,
      {
        id: `ms_${Date.now()}`,
        title: newMilestoneTitle.trim(),
        quarter: newMilestoneQ,
        done: false,
        linkedGoalId: null,
      },
    ]);
    setNewMilestoneTitle('');
  };

  const avgProgress = pillars.length
    ? Math.round(pillars.reduce((acc, p) => acc + (p.progressPercent || 0), 0) / pillars.length)
    : 0;
  const doneMilestones = milestones.filter((m) => m.done).length;
  const milestonePct = milestones.length ? Math.round((doneMilestones / milestones.length) * 100) : 0;

  const radarData = useMemo(
    () =>
      pillars.map((p) => ({
        subject: p.area.split(/[&\s]/)[0],
        value: p.progressPercent || 0,
      })),
    [pillars],
  );

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Editorial Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface)] min-h-[210px] flex flex-col justify-end">
        <img
          src={visionBannerImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90 dark:opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2a0c14]/90 via-[#3b101b]/55 to-[#3b101b]/20" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 p-6 sm:p-8 text-[#fbf6f0]">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#e4cdaf]">
              Vision & Growth · {year}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight leading-tight">
              {wordOfYear ? `Your Year of ${wordOfYear}` : `Your Year — ${year}`}
            </h1>
            <p className="text-sm text-[#f3e6da]/85 leading-relaxed">
              {theme || 'Shape your word of the year, seven life pillars, quarterly focus, and milestones linked to your real goals.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label="Select year"
              className="rounded-xl border border-white/25 bg-black/25 backdrop-blur-md px-3 py-2 text-xs font-mono-num font-medium text-white outline-none cursor-pointer"
            >
              {[currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((y) => (
                <option key={y} value={y} className="text-stone-900">{y}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e4cdaf] px-4 py-2 text-xs font-semibold text-[#3b101b] hover:bg-[#f0dec6] transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save vision'}
            </button>
          </div>
        </div>
      </section>

      {/* Editorial KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard tone="lavender" label="Word of the year" value={wordOfYear || '—'} detail={`${year} intention`} />
        <MetricCard
          tone="sage"
          label="Pillar average"
          value={`${avgProgress}%`}
          detail={`${pillars.length} life pillars`}
          visual={<ProgressRing percent={avgProgress} tone="sage" label={`${avgProgress}%`} />}
        />
        <MetricCard
          tone="champagne"
          label="Milestones"
          value={`${doneMilestones}/${milestones.length}`}
          detail="Across Q1–Q4"
          visual={<ProgressRing percent={milestonePct} tone="amber" label={`${milestonePct}%`} />}
        />
        <MetricCard
          tone="slate"
          label="Linked goals"
          value={pillars.filter((p) => p.linkedGoalId).length}
          detail={`${goalRefs.length} total goals`}
        />
      </div>

      {/* Compass + Radar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <SectionHeader title={`${year} Compass`} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">Word of the year</span>
              <input type="text" value={wordOfYear} onChange={(e) => setWordOfYear(e.target.value)} placeholder="e.g., Consistency" className="life-input" />
            </label>
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="text-[var(--text-muted)]">Annual theme</span>
              <input type="text" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="One calm sentence capturing what matters most this year" className="life-input" />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-muted)]">Vision statement</span>
            <textarea rows={4} value={visionStatement} onChange={(e) => setVisionStatement(e.target.value)} placeholder="By December, how do you want life to feel across studies, work, health, and relationships?" className="life-input w-full" />
          </label>
        </div>

        <ChartCard
          className="xl:col-span-5"
          eyebrow="Balance"
          title="Seven-pillar radar"
          subtitle="Live reflection of your pillar sliders and linked goals"
          empty={radarData.every((d) => d.value === 0)}
          emptyTitle="Move a pillar slider to shape your year"
          emptyDescription="As you update progress or link goals below, your annual balance map comes alive."
          heightClass="h-60"
        >
          <EditorialRadarChart data={radarData} primaryLabel={`${year} progress`} heightClass="h-60" />
        </ChartCard>
      </div>

      {/* Seven Pillars */}
      <div className="space-y-3">
        <SectionHeader title="Seven Life Pillars" meta={`${avgProgress}% average`} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pillars.map((p, idx) => {
            const linkedGoal = goalRefs.find((g) => g.id === p.linkedGoalId);
            return (
              <div key={p.id} className="surface-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-medium text-[var(--heading-color)]">{p.area}</span>
                  <span className="text-xs font-mono-num font-semibold text-[var(--brand-primary)]">{p.progressPercent}%</span>
                </div>
                <ProgressBar percent={p.progressPercent} tone={p.progressPercent >= 70 ? 'sage' : 'lavender'} />
                <div className="space-y-2">
                  <input
                    type="text"
                    value={p.intention}
                    onChange={(e) =>
                      setPillars((prev) => prev.map((x, i) => (i === idx ? { ...x, intention: e.target.value } : x)))
                    }
                    placeholder="Intention"
                    className="life-input !text-xs"
                  />
                  <input
                    type="text"
                    value={p.target}
                    onChange={(e) =>
                      setPillars((prev) => prev.map((x, i) => (i === idx ? { ...x, target: e.target.value } : x)))
                    }
                    placeholder="Concrete target for the year"
                    className="life-input !text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <label className="text-[11px] text-[var(--text-muted)] flex items-center gap-2">
                      Progress
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={p.progressPercent}
                        onChange={(e) =>
                          setPillars((prev) => prev.map((x, i) => (i === idx ? { ...x, progressPercent: Number(e.target.value) } : x)))
                        }
                        className="flex-1 accent-[var(--brand-primary)]"
                      />
                    </label>
                    <select
                      value={p.linkedGoalId || ''}
                      onChange={(e) => {
                        const gid = e.target.value || null;
                        const found = goalRefs.find((g) => g.id === gid);
                        setPillars((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, linkedGoalId: gid, progressPercent: found ? found.progressPercent : x.progressPercent }
                              : x,
                          ),
                        );
                      }}
                      className="life-input !py-1 !text-[11px]"
                    >
                      <option value="">Link existing goal...</option>
                      {goalRefs.map((g) => (
                        <option key={g.id} value={g.id}>{g.title} ({g.progressPercent}%)</option>
                      ))}
                    </select>
                  </div>
                  {linkedGoal && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Linked goal live progress: <span className="font-mono-num text-[var(--accent-sage)]">{linkedGoal.progressPercent}%</span>
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quarterly Focus & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <SectionHeader title="Quarterly Focus" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['q1', 'q2', 'q3', 'q4'] as const).map((q) => (
              <label key={q} className="space-y-1 text-xs">
                <span className="text-[var(--text-muted)] uppercase font-mono-num font-semibold">{q}</span>
                <textarea
                  rows={3}
                  value={quarterlyFocus[q]}
                  onChange={(e) => setQuarterlyFocus((prev) => ({ ...prev, [q]: e.target.value }))}
                  placeholder={`Main focus for ${q.toUpperCase()}`}
                  className="life-input w-full"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <SectionHeader title="Yearly Milestones" meta={`${doneMilestones}/${milestones.length}`} />
          <div className="flex items-center gap-2">
            <select
              value={newMilestoneQ}
              onChange={(e) => setNewMilestoneQ(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')}
              className="life-input w-20 !py-1.5 !text-xs"
            >
              <option value="Q1">Q1</option>
              <option value="Q2">Q2</option>
              <option value="Q3">Q3</option>
              <option value="Q4">Q4</option>
            </select>
            <input
              type="text"
              value={newMilestoneTitle}
              onChange={(e) => setNewMilestoneTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addMilestone(); }}
              placeholder="Add milestone..."
              className="life-input flex-1 !py-1.5 !text-xs"
            />
            <button type="button" onClick={addMilestone} className="life-btn-secondary !py-1.5" aria-label="Add milestone">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {milestones.length === 0 ? (
              <EmptyState title="No milestones added yet" description="Break your year into clear Q1–Q4 wins." />
            ) : (
              milestones.map((m) => (
                <div key={m.id} className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--surface-hover)]">
                  <button
                    type="button"
                    onClick={() => setMilestones((prev) => prev.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)))}
                  >
                    {m.done ? <CheckCircle2 className="h-4 w-4 text-[var(--accent-sage)]" /> : <Circle className="h-4 w-4 text-[var(--text-muted)]" />}
                  </button>
                  <span className="text-[11px] font-mono-num text-[var(--text-muted)]">{m.quarter}</span>
                  <span className={`text-xs flex-1 ${m.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>{m.title}</span>
                  <button
                    type="button"
                    onClick={() => setMilestones((prev) => prev.filter((x) => x.id !== m.id))}
                    className="text-[var(--text-muted)] hover:text-[var(--accent-rose)]"
                    aria-label="Delete milestone"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
