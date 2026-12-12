import { ACTIVE_STATUSES, istDateKey, type AppointmentDto, type Role } from '@healthbooker/shared';
import { randomBytes } from 'node:crypto';
import { badRequest, conflict, isDuplicateKeyError, notFound } from '../errors';
import {
  Appointment,
  DoctorProfile,
  paymentAfter,
  Review,
  type AppointmentDoc,
  User,
  type ObjectId,
  type UserDoc,
} from '../models';
import { formatWhen, notify } from './common';
import { demoUserIds, isDemoContent, scopeFor, within, type DemoOwned } from './guards';
import { APPOINTMENT_POPULATE, toAppointment, type AppointmentWithRefs } from './serializers';
import { busyTimes, generateSlots, isBookableDate, type Schedule } from './slots';

/**
 * Nobody would answer a real person's request to a demo doctor: the demo doctor account is public
 * and is not shown real bookings. So those are confirmed at once.
 */
export const confirmsItself = (doctorUser: DemoOwned, patient: DemoOwned) =>
  isDemoContent(doctorUser) && !isDemoContent(patient);

export const newMeetingUrl = () => `https://meet.jit.si/healthbooker-${randomBytes(12).toString('hex')}`;

/**
 * A request nobody answered before it was due is no longer a request. The patient is told once,
 * and a test payment is given back.
 */
async function expireStaleRequests(now: Date) {
  const stale = await Appointment.find({ status: 'pending', start: { $lte: now } })
    .select('patient doctor start paymentStatus')
    .lean();
  await Promise.all(
    stale.map(async ({ _id, patient, doctor, start, paymentStatus }) => {
      // Written directly, so the model's rule is applied here by hand.
      const payment = paymentAfter('expired', paymentStatus);
      const refund = payment !== paymentStatus;
      // Only the request that changes the status sends the notice.
      const { modifiedCount } = await Appointment.updateOne(
        { _id, status: 'pending' },
        { status: 'expired', paymentStatus: payment },
      );
      if (!modifiedCount) return;
      const profile = await DoctorProfile.findById(doctor).select('name').lean();
      await notify(patient, {
        type: 'cancelled',
        title: 'Request expired',
        body: `Dr. ${profile?.name} didn't answer in time, so your request for ${formatWhen(start)} has expired.${refund ? ' Your test payment was refunded.' : ''}`,
        link: `/app/appointments/${_id}`,
        appointment: _id,
      });
    }),
  );
}

export async function notifyCompleted(
  appointment: { _id: ObjectId; patient: ObjectId; start: Date },
  doctorName?: string,
) {
  await notify(appointment.patient, {
    type: 'completed',
    title: 'Visit completed',
    body: `Your visit with Dr. ${doctorName} on ${formatWhen(appointment.start)} is complete. How did it go?`,
    link: `/app/appointments/${appointment._id}`,
    appointment: appointment._id,
  });
}

/**
 * The other half of `confirmsItself`: nobody would mark a real person's visit to a demo doctor
 * as done either, and until it is they can't review it. Done once its end time has passed.
 */
async function completeUnattendedVisits(now: Date) {
  const over = await Appointment.find({
    status: 'confirmed',
    start: { $lt: now },
    end: { $lte: now },
    seeded: { $ne: true },
  })
    .select('patient doctor start')
    .lean();
  if (!over.length) return;

  const demo = await demoUserIds();
  const doctors = await DoctorProfile.find({
    _id: { $in: over.map((a) => a.doctor) },
    user: { $in: demo },
  })
    .select('name')
    .lean();
  const names = new Map(doctors.map((d) => [String(d._id), d.name]));
  const isDemoPatient = new Set(demo.map(String));

  await Promise.all(
    over
      .filter((a) => names.has(String(a.doctor)) && !isDemoPatient.has(String(a.patient)))
      .map(async (a) => {
        const { modifiedCount } = await Appointment.updateOne(
          { _id: a._id, status: 'confirmed', end: { $lte: now } },
          { status: 'completed', meetingUrl: '' },
        );
        if (modifiedCount) await notifyCompleted(a, names.get(String(a.doctor)));
      }),
  );
}

/**
 * Moves on appointments whose time has passed. Run when a signed-in user calls the API, so no
 * timer has to run (Vercel Functions have none).
 */
export async function sweepAppointments(now = new Date()) {
  await expireStaleRequests(now);
  await completeUnattendedVisits(now);
}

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
  // To a demo doctor or admin, a real patient's appointment does not exist.
  if (user.isDemo && viewer !== 'patient') {
    const patient = await User.findById(appointment.patient).select('seeded isDemo').lean();
    if (patient && !isDemoContent(patient)) throw notFound('That appointment');
  }

  return { appointment, doctor, viewer };
}

/** Appointment responses for a list of ids, in the order given. */
export async function toAppointmentDtos(
  filter: Record<string, unknown>,
  viewer: Role,
  user: UserDoc,
  options: { sort?: 1 | -1; skip?: number; limit?: number } = {},
): Promise<AppointmentDto[]> {
  const visible = viewer === 'patient' ? filter : within(filter, (await scopeFor(user)).appointments);
  const rows = await Appointment.find(visible)
    .sort({ start: options.sort ?? 1 })
    .skip(options.skip ?? 0)
    .limit(options.limit ?? 100)
    .populate(APPOINTMENT_POPULATE)
    .lean<AppointmentWithRefs[]>();

  const reviews = await Review.find({ appointment: { $in: rows.map((r) => r._id) } })
    .select('appointment rating comment')
    .lean();
  const byAppointment = new Map(reviews.map((r) => [String(r.appointment), r]));

  return rows.map((row) => toAppointment(row, viewer, byAppointment.get(String(row._id)) ?? null));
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
