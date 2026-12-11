import { ACTIVE_STATUSES, istDateKey, type AppointmentDto, type Role } from '@healthbooker/shared';
import { badRequest, conflict, isDuplicateKeyError, notFound } from '../errors';
import {
  Appointment,
  DoctorProfile,
  Review,
  type AppointmentDoc,
  type ObjectId,
  type UserDoc,
} from '../models';
import { APPOINTMENT_POPULATE, toAppointment, type AppointmentWithRefs } from './serializers';
import { busyTimes, generateSlots, isBookableDate, type Schedule } from './slots';

/**
 * Works out how a user relates to an appointment. Anyone unrelated gets a 404,
 * so ids can't be probed.
 */
export async function loadForUser(id: string, user: UserDoc) {
  const appointment = await Appointment.findById(id);
  if (!appointment) throw notFound('That appointment');

  const doctor = await DoctorProfile.findById(appointment.doctor).select('user name slug');
  let viewer: Role | null = null;
  if (String(appointment.patient) === user.id) viewer = 'patient';
  else if (doctor && String(doctor.user) === user.id && user.role === 'doctor') viewer = 'doctor';
  else if (user.role === 'admin') viewer = 'admin';
  if (!viewer) throw notFound('That appointment');

  return { appointment, doctor, viewer };
}

/** Appointment responses for a list of ids, in the order given. */
export async function toAppointmentDtos(
  filter: Record<string, unknown>,
  viewer: Role,
  user: UserDoc,
  options: { sort?: 1 | -1; skip?: number; limit?: number } = {},
): Promise<AppointmentDto[]> {
  const rows = await Appointment.find(filter)
    .sort({ start: options.sort ?? 1 })
    .skip(options.skip ?? 0)
    .limit(options.limit ?? 100)
    .populate([
      { ...APPOINTMENT_POPULATE[0], select: `${APPOINTMENT_POPULATE[0].select} seeded isDemo` },
      APPOINTMENT_POPULATE[1],
    ])
    .lean<(AppointmentWithRefs & { patient: { seeded?: boolean; isDemo?: boolean } | null })[]>();

  const reviews = await Review.find({ appointment: { $in: rows.map((r) => r._id) } })
    .select('appointment rating comment')
    .lean();
  const byAppointment = new Map(reviews.map((r) => [String(r.appointment), r]));

  return rows.map((row) => {
    const dto = toAppointment(row, viewer, byAppointment.get(String(row._id)) ?? null);
    // Public demo accounts must never reveal a real person's phone number.
    if (user.isDemo && viewer !== 'patient' && !row.patient?.seeded && !row.patient?.isDemo) {
      dto.patient.phone = '';
    }
    return dto;
  });
}

export async function appointmentDto(id: unknown, viewer: Role, user: UserDoc) {
  const [dto] = await toAppointmentDtos({ _id: id }, viewer, user);
  if (!dto) throw notFound('That appointment');
  return dto;
}

const slotTaken = () => conflict('That time was just taken. Please pick another slot.', 'SLOT_TAKEN');
const patientBusy = () => conflict('You already have an appointment at that time.', 'PATIENT_BUSY');

/** Turns a unique-index violation from a concurrent request into a friendly error. */
export function translateSlotError(error: unknown): never {
  if (isDuplicateKeyError(error)) {
    const keys = (error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {};
    throw 'patient' in keys ? patientBusy() : slotTaken();
  }
  throw error;
}

/**
 * Checks that `start` is a real, future, free slot for this doctor and that the
 * patient isn't already busy. Returns when the visit ends.
 */
export async function assertSlotBookable(
  doctor: Schedule & { _id: ObjectId },
  patientId: ObjectId,
  start: Date,
  ignoreAppointmentId?: string,
) {
  const now = new Date();
  if (start <= now) throw badRequest('That time is in the past. Pick a later slot.', 'PAST_SLOT');

  const date = istDateKey(start);
  if (!isBookableDate(date, now)) throw badRequest('Bookings open up to 60 days ahead.', 'TOO_FAR');

  const slot = generateSlots(doctor, date).find((s) => s.start.getTime() === start.getTime());
  if (!slot) throw badRequest("The doctor isn't available at that time.", 'OUTSIDE_HOURS');

  const busy = await busyTimes([doctor._id], slot.start, slot.end, ignoreAppointmentId);
  if (busy.size) throw slotTaken();

  const clash = await Appointment.exists({
    patient: patientId,
    status: { $in: ACTIVE_STATUSES },
    start: { $lt: slot.end },
    end: { $gt: slot.start },
    ...(ignoreAppointmentId ? { _id: { $ne: ignoreAppointmentId } } : {}),
  });
  if (clash) throw patientBusy();

  return slot.end;
}

export async function saveOrExplain(appointment: AppointmentDoc) {
  try {
    await appointment.save();
  } catch (error) {
    translateSlotError(error);
  }
}
