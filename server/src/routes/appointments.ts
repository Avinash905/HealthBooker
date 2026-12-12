import {
  ACTIVE_STATUSES,
  APPOINTMENT_STATUSES,
  bookingSchema,
  CANCEL_CUTOFF_HOURS,
  notesSchema,
  paymentSchema,
  reasonSchema,
  rescheduleSchema,
  reviewSchema,
  type AppointmentActions,
} from '@healthbooker/shared';
import { Router, type Request } from 'express';
import { createEvent, type DateArray } from 'ics';
import { badRequest, conflict, forbidden, isDuplicateKeyError, notFound, parse } from '../errors';
import { currentUser, idParam, requireAuth } from '../middleware';
import { Appointment, DoctorProfile, Review, User, type AppointmentDoc, type ObjectId } from '../models';
import {
  appointmentDto,
  assertSlotBookable,
  confirmsItself,
  loadForUser,
  newMeetingUrl,
  saveOrExplain,
  toAppointmentDtos,
  translateSlotError,
} from '../services/appointments';
import {
  audit,
  formatWhen,
  notify,
  pageParams,
  paginated,
  queryString,
  recomputeRating,
} from '../services/common';
import { assertDemoSafe, isDemoContent, scopeFor, within } from '../services/guards';
import { appointmentActions, fullName, publicPatientName } from '../services/serializers';

const NOT_ALLOWED: Record<keyof AppointmentActions, string> = {
  canCancel: `Appointments can be cancelled up to ${CANCEL_CUTOFF_HOURS} hours before they start, while still pending or confirmed.`,
  canReschedule: `Appointments can be moved up to ${CANCEL_CUTOFF_HOURS} hours before they start.`,
  canConfirm: 'Only an upcoming pending request can be accepted.',
  canDecline: 'Only a pending request can be declined.',
  canComplete: 'A visit can be completed once it is confirmed and its start time has passed.',
  canNoShow: 'A visit can be marked as missed once it is confirmed and its start time has passed.',
  canEditNotes: 'Notes can be added once the visit has started.',
  canReview: 'You can review a visit once it is completed, one time.',
  canPay: 'This appointment has no payment due.',
};

const ADMIN_VERBS: Partial<Record<keyof AppointmentActions, string>> = {
  canCancel: 'Cancelled',
  canConfirm: 'Confirmed',
  canComplete: 'Completed',
  canNoShow: 'Marked as missed',
};

/** When an administrator acts on a visit, the doctor hears about it too. */
async function tellDoctor(
  appointment: AppointmentDoc,
  doctor: { user: ObjectId } | null,
  type: 'confirmed' | 'completed' | 'no_show',
  title: string,
) {
  if (!doctor) return;
  const patient = await User.findById(appointment.patient).select('firstName lastName email seeded isDemo');
  if (!patient) return;
  const verb = { confirmed: 'confirmed', completed: 'completed', no_show: 'marked as missed' }[type];
  await notify(
    doctor.user,
    {
      type,
      title,
      body: `An administrator ${verb} the visit with ${fullName(patient)} on ${formatWhen(appointment.start)}.`,
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    },
    patient,
  );
}

/** Loads the appointment in the URL and checks the signed-in user may perform `action` on it. */
async function authorize(req: Request, action: keyof AppointmentActions) {
  const user = currentUser(req);
  const loaded = await loadForUser(idParam(req), user);
  const actions = appointmentActions(loaded.appointment, loaded.viewer, false);
  if (!actions[action]) {
    // Right action, wrong person is a 403; right person, wrong moment is a 409.
    const everAllowed = {
      patient: ['canCancel', 'canReschedule', 'canPay', 'canReview'],
      doctor: ['canCancel', 'canConfirm', 'canDecline', 'canComplete', 'canNoShow', 'canEditNotes'],
      admin: ['canCancel', 'canConfirm', 'canComplete', 'canNoShow'],
    }[loaded.viewer];
    throw everAllowed.includes(action) ? conflict(NOT_ALLOWED[action], 'NOT_ALLOWED') : forbidden();
  }
  if (loaded.viewer === 'admin') {
    const patient = await User.findById(loaded.appointment.patient).select(
      'firstName lastName email seeded isDemo',
    );
    assertDemoSafe(user, patient);
    await audit(
      user,
      'appointment.update',
      `${ADMIN_VERBS[action] ?? 'Updated'} the appointment of ${patient ? fullName(patient) : 'a former patient'}`,
      patient ? { _id: patient._id, email: patient.email, name: fullName(patient) } : undefined,
    );
  }
  return { ...loaded, user };
}

export function appointmentsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.post('/', async (req, res) => {
    const user = currentUser(req);
    if (user.role === 'admin') throw forbidden('Admin accounts manage the platform and cannot book visits.');
    const input = parse(bookingSchema, req.body);

    const doctor = await DoctorProfile.findOne({ _id: input.doctorId, approvalStatus: 'approved' });
    const doctorUser = doctor && (await User.findById(doctor.user).select('status seeded isDemo').lean());
    if (!doctor || doctorUser?.status !== 'active') throw notFound('That doctor');
    if (user.isDemo && !isDemoContent(doctorUser)) {
      throw forbidden('The demo account can only book demo doctors.', 'DEMO_LOCKED');
    }
    if (String(doctor.user) === user.id) {
      throw badRequest("You can't book an appointment with yourself.", 'OWN_BOOKING');
    }
    if (!doctor.modes.includes(input.mode)) {
      throw badRequest("This doctor doesn't offer that visit type.", 'MODE_UNAVAILABLE');
    }
    const start = new Date(input.start);
    const end = await assertSlotBookable(doctor, user._id, start);

    const confirmed = confirmsItself(doctorUser, user);
    const appointment = await Appointment.create({
      status: confirmed ? 'confirmed' : 'pending',
      meetingUrl: confirmed && input.mode === 'video' ? newMeetingUrl() : '',
      patient: user._id,
      doctor: doctor._id,
      start,
      end,
      mode: input.mode,
      reason: input.reason,
      paymentStatus: input.paymentStatus,
      fee: doctor.fee,
    }).catch(translateSlotError);

    // Notify only after the booking is safely stored.
    const link = `/app/appointments/${appointment.id}`;
    await Promise.all([
      notify(
        doctor.user,
        {
          type: 'booking',
          title: 'New appointment request',
          body: `${fullName(user)} asked for ${formatWhen(start)}.`,
          link,
          appointment: appointment._id,
        },
        user,
      ),
      notify(
        user._id,
        confirmed
          ? {
              type: 'confirmed',
              title: 'Appointment confirmed',
              body: `Dr. ${doctor.name} confirmed your visit on ${formatWhen(start)}.`,
              link,
              appointment: appointment._id,
            }
          : {
              type: 'booking',
              title: 'Request sent',
              body: `Dr. ${doctor.name} will confirm your visit on ${formatWhen(start)}.`,
              link,
              appointment: appointment._id,
            },
      ),
    ]);
    res.status(201).json({ appointment: await appointmentDto(appointment._id, 'patient', user) });
  });

  router.get('/', async (req, res) => {
    const user = currentUser(req);
    const requested = queryString(req, 'as');
    const asDoctor = user.role === 'doctor' && requested !== 'patient';
    const now = new Date();

    const filter: Record<string, unknown> = {};
    if (asDoctor) {
      const profile = await DoctorProfile.findOne({ user: user._id }).select('_id').lean();
      filter.doctor = profile?._id ?? null;
    } else {
      filter.patient = user._id;
    }

    const tab = queryString(req, 'tab');
    if (tab === 'upcoming') Object.assign(filter, { status: { $in: ACTIVE_STATUSES }, end: { $gte: now } });
    else if (tab === 'past') {
      filter.$or = [
        { status: { $in: ['completed', 'no_show', 'expired'] } },
        { status: { $in: ACTIVE_STATUSES }, end: { $lt: now } },
      ];
    } else if (tab === 'cancelled') filter.status = { $in: ['cancelled', 'declined'] };

    const status = queryString(req, 'status');
    if ((APPOINTMENT_STATUSES as readonly string[]).includes(status)) filter.status = status;

    const { page, limit, skip } = pageParams(req, 10);
    const counted = asDoctor ? within(filter, (await scopeFor(user)).appointments) : filter;
    const [items, total] = await Promise.all([
      toAppointmentDtos(filter, asDoctor ? 'doctor' : 'patient', user, {
        sort: tab === 'upcoming' ? 1 : -1,
        skip,
        limit,
      }),
      Appointment.countDocuments(counted),
    ]);
    res.json(paginated(items, total, page, limit));
  });

  router.get('/:id', async (req, res) => {
    const user = currentUser(req);
    const { appointment, viewer } = await loadForUser(idParam(req), user);
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.post('/:id/cancel', async (req, res) => {
    const { reason } = parse(reasonSchema, req.body);
    const { appointment, doctor, viewer, user } = await authorize(req, 'canCancel');
    appointment.set({ status: 'cancelled', cancelReason: reason, cancelledBy: viewer, meetingUrl: '' });
    await appointment.save();

    const when = formatWhen(appointment.start);
    const link = `/app/appointments/${appointment.id}`;
    const common = {
      type: 'cancelled' as const,
      title: 'Appointment cancelled',
      link,
      appointment: appointment._id,
    };
    if (viewer !== 'patient') {
      const by = viewer === 'doctor' ? `Dr. ${doctor?.name}` : 'An administrator';
      await notify(appointment.patient, {
        ...common,
        body: `${by} cancelled your visit on ${when}: ${reason}`,
      });
    }
    if (viewer !== 'doctor' && doctor) {
      const patient = await User.findById(appointment.patient).select(
        'firstName lastName email seeded isDemo',
      );
      const body =
        viewer === 'patient' && patient
          ? `${fullName(patient)} cancelled the visit on ${when}: ${reason}`
          : `An administrator cancelled the visit with ${patient ? fullName(patient) : 'a patient'} on ${when}: ${reason}`;
      await notify(doctor.user, { ...common, body }, patient ?? undefined);
    }
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.post('/:id/reschedule', async (req, res) => {
    const input = parse(rescheduleSchema, req.body);
    const { appointment, viewer, user } = await authorize(req, 'canReschedule');
    const doctor = await DoctorProfile.findOne({ _id: appointment.doctor, approvalStatus: 'approved' });
    if (!doctor) throw notFound('That doctor');

    const start = new Date(input.start);
    if (start.getTime() === appointment.start.getTime()) {
      throw badRequest('That is the time you already have. Pick a different slot.', 'SAME_SLOT');
    }
    const end = await assertSlotBookable(doctor, user._id, start, appointment.id);
    const previous = appointment.start;
    const doctorUser = await User.findById(doctor.user).select('seeded isDemo').lean();
    const confirmed = confirmsItself(doctorUser ?? {}, user);
    // The doctor has to accept the new time, and any old video link stops working.
    appointment.set({
      start,
      end,
      status: confirmed ? 'confirmed' : 'pending',
      meetingUrl: confirmed && appointment.mode === 'video' ? newMeetingUrl() : '',
    });
    await saveOrExplain(appointment);

    const link = `/app/appointments/${appointment.id}`;
    await notify(
      doctor.user,
      {
        type: 'rescheduled',
        title: 'Appointment moved',
        body: `${fullName(user)} moved their visit from ${formatWhen(previous)} to ${formatWhen(start)}. Please confirm.`,
        link,
        appointment: appointment._id,
      },
      user,
    );
    if (confirmed) {
      await notify(user._id, {
        type: 'confirmed',
        title: 'New time confirmed',
        body: `Dr. ${doctor.name} confirmed your visit on ${formatWhen(start)}.`,
        link,
        appointment: appointment._id,
      });
    }
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.post('/:id/confirm', async (req, res) => {
    const { appointment, doctor, viewer, user } = await authorize(req, 'canConfirm');
    appointment.status = 'confirmed';
    if (appointment.mode === 'video') appointment.meetingUrl = newMeetingUrl();
    await appointment.save();
    if (viewer === 'admin') await tellDoctor(appointment, doctor, 'confirmed', 'Appointment confirmed');
    await notify(appointment.patient, {
      type: 'confirmed',
      title: 'Appointment confirmed',
      body: `Dr. ${doctor?.name} confirmed your visit on ${formatWhen(appointment.start)}.`,
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    });
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.post('/:id/decline', async (req, res) => {
    const { reason } = parse(reasonSchema, req.body);
    const { appointment, doctor, viewer, user } = await authorize(req, 'canDecline');
    appointment.set({ status: 'declined', cancelReason: reason, cancelledBy: viewer });
    await appointment.save();
    await notify(appointment.patient, {
      type: 'declined',
      title: 'Appointment declined',
      body: `Dr. ${doctor?.name} couldn't take your visit on ${formatWhen(appointment.start)}: ${reason}`,
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    });
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.post('/:id/complete', async (req, res) => {
    const { appointment, doctor, viewer, user } = await authorize(req, 'canComplete');
    appointment.set({ status: 'completed', meetingUrl: '' });
    await appointment.save();
    if (viewer === 'admin') await tellDoctor(appointment, doctor, 'completed', 'Visit completed');
    // Always sent to the patient, naming the doctor, whoever pressed the button.
    await notify(appointment.patient, {
      type: 'completed',
      title: 'Visit completed',
      body: `Your visit with Dr. ${doctor?.name} on ${formatWhen(appointment.start)} is complete. How did it go?`,
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    });
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.post('/:id/no-show', async (req, res) => {
    const { appointment, doctor, viewer, user } = await authorize(req, 'canNoShow');
    appointment.set({ status: 'no_show', meetingUrl: '' });
    await appointment.save();
    if (viewer === 'admin') await tellDoctor(appointment, doctor, 'no_show', 'Visit marked as missed');
    await notify(appointment.patient, {
      type: 'no_show',
      title: 'Visit marked as missed',
      body: `Your visit with Dr. ${doctor?.name} on ${formatWhen(appointment.start)} was marked as missed.`,
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    });
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.put('/:id/notes', async (req, res) => {
    const input = parse(notesSchema, req.body);
    const { appointment, doctor, viewer, user } = await authorize(req, 'canEditNotes');
    appointment.set({ notes: input.notes, prescription: input.prescription });
    await appointment.save();
    await notify(appointment.patient, {
      type: 'completed',
      title: 'Visit notes added',
      body: `Dr. ${doctor?.name} added notes for your visit on ${formatWhen(appointment.start)}.`,
      link: `/app/appointments/${appointment.id}`,
      appointment: appointment._id,
    });
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  /** Mock payment: no gateway, it only records the choice. */
  router.post('/:id/payment', async (req, res) => {
    const { paymentStatus } = parse(paymentSchema, req.body);
    const { appointment, viewer, user } = await authorize(req, 'canPay');
    appointment.paymentStatus = paymentStatus;
    await appointment.save();
    res.json({ appointment: await appointmentDto(appointment._id, viewer, user) });
  });

  router.get('/:id/calendar.ics', async (req, res) => {
    const user = currentUser(req);
    const { appointment, doctor, viewer } = await loadForUser(idParam(req), user);
    const dto = await appointmentDto(appointment._id, viewer, user);
    const utc = (d: Date): DateArray => [
      d.getUTCFullYear(),
      d.getUTCMonth() + 1,
      d.getUTCDate(),
      d.getUTCHours(),
      d.getUTCMinutes(),
    ];
    const withWhom = viewer === 'doctor' ? dto.patient.name : `Dr. ${doctor?.name}`;
    const { error, value } = createEvent({
      uid: `${appointment.id}@healthbooker`,
      productId: 'HealthBooker',
      title: `Appointment with ${withWhom}`,
      start: utc(appointment.start),
      startInputType: 'utc',
      end: utc(appointment.end),
      endInputType: 'utc',
      location:
        appointment.mode === 'video'
          ? 'Video visit (join from HealthBooker)'
          : `${dto.doctor.clinic.name}, ${dto.doctor.clinic.address}, ${dto.doctor.clinic.city}`,
      description: `Reason: ${appointment.reason}`,
      status: appointment.status === 'confirmed' ? 'CONFIRMED' : 'TENTATIVE',
    });
    if (error || !value) throw error ?? new Error('Could not build the calendar file');
    res
      .type('text/calendar')
      .set('Content-Disposition', `attachment; filename="appointment-${appointment.id}.ics"`)
      .send(value);
  });

  return router;
}

export function reviewsRouter() {
  const router = Router();

  router.post('/', requireAuth, async (req, res) => {
    const user = currentUser(req);
    const input = parse(reviewSchema, req.body);
    const appointment = await Appointment.findOne({ _id: input.appointmentId, patient: user._id });
    if (!appointment) throw notFound('That appointment');
    if (appointment.status !== 'completed') {
      throw conflict('You can review a visit once it is completed.', 'NOT_ALLOWED');
    }
    try {
      await Review.create({
        appointment: appointment._id,
        patient: user._id,
        doctor: appointment.doctor,
        rating: input.rating,
        comment: input.comment,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) throw conflict('You already reviewed this visit.', 'ALREADY_REVIEWED');
      throw error;
    }
    await recomputeRating(appointment.doctor);
    const doctor = await DoctorProfile.findById(appointment.doctor).select('user').lean();
    if (doctor) {
      await notify(
        doctor.user,
        {
          type: 'review',
          title: `New ${input.rating}-star review`,
          body: `${publicPatientName(user)} wrote: "${input.comment.slice(0, 120)}"`,
          link: '/app/reviews',
          appointment: appointment._id,
        },
        user,
      );
    }
    res.status(201).json({ ok: true });
  });

  return router;
}
