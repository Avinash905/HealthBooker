import { TZDate } from '@date-fns/tz';
import { addDaysToKey, istDateKey, TIMEZONE } from '@healthbooker/shared';
import { format, formatDistanceToNowStrict } from 'date-fns';

/** All times are shown in India Standard Time, whatever the visitor's own clock says. */
const ist = (value: string | Date) => new TZDate(new Date(value).getTime(), TIMEZONE);

export const formatTime = (value: string | Date) => format(ist(value), 'h:mm a');
export const formatDate = (value: string | Date) => format(ist(value), 'd MMM yyyy');
export const formatLongDate = (value: string | Date) => format(ist(value), 'EEEE, d MMMM yyyy');
export const formatShortDate = (value: string | Date) => format(ist(value), 'EEE, d MMM');

/** "Today", "Tomorrow" or "Mon, 15 Dec". */
export function formatDay(value: string | Date) {
  const key = istDateKey(new Date(value));
  const today = istDateKey();
  if (key === today) return 'Today';
  if (key === addDaysToKey(today, 1)) return 'Tomorrow';
  if (key === addDaysToKey(today, -1)) return 'Yesterday';
  return formatShortDate(value);
}

export const formatWhen = (value: string | Date) => `${formatDay(value)}, ${formatTime(value)}`;

/** For the middle of a sentence: "today at 7:00 PM", "on Mon, 15 Dec at 7:00 PM". */
export function formatWhenInSentence(value: string | Date) {
  const day = formatDay(value);
  const lead = /^(Today|Tomorrow|Yesterday)$/.test(day) ? day.toLowerCase() : `on ${day}`;
  return `${lead} at ${formatTime(value)}`;
}

/** Formats a `YYYY-MM-DD` calendar date without any time-zone shifting. */
export const formatKey = (dateKey: string, pattern: string) =>
  format(ist(`${dateKey}T12:00:00+05:30`), pattern);

/** "14:30" to "2:30 PM". */
export function formatClock(time: string) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export const timeAgo = (value: string) => `${formatDistanceToNowStrict(new Date(value))} ago`;

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
export const formatFee = (amount: number) => rupees.format(amount);
export const formatCount = (value: number) => new Intl.NumberFormat('en-IN').format(value);

export const plural = (count: number, word: string, many = `${word}s`) =>
  `${formatCount(count)} ${count === 1 ? word : many}`;
