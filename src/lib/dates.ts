import {
  addDays,
  addWeeks,
  endOfWeek,
  format,
  isValid,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';

/**
 * Formats a Date object as local calendar YYYY-MM-DD (timezone-safe).
 */
export function toDateKey(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD string into a local midnight Date object.
 * Uses setFullYear so years 0000–0099 don't get remapped to 1900–1999.
 */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(y, (m || 1) - 1, d || 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = parseDateKey(value);
  return isValid(parsed) && toDateKey(parsed) === value;
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  return toDateKey(addDays(parseDateKey(dateKey), deltaDays));
}

export function getWeekBounds(dateKey: string): { weekStart: string; weekEnd: string } {
  const date = parseDateKey(dateKey);
  const start = startOfWeek(date, { weekStartsOn: 1 }); // Monday
  const end = endOfWeek(date, { weekStartsOn: 1 }); // Sunday
  return {
    weekStart: toDateKey(start),
    weekEnd: toDateKey(end),
  };
}

export function shiftWeekStart(weekStartKey: string, deltaWeeks: number): string {
  return toDateKey(addWeeks(parseDateKey(weekStartKey), deltaWeeks));
}

export function getWeekDateKeys(weekStartKey: string): string[] {
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    keys.push(shiftDateKey(weekStartKey, i));
  }
  return keys;
}

export function getLastNDaysKeys(n: number, endDateKey: string = getTodayKey()): string[] {
  const keys: string[] = [];
  const end = parseDateKey(endDateKey);
  for (let i = n - 1; i >= 0; i--) {
    keys.push(toDateKey(subDays(end, i)));
  }
  return keys;
}

export function getMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function getLastNMonthKeys(n: number, endDateKey: string = getTodayKey()): string[] {
  const end = parseDateKey(endDateKey);
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    keys.push(format(subMonths(end, i), 'yyyy-MM'));
  }
  return keys;
}

export function formatShortDate(dateKey: string): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  return format(parseDateKey(dateKey), 'MMM d');
}

export function formatFullDate(dateKey: string): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  return format(parseDateKey(dateKey), 'EEE, MMM d, yyyy');
}

export function formatDayName(dateKey: string): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  return format(parseDateKey(dateKey), 'EEE');
}

export function formatWeekRange(weekStart: string, weekEnd: string): string {
  const s = parseDateKey(weekStart);
  const e = parseDateKey(weekEnd);
  if (s.getFullYear() !== e.getFullYear()) {
    return `${format(s, 'MMM d, yyyy')} – ${format(e, 'MMM d, yyyy')}`;
  }
  if (s.getMonth() === e.getMonth()) {
    return `${format(s, 'MMM d')} – ${format(e, 'd, yyyy')}`;
  }
  return `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return format(new Date(y, (m || 1) - 1, 1), 'MMM yyyy');
}

export function getRelativeDateLabel(dateKey: string): string {
  const today = getTodayKey();
  if (dateKey === today) return 'Today';
  if (dateKey === shiftDateKey(today, -1)) return 'Yesterday';
  if (dateKey === shiftDateKey(today, 1)) return 'Tomorrow';
  return formatDayName(dateKey);
}

export function daysBetween(startKey: string, endKey: string): number {
  const msPerDay = 86_400_000;
  const s = parseDateKey(startKey).getTime();
  const e = parseDateKey(endKey).getTime();
  return Math.round((e - s) / msPerDay);
}
