// Dates are ISO strings (YYYY-MM-DD) handled in UTC so they never drift with the device time zone.
// The demo is pinned to Monday 14 December 2026 (DESIGN.md §2).
/** The demo is pinned to Mon 14 Dec 2026. With real accounts (Supabase set up), today is the real local date. */
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const TODAY = import.meta.env.VITE_SUPABASE_URL ? localToday() : '2026-12-14';

const DAY = 86_400_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toISO(new Date(toDate(iso).getTime() + n * DAY));
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY);

export const monthName = (iso: string) => MONTHS[toDate(iso).getUTCMonth()];
export const monthShort = (iso: string) => monthName(iso).slice(0, 3);
export const weekday = (iso: string) => WEEKDAYS[toDate(iso).getUTCDay()];
export const weekdayShort = (iso: string) => weekday(iso).slice(0, 3);
export const dayNum = (iso: string) => toDate(iso).getUTCDate();
export const year = (iso: string) => toDate(iso).getUTCFullYear();

/** "14 Dec" */
export const fmtShort = (iso: string) => `${dayNum(iso)} ${monthShort(iso)}`;
/** "Monday, 14 December" */
export const fmtFull = (iso: string) => `${weekday(iso)}, ${dayNum(iso)} ${monthName(iso)}`;
/** "Sunday, 13 Dec" */
export const fmtDayRow = (iso: string) => `${weekday(iso)}, ${fmtShort(iso)}`;
/** "6 March 2027" */
export const fmtLong = (iso: string) => `${dayNum(iso)} ${monthName(iso)} ${year(iso)}`;
/** "1 Oct 2026" */
export const fmtShortYear = (iso: string) => `${fmtShort(iso)} ${year(iso)}`;
/** "Mar 2027" */
export const fmtMonthYearShort = (iso: string) => `${monthShort(iso)} ${year(iso)}`;
/** "December 2026" */
export const fmtMonthYear = (iso: string) => `${monthName(iso)} ${year(iso)}`;
/** "8 to 14 Dec" */
export const fmtRange = (a: string, b: string) =>
  monthShort(a) === monthShort(b) ? `${dayNum(a)} to ${fmtShort(b)}` : `${fmtShort(a)} to ${fmtShort(b)}`;

/** "Today", "Yesterday" or "Sunday, 13 Dec" */
export function fmtRelativeDay(iso: string) {
  if (iso === TODAY) return 'Today';
  if (iso === addDays(TODAY, -1)) return 'Yesterday';
  return fmtDayRow(iso);
}

export const monthKey = (iso: string) => iso.slice(0, 7);

/** ISO 8601 week number. */
export function isoWeek(iso: string) {
  const d = toDate(iso);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / DAY + 1) / 7);
}

/** Current wall clock time as "06:42". */
export function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const MONTH_NAMES = MONTHS;

/** Label for when a weigh in happened. */
export function tagFor(time: string) {
  const h = Number(time.slice(0, 2));
  if (h < 10) return 'Before breakfast';
  if (h < 12) return 'Morning';
  if (h < 17) return 'Afternoon';
  return 'Evening';
}
