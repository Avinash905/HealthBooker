import {
  ACTIVE_STATUSES,
  addDaysToKey,
  BOOKING_WINDOW_DAYS,
  fromIst,
  istDateKey,
  minutesOf,
  timeFromMinutes,
  weekdayOf,
  type AvailabilityRange,
} from '@healthbooker/shared';
import { Appointment, type ObjectId } from '../models';

export interface Schedule {
  availability: AvailabilityRange[];
  slotMinutes: number;
  daysOff: string[];
}

export interface Interval {
  start: Date;
  end: Date;
}

/** Every slot the weekly hours produce on one IST date, booked or not. */
export function generateSlots(schedule: Schedule, dateKey: string) {
  if (schedule.daysOff.includes(dateKey)) return [];
  const weekday = weekdayOf(dateKey);
  const length = schedule.slotMinutes;

  return schedule.availability
    .filter((range) => range.day === weekday)
    .sort((a, b) => a.start.localeCompare(b.start))
    .flatMap((range) => {
      const slots: (Interval & { time: string })[] = [];
      for (let m = minutesOf(range.start); m + length <= minutesOf(range.end); m += length) {
        const time = timeFromMinutes(m);
        const start = fromIst(dateKey, time);
        slots.push({ time, start, end: new Date(start.getTime() + length * 60_000) });
      }
      return slots;
    });
}

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

export function slotsWithAvailability(
  schedule: Schedule,
  dateKey: string,
  busy: Interval[],
  now = new Date(),
) {
  return generateSlots(schedule, dateKey).map((slot) => ({
    ...slot,
    available: slot.start > now && !busy.some((b) => overlaps(slot, b)),
  }));
}

export function isBookableDate(dateKey: string, now = new Date()) {
  const today = istDateKey(now);
  return dateKey >= today && dateKey <= addDaysToKey(today, BOOKING_WINDOW_DAYS);
}

/** Active bookings per doctor between two instants. */
export async function busyTimes(doctorIds: ObjectId[], from: Date, to: Date, excludeId?: string) {
  const rows = await Appointment.find({
    doctor: { $in: doctorIds },
    status: { $in: ACTIVE_STATUSES },
    start: { $lt: to },
    end: { $gt: from },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select('doctor start end')
    .lean();

  const byDoctor = new Map<string, Interval[]>();
  for (const row of rows) {
    const key = String(row.doctor);
    byDoctor.set(key, [...(byDoctor.get(key) ?? []), { start: row.start, end: row.end }]);
  }
  return byDoctor;
}

/** The first free slot for each doctor within `days` days, starting today. */
export async function nextFreeSlots(doctors: (Schedule & { _id: ObjectId })[], days = 7, now = new Date()) {
  const today = istDateKey(now);
  const busy = await busyTimes(
    doctors.map((d) => d._id),
    now,
    fromIst(addDaysToKey(today, days)),
  );
  const result = new Map<string, Date | null>();
  for (const doctor of doctors) {
    const id = String(doctor._id);
    let next: Date | null = null;
    for (let i = 0; i < days && !next; i++) {
      const slot = slotsWithAvailability(doctor, addDaysToKey(today, i), busy.get(id) ?? [], now).find(
        (s) => s.available,
      );
      next = slot?.start ?? null;
    }
    result.set(id, next);
  }
  return result;
}
