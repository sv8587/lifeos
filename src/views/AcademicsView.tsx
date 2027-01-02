import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput } from '../components/ui/DateTimeInputs';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface Semester {
  id: string;
  name: string;
  startDate: string;
  notes: string;
}
interface Subject {
  id: string;
  semesterId: string;
  name: string;
  code: string;
  faculty: string;
  credits: string | null;
  color: string;
  classSchedule: string;
  notes: string;
  progressPercent: number;
}
interface Assignment {
  id: string;
  subjectId: string;
  title: string;
  type: string;
  dueDate: string | null;
  status: string;
  score: string;
}
interface Exam {
  id: string;
  subjectId: string;
  title: string;
  examDate: string;
  startTime: string;
  venue: string;
  syllabus: string;
  marksObtained: string;
  maxMarks: string;
}
interface Attendance {
  id: string;
  subjectId: string;
  date: string;
  status: string;
}

export const AcademicsView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [examinations, setExaminations] = useState<Exam[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'subjects' | 'assignments' | 'exams' | 'attendance'>('subjects');
  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, [tab]);

  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subFaculty, setSubFaculty] = useState('');
  const [subCredits, setSubCredits] = useState('');

  const [asgTitle, setAsgTitle] = useState('');
  const [asgSubId, setAsgSubId] = useState('');
  const [asgDue, setAsgDue] = useState('');
  const [asgType, setAsgType] = useState('assignment');

  const [examTitle, setExamTitle] = useState('');
  const [examSubId, setExamSubId] = useState('');
  const [examDate, setExamDate] = useState('');
  const [examSyllabus, setExamSyllabus] = useState('');
  const [examPlan, setExamPlan] = useState<{ strategyNote: string; topics: Array<{ title: string; scheduledDate: string; estimatedMinutes: number; approach: string }> } | null>(null);
  const [planningExam, setPlanningExam] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/academics');
      if (!res.ok) throw new Error();
      const data = await res.json();
      setSemesters(data.semesters || []);
      setSubjects(data.subjects || []);
      setAssignments(data.assignments || []);
      setExaminations(data.examinations || []);
      setAttendance(data.attendance || []);
      if (data.subjects?.[0]?.id) {
        setAsgSubId((p) => p || data.subjects[0].id);
        setExamSubId((p) => p || data.subjects[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const activeSem = semesters[0];

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || !activeSem) return;
    const res = await authFetch('/api/academics/subjects', {
      method: 'POST',
      body: JSON.stringify({
        semesterId: activeSem.id,
        name: subName.trim(),
        code: subCode.trim(),
        faculty: subFaculty.trim(),
        credits: subCredits ? Number(subCredits) : null,
      }),
    });
    if (res.ok) {
      setSubName('');
      setSubCode('');
      setSubFaculty('');
      setSubCredits('');
      pushToast('Subject added.', 'success');
      await load();
    }
  };

  const handleDeleteSubject = async (id: string) => {
    const res = await authFetch(`/api/academics/subjects/${id}`, { method: 'DELETE' });
    if (res.ok) await load();
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asgTitle.trim() || !asgSubId) return;
    const res = await authFetch('/api/academics/assignments', {
      method: 'POST',
      body: JSON.stringify({ subjectId: asgSubId, title: asgTitle.trim(), dueDate: asgDue || null, type: asgType }),
    });
    if (res.ok) {
      setAsgTitle('');
      setAsgDue('');
      pushToast('Assignment saved.', 'success');
      await load();
    }
  };

  const handleLogAttendance = async (subjectId: string, status: 'present' | 'absent' | 'cancelled') => {
    const res = await authFetch('/api/academics/attendance', {
      method: 'POST',
      body: JSON.stringify({ subjectId, status, date: getTodayIsoIst() }),
    });
    if (res.ok) {
      pushToast(`Marked ${status}.`, 'success');
      await load();
    }
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examSubId || !examDate) return;
    const res = await authFetch('/api/academics/examinations', {
      method: 'POST',
      body: JSON.stringify({ subjectId: examSubId, title: examTitle.trim(), examDate, syllabus: examSyllabus }),
    });
    if (res.ok) {
      pushToast('Exam saved.', 'success');
      await load();
    }
  };

  const handleGenerateExamPlan = async () => {
    const sub = subjects.find((s) => s.id === examSubId);
    if (!sub || !examDate || !examSyllabus.trim()) {
      pushToast('Select a subject, exam date, and paste your actual syllabus first.', 'error');
      return;
    }
    setPlanningExam(true);
    try {
      const res = await authFetch('/api/ai/exam-plan', {
        method: 'POST',
        body: JSON.stringify({ subjectName: sub.name, examDate, syllabusText: examSyllabus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI unavailable');
      setExamPlan(data.plan);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not build revision plan.', 'error');
    } finally {
      setPlanningExam(false);
    }
  };

  const attendancePct = (subjectId: string) => {
    const recs = attendance.filter((a) => a.subjectId === subjectId && a.status !== 'cancelled');
    if (recs.length === 0) return 'No classes logged';
    const present = recs.filter((a) => a.status === 'present').length;
    return `${Math.round((present / recs.length) * 100)}% (${present}/${recs.length})`;
  };

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="life-title text-[var(--text-primary)]">Academics</h1>
          <p className="life-subtitle mt-1">
            {activeSem ? `${activeSem.name} · Starts ${formatDate(activeSem.startDate)}` : 'Semester workspace'} · No subjects or marks are invented — add yours once confirmed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('calendar')}
          className="px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium whitespace-nowrap"
        >
          Import timetable in Calendar
        </button>
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
        {(['subjects', 'assignments', 'exams', 'attendance'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize ${tab === t ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-stone-400">Loading academics...</p>
      ) : tab === 'subjects' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddSubject} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subject name" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
            <input value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Code (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
            <input value={subFaculty} onChange={(e) => setSubFaculty(e.target.value)} placeholder="Faculty (optional)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <input value={subCredits} onChange={(e) => setSubCredits(e.target.value)} type="number" step="0.5" placeholder="Cr." className="w-16 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-sm font-mono-num" />
              <button type="submit" className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white whitespace-nowrap">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </form>

          {subjects.length === 0 ? (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-10 text-center text-sm text-stone-500">
              Semester 4 has no subjects yet. Add each confirmed course above once your college releases the timetable.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {subjects.map((sub) => (
                <div key={sub.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{sub.name}</h3>
                      <p className="text-xs text-stone-500">
                        {[sub.code, sub.faculty, sub.credits ? `${sub.credits} credits` : ''].filter(Boolean).join(' · ') || 'Details not added yet'}
                      </p>
                    </div>
                    <button type="button" onClick={() => handleDeleteSubject(sub.id)} className="text-stone-400 hover:text-red-600" aria-label={`Delete ${sub.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs text-stone-500">Attendance: {attendancePct(sub.id)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'assignments' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddAssignment} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input required value={asgTitle} onChange={(e) => setAsgTitle(e.target.value)} placeholder="Assignment or lab title" className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
            <select value={asgSubId} onChange={(e) => setAsgSubId(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
              <option value="">Select subject</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={asgType} onChange={(e) => setAsgType(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
              <option value="assignment">Assignment</option>
              <option value="lab">Lab</option>
              <option value="practical">Practical</option>
            </select>
            <div className="flex gap-2">
              <DateInput value={asgDue} onChange={setAsgDue} className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
              <button type="submit" disabled={!asgSubId} className="rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white disabled:opacity-50">Add</button>
            </div>
          </form>
          <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
            {assignments.length === 0 ? (
              <p className="text-sm text-stone-500 text-center py-6">No assignments or practicals recorded yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
                {assignments.map((a) => (
                  <li key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{a.title}</p>
                      <p className="text-xs text-stone-500">{subjects.find((s) => s.id === a.subjectId)?.name || 'Subject'} · {a.type}{a.dueDate ? ` · Due ${formatDate(a.dueDate)}` : ''}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/academics/assignments/${a.id}`, { method: 'PATCH', body: JSON.stringify({ status: a.status === 'submitted' ? 'not_started' : 'submitted' }) });
                        load();
                      }}
                      className="text-xs px-2.5 py-1 rounded border border-stone-200 dark:border-stone-700"
                    >
                      {a.status === 'submitted' ? 'Submitted' : 'Mark submitted'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : tab === 'exams' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddExam} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Exam & AI revision planner</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input required value={examTitle} onChange={(e) => setExamTitle(e.target.value)} placeholder="Exam title (e.g. Mid-sem)" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
              <select value={examSubId} onChange={(e) => setExamSubId(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs">
                <option value="">Select subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <DateInput required value={examDate} onChange={setExamDate} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num" />
            </div>
            <textarea rows={3} value={examSyllabus} onChange={(e) => setExamSyllabus(e.target.value)} placeholder="Paste your actual syllabus topics here to build a revision schedule..." className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!examSubId} className="rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 py-2 text-xs font-medium disabled:opacity-50">Save exam</button>
              <button type="button" onClick={handleGenerateExamPlan} disabled={planningExam} className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
                {planningExam ? 'Building plan...' : 'Break syllabus into revision plan'}
              </button>
            </div>
          </form>

          {examPlan && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Suggested revision schedule</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">{examPlan.strategyNote}</p>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {examPlan.topics.map((tp, i) => (
                  <li key={i} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-stone-900 dark:text-stone-100">{tp.title}</p>
                      <p className="text-stone-500">{tp.approach}</p>
                    </div>
                    <span className="font-mono-num text-stone-500 shrink-0">{formatDate(tp.scheduledDate)} · ~{tp.estimatedMinutes}m</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {examinations.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
                {examinations.map((ex) => (
                  <li key={ex.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="font-medium">{ex.title}</p>
                      <p className="text-xs text-stone-500">{subjects.find((s) => s.id === ex.subjectId)?.name}</p>
                    </div>
                    <span className="font-mono-num text-xs text-stone-500">{formatDate(ex.examDate)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
          {subjects.length === 0 ? (
            <p className="text-sm text-stone-500 text-center py-6">Add your Semester 4 subjects first to track attendance accurately.</p>
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {subjects.map((sub) => (
                <li key={sub.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{sub.name}</p>
                    <p className="text-xs text-stone-500 font-mono-num">{attendancePct(sub.id)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleLogAttendance(sub.id, 'present')} className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-medium">Present</button>
                    <button type="button" onClick={() => handleLogAttendance(sub.id, 'absent')} className="px-2.5 py-1 rounded bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 text-xs font-medium">Absent</button>
                    <button type="button" onClick={() => handleLogAttendance(sub.id, 'cancelled')} className="px-2.5 py-1 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-xs font-medium">Cancelled</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
