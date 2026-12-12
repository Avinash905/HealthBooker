/** Everything a visitor can see without signing in. */
import {
  addDaysToKey,
  contactSchema,
  DOCTOR_SORTS,
  fromIst,
  isDateKey,
  istDateKey,
  VISIT_MODES,
  type DoctorSort,
  type PublicConfig,
  type PublicStats,
  type SpecialtyDto,
  type SpecialtyIcon,
} from '@healthbooker/shared';
import { Router, type Request } from 'express';
import type { SortOrder } from 'mongoose';
import { env } from '../env';
import { notFound, parse } from '../errors';
import { limit } from '../middleware';
import { Appointment, ContactMessage, DoctorProfile, Review, Specialty, User } from '../models';
import { AVATAR_SEED, avatarSvg } from '../services/avatar';
import { escapeRegex, notifyAdmins, pageParams, paginated, queryString } from '../services/common';
import {
  DOCTOR_POPULATE,
  REVIEW_POPULATE,
  toDoctorCard,
  toDoctorDetail,
  toReview,
  type DoctorWithRefs,
  type ReviewWithRefs,
} from '../services/serializers';
import { busyTimes, isBookableDate, nextFreeSlots, slotsWithAvailability } from '../services/slots';

/** Only approved doctors whose account is in good standing are public. */
export async function publicDoctorFilter(): Promise<Record<string, unknown>> {
  const suspended = await User.distinct('_id', { status: 'suspended' });
  return { approvalStatus: 'approved', user: { $nin: suspended } };
}

const SORTS: Record<DoctorSort, Record<string, SortOrder>> = {
  rating: { ratingAvg: -1, ratingCount: -1, _id: 1 },
  fee_low: { fee: 1, ratingAvg: -1, _id: 1 },
  fee_high: { fee: -1, ratingAvg: -1, _id: 1 },
  experience: { experienceYears: -1, ratingAvg: -1, _id: 1 },
};

async function buildDoctorQuery(req: Request) {
  const filter: Record<string, unknown> = await publicDoctorFilter();

  const specialtySlug = queryString(req, 'specialty');
  if (specialtySlug) {
    const specialty = await Specialty.findOne({ slug: specialtySlug }).select('_id').lean();
    filter.specialty = specialty?._id ?? null;
  }

  const q = queryString(req, 'q').replace(/^dr\.?\s+/i, '');
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    const specialties = await Specialty.find({ name: pattern }).select('_id').lean();
    filter.$or = [
      { name: pattern },
      { 'clinic.name': pattern },
      { specialty: { $in: specialties.map((s) => s._id) } },
    ];
  }

  const city = queryString(req, 'city');
  if (city) filter['clinic.city'] = city;

  const minFee = Number(queryString(req, 'minFee')) || 0;
  const maxFee = Number(queryString(req, 'maxFee')) || 0;
  if (minFee || maxFee) filter.fee = { ...(minFee && { $gte: minFee }), ...(maxFee && { $lte: maxFee }) };

  const minExp = Number(queryString(req, 'minExp')) || 0;
  if (minExp) filter.experienceYears = { $gte: minExp };

  const minRating = Number(queryString(req, 'minRating')) || 0;
  if (minRating) filter.ratingAvg = { $gte: minRating };

  const mode = queryString(req, 'mode');
  if ((VISIT_MODES as readonly string[]).includes(mode)) filter.modes = mode;

  if (queryString(req, 'featured') === 'true') filter.featured = true;
  return filter;
}

async function findPublicDoctor(slug: string) {
  const doctor = await DoctorProfile.findOne({ ...(await publicDoctorFilter()), slug })
    .populate(DOCTOR_POPULATE)
    .lean<DoctorWithRefs>();
  if (!doctor) throw notFound('That doctor');
  return doctor;
}

export function publicRouter() {
  const router = Router();

  router.get('/avatars/:file', (req, res) => {
    const match = /^(.+)\.svg$/.exec(req.params.file ?? '');
    if (!match || !AVATAR_SEED.test(match[1]!)) throw notFound();
    res
      .type('image/svg+xml')
      .set('Cache-Control', 'public, max-age=31536000, immutable')
      .send(avatarSvg(match[1]!));
  });

  router.get('/config', (_req, res) => {
    const config: PublicConfig = {
      googleEnabled: Boolean(env.googleClientId),
      uploadsEnabled: Boolean(env.cloudinary),
    };
    res.json(config);
  });

  router.get('/specialties', async (_req, res) => {
    const [specialties, filter] = await Promise.all([
      Specialty.find().sort({ name: 1 }).lean(),
      publicDoctorFilter(),
    ]);
    const doctors = await DoctorProfile.find(filter).select('specialty').lean();
    const counts = new Map<string, number>();
    for (const d of doctors) counts.set(String(d.specialty), (counts.get(String(d.specialty)) ?? 0) + 1);

    const items: SpecialtyDto[] = specialties.map((s) => ({
      id: String(s._id),
      name: s.name,
      slug: s.slug,
      icon: s.icon as SpecialtyIcon,
      description: s.description,
      doctorCount: counts.get(String(s._id)) ?? 0,
    }));
    res.json({ items });
  });

  router.get('/doctors', async (req, res) => {
    const { page, limit: size, skip } = pageParams(req, 12);
    const sortKey = queryString(req, 'sort') as DoctorSort;
    const sort = SORTS[(DOCTOR_SORTS as readonly string[]).includes(sortKey) ? sortKey : 'rating'];
    const filter = await buildDoctorQuery(req);
    const query = () => DoctorProfile.find(filter).sort(sort).populate(DOCTOR_POPULATE);

    let doctors: DoctorWithRefs[];
    let total: number;
    let nextSlots: Map<string, Date | null>;

    if (queryString(req, 'availableToday') === 'true') {
      // Availability depends on bookings, so it is worked out before paging.
      const all = await query().lean<DoctorWithRefs[]>();
      const today = await nextFreeSlots(all, 1);
      const available = all.filter((d) => today.get(String(d._id)));
      total = available.length;
      doctors = available.slice(skip, skip + size);
      nextSlots = today;
    } else {
      [doctors, total] = await Promise.all([
        query().skip(skip).limit(size).lean<DoctorWithRefs[]>(),
        DoctorProfile.countDocuments(filter),
      ]);
      nextSlots = await nextFreeSlots(doctors);
    }

    res.json(
      paginated(
        doctors.map((d) => toDoctorCard(d, nextSlots.get(String(d._id)))),
        total,
        page,
        size,
      ),
    );
  });

  router.get('/doctors/:slug', async (req, res) => {
    const doctor = await findPublicDoctor(req.params.slug);
    const next = await nextFreeSlots([doctor], 14);
    res.json({ doctor: toDoctorDetail(doctor, next.get(String(doctor._id))) });
  });

  /** Free-slot counts for the date strip. */
  router.get('/doctors/:slug/days', async (req, res) => {
    const doctor = await findPublicDoctor(req.params.slug);
    const today = istDateKey();
    const count = Math.min(31, Math.max(1, Number(queryString(req, 'count')) || 14));
    const busy = await busyTimes([doctor._id], new Date(), fromIst(addDaysToKey(today, count)));
    const days = Array.from({ length: count }, (_, i) => {
      const date = addDaysToKey(today, i);
      const slots = slotsWithAvailability(doctor, date, busy.get(String(doctor._id)) ?? []);
      const now = new Date();
      return {
        date,
        free: slots.filter((s) => s.available).length,
        // Why there is nothing to book: no hours that day, or they have all gone by.
        closed: slots.length === 0,
        over: slots.length > 0 && slots.every((s) => s.start <= now),
      };
    });
    res.json({ days });
  });

  router.get('/doctors/:slug/slots', async (req, res) => {
    const doctor = await findPublicDoctor(req.params.slug);
    const date = queryString(req, 'date') || istDateKey();
    if (!isDateKey(date) || !isBookableDate(date)) {
      res.json({ date, slots: [] });
      return;
    }
    const busy = await busyTimes([doctor._id], fromIst(date), fromIst(addDaysToKey(date, 1)));
    const slots = slotsWithAvailability(doctor, date, busy.get(String(doctor._id)) ?? []);
    res.json({
      date,
      slots: slots.map((s) => ({ start: s.start.toISOString(), time: s.time, available: s.available })),
    });
  });

  router.get('/doctors/:slug/reviews', async (req, res) => {
    const doctor = await findPublicDoctor(req.params.slug);
    const { page, limit: size, skip } = pageParams(req, 5);
    const filter = { doctor: doctor._id, hidden: false };
    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(size)
        .populate(REVIEW_POPULATE)
        .lean<ReviewWithRefs[]>(),
      Review.countDocuments(filter),
    ]);
    res.json(paginated(reviews.map(toReview), total, page, size));
  });

  /** A few recent five-star reviews, one per doctor, for the home page. */
  router.get('/reviews/highlights', async (_req, res) => {
    const reviews = await Review.find({ hidden: false, rating: 5 })
      .sort({ createdAt: -1 })
      .limit(60)
      .populate(REVIEW_POPULATE)
      .lean<ReviewWithRefs[]>();
    const seenDoctors = new Set<string>();
    const seenComments = new Set<string>();
    const items = reviews
      .filter((r) => {
        if (!r.doctor || seenDoctors.has(r.doctor.slug) || seenComments.has(r.comment)) return false;
        seenDoctors.add(r.doctor.slug);
        seenComments.add(r.comment);
        return true;
      })
      .slice(0, 6)
      .map(toReview);
    res.json({ items });
  });

  router.get('/stats/public', async (_req, res) => {
    const filter = await publicDoctorFilter();
    const [doctors, specialties, appointments, ratings] = await Promise.all([
      DoctorProfile.countDocuments(filter),
      Specialty.countDocuments(),
      Appointment.countDocuments(),
      Review.aggregate<{ avg: number }>([
        { $match: { hidden: false } },
        { $group: { _id: null, avg: { $avg: '$rating' } } },
      ]),
    ]);
    const stats: PublicStats = {
      doctors,
      specialties,
      appointments,
      averageRating: Math.round((ratings[0]?.avg ?? 0) * 10) / 10,
    };
    res.json(stats);
  });

  router.post(
    '/contact',
    limit(5, 60, 'You have sent several messages already. Please try again in an hour.'),
    async (req, res) => {
      const input = parse(contactSchema, req.body);
      const sender = req.user && !req.user.isDemo ? req.user._id : undefined;
      await ContactMessage.create({ ...input, sender });
      await notifyAdmins(
        {
          type: 'message',
          title: 'New contact message',
          body: `${input.name}: ${input.subject}`,
          link: '/admin/messages',
        },
        { _id: sender, email: input.email },
      );
      res.status(201).json({ ok: true });
    },
  );

  return router;
}
