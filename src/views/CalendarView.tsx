import React, { useMemo, useRef, useState } from 'react';
import { addDays, endOfMonth, format, startOfMonth, startOfWeek } from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2, Upload, X } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, formatMonthYear, formatWeekdayDate, formatWeekdayShort, getTodayIsoIst } from '../lib/dateTimeFormat';
import { DateInput, TimeInput } from '../components/ui/DateTimeInputs';
import { useAppStore } from '../store/useAppStore';
import { useSectionMotion } from '../components/ui/MotionPrimitives';
import type { CalendarEvent } from '../types';

interface ExtractedRow {
  subject: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  location: string;
  recurringPattern: string;
  confidence: 'high' | 'medium' | 'low';
}

export const CalendarView: React.FC = () => {
  const events = useAppStore((s) => s.calendarEvents);
  const preferences = useAppStore((s) => s.preferences);
  const createEvent = useAppStore((s) => s.createEvent);
  const updateEvent = useAppStore((s) => s.updateEvent);
  const deleteEvent = useAppStore((s) => s.deleteEvent);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const [view, setView] = useState<'day' | 'week' | 'month' | 'agenda'>('week');
  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, [view]);
  const [cursor, setCursor] = useState(new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<Partial<CalendarEvent>>({
    date: getTodayIsoIst(),
    startTime: '18:00',
    endTime: '19:00',
    eventType: 'flexible',
    category: 'Study',
    color: '#651C2B',
  });

  // Timetable Import Workflow
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importId, setImportId] = useState('');
  const [importNotes, setImportNotes] = useState('');
  const [extractedRows, setExtractedRows] = useState<ExtractedRow[]>([]);
  const [importStartDate, setImportStartDate] = useState(preferences?.collegeStartDate || '2027-01-07');

  const cursorIso = format(cursor, 'yyyy-MM-dd');
  const weekStart = startOfWeek(cursor, { weekStartsOn: preferences?.weekStart === 'sunday' ? 0 : 1 });
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: preferences?.weekStart === 'sunday' ? 0 : 1 });
    const end = endOfMonth(cursor);
    const arr: Date[] = [];
    let d = start;
    while (arr.length < 35 || d <= end) {
      arr.push(d);
      d = addDays(d, 1);
      if (arr.length >= 42) break;
    }
    return arr;
  }, [cursor, preferences]);

  const shift = (dir: -1 | 1) => {
    if (view === 'day') setCursor((c) => addDays(c, dir));
    else if (view === 'week') setCursor((c) => addDays(c, dir * 7));
    else setCursor((c) => addDays(c, dir * 30));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title || !draft.date || !draft.startTime || !draft.endTime) return;
    if (draft.id) {
      await updateEvent(draft.id, draft);
    } else {
      await createEvent({
        title: draft.title,
        date: draft.date,
        startTime: draft.startTime,
        endTime: draft.endTime,
        category: draft.category || 'Study',
        eventType: draft.eventType || 'flexible',
        location: draft.location || '',
        color: draft.color || '#651C2B',
        isRecurring: Boolean(draft.isRecurring),
        isHoliday: Boolean(draft.isHoliday),
      });
    }
    setModalOpen(false);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      pushToast('File must be under 6 MB.', 'error');
      return;
    }
    setImporting(true);
    setImportNotes('');
    try {
      const isText = file.type === 'text/csv' || file.type === 'text/plain' || file.name.endsWith('.csv');
      let payload: Record<string, unknown> = { fileName: file.name, mimeType: file.type || (file.name.endsWith('.csv') ? 'text/csv' : 'application/octet-stream') };
      if (isText) {
        payload = { ...payload, rawText: await file.text() };
      } else {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || '');
            resolve(res.includes(',') ? res.split(',')[1] : res);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        payload = { ...payload, base64Data: base64 };
      }
      const res = await authFetch('/api/ai/import-timetable', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Extraction failed');
      setImportId(data.importId || '');
      setExtractedRows((data.entries || []).map((r: Partial<ExtractedRow>) => ({
        subject: r.subject || '',
        dayOfWeek: r.dayOfWeek || 'Monday',
        startTime: r.startTime || '09:00',
        endTime: r.endTime || '10:00',
        location: r.location || '',
        recurringPattern: r.recurringPattern || 'weekly',
        confidence: r.confidence || 'medium',
      })));
      setImportNotes(data.notes || 'Please review every entry carefully before saving.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Timetable import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const confirmImport = async () => {
    const res = await authFetch('/api/ai/confirm-timetable', {
      method: 'POST',
      body: JSON.stringify({ importId, entries: extractedRows, startDate: importStartDate }),
    });
    if (res.ok) {
      pushToast(`Saved ${extractedRows.length} confirmed class block(s).`, 'success');
      setImportOpen(false);
      setExtractedRows([]);
      await hydrate();
    } else {
      pushToast('Failed to save timetable.', 'error');
    }
  };

  const eventsOnDate = (iso: string) =>
    events.filter((e) => e.date === iso).sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <div ref={rootRef} className="space-y-5">
      <div data-gsap-header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="life-title text-[var(--text-primary)]">Calendar</h1>
          <p className="life-subtitle mt-1">
            {formatMonthYear(cursorIso)} · Semester 4 starts {formatDate(preferences?.collegeStartDate || '2027-01-07')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import timetable
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft({ date: cursorIso, startTime: '18:00', endTime: '19:00', eventType: 'flexible', category: 'Study', color: '#651C2B' });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add event
          </button>
        </div>
      </div>

      {/* View toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shift(-1)} className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800" aria-label="Previous">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setCursor(new Date())} className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 text-xs font-medium">
            Today
          </button>
          <button type="button" onClick={() => shift(1)} className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800" aria-label="Next">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
          {(['day', 'week', 'month', 'agenda'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1 rounded text-xs font-medium capitalize ${view === v ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {/* Calendar content */}
      {view === 'day' && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
          <h2 className="text-sm font-semibold mb-4">{formatWeekdayDate(cursorIso)}</h2>
          {eventsOnDate(cursorIso).length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">No events on this day.</p>
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {eventsOnDate(cursorIso).map((ev) => (
                <li key={ev.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <span className="font-mono-num text-xs text-stone-500 w-28">{ev.startTime}–{ev.endTime}</span>
                    <div>
                      <p className={`text-sm font-medium ${ev.isCancelled ? 'line-through text-stone-400' : 'text-stone-900 dark:text-stone-100'}`}>{ev.title}</p>
                      <p className="text-xs text-stone-500">{ev.category} · {ev.eventType}{ev.location ? ` · ${ev.location}` : ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => updateEvent(ev.id, { isCancelled: !ev.isCancelled })} className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-stone-100">
                      {ev.isCancelled ? 'Restore' : 'Cancel'}
                    </button>
                    <button type="button" onClick={() => deleteEvent(ev.id)} aria-label="Delete event" className="text-stone-400 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
          {weekDays.map((d) => {
            const iso = format(d, 'yyyy-MM-dd');
            const isToday = iso === format(new Date(), 'yyyy-MM-dd');
            const dayEvts = eventsOnDate(iso);
            return (
              <div key={iso} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3 min-h-[160px] flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-stone-500">{formatWeekdayShort(iso)}</span>
                  <span className={`font-mono-num text-xs font-semibold px-1.5 py-0.5 rounded ${isToday ? 'bg-brand text-white' : 'text-stone-800 dark:text-stone-200'}`}>
                    {format(d, 'd')}
                  </span>
                </div>
                <div className="space-y-1.5 flex-1">
                  {dayEvts.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setDraft(ev);
                        setModalOpen(true);
                      }}
                      className={`w-full text-left rounded-md bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-1.5 text-xs ${ev.isCancelled ? 'opacity-50 line-through' : ''}`}
                    >
                      <div className="font-mono-num text-[11px] text-stone-500">{ev.startTime}</div>
                      <div className="font-medium text-stone-900 dark:text-stone-100 truncate">{ev.title}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'month' && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3">
          <div className="grid grid-cols-7 gap-1 mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="text-center text-xs text-stone-500 py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthDays.map((d) => {
              const iso = format(d, 'yyyy-MM-dd');
              const count = eventsOnDate(iso).length;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setCursor(d);
                    setView('day');
                  }}
                  className="h-16 rounded-lg border border-stone-100 dark:border-stone-800 p-1.5 text-left hover:border-stone-400 dark:hover:border-stone-600 flex flex-col justify-between"
                >
                  <span className="font-mono-num text-xs text-stone-700 dark:text-stone-300">{format(d, 'd')}</span>
                  {count > 0 && <span className="text-[11px] text-brand font-medium">{count} item{count > 1 ? 's' : ''}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {view === 'agenda' && (
        <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
          {events.length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">No scheduled events yet.</p>
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {events.map((ev) => (
                <li key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono-num text-xs text-stone-500 w-24 shrink-0">{formatDate(ev.date)}</span>
                    <span className="font-mono-num text-xs text-stone-500 w-24 shrink-0">{ev.startTime}–{ev.endTime}</span>
                    <span className="font-medium text-stone-900 dark:text-stone-100 truncate">{ev.title}</span>
                  </div>
                  <span className="text-xs text-stone-500 shrink-0">
                    {ev.source === 'timetable_import'
                      ? 'Class'
                      : ev.source === 'finance_module'
                        ? 'Finance'
                        : ev.source === 'reading_module'
                          ? 'Reading'
                          : ev.source === 'growth_module'
                            ? 'Skills'
                            : ev.eventType}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Event Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{draft.id ? 'Edit event' : 'Add event'}</h2>
              <button type="button" onClick={() => setModalOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <input required placeholder="Event title" value={draft.title || ''} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <DateInput required value={draft.date || ''} onChange={(iso) => setDraft({ ...draft, date: iso })} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
              <TimeInput required value={draft.startTime || ''} onChange={(val) => setDraft({ ...draft, startTime: val })} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
              <TimeInput required value={draft.endTime || ''} onChange={(val) => setDraft({ ...draft, endTime: val })} className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-2 text-xs font-mono-num" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={draft.eventType || 'flexible'} onChange={(e) => setDraft({ ...draft, eventType: e.target.value as CalendarEvent['eventType'] })} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs">
                <option value="fixed">Fixed commitment</option>
                <option value="flexible">Flexible block</option>
                <option value="class">College class</option>
                <option value="habit">Habit / self-care</option>
                <option value="break">Break / rest</option>
                <option value="sleep">Sleep routine</option>
              </select>
              <input placeholder="Location (optional)" value={draft.location || ''} onChange={(e) => setDraft({ ...draft, location: e.target.value })} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2 text-xs" />
            </div>
            {(draft.source === 'finance_module' || draft.source === 'reading_module' || draft.source === 'growth_module') && (
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setActiveNav(
                    draft.source === 'finance_module'
                      ? 'finance'
                      : draft.source === 'reading_module'
                        ? 'reading'
                        : 'growth',
                  );
                }}
                className="w-full rounded-lg border border-brand/40 bg-[var(--accent-lavender-soft)]/50 px-3 py-2 text-xs font-medium text-brand hover:underline"
              >
                Open in {draft.source === 'finance_module' ? 'Money & Finance' : draft.source === 'reading_module' ? 'Books & Reading' : 'Skills & Growth'} →
              </button>
            )}
            <div className="flex items-center justify-between pt-2">
              {draft.id ? (
                <button type="button" onClick={() => { deleteEvent(draft.id!); setModalOpen(false); }} className="text-xs text-red-600 hover:underline">Delete</button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-brand text-xs font-medium text-white">Save</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Timetable OCR / Import Review Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Import timetable for review</h2>
                <p className="text-xs text-stone-500">Upload a screenshot, PDF, or CSV. Nothing is saved until you confirm below.</p>
              </div>
              <button type="button" onClick={() => setImportOpen(false)}><X className="h-4 w-4" /></button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800">
                <Upload className="h-3.5 w-3.5" />
                {importing ? 'Extracting entries...' : 'Choose file (PNG, JPG, PDF, CSV)'}
                <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.csv,.txt" className="hidden" onChange={(e) => handleFileSelected(e.target.files?.[0])} />
              </label>
              <label className="text-xs flex items-center gap-2 text-stone-600 dark:text-stone-400">
                Start date:
                <DateInput value={importStartDate} onChange={setImportStartDate} className="w-32 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1 font-mono-num text-xs" />
              </label>
            </div>

            {importNotes && <p className="text-xs text-stone-600 dark:text-stone-400">{importNotes}</p>}

            {extractedRows.length > 0 && (
              <div className="space-y-3">
                <div className="overflow-x-auto border border-stone-200 dark:border-stone-800 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-stone-950 border-b border-stone-200 dark:border-stone-800 text-stone-500">
                      <tr>
                        <th className="p-2">Subject</th>
                        <th className="p-2">Day</th>
                        <th className="p-2">Start</th>
                        <th className="p-2">End</th>
                        <th className="p-2">Room</th>
                        <th className="p-2">Conf.</th>
                        <th className="p-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                      {extractedRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-1.5"><input value={row.subject} onChange={(e) => setExtractedRows((rs) => rs.map((r, i) => i === idx ? { ...r, subject: e.target.value } : r))} className="w-full bg-transparent px-1.5 py-1 border border-stone-200 dark:border-stone-700 rounded" /></td>
                          <td className="p-1.5"><input value={row.dayOfWeek} onChange={(e) => setExtractedRows((rs) => rs.map((r, i) => i === idx ? { ...r, dayOfWeek: e.target.value } : r))} className="w-24 bg-transparent px-1.5 py-1 border border-stone-200 dark:border-stone-700 rounded" /></td>
                          <td className="p-1.5"><input value={row.startTime} onChange={(e) => setExtractedRows((rs) => rs.map((r, i) => i === idx ? { ...r, startTime: e.target.value } : r))} className="w-16 font-mono-num bg-transparent px-1.5 py-1 border border-stone-200 dark:border-stone-700 rounded" /></td>
                          <td className="p-1.5"><input value={row.endTime} onChange={(e) => setExtractedRows((rs) => rs.map((r, i) => i === idx ? { ...r, endTime: e.target.value } : r))} className="w-16 font-mono-num bg-transparent px-1.5 py-1 border border-stone-200 dark:border-stone-700 rounded" /></td>
                          <td className="p-1.5"><input value={row.location} onChange={(e) => setExtractedRows((rs) => rs.map((r, i) => i === idx ? { ...r, location: e.target.value } : r))} className="w-20 bg-transparent px-1.5 py-1 border border-stone-200 dark:border-stone-700 rounded" /></td>
                          <td className="p-1.5 capitalize text-stone-500">{row.confidence}</td>
                          <td className="p-1.5"><button type="button" onClick={() => setExtractedRows((rs) => rs.filter((_, i) => i !== idx))} className="text-stone-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setExtractedRows([])} className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs">Discard</button>
                  <button type="button" onClick={confirmImport} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand text-xs font-medium text-white">
                    <Check className="h-3.5 w-3.5" />
                    Confirm & save {extractedRows.length} entries
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
