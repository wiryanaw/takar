import { useEffect, useMemo, useRef, useState } from 'react';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { IconButton } from './ui';
import { addDays, dayNum, fmtMonthYear, monthName, toDate, toISO, weekday, year } from '../lib/date';

/* =======================================================================
   Date picker (Figma 201:8907): a month calendar, Monday first.
   Day cells: Logged (tinted), Today (ring), Selected (black),
   Disabled (after max), Empty (padding). Arrow keys move a day or a week.
   ======================================================================= */

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
const shiftMonth = (iso: string, n: number) => {
  const d = toDate(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return toISO(d);
};

export function DatePicker({ value, onChange, max, today, logged }: {
  value: string; onChange: (iso: string) => void; max: string; today: string; logged: Set<string>;
}) {
  const [month, setMonth] = useState(monthStart(value));
  const grid = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);

  // Keep the shown month in step when the value moves to another month.
  useEffect(() => { setMonth(monthStart(value)); }, [value]);

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  });

  const weeks = useMemo(() => {
    const first = month;
    const lead = (toDate(first).getUTCDay() + 6) % 7; // Monday = 0
    const last = addDays(shiftMonth(first, 1), -1);
    const cells: (string | null)[] = Array(lead).fill(null);
    for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
    while (cells.length % 7) cells.push(null);
    const rows: (string | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [month]);

  const canNext = shiftMonth(month, 1) <= max;
  const focusDay = value.slice(0, 7) === month.slice(0, 7) ? value : (month <= max ? month : max);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(focusDay, step);
    if (next > max) return;
    focusNext.current = true;
    onChange(next);
  };

  return (
    <div className="date-picker">
      <div className="date-picker__month">
        <p className="t-heading" aria-live="polite">{fmtMonthYear(month)}</p>
        <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
          <IconChevronLeft size={20} stroke={1.75} />
        </IconButton>
        <IconButton label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} disabled={!canNext}>
          <IconChevronRight size={20} stroke={1.75} />
        </IconButton>
      </div>
      <div className="date-picker__row" aria-hidden>
        {WEEKDAYS.map((d, i) => <span key={i} className="date-picker__weekday">{d}</span>)}
      </div>
      <div ref={grid} className="date-picker__days" role="grid" aria-label={fmtMonthYear(month)} onKeyDown={onKeyDown}>
        {weeks.map((row, r) => (
          <div key={r} className="date-picker__row" role="row">
            {row.map((d, c) => {
              if (!d) return <span key={c} className="day-cell day-cell--empty" role="gridcell" />;
              const off = d > max;
              const state = d === value ? 'selected' : off ? 'disabled' : d === today ? 'today' : logged.has(d) ? 'logged' : 'default';
              const label = `${weekday(d)}, ${dayNum(d)} ${monthName(d)} ${year(d)}${logged.has(d) ? ', has a weight' : ''}${d === today ? ', today' : ''}`;
              return (
                <span key={d} role="gridcell" aria-selected={d === value}>
                  <button
                    type="button" className={`day-cell day-cell--${state}`} disabled={off}
                    tabIndex={d === focusDay ? 0 : -1} aria-label={label} onClick={() => onChange(d)}
                  >
                    {dayNum(d)}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="t-caption c-secondary">Tinted days already have a weight. Future days are off.</p>
    </div>
  );
}
