/** The signed-in user's own account: profile, photo, favorites, dashboard, deletion. */
import {
  ACTIVE_STATUSES,
  avatarSchema,
  profileSchema,
  type PatientDashboard,
  type UploadSignature,
} from '@healthbooker/shared';
import { v2 as cloudinary } from 'cloudinary';
import { Router } from 'express';
import { clearSessionCookie } from '../auth/session';
import { env } from '../env';
import { ApiError, badRequest, forbidden, notFound, parse } from '../errors';
import { currentUser, idParam, requireAuth } from '../middleware';
import { Appointment, DoctorProfile, User, type UserDoc } from '../models';
import { toAppointmentDtos } from '../services/appointments';
import { deleteUserAccount } from '../services/cleanup';
import {
  DOCTOR_POPULATE,
  fullName,
  toDoctorCard,
  toSessionUser,
  type DoctorWithRefs,
} from '../services/serializers';
import { nextFreeSlots } from '../services/slots';
import { publicDoctorFilter } from './public';

const avatarFolder = (user: UserDoc) => `healthbooker/avatars/${user.id}`;

function requireUploads(user: UserDoc) {
  if (user.isDemo) {
    throw forbidden('Photo uploads are turned off for the shared demo accounts.', 'DEMO_LOCKED');
  }
  const config = env.cloudinary;
  if (!config) {
    throw new ApiError(
      503,
      'UPLOADS_DISABLED',
      "Photo uploads aren't set up on this server, so your current photo stays.",
    );
  }
  return config;
}

async function doctorCards(filter: Record<string, unknown>) {
  const doctors = await DoctorProfile.find({ ...(await publicDoctorFilter()), ...filter })
    .populate(DOCTOR_POPULATE)
    .lean<DoctorWithRefs[]>();
  const next = await nextFreeSlots(doctors);
  return doctors.map((d) => toDoctorCard(d, next.get(String(d._id))));
}

export function meRouter() {
  const router = Router();
  router.use(requireAuth);

  router.patch('/', async (req, res) => {
    const user = currentUser(req);
    // The email comes from Google and can't be edited here.
    user.set(parse(profileSchema, req.body));
    await user.save();
    await DoctorProfile.updateOne({ user: user._id }, { name: fullName(user) });
    res.json({ user: await toSessionUser(user) });
  });

  router.post('/avatar-signature', (req, res) => {
    const user = currentUser(req);
    const { cloudName, apiKey, apiSecret } = requireUploads(user);
    const timestamp = Math.floor(Date.now() / 1000);
    const params = { timestamp, folder: avatarFolder(user), public_id: `photo-${timestamp}` };
    const signature: UploadSignature = {
      cloudName,
      apiKey,
      timestamp,
      folder: params.folder,
      publicId: params.public_id,
      signature: cloudinary.utils.api_sign_request(params, apiSecret),
    };
    res.json(signature);
  });

  router.put('/avatar', async (req, res) => {
    const user = currentUser(req);
    const { cloudName } = requireUploads(user);
    const { url } = parse(avatarSchema, req.body);
    const parsed = new URL(url);
    const ours =
      parsed.protocol === 'https:' &&
      parsed.hostname === 'res.cloudinary.com' &&
      parsed.pathname.startsWith(`/${cloudName}/image/upload/`) &&
      parsed.pathname.includes(`/${avatarFolder(user)}/`);
    if (!ours) throw badRequest('That photo did not come from your upload.', 'BAD_PHOTO_URL');
    user.avatarUrl = parsed.toString();
    await user.save();
    res.json({ user: await toSessionUser(user) });
  });

  router.get('/dashboard', async (req, res) => {
    const user = currentUser(req);
    const now = new Date();
    const upcomingFilter = { patient: user._id, status: { $in: ACTIVE_STATUSES }, end: { $gte: now } };

    const [upcoming, completed, upcomingCount, completedCount, recent] = await Promise.all([
      toAppointmentDtos(upcomingFilter, 'patient', user, { limit: 4 }),
      toAppointmentDtos({ patient: user._id, status: 'completed' }, 'patient', user, { sort: -1, limit: 12 }),
      Appointment.countDocuments(upcomingFilter),
      Appointment.countDocuments({ patient: user._id, status: 'completed' }),
      Appointment.find({ patient: user._id }).sort({ start: -1 }).limit(30).select('doctor').lean(),
    ]);

    const recentIds = [...new Set(recent.map((a) => String(a.doctor)))].slice(0, 4);
    const cards = await doctorCards({ _id: { $in: recentIds } });
    cards.sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id));

    const dashboard: PatientDashboard = {
      upcoming,
      awaitingReview: completed.filter((a) => a.actions.canReview).slice(0, 3),
      recentDoctors: cards,
      counts: { upcoming: upcomingCount, completed: completedCount, favorites: user.favorites.length },
    };
    res.json(dashboard);
  });

  router.get('/favorites', async (req, res) => {
    res.json({ items: await doctorCards({ _id: { $in: currentUser(req).favorites } }) });
  });

  router.put('/favorites/:id', async (req, res) => {
    const id = idParam(req);
    if (!(await DoctorProfile.exists({ _id: id, approvalStatus: 'approved' }))) throw notFound('That doctor');
    await User.updateOne({ _id: currentUser(req)._id }, { $addToSet: { favorites: id } });
    res.status(204).end();
  });

  router.delete('/favorites/:id', async (req, res) => {
    await User.updateOne({ _id: currentUser(req)._id }, { $pull: { favorites: idParam(req) } });
    res.status(204).end();
  });

  router.delete('/', async (req, res) => {
    const user = currentUser(req);
    if (user.isDemo) throw forbidden("The shared demo accounts can't be deleted.", 'DEMO_LOCKED');
    if (user.role === 'admin' && (await User.countDocuments({ role: 'admin', isDemo: false })) <= 1) {
      throw forbidden('You are the only admin. Make someone else an admin before deleting this account.');
    }
    await deleteUserAccount(user);
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
