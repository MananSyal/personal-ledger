// Dates are treated as calendar days ("YYYY-MM-DD") stored at UTC midnight.

export const DATE_FORMATS = [
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY", example: "31/01/2027" },
  { value: "MM/DD/YYYY", label: "MM/DD/YYYY", example: "01/31/2027" },
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD", example: "2027-01-31" },
  { value: "MMM D, YYYY", label: "MMM D, YYYY", example: "Jan 31, 2027" },
] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");

export function isValidDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (y < 1990 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toDay(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function todayDay(tzOffsetMinutes = 0): string {
  return toDay(new Date(Date.now() - tzOffsetMinutes * 60_000));
}

/** Browser-local calendar day (for client components). */
export function localDay(): string {
  return todayDay(new Date().getTimezoneOffset());
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return toDay(d);
}

export function diffDays(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

// ---- months ("YYYY-MM") ----
export function isValidMonth(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) && s >= "1990-01" && s <= "2100-12";
}

export function currentMonth(tzOffsetMinutes = 0): string {
  return todayDay(tzOffsetMinutes).slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}

/** First day (inclusive) and first day of next month (exclusive). */
export function monthBounds(month: string): { start: string; endExclusive: string } {
  return { start: `${month}-01`, endExclusive: `${addMonths(month, 1)}-01` };
}

export function lastDayOfMonth(month: string): string {
  return addDays(`${addMonths(month, 1)}-01`, -1);
}

export function daysInMonth(month: string): number {
  return Number(lastDayOfMonth(month).slice(8));
}

export function monthLabel(month: string, long = true): string {
  const [y, m] = month.split("-").map(Number);
  return `${(long ? MONTHS_LONG : MONTHS)[m - 1]} ${y}`;
}

export function monthShort(month: string): string {
  return MONTHS[Number(month.slice(5)) - 1];
}

export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addMonths(m, 1)) out.push(m);
  return out;
}

export function formatDay(day: string | Date, format: string = "DD/MM/YYYY"): string {
  const s = typeof day === "string" ? day.slice(0, 10) : toDay(day);
  const [y, m, d] = s.split("-");
  switch (format) {
    case "MM/DD/YYYY": return `${m}/${d}/${y}`;
    case "YYYY-MM-DD": return `${y}-${m}-${d}`;
    case "MMM D, YYYY": return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`;
    default: return `${d}/${m}/${y}`;
  }
}

export function longDate(day: string): string {
  const dt = parseDay(day);
  const wd = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dt.getUTCDay()];
  return `${wd}, ${dt.getUTCDate()} ${MONTHS_LONG[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function startOfWeek(day: string): string {
  const dow = (parseDay(day).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -dow);
}
