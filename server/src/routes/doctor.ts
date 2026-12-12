/** Doctor applications (any patient) and the doctor's own area. */
import {
  ACTIVE_STATUSES,
  addDaysToKey,
  availabilitySchema,
  doctorApplicationSchema,
  doctorProfileSchema,
  fromIst,
  isDateKey,
  istDateKey,
  weekdayOf,
  type DoctorDashboard,
  type DoctorOwnProfile,
  type DoctorPatientDto,
  type Gender,
} from '@healthbooker/shared';
import { Router, type Request } from 'express';
import { badRequest, conflict, forbidden, notFound, parse } from '../errors';
import { currentUser, requireAuth, requireRole } from '../middleware';
import { Appointment, DoctorProfile, Review, Specialty, User } from '../models';
import { toAppointmentDtos } from '../services/appointments';
import { scopeFor, within } from '../services/guards';
import { notifyAdmins, pageParams, paginated, queryString, uniqueDoctorSlug } from '../services/common';
import {
  ageFrom,
  DOCTOR_POPULATE,
  fullName,
  REVIEW_POPULATE,
  toApplication,
  toDoctorDetail,
  toReview,
  type DoctorWithRefs,
  type ReviewWithRefs,
} from '../services/serializers';

/** Weekday hours a newly approved doctor starts with; they can change them any time. */
export const DEFAULT_HOURS = [1, 2, 3, 4, 5].flatMap((day) => [
  { day, start: '10:00', end: '13:00' },
  { day, start: '16:00', end: '19:00' },
]);

async function assertSpecialty(id: string) {
  if (!(await Specialty.exists({ _id: id }))) throw badRequest('Choose a specialty from the list.');
}

export function applicationsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get('/mine', async (req, res) => {
    const profile = await DoctorProfile.findOne({ user: currentUser(req)._id })
      .populate(DOCTOR_POPULATE)
      .lean<DoctorWithRefs>();
    res.json({ application: profile ? toApplication(profile) : null });
  });

  router.post('/', async (req, res) => {
    const user = currentUser(req);
    if (user.role !== 'patient') throw forbidden('Only patient accounts can apply to join as a doctor.');
    const { specialtyId, ...input } = parse(doctorApplicationSchema, req.body);
    await assertSpecialty(specialtyId);

    const existing = await DoctorProfile.findOne({ user: user._id });
    if (existing && existing.approvalStatus !== 'rejected') {
      throw conflict('You already have an application in progress.', 'ALREADY_APPLIED');
    }
    const fields = {
      ...input,
      specialty: specialtyId,
      name: fullName(user),
      approvalStatus: 'pending' as const,
      rejectionReason: '',
      submittedAt: new Date(),
    };
    if (existing) {
      existing.set(fields);
      await existing.save();
    } else {
      await DoctorProfile.create({
        ...fields,
        user: user._id,
        slug: await uniqueDoctorSlug(fields.name),
        availability: DEFAULT_HOURS,
      });
    }
    await notifyAdmins(
      {
        type: 'application',
        title: 'New doctor application',
        body: `${fields.name} applied to join as a doctor.`,
        link: '/admin/applications',
      },
      user,
    );
    const saved = await DoctorProfile.findOne({ user: user._id })
      .populate(DOCTOR_POPULATE)
      .lean<DoctorWithRefs>();
    res.status(201).json({ application: saved && toApplication(saved) });
  });

  return router;
}

async function ownProfile(req: Request) {
  const profile = await DoctorProfile.findOne({ user: currentUser(req)._id })
    .populate(DOCTOR_POPULATE)
    .lean<DoctorWithRefs>();
  if (!profile) throw notFound('Your doctor profile');
  return profile;
}

function toOwnProfile(d: DoctorWithRefs): DoctorOwnProfile {
  return {
    ...toDoctorDetail(d),
    specialtyId: d.specialty ? String(d.specialty._id) : '',
    registrationNo: d.registrationNo,
    daysOff: [...d.daysOff],
    approvalStatus: d.approvalStatus as DoctorOwnProfile['approvalStatus'],
  };
}

export function doctorAreaRouter() {
  const router = Router();
  router.use(requireRole('doctor'));

  router.get('/', async (req, res) => {
    res.json({ profile: toOwnProfile(await ownProfile(req)) });
  });

  router.patch('/profile', async (req, res) => {
    const { specialtyId, ...input } = parse(doctorProfileSchema, req.body);
    await assertSpecialty(specialtyId);
    const profile = await ownProfile(req);
    await DoctorProfile.updateOne({ _id: profile._id }, { ...input, specialty: specialtyId });
    res.json({ profile: toOwnProfile(await ownProfile(req)) });
  });

  router.put('/availability', async (req, res) => {
    const input = parse(availabilitySchema, req.body);
    const profile = await ownProfile(req);
    const today = istDateKey();
    // A day off already saved may have gone by since; a newly typed past date is a mistake.
    if (input.daysOff.some((day) => day < today && !profile.daysOff.includes(day))) {
      throw badRequest('A day off has to be today or later.', 'PAST_DATE');
    }
    await DoctorProfile.updateOne(
      { _id: profile._id },
      { ...input, daysOff: [...new Set(input.daysOff)].filter((d) => d >= today).sort() },
    );
    res.json({ profile: toOwnProfile(await ownProfile(req)) });
  });

  router.get('/dashboard', async (req, res) => {
    const user = currentUser(req);
    const profile = await ownProfile(req);
    const mine = { doctor: profile._id };
    const now = new Date();
    const today = istDateKey(now);
    const dayStart = fromIst(today);
    const dayEnd = fromIst(addDaysToKey(today, 1));
    const monday = addDaysToKey(today, -((weekdayOf(today) + 6) % 7));
    const monthStart = fromIst(`${today.slice(0, 7)}-01`);
    const pendingFilter = { ...mine, status: 'pending' as const, start: { $gt: now } };
    const closingFilter = { ...mine, status: 'confirmed' as const, end: { $lt: now } };
    const scope = await scopeFor(user);

    const [todayList, pending, needsClosing, pendingCount, weekCount, completedTotal, monthCompleted] =
      await Promise.all([
        toAppointmentDtos(
          {
            ...mine,
            status: { $in: [...ACTIVE_STATUSES, 'completed', 'no_show'] },
            start: { $gte: dayStart, $lt: dayEnd },
          },
          'doctor',
          user,
        ),
        toAppointmentDtos(pendingFilter, 'doctor', user, { limit: 6 }),
        toAppointmentDtos(closingFilter, 'doctor', user, { sort: -1, limit: 6 }),
        Appointment.countDocuments(within(pendingFilter, scope.appointments)),
        Appointment.countDocuments(
          within(
            {
              ...mine,
              status: { $in: [...ACTIVE_STATUSES, 'completed', 'no_show'] },
              start: { $gte: fromIst(monday), $lt: fromIst(addDaysToKey(monday, 7)) },
            },
            scope.appointments,
          ),
        ),
        Appointment.countDocuments(within({ ...mine, status: 'completed' }, scope.appointments)),
        Appointment.find(
          within({ ...mine, status: 'completed', start: { $gte: monthStart } }, scope.appointments),
        )
          .select('fee')
          .lean(),
      ]);

    const dashboard: DoctorDashboard = {
      today: todayList,
      pending,
      needsClosing,
      stats: {
        todayCount: todayList.length,
        weekCount,
        pendingCount,
        completedTotal,
        ratingAvg: profile.ratingAvg,
        ratingCount: profile.ratingCount,
        earningsThisMonth: monthCompleted.reduce((sum, a) => sum + a.fee, 0),
      },
    };
    res.json(dashboard);
  });

  /** Seven days of appointments starting at `from`, for the week calendar. */
  router.get('/calendar', async (req, res) => {
    const profile = await ownProfile(req);
    const requested = queryString(req, 'from');
    const from = isDateKey(requested) ? requested : istDateKey();
    const items = await toAppointmentDtos(
      {
        doctor: profile._id,
        status: { $in: [...ACTIVE_STATUSES, 'completed', 'no_show'] },
        start: { $gte: fromIst(from), $lt: fromIst(addDaysToKey(from, 7)) },
      },
      'doctor',
      currentUser(req),
      { limit: 500 },
    );
    res.json({ from, items });
  });

  router.get('/patients', async (req, res) => {
    const user = currentUser(req);
    const profile = await ownProfile(req);
    const scope = await scopeFor(user);
    const appointments = await Appointment.find(
      within({ doctor: profile._id, status: { $in: [...ACTIVE_STATUSES, 'completed'] } }, scope.appointments),
    )
      .sort({ start: 1 })
      .select('patient start status')
      .lean();
    const patients = await User.find({ _id: { $in: appointments.map((a) => a.patient) } }).lean();
    const now = new Date();
    const search = queryString(req, 'q').toLowerCase();

    const items: DoctorPatientDto[] = patients
      .filter((p) => fullName(p).toLowerCase().includes(search))
      .map((p) => {
        const own = appointments.filter((a) => String(a.patient) === String(p._id));
        const visits = own.filter((a) => a.status === 'completed');
        const next = own.find((a) => a.status !== 'completed' && a.start > now);
        return {
          id: String(p._id),
          name: fullName(p),
          avatarUrl: p.avatarUrl,
          phone: p.phone,
          gender: p.gender as Gender | '',
          age: ageFrom(p.dateOfBirth),
          visits: visits.length,
          lastVisit: visits.at(-1)?.start.toISOString() ?? null,
          nextVisit: next?.start.toISOString() ?? null,
        };
      })
      .sort((a, b) => (b.lastVisit ?? '').localeCompare(a.lastVisit ?? '') || a.name.localeCompare(b.name));

    const { page, limit, skip } = pageParams(req, 12);
    res.json(paginated(items.slice(skip, skip + limit), items.length, page, limit));
  });

  router.get('/reviews', async (req, res) => {
    const profile = await ownProfile(req);
    const scope = await scopeFor(currentUser(req));
    const filter = within({ doctor: profile._id, hidden: false }, scope.reviews);
    const { page, limit, skip } = pageParams(req, 10);
    const [reviews, total, ratings] = await Promise.all([
      Review.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate(REVIEW_POPULATE)
        .lean<ReviewWithRefs[]>(),
      Review.countDocuments(filter),
      Review.find(filter).select('rating').lean(),
    ]);
    const breakdown = [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: ratings.filter((r) => r.rating === stars).length,
    }));
    res.json({
      ...paginated(reviews.map(toReview), total, page, limit),
      ratingAvg: profile.ratingAvg,
      ratingCount: profile.ratingCount,
      breakdown,
    });
  });

  return router;
}
