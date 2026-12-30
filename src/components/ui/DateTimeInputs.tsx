import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import {
  formatDate,
  formatMonthYear,
  getTodayIsoIst,
  maskDateDigits,
  maskTimeDigits,
  normalizeTime24Input,
  parseIndianDateInput,
} from '../../lib/dateTimeFormat';

export interface DateInputProps {
  value: string; // internal YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  title?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
}

const WEEKDAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function buildMonthGrid(year: number, monthIdx0: number): Array<{ iso: string; day: number; inMonth: boolean }> {
  const firstOfMonth = new Date(Date.UTC(year, monthIdx0, 1));
  const startDow = firstOfMonth.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIdx0 + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIdx0, 0)).getUTCDate();

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = startDow - 1; i >= 0; i -= 1) {
    const d = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, monthIdx0 - 1, d));
    cells.push({
      iso: prevDate.toISOString().slice(0, 10),
      day: d,
      inMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const cur = new Date(Date.UTC(year, monthIdx0, d));
    cells.push({
      iso: cur.toISOString().slice(0, 10),
      day: d,
      inMonth: true,
    });
  }
  while (cells.length % 7 !== 0) {
    const nextIdx = cells.length - (startDow + daysInMonth) + 1;
    const nxt = new Date(Date.UTC(year, monthIdx0 + 1, nextIdx));
    cells.push({
      iso: nxt.toISOString().slice(0, 10),
      day: nxt.getUTCDate(),
      inMonth: false,
    });
  }
  return cells;
}

export const DateInput: React.FC<DateInputProps> = ({
  value,
  onChange,
  className = '',
  placeholder = 'DD-MM-YYYY',
  required = false,
  disabled = false,
  title,
  id,
  name,
  'aria-label': ariaLabel,
}) => {
  const todayIso = useMemo(() => getTodayIsoIst(), []);
  const formatted = value ? formatDate(value, '') : '';
  const [text, setText] = useState(formatted);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const initialYearMonth = useMemo(() => {
    const source = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayIso;
    const [y, m] = source.split('-').map(Number);
    return { y, m: m - 1 };
  }, [value, todayIso]);

  const [viewYear, setViewYear] = useState(initialYearMonth.y);
  const [viewMonth, setViewMonth] = useState(initialYearMonth.m);

  useEffect(() => {
    setText(value ? formatDate(value, '') : '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    setViewYear(initialYearMonth.y);
    setViewMonth(initialYearMonth.m);
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, initialYearMonth]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthLabel = formatMonthYear(new Date(Date.UTC(viewYear, viewMonth, 15, 12, 0, 0)));

  const handleTextChange = (raw: string) => {
    const masked = maskDateDigits(raw);
    setText(masked);
    if (masked === '') {
      onChange('');
      return;
    }
    if (masked.length === 10) {
      const parsed = parseIndianDateInput(masked);
      if (parsed) onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      if (value !== '') onChange('');
      return;
    }
    const parsed = parseIndianDateInput(text);
    if (parsed) {
      setText(formatDate(parsed, ''));
      if (parsed !== value) onChange(parsed);
    } else {
      // Revert invalid manual entry cleanly to previous valid value
      setText(value ? formatDate(value, '') : '');
    }
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className.includes('w-full') ? 'w-full' : className.includes('flex-1') ? 'flex-1 min-w-0' : ''}`}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        title={title || 'Format: DD-MM-YYYY'}
        aria-label={ariaLabel || title || 'Date (DD-MM-YYYY)'}
        maxLength={10}
        className={`${className} pr-8 font-mono-num`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        tabIndex={-1}
        aria-label="Open calendar picker"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 disabled:opacity-40"
      >
        <CalendarIcon className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div className="fixed sm:absolute z-[70] left-1/2 sm:left-auto sm:right-0 -translate-x-1/2 sm:translate-x-0 top-1/2 sm:top-full -translate-y-1/2 sm:translate-y-0 mt-0 sm:mt-1.5 w-64 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-xl p-3 text-xs">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1 rounded hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-semibold text-stone-800 dark:text-stone-100">{monthLabel}</span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1 rounded hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
              aria-label="Next month"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-stone-400 mb-1">
            {WEEKDAY_HEADERS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((cell) => {
              const selected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso);
                    setText(formatDate(cell.iso, ''));
                    setOpen(false);
                  }}
                  className={`h-7 w-7 mx-auto rounded-md font-mono-num text-[11px] flex items-center justify-center transition-colors ${
                    selected
                      ? 'bg-brand text-white font-semibold'
                      : isToday
                        ? 'border border-brand text-brand font-semibold'
                        : cell.inMonth
                          ? 'text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800'
                          : 'text-stone-300 dark:text-stone-600 hover:bg-stone-50 dark:hover:bg-stone-800/50'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-[11px]">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setText(formatDate(todayIso, ''));
                setOpen(false);
              }}
              className="text-brand font-medium hover:underline"
            >
              Today ({formatDate(todayIso)})
            </button>
            {!required && value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setText('');
                  setOpen(false);
                }}
                className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export interface TimeInputProps {
  value: string; // internal 24h HH:mm or ''
  onChange: (hhmm: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  title?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_STEP = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export const TimeInput: React.FC<TimeInputProps> = ({
  value,
  onChange,
  className = '',
  placeholder = 'HH:mm',
  required = false,
  disabled = false,
  title,
  id,
  name,
  'aria-label': ariaLabel,
}) => {
  const [text, setText] = useState(value || '');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setText(value || '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const currentHour = /^\d{2}:\d{2}$/.test(value) ? value.slice(0, 2) : '09';
  const currentMin = /^\d{2}:\d{2}$/.test(value) ? value.slice(3, 5) : '00';

  const handleTextChange = (raw: string) => {
    const masked = maskTimeDigits(raw);
    setText(masked);
    if (masked === '') {
      onChange('');
      return;
    }
    if (masked.length === 5) {
      const normalized = normalizeTime24Input(masked);
      if (normalized) onChange(normalized);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      if (value !== '') onChange('');
      return;
    }
    const normalized = normalizeTime24Input(text);
    if (normalized) {
      setText(normalized);
      if (normalized !== value) onChange(normalized);
    } else {
      setText(value || '');
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className.includes('w-full') ? 'w-full' : className.includes('flex-1') ? 'flex-1 min-w-0' : ''}`}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        title={title || '24-hour format: HH:mm'}
        aria-label={ariaLabel || title || 'Time (24-hour HH:mm)'}
        maxLength={5}
        className={`${className} pr-8 font-mono-num`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        tabIndex={-1}
        aria-label="Open 24-hour time picker"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 disabled:opacity-40"
      >
        <Clock className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div className="fixed sm:absolute z-[70] left-1/2 sm:left-auto sm:right-0 -translate-x-1/2 sm:translate-x-0 top-1/2 sm:top-full -translate-y-1/2 sm:translate-y-0 mt-0 sm:mt-1.5 w-48 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-xl p-2.5 text-xs">
          <p className="text-[10px] uppercase tracking-wider text-stone-400 px-1 mb-1.5">24-hour time (HH:mm)</p>
          <div className="grid grid-cols-2 gap-1.5 h-44">
            <div className="overflow-y-auto space-y-0.5 pr-1 border-r border-stone-100 dark:border-stone-800">
              {HOURS_24.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => onChange(`${h}:${currentMin}`)}
                  className={`w-full py-1 rounded font-mono-num text-center ${
                    h === currentHour
                      ? 'bg-brand text-white font-semibold'
                      : 'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto space-y-0.5 pl-0.5">
              {MINUTES_STEP.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onChange(`${currentHour}:${m}`);
                    setOpen(false);
                  }}
                  className={`w-full py-1 rounded font-mono-num text-center ${
                    m === currentMin
                      ? 'bg-brand text-white font-semibold'
                      : 'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  :{m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
