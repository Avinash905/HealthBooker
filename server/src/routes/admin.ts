import {
  ACTIVE_STATUSES,
  addDaysToKey,
  adminDoctorUpdateSchema,
  adminUserUpdateSchema,
  APPOINTMENT_STATUSES,
  fromIst,
  istDateKey,
  reasonSchema,
  ROLES,
  specialtySchema,
  USER_STATUSES,
  type AdminApplicationDto,
  type AdminDoctorDto,
  type AdminStats,
  type AdminUserDto,
  type AppointmentStatus,
  type ApprovalStatus,
  type AuditLogDto,
  type ContactMessageDto,
  type Role,
  type UserStatus,
} from '@healthbooker/shared';
import { Router } from 'express';
import { z } from 'zod';
import { badRequest, conflict, forbidden, isDuplicateKeyError, notFound, parse } from '../errors';
import { currentUser, idParam, limit, requireRole } from '../middleware';
import {
  Appointment,
  AuditLog,
  ContactMessage,
  DoctorProfile,
  Review,
  Specialty,
  User,
  type ObjectId,
  type UserDoc,
} from '../models';
import { resetDemoData } from '../seed/seed';
import { toAppointmentDtos } from '../services/appointments';
import { deleteDoctorProfile, deleteUserAccount } from '../services/cleanup';
import {
  audit,
  escapeRegex,
  formatWhen,
  notify,
  pageParams,
  paginated,
  queryString,
  recomputeRating,
  slugify,
} from '../services/common';
import {
  assertDemoSafe,
  assertNoRealBookings,
  emailFor,
  phoneFor,
  scopeFor,
  within,
} from '../services/guards';
import {
  DOCTOR_POPULATE,
  fullName,
  REVIEW_POPULATE,
  toApplication,
  toReview,
  type DoctorWithRefs,
  type ReviewWithRefs,
} from '../services/serializers';

/** Cancels future bookings when an account or doctor is taken offline. */
async function cancelUpcoming(filter: Record<string, unknown>, reason: string) {
  const upcoming = await Appointment.find({
    ...filter,
    status: { $in: ACTIVE_STATUSES },
    start: { $gt: new Date() },
  });
  for (const appointment of upcoming) {
    appointment.set({ status: 'cancelled', cancelReason: reason, cancelledBy: 'admin', meetingUrl: '' });
    await appointment.save();
    const [doctor, patient] = await Promise.all([
      DoctorProfile.findById(appointment.doctor).select('user name').lean(),
      User.findById(appointment.patient).select('firstName lastName email seeded isDemo'),
    ]);
    const when = formatWhen(appointment.start);
    const message = {
      type: 'cancelled' as const,
      title: 'Appointment cancelled',
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    };
    await notify(appointment.patient, {
      ...message,
      body: `Your visit with Dr. ${doctor?.name} on ${when} was cancelled. ${reason}`,
    });
    if (doctor && patient) {
      await notify(
        doctor.user,
        { ...message, body: `The visit with ${fullName(patient)} on ${when} was cancelled. ${reason}` },
        patient,
      );
    }
  }
}

/** Rules that protect accounts nobody should be able to remove from the admin screens. */
function assertAccountEditable(actor: UserDoc, target: UserDoc) {
  if (target.id === actor.id) throw forbidden("You can't do that to your own account.");
  if (target.isDemo) throw forbidden('The shared demo accounts are protected.', 'DEMO_LOCKED');
  assertDemoSafe(actor, target);
}

/** Appointments per patient or doctor, counting only those the viewer is allowed to see. */
async function countBy(field: 'patient' | 'doctor', ids: ObjectId[], scope: Record<string, unknown>) {
  const rows = await Appointment.aggregate<{ _id: ObjectId; count: number }>([
    { $match: within({ [field]: { $in: ids } }, scope) },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

async function loadApplication(id: string) {
  const profile = await DoctorProfile.findById(id);
  if (!profile) throw notFound('That application');
  if (profile.approvalStatus !== 'pending') throw conflict('This application has already been decided.');
  const applicant = await User.findById(profile.user);
  if (!applicant) throw notFound('The applicant');
  return { profile, applicant };
}

export function adminRouter() {
  const router = Router();
  router.use(requireRole('admin'));

  router.get('/stats', async (req, res) => {
    const scope = await scopeFor(currentUser(req));
    const today = istDateKey();
    const since = addDaysToKey(today, -29);
    const [
      users,
      doctors,
      appointments,
      pendingApplications,
      unreadMessages,
      recent,
      byStatus,
      bySpecialty,
      signups,
      ratings,
    ] = await Promise.all([
      User.countDocuments(scope.users),
      DoctorProfile.countDocuments(within({ approvalStatus: 'approved' }, scope.doctors)),
      Appointment.countDocuments(scope.appointments),
      DoctorProfile.countDocuments(within({ approvalStatus: 'pending' }, scope.doctors)),
      ContactMessage.countDocuments(within({ read: false }, scope.messages)),
      Appointment.find(within({ createdAt: { $gte: fromIst(since) } }, scope.appointments))
        .select('createdAt')
        .lean(),
      Appointment.aggregate<{ _id: AppointmentStatus; count: number }>([
        { $match: scope.appointments },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Appointment.aggregate<{ _id: string; count: number }>([
        { $match: scope.appointments },
        { $lookup: { from: 'doctorprofiles', localField: 'doctor', foreignField: '_id', as: 'd' } },
        { $unwind: '$d' },
        { $lookup: { from: 'specialties', localField: 'd.specialty', foreignField: '_id', as: 's' } },
        { $unwind: '$s' },
        { $group: { _id: '$s.name', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      User.find(scope.users).sort({ createdAt: -1 }).limit(6).lean(),
      Review.aggregate<{ avg: number }>([
        { $match: within({ hidden: false }, scope.reviews) },
        { $group: { _id: null, avg: { $avg: '$rating' } } },
      ]),
    ]);

    const perDay = new Map<string, number>();
    for (const a of recent) {
      const day = istDateKey(a.createdAt);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }

    const stats: AdminStats = {
      totals: {
        users,
        doctors,
        appointments,
        pendingApplications,
        unreadMessages,
        averageRating: Math.round((ratings[0]?.avg ?? 0) * 10) / 10,
      },
      bookingsPerDay: Array.from({ length: 30 }, (_, i) => {
        const date = addDaysToKey(since, i);
        return { date, count: perDay.get(date) ?? 0 };
      }),
      bySpecialty: bySpecialty.map((s) => ({ name: s._id, count: s.count })),
      byStatus: APPOINTMENT_STATUSES.map((status) => ({
        status,
        count: byStatus.find((s) => s._id === status)?.count ?? 0,
      })),
      recentSignups: signups.map((u) => ({
        id: String(u._id),
        name: fullName(u),
        avatarUrl: u.avatarUrl,
        role: u.role as Role,
        createdAt: u.createdAt.toISOString(),
      })),
    };
    res.json(stats);
  });

  // ---- Users ----

  router.get('/users', async (req, res) => {
    const actor = currentUser(req);
    const filter: Record<string, unknown> = {};
    const q = queryString(req, 'q');
    if (q) {
      const digits = q.replace(/\D/g, '');
      if (/^\+?[\d\s()-]+$/.test(q) && digits.length >= 4) {
        // Stored numbers have spaces in them, so allow separators between the digits.
        filter.phone = new RegExp(digits.split('').join('[\\s()-]*'));
      } else {
        const words = q.split(/\s+/).map((w) => new RegExp(escapeRegex(w), 'i'));
        filter.$and = words.map((w) => ({ $or: [{ firstName: w }, { lastName: w }, { email: w }] }));
      }
    }
    const role = queryString(req, 'role');
    if ((ROLES as readonly string[]).includes(role)) filter.role = role;
    const status = queryString(req, 'status');
    if ((USER_STATUSES as readonly string[]).includes(status)) filter.status = status;

    const { page, limit: size, skip } = pageParams(req, 12);
    const visible = within(filter, (await scopeFor(actor)).users);
    const [users, total] = await Promise.all([
      User.find(visible).sort({ createdAt: -1, _id: 1 }).skip(skip).limit(size).lean(),
      User.countDocuments(visible),
    ]);
    const counts = await countBy(
      'patient',
      users.map((u) => u._id),
      (await scopeFor(actor)).appointments,
    );
    const items: AdminUserDto[] = users.map((u) => ({
      id: String(u._id),
      name: fullName(u),
      email: emailFor(actor, u),
      phone: phoneFor(actor, u),
      city: u.city,
      avatarUrl: u.avatarUrl,
      role: u.role as Role,
      status: u.status as UserStatus,
      isDemo: u.isDemo,
      createdAt: u.createdAt.toISOString(),
      appointmentCount: counts.get(String(u._id)) ?? 0,
    }));
    res.json(paginated(items, total, page, size));
  });

  router.patch('/users/:id', async (req, res) => {
    const actor = currentUser(req);
    const input = parse(adminUserUpdateSchema, req.body);
    const target = await User.findById(idParam(req));
    if (!target) throw notFound('That user');
    assertAccountEditable(actor, target);
    if (input.status === 'suspended' || input.role) await assertNoRealBookings(actor, target._id);
    const name = fullName(target);
    const about = { _id: target._id, email: target.email, name };

    if (input.role && input.role !== target.role) {
      if (actor.isDemo) throw forbidden("Demo accounts can't change roles.", 'DEMO_LOCKED');
      const profile = await DoctorProfile.findOne({ user: target._id });
      if (input.role === 'doctor') {
        if (!profile) {
          throw badRequest('To make someone a doctor, they need to send a doctor application first.');
        }
        profile.approvalStatus = 'approved';
        await profile.save();
      } else if (profile && profile.approvalStatus === 'approved') {
        profile.approvalStatus = 'suspended';
        await profile.save();
        await cancelUpcoming({ doctor: profile._id }, 'The doctor is no longer available.');
      }
      await audit(actor, 'user.role', `Changed ${name} from ${target.role} to ${input.role}`, about);
      target.role = input.role;
    }

    if (input.status && input.status !== target.status) {
      if (input.status === 'suspended' && target.role === 'admin') {
        throw forbidden("Admin accounts can't be suspended. Change their role first.");
      }
      target.status = input.status;
      if (input.status === 'suspended') {
        const profile = await DoctorProfile.findOne({ user: target._id }).select('_id');
        await cancelUpcoming({ patient: target._id }, 'The account was suspended.');
        if (profile) await cancelUpcoming({ doctor: profile._id }, 'The doctor is no longer available.');
      }
      await audit(
        actor,
        'user.status',
        `${input.status === 'suspended' ? 'Suspended' : 'Reactivated'} ${name}`,
        about,
      );
    }

    await target.save();
    res.status(204).end();
  });

  router.delete('/users/:id', async (req, res) => {
    const actor = currentUser(req);
    const target = await User.findById(idParam(req));
    if (!target) throw notFound('That user');
    assertAccountEditable(actor, target);
    if (target.role === 'admin') throw forbidden("Admin accounts can't be deleted. Change their role first.");
    await assertNoRealBookings(actor, target._id);
    await deleteUserAccount(target);
    // No name: the person asked, or was made, to leave.
    await audit(actor, 'user.delete', 'Deleted a user account');
    res.status(204).end();
  });

  // ---- Doctors ----

  router.get('/doctors', async (req, res) => {
    const actor = currentUser(req);
    const filter: Record<string, unknown> = { approvalStatus: { $in: ['approved', 'suspended'] } };
    const status = queryString(req, 'status');
    if (status === 'approved' || status === 'suspended') filter.approvalStatus = status;
    const q = queryString(req, 'q').replace(/^dr\.?\s+/i, '');
    if (q) filter.name = new RegExp(escapeRegex(q), 'i');

    const { page, limit: size, skip } = pageParams(req, 12);
    const visible = within(filter, (await scopeFor(actor)).doctors);
    const [doctors, total] = await Promise.all([
      DoctorProfile.find(visible)
        .sort({ featured: -1, name: 1 })
        .skip(skip)
        .limit(size)
        .populate([
          { path: 'user', select: 'email avatarUrl seeded isDemo' },
          { path: 'specialty', select: 'name' },
        ])
        .lean<
          (Omit<DoctorWithRefs, 'user'> & {
            user: { email: string; avatarUrl: string; seeded: boolean; isDemo: boolean } | null;
          })[]
        >(),
      DoctorProfile.countDocuments(visible),
    ]);
    const counts = await countBy(
      'doctor',
      doctors.map((d) => d._id),
      (await scopeFor(actor)).appointments,
    );
    const items: AdminDoctorDto[] = doctors.map((d) => ({
      id: String(d._id),
      slug: d.slug,
      name: `Dr. ${d.name}`,
      email: d.user ? emailFor(actor, d.user) : '',
      avatarUrl: d.user?.avatarUrl ?? '',
      specialty: d.specialty?.name ?? '',
      city: d.clinic.city,
      fee: d.fee,
      ratingAvg: d.ratingAvg,
      ratingCount: d.ratingCount,
      featured: d.featured,
      approvalStatus: d.approvalStatus as ApprovalStatus,
      appointmentCount: counts.get(String(d._id)) ?? 0,
    }));
    res.json(paginated(items, total, page, size));
  });

  router.patch('/doctors/:id', async (req, res) => {
    const actor = currentUser(req);
    const input = parse(adminDoctorUpdateSchema, req.body);
    const profile = await DoctorProfile.findById(idParam(req));
    if (!profile || !['approved', 'suspended'].includes(profile.approvalStatus))
      throw notFound('That doctor');
    const user = await User.findById(profile.user);
    assertDemoSafe(actor, user);
    if (input.approvalStatus === 'suspended' && user) await assertNoRealBookings(actor, user._id);
    const about = user ? { _id: user._id, email: user.email, name: profile.name } : undefined;

    if (input.featured !== undefined && input.featured !== profile.featured) {
      profile.featured = input.featured;
      await audit(
        actor,
        'doctor.feature',
        `${input.featured ? 'Featured' : 'Unfeatured'} Dr. ${profile.name}`,
        about,
      );
    }
    if (input.approvalStatus && input.approvalStatus !== profile.approvalStatus) {
      if (user?.isDemo) throw forbidden('The shared demo accounts are protected.', 'DEMO_LOCKED');
      profile.approvalStatus = input.approvalStatus;
      // A live profile needs a doctor account behind it, or nobody can answer its bookings.
      if (input.approvalStatus === 'approved' && user && user.role !== 'doctor') {
        if (user.role === 'admin') {
          throw conflict('This person is an admin now. Make them a patient first, then restore.');
        }
        user.role = 'doctor';
        await user.save();
      }
      if (input.approvalStatus === 'suspended') {
        await cancelUpcoming({ doctor: profile._id }, 'The doctor is no longer available.');
      }
      await audit(
        actor,
        'doctor.status',
        `${input.approvalStatus === 'suspended' ? 'Suspended' : 'Restored'} Dr. ${profile.name}`,
        about,
      );
    }
    await profile.save();
    res.status(204).end();
  });

  router.delete('/doctors/:id', async (req, res) => {
    const actor = currentUser(req);
    const profile = await DoctorProfile.findById(idParam(req));
    if (!profile) throw notFound('That doctor');
    const user = await User.findById(profile.user);
    if (user?.isDemo) throw forbidden('The shared demo accounts are protected.', 'DEMO_LOCKED');
    assertDemoSafe(actor, user);
    if (user) await assertNoRealBookings(actor, user._id);
    await deleteDoctorProfile(profile._id);
    if (user && user.role === 'doctor') {
      user.role = 'patient';
      await user.save();
    }
    await audit(
      actor,
      'doctor.delete',
      `Removed the doctor profile of Dr. ${profile.name}`,
      user ? { _id: user._id, email: user.email, name: profile.name } : undefined,
    );
    res.status(204).end();
  });

  // ---- Applications ----

  router.get('/applications', async (req, res) => {
    const actor = currentUser(req);
    const status = queryString(req, 'status') === 'rejected' ? 'rejected' : 'pending';
    const { page, limit: size, skip } = pageParams(req, 10);
    const filter = within({ approvalStatus: status }, (await scopeFor(actor)).doctors);
    const [profiles, total] = await Promise.all([
      DoctorProfile.find(filter)
        .sort({ submittedAt: -1 })
        .skip(skip)
        .limit(size)
        .populate(DOCTOR_POPULATE)
        .lean<DoctorWithRefs[]>(),
      DoctorProfile.countDocuments(filter),
    ]);
    const users = await User.find({ _id: { $in: profiles.map((p) => p.user?._id) } }).lean();
    const items: AdminApplicationDto[] = profiles.map((p) => {
      const user = users.find((u) => String(u._id) === String(p.user?._id));
      return {
        ...toApplication(p),
        applicant: {
          id: user ? String(user._id) : '',
          name: user ? fullName(user) : p.name,
          email: user ? emailFor(actor, user) : '',
          avatarUrl: user?.avatarUrl ?? '',
          isDemo: user?.isDemo ?? false,
        },
      };
    });
    res.json(paginated(items, total, page, size));
  });

  router.post('/applications/:id/approve', async (req, res) => {
    const actor = currentUser(req);
    const { profile, applicant } = await loadApplication(idParam(req));
    if (applicant.isDemo) {
      throw forbidden("Demo accounts keep their role, so this application can't be approved.", 'DEMO_LOCKED');
    }
    assertDemoSafe(actor, applicant);
    profile.approvalStatus = 'approved';
    profile.rejectionReason = '';
    await profile.save();
    applicant.role = 'doctor';
    await applicant.save();
    await notify(applicant._id, {
      type: 'application_approved',
      title: "You're approved",
      body: 'Your doctor profile is now live. Set your weekly hours so patients can book you.',
      link: '/app/availability',
    });
    const name = fullName(applicant);
    await audit(actor, 'application.approve', `Approved the application of ${name}`, {
      _id: applicant._id,
      email: applicant.email,
      name,
    });
    res.status(204).end();
  });

  router.post('/applications/:id/reject', async (req, res) => {
    const actor = currentUser(req);
    const { reason } = parse(reasonSchema, req.body);
    const { profile, applicant } = await loadApplication(idParam(req));
    assertDemoSafe(actor, applicant);
    profile.approvalStatus = 'rejected';
    profile.rejectionReason = reason;
    await profile.save();
    await notify(applicant._id, {
      type: 'application_rejected',
      title: 'Application not approved',
      body: `Your doctor application was not approved: ${reason}`,
      link: '/app/apply',
    });
    const name = fullName(applicant);
    await audit(actor, 'application.reject', `Rejected the application of ${name}: ${reason}`, {
      _id: applicant._id,
      email: applicant.email,
      name,
    });
    res.status(204).end();
  });

  // ---- Appointments (status changes use the /appointments/:id actions) ----

  router.get('/appointments', async (req, res) => {
    const filter: Record<string, unknown> = {};
    const status = queryString(req, 'status');
    if ((APPOINTMENT_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const q = queryString(req, 'q').replace(/^dr\.?\s+/i, '');
    if (q) {
      const words = q.split(/\s+/).map((w) => new RegExp(escapeRegex(w), 'i'));
      const [patients, doctors] = await Promise.all([
        User.find({ $and: words.map((w) => ({ $or: [{ firstName: w }, { lastName: w }] })) })
          .select('_id')
          .lean(),
        DoctorProfile.find({ name: new RegExp(escapeRegex(q), 'i') })
          .select('_id')
          .lean(),
      ]);
      filter.$or = [
        { patient: { $in: patients.map((p) => p._id) } },
        { doctor: { $in: doctors.map((d) => d._id) } },
      ];
    }
    const date = queryString(req, 'date');
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      filter.start = { $gte: fromIst(date), $lt: fromIst(addDaysToKey(date, 1)) };
    }
    const { page, limit: size, skip } = pageParams(req, 12);
    const scope = await scopeFor(currentUser(req));
    const [items, total] = await Promise.all([
      toAppointmentDtos(filter, 'admin', currentUser(req), { sort: -1, skip, limit: size }),
      Appointment.countDocuments(within(filter, scope.appointments)),
    ]);
    res.json(paginated(items, total, page, size));
  });

  // ---- Specialties ----

  /** Ids of specialties that can't be deleted because a profile or application uses them. */
  router.get('/specialties/in-use', async (_req, res) => {
    const ids = await DoctorProfile.distinct('specialty');
    res.json({ ids: ids.map(String) });
  });

  router.post('/specialties', async (req, res) => {
    const actor = currentUser(req);
    const input = parse(specialtySchema, req.body);
    try {
      await Specialty.create({ ...input, slug: slugify(input.name), seeded: actor.isDemo });
    } catch (error) {
      if (isDuplicateKeyError(error)) throw conflict('A specialty with that name already exists.');
      throw error;
    }
    await audit(actor, 'specialty.create', `Added the specialty ${input.name}`);
    res.status(201).json({ ok: true });
  });

  router.patch('/specialties/:id', async (req, res) => {
    const actor = currentUser(req);
    const input = parse(specialtySchema, req.body);
    const specialty = await Specialty.findById(idParam(req));
    if (!specialty) throw notFound('That specialty');
    assertDemoSafe(actor, specialty);
    specialty.set(input);
    try {
      await specialty.save();
    } catch (error) {
      if (isDuplicateKeyError(error)) throw conflict('A specialty with that name already exists.');
      throw error;
    }
    await audit(actor, 'specialty.update', `Edited the specialty ${input.name}`);
    res.status(204).end();
  });

  router.delete('/specialties/:id', async (req, res) => {
    const actor = currentUser(req);
    const specialty = await Specialty.findById(idParam(req));
    if (!specialty) throw notFound('That specialty');
    assertDemoSafe(actor, specialty);
    if (await DoctorProfile.exists({ specialty: specialty._id })) {
      throw conflict("Doctors are listed under this specialty, so it can't be deleted.", 'IN_USE');
    }
    await specialty.deleteOne();
    await audit(actor, 'specialty.delete', `Deleted the specialty ${specialty.name}`);
    res.status(204).end();
  });

  // ---- Reviews ----

  router.get('/reviews', async (req, res) => {
    const filter: Record<string, unknown> = {};
    const show = queryString(req, 'show');
    if (show === 'hidden') filter.hidden = true;
    if (show === 'visible') filter.hidden = false;
    const rating = Number(queryString(req, 'rating'));
    if (rating >= 1 && rating <= 5) filter.rating = rating;
    const { page, limit: size, skip } = pageParams(req, 10);
    const visible = within(filter, (await scopeFor(currentUser(req))).reviews);
    const [reviews, total] = await Promise.all([
      Review.find(visible)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(size)
        .populate(REVIEW_POPULATE)
        .lean<ReviewWithRefs[]>(),
      Review.countDocuments(visible),
    ]);
    res.json(paginated(reviews.map(toReview), total, page, size));
  });

  router.patch('/reviews/:id', async (req, res) => {
    const actor = currentUser(req);
    const { hidden } = parse(z.object({ hidden: z.boolean() }), req.body);
    const review = await Review.findById(idParam(req));
    if (!review) throw notFound('That review');
    const author = await User.findById(review.patient);
    assertDemoSafe(actor, author);
    review.hidden = hidden;
    await review.save();
    await recomputeRating(review.doctor);
    await audit(
      actor,
      'review.visibility',
      `${hidden ? 'Hid' : 'Restored'} a review by ${author ? fullName(author) : 'a former patient'}`,
      author ? { _id: author._id, email: author.email, name: fullName(author) } : undefined,
    );
    res.status(204).end();
  });

  // ---- Contact messages ----

  router.get('/messages', async (req, res) => {
    const actor = currentUser(req);
    const { page, limit: size, skip } = pageParams(req, 10);
    const filter = within(
      queryString(req, 'show') === 'unread' ? { read: false } : {},
      (await scopeFor(actor)).messages,
    );
    const [messages, total] = await Promise.all([
      ContactMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(size).lean(),
      ContactMessage.countDocuments(filter),
    ]);
    const items: ContactMessageDto[] = messages.map((m) => ({
      id: String(m._id),
      name: m.name,
      email: emailFor(actor, m),
      subject: m.subject,
      message: m.message,
      read: m.read,
      createdAt: m.createdAt.toISOString(),
    }));
    res.json(paginated(items, total, page, size));
  });

  router.patch('/messages/:id', async (req, res) => {
    const { read } = parse(z.object({ read: z.boolean() }), req.body);
    const message = await ContactMessage.findById(idParam(req));
    if (!message) throw notFound('That message');
    assertDemoSafe(currentUser(req), message);
    message.read = read;
    await message.save();
    res.status(204).end();
  });

  router.delete('/messages/:id', async (req, res) => {
    const actor = currentUser(req);
    const message = await ContactMessage.findById(idParam(req));
    if (!message) throw notFound('That message');
    assertDemoSafe(actor, message);
    await message.deleteOne();
    await audit(actor, 'message.delete', `Deleted a message from ${message.name}`, {
      _id: message.sender,
      email: message.email,
      name: message.name,
    });
    res.status(204).end();
  });

  // ---- Audit log and demo data ----

  router.get('/audit-log', async (req, res) => {
    const { page, limit: size, skip } = pageParams(req, 20);
    const visible = (await scopeFor(currentUser(req))).auditLog;
    const [entries, total] = await Promise.all([
      AuditLog.find(visible).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(size).lean(),
      AuditLog.countDocuments(visible),
    ]);
    const items: AuditLogDto[] = entries.map((e) => ({
      id: String(e._id),
      actorName: e.actorName,
      action: e.action,
      summary: e.summary,
      createdAt: e.createdAt.toISOString(),
    }));
    res.json(paginated(items, total, page, size));
  });

  router.post(
    '/demo-reset',
    limit(3, 10, 'The demo data was just reset. Please wait a few minutes.'),
    async (req, res) => {
      await resetDemoData();
      await audit(currentUser(req), 'demo.reset', 'Reset the demo data');
      res.status(204).end();
    },
  );

  return router;
}
