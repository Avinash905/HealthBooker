/** Deleting an account or doctor profile must leave nothing pointing at it. */
import { ACTIVE_STATUSES } from '@healthbooker/shared';
import {
  Appointment,
  DoctorProfile,
  Notification,
  Review,
  User,
  type ObjectId,
  type UserDoc,
} from '../models';
import { formatWhen, notify, recomputeRating } from './common';
import { fullName } from './serializers';

async function deleteAppointments(ids: ObjectId[]) {
  await Promise.all([
    Review.deleteMany({ appointment: { $in: ids } }),
    Notification.deleteMany({ appointment: { $in: ids } }),
    Appointment.deleteMany({ _id: { $in: ids } }),
  ]);
}

/** Removes a doctor profile with all its appointments and reviews. The account stays. */
export async function deleteDoctorProfile(profileId: ObjectId) {
  const profile = await DoctorProfile.findById(profileId);
  if (!profile) return;

  const appointments = await Appointment.find({ doctor: profile._id }).select('patient start status').lean();
  await deleteAppointments(appointments.map((a) => a._id));

  const now = new Date();
  for (const a of appointments) {
    if (a.start > now && (ACTIVE_STATUSES as string[]).includes(a.status)) {
      await notify(a.patient, {
        type: 'cancelled',
        title: 'Appointment cancelled',
        body: `Dr. ${profile.name} is no longer on HealthBooker, so your visit on ${formatWhen(a.start)} was cancelled.`,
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

export async function deleteUserAccount(user: UserDoc) {
  const profile = await DoctorProfile.findOne({ user: user._id }).select('_id');
  if (profile) await deleteDoctorProfile(profile._id);

  const appointments = await Appointment.find({ patient: user._id }).select('doctor start status').lean();
  const reviewedDoctors = await Review.distinct('doctor', { patient: user._id });
  await deleteAppointments(appointments.map((a) => a._id));
  await Review.deleteMany({ patient: user._id });
  for (const doctorId of reviewedDoctors) await recomputeRating(doctorId);

  const now = new Date();
  for (const a of appointments) {
    if (a.start > now && (ACTIVE_STATUSES as string[]).includes(a.status)) {
      const doctor = await DoctorProfile.findById(a.doctor).select('user').lean();
      if (doctor) {
        await notify(doctor.user, {
          type: 'cancelled',
          title: 'Appointment cancelled',
          body: `${fullName(user)} closed their account. The visit on ${formatWhen(a.start)} is cancelled.`,
          link: '/app/appointments',
        });
      }
    }
  }

  await Notification.deleteMany({ user: user._id });
  await user.deleteOne();
}
