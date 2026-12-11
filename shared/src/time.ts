import { IST_OFFSET_MINUTES } from './constants';

const OFFSET_MS = IST_OFFSET_MINUTES * 60_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Shifts an instant so that its UTC fields read as IST wall-clock time. */
const toIstFields = (date: Date) => new Date(date.getTime() + OFFSET_MS);

/** Calendar date in India, as `YYYY-MM-DD`. */
export function istDateKey(date: Date = new Date()): string {
  const d = toIstFields(date);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Wall-clock time in India, as `HH:mm`. */
export function istTimeKey(date: Date): string {
  const d = toIstFields(date);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** The instant at which the clock in India reads `dateKey` `time`. */
export function fromIst(dateKey: string, time = '00:00'): Date {
  return new Date(`${dateKey}T${time}:00+05:30`);
}

/** 0 = Sunday … 6 = Saturday, for a `YYYY-MM-DD` date. */
export function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

export function addDaysToKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function timeFromMinutes(total: number): string {
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** True for a real calendar date written as `YYYY-MM-DD`. */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
