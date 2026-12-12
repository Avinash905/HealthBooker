/** Deleting an account or doctor profile must leave nothing pointing at it. */
import { ACTIVE_STATUSES } from '@healthbooker/shared';
import {
  Appointment,
  AuditLog,
  ContactMessage,
  DoctorProfile,
  Notification,
  Review,
  User,
  type ObjectId,
  type UserDoc,
} from '../models';
import { escapeRegex, formatWhen, notify, recomputeRating } from './common';

async function deleteAppointments(ids: ObjectId[]) {
  await Promise.all([
    Review.deleteMany({ appointment: { $in: ids } }),
    Notification.deleteMany({ appointment: { $in: ids } }),
    Appointment.deleteMany({ _id: { $in: ids } }),
  ]);
}

/**
 * Removes a doctor profile with all its appointments and reviews. The account stays.
 * `namedInNotices` is false when the account itself is being deleted.
 */
export async function deleteDoctorProfile(profileId: ObjectId, { namedInNotices = true } = {}) {
  const profile = await DoctorProfile.findById(profileId);
  if (!profile) return;

  const appointments = await Appointment.find({ doctor: profile._id })
    .select('patient start status paymentStatus')
    .lean();
  await deleteAppointments(appointments.map((a) => a._id));

  const now = new Date();
  for (const a of appointments) {
    if (a.start > now && (ACTIVE_STATUSES as string[]).includes(a.status)) {
      await notify(a.patient, {
        type: 'cancelled',
        title: 'Appointment cancelled',
        // The visit is removed with the profile, so this is the only place to say so.
        body: `${namedInNotices ? `Dr. ${profile.name}` : 'Your doctor'} is no longer on HealthBooker, so your visit on ${formatWhen(a.start)} was cancelled.${a.paymentStatus === 'paid_test' ? ' Your test payment was refunded.' : ''}`,
        link: '/doctors',
      });
    }
  }

  await Promise.all([
    Review.deleteMany({ doctor: profile._id }),
    User.updateMany({ favorites: profile._id }, { $pull: { favorites: profile._id } }),
    profile.deleteOne(),
  ]);
}

/** Takes a deleted person's name out of the admin inbox, notifications and audit log. */
async function forget(user: UserDoc) {
  // The contact form keeps the address as typed; accounts store it in lower case.
  const email = new RegExp(`^${escapeRegex(user.email)}$`, 'i');
  await ContactMessage.deleteMany({ $or: [{ sender: user._id }, { email }] });
  await Notification.deleteMany({
    $or: [{ user: user._id }, { about: user._id }, { aboutEmail: user.email }],
  });

  const entries = await AuditLog.find({
    $or: [{ about: user._id }, { aboutEmail: user.email }, { actor: user._id }],
  });
  for (const entry of entries) {
    const named = String(entry.about) === user.id || entry.aboutEmail === user.email;
    if (named && entry.aboutName) {
      entry.summary = entry.summary.split(entry.aboutName).join('(deleted account)');
    }
    if (named) entry.set({ about: undefined, aboutEmail: undefined, aboutName: undefined });
    if (String(entry.actor) === user.id) entry.actorName = 'Deleted account';
    await entry.save();
  }
}

export async function deleteUserAccount(user: UserDoc) {
  const profile = await DoctorProfile.findOne({ user: user._id }).select('_id');
  if (profile) await deleteDoctorProfile(profile._id, { namedInNotices: false });

  const appointments = await Appointment.find({ patient: user._id }).select('doctor start status').lean();
  const reviewedDoctors = await Review.distinct('doctor', { patient: user._id });
  await deleteAppointments(appointments.map((a) => a._id));
  await Review.deleteMany({ patient: user._id });
  for (const doctorId of reviewedDoctors) await recomputeRating(doctorId);
  await forget(user);

  const now = new Date();
  for (const a of appointments) {
    if (a.start > now && (ACTIVE_STATUSES as string[]).includes(a.status)) {
      const doctor = await DoctorProfile.findById(a.doctor).select('user').lean();
      if (doctor) {
        await notify(
          doctor.user,
          {
            type: 'cancelled',
            title: 'Appointment cancelled',
            body: `A patient closed their account. The visit on ${formatWhen(a.start)} is cancelled.`,
            link: '/app/appointments',
          },
          { seeded: user.seeded, isDemo: user.isDemo },
        );
      }
    }
  }

  await user.deleteOne();
}
