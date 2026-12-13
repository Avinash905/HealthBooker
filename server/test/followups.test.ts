import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import {
  Appointment,
  ContactMessage,
  DoctorProfile,
  Notification,
  Specialty,
  User,
  type ObjectId,
} from '../src/models';
import { resetDemoData } from '../src/seed/seed';
import { sweepAppointments } from '../src/services/appointments';
import {
  anonymous,
  createDoctor,
  createUser,
  hoursFromNow,
  makeAppointment,
  signedIn,
  slotAt,
  useDatabase,
} from './helpers';

useDatabase();

const demo = { isDemo: true, seeded: true, authProvider: 'demo', googleId: undefined };
const message = (email: string) => ({
  name: 'Zubin Qatester',
  email,
  subject: 'About my visit',
  message: 'Please call me about my visit.',
});

describe('visits to made-up doctors that are over', () => {
  async function world() {
    const made = await createDoctor({ seeded: true }, { seeded: true });
    const real = await createDoctor();
    const patient = await createUser();
    const demoPatient = await createUser(demo);
    const unattended = await makeAppointment(patient._id, made.doctor._id, hoursFromNow(-2), {
      mode: 'video',
      meetingUrl: 'https://meet.jit.si/healthbooker-test',
    });
    return { made, real, patient, demoPatient, unattended };
  }
  const completedNotices = (user: ObjectId) =>
    Notification.countDocuments({ user, type: 'completed', title: 'Visit completed' });

  it('completes a real patient’s visit once, however many requests notice it', async () => {
    const { patient, unattended } = await world();
    await Promise.all([sweepAppointments(), sweepAppointments(), sweepAppointments()]);

    const after = await Appointment.findById(unattended._id);
    expect(after).toMatchObject({ status: 'completed', meetingUrl: '' });
    expect(await completedNotices(patient._id)).toBe(1);
    const review = await (
      await signedIn(patient)
    )
      .post('/api/v1/reviews')
      .send({ appointmentId: unattended.id, rating: 5, comment: 'Very helpful.' });
    expect(review.status).toBe(201);
  });

  it('happens on the patient’s next request, with no timer', async () => {
    const { patient, unattended } = await world();
    const res = await (await signedIn(patient)).get(`/api/v1/appointments/${unattended.id}`);
    expect(res.body.appointment).toMatchObject({ status: 'completed', actions: { canReview: true } });
  });

  it('leaves real doctors, demo patients and visits still going on alone', async () => {
    const { made, real, patient, demoPatient } = await world();
    const others = [
      await makeAppointment(patient._id, real.doctor._id, hoursFromNow(-4)),
      await makeAppointment(demoPatient._id, made.doctor._id, hoursFromNow(-6)),
      // Started, not yet finished.
      await makeAppointment(patient._id, made.doctor._id, hoursFromNow(-0.25)),
    ];
    await sweepAppointments();
    for (const a of others) expect((await Appointment.findById(a._id))?.status).toBe('confirmed');
  });
});

describe('expired requests', () => {
  it('tells the patient once and gives a test payment back', async () => {
    const patient = await createUser();
    const { doctor } = await createDoctor();
    const paid = await makeAppointment(patient._id, doctor._id, hoursFromNow(-2), {
      status: 'pending',
      paymentStatus: 'paid_test',
    });
    const unpaid = await makeAppointment(patient._id, doctor._id, hoursFromNow(-4), { status: 'pending' });

    await Promise.all([sweepAppointments(), sweepAppointments()]);

    const notes = await Notification.find({ user: patient._id }).lean();
    expect(notes.map((n) => n.title)).toEqual(['Request expired', 'Request expired']);
    expect(notes.filter((n) => n.body.includes('refunded'))).toHaveLength(1);
    expect((await Appointment.findById(paid._id))?.paymentStatus).toBe('refunded_test');
    expect((await Appointment.findById(unpaid._id))?.paymentStatus).toBe('pay_at_clinic');
  });

  it('never lets a visitor claim a refund themselves', async () => {
    const patient = await createUser();
    const { doctor } = await createDoctor();
    const res = await (await signedIn(patient)).post('/api/v1/appointments').send({
      doctorId: doctor.id,
      start: slotAt(2).toISOString(),
      mode: 'clinic',
      reason: 'Check',
      paymentStatus: 'refunded_test',
    });
    expect(res.status).toBe(400);
  });
});

describe('test payments on visits that are called off', () => {
  async function world() {
    const patient = await createUser();
    const { account, doctor } = await createDoctor();
    const admin = await createUser({ role: 'admin' });
    const paid = (start: Date, status = 'confirmed') =>
      makeAppointment(patient._id, doctor._id, start, { status, paymentStatus: 'paid_test' });
    return { patient, account, doctor, admin, paid };
  }
  type World = Awaited<ReturnType<typeof world>>;
  const payment = async (id: unknown) => (await Appointment.findById(id))?.paymentStatus;
  const why = { reason: 'Cannot make it' };

  const callOffs: [string, string, (w: World, id: string) => Promise<{ status: number }>][] = [
    [
      'the patient cancels',
      'confirmed',
      async (w, id) => (await signedIn(w.patient)).post(`/api/v1/appointments/${id}/cancel`).send(why),
    ],
    [
      'the doctor cancels',
      'confirmed',
      async (w, id) => (await signedIn(w.account)).post(`/api/v1/appointments/${id}/cancel`).send(why),
    ],
    [
      'the doctor declines',
      'pending',
      async (w, id) => (await signedIn(w.account)).post(`/api/v1/appointments/${id}/decline`).send(why),
    ],
    [
      'an admin cancels',
      'confirmed',
      async (w, id) => (await signedIn(w.admin)).post(`/api/v1/appointments/${id}/cancel`).send(why),
    ],
    [
      'an admin suspends the doctor',
      'confirmed',
      async (w) =>
        (await signedIn(w.admin))
          .patch(`/api/v1/admin/doctors/${w.doctor.id}`)
          .send({ approvalStatus: 'suspended' }),
    ],
    [
      'an admin suspends the doctor’s account',
      'confirmed',
      async (w) =>
        (await signedIn(w.admin)).patch(`/api/v1/admin/users/${w.account.id}`).send({ status: 'suspended' }),
    ],
    [
      'an admin suspends the patient’s account',
      'pending',
      async (w) =>
        (await signedIn(w.admin)).patch(`/api/v1/admin/users/${w.patient.id}`).send({ status: 'suspended' }),
    ],
    [
      'an admin takes the doctor role away',
      'confirmed',
      async (w) =>
        (await signedIn(w.admin)).patch(`/api/v1/admin/users/${w.account.id}`).send({ role: 'patient' }),
    ],
  ];

  it.each(callOffs)('is refunded when %s', async (_label, status, callOff) => {
    const w = await world();
    const visit = await w.paid(slotAt(3), status);
    expect((await callOff(w, visit.id)).status).toBeLessThan(300);
    expect((await Appointment.findById(visit._id))?.status).toMatch(/^(cancelled|declined)$/);
    expect(await payment(visit._id)).toBe('refunded_test');
  });

  it.each([
    ['the doctor profile', (w: World) => `/api/v1/admin/doctors/${w.doctor.id}`],
    ['the doctor’s account', (w: World) => `/api/v1/admin/users/${w.account.id}`],
  ])('is mentioned in the notice when an admin deletes %s', async (_label, url) => {
    const w = await world();
    await w.paid(slotAt(3));
    expect((await (await signedIn(w.admin)).delete(url(w))).status).toBe(204);
    const note = await Notification.findOne({ user: w.patient._id, type: 'cancelled' });
    expect(note?.body).toContain('Your test payment was refunded.');
  });

  it('stays paid through a move, a completed visit and a no-show', async () => {
    const w = await world();
    const moved = await w.paid(slotAt(3));
    const done = await w.paid(hoursFromNow(-3));
    const missed = await w.paid(hoursFromNow(-5));
    const res = await (
      await signedIn(w.patient)
    )
      .post(`/api/v1/appointments/${moved.id}/reschedule`)
      .send({ start: slotAt(4, '11:00').toISOString() });
    expect(res.status).toBe(200);
    const doctor = await signedIn(w.account);
    expect((await doctor.post(`/api/v1/appointments/${done.id}/complete`)).status).toBe(200);
    expect((await doctor.post(`/api/v1/appointments/${missed.id}/no-show`)).status).toBe(200);
    for (const visit of [moved, done, missed]) expect(await payment(visit._id)).toBe('paid_test');
  });

  it('leaves an unpaid visit unpaid', async () => {
    const w = await world();
    const visit = await makeAppointment(w.patient._id, w.doctor._id, slotAt(3));
    await (await signedIn(w.patient)).post(`/api/v1/appointments/${visit.id}/cancel`).send(why);
    expect(await payment(visit._id)).toBe('pay_at_clinic');
  });

  it('is already true of the demo data', async () => {
    await resetDemoData();
    const off = ['cancelled', 'declined', 'expired'] as const;
    const calledOff = { status: { $in: [...off] } };
    expect(await Appointment.countDocuments({ ...calledOff, paymentStatus: 'paid_test' })).toBe(0);
    expect(
      await Appointment.countDocuments({ ...calledOff, paymentStatus: 'refunded_test' }),
    ).toBeGreaterThan(0);
    const elsewhere = { status: { $nin: [...off] }, paymentStatus: 'refunded_test' as const };
    expect(await Appointment.countDocuments(elsewhere)).toBe(0);
  });
});

describe('deleting an account', () => {
  it('removes contact messages sent with the address typed in any letter case', async () => {
    const real = await createUser({ email: 'zubin.q+visit@qa-test.example' });
    await anonymous().post('/api/v1/contact').send(message('Zubin.Q+Visit@QA-Test.example'));
    // The "+" and "." must be read literally: these belong to other people.
    await anonymous().post('/api/v1/contact').send(message('zubin.qqvisit@qa-test.example'));
    await anonymous().post('/api/v1/contact').send(message('zubinxq+visit@qa-test.example'));

    expect((await (await signedIn(real)).delete('/api/v1/me')).status).toBe(204);

    const left = (await ContactMessage.find().lean()).map((m) => m.email).sort();
    expect(left).toEqual(['zubin.qqvisit@qa-test.example', 'zubinxq+visit@qa-test.example']);
  });
});

describe('the demo admin’s counts', () => {
  it('leaves real bookings out of a doctor’s appointment count', async () => {
    const { doctor } = await createDoctor({ seeded: true }, { seeded: true });
    const demoAdmin = await createUser({ ...demo, role: 'admin' });
    const demoPatient = await createUser(demo);
    const real = await createUser();
    await makeAppointment(demoPatient._id, doctor._id, slotAt(2));
    await makeAppointment(real._id, doctor._id, slotAt(3));

    const count = async (viewer: typeof demoAdmin) =>
      (await (await signedIn(viewer)).get('/api/v1/admin/doctors')).body.items[0].appointmentCount;
    expect(await count(demoAdmin)).toBe(1);
    expect(await count(await createUser({ role: 'admin' }))).toBe(2);
  });
});

describe('the demo reset and specialties', () => {
  it('keeps a specialty a real doctor uses, even one a demo account added', async () => {
    await resetDemoData();
    const added = await Specialty.create({
      name: 'Sleep Medicine',
      slug: 'sleep-medicine',
      description: 'Sleep problems.',
      seeded: true,
    });
    const unused = await Specialty.create({
      name: 'Unused',
      slug: 'unused',
      description: 'Nobody picked this.',
      seeded: true,
    });
    // One real doctor under the added specialty, and one under a seeded one.
    const own = await createDoctor({ specialty: added._id });
    const cardiology = (await Specialty.findOne({ slug: 'cardiology' }))!;
    const other = await createDoctor({ specialty: cardiology._id });

    await resetDemoData();

    expect(await Specialty.exists({ _id: added._id })).toBeTruthy();
    expect(await Specialty.exists({ _id: unused._id })).toBeNull();
    expect((await DoctorProfile.findById(own.doctor._id))!.specialty).toEqual(added._id);
    expect((await DoctorProfile.findById(other.doctor._id))!.specialty).toEqual(cardiology._id);
    expect(await Specialty.countDocuments({ slug: 'cardiology' })).toBe(1);
  });

  it('copes with a demo account having taken a seeded specialty’s name', async () => {
    await resetDemoData();
    const cardiology = (await Specialty.findOne({ slug: 'cardiology' }))!;
    await createDoctor({ specialty: cardiology._id });
    await Specialty.updateOne({ _id: cardiology._id }, { name: 'Heart', slug: 'heart' });
    const replacement = await Specialty.create({
      name: 'Cardiology',
      slug: 'cardiology',
      description: 'Added by the demo admin.',
      seeded: true,
    });
    await createDoctor({ specialty: replacement._id });

    await resetDemoData();

    const seededDoctors = await User.find({ seeded: true, role: 'doctor' }).distinct('_id');
    const used = await DoctorProfile.distinct('specialty', { user: { $in: seededDoctors } });
    expect(await Specialty.countDocuments({ _id: { $in: used } })).toBe(used.length);
    expect(await Specialty.countDocuments({ slug: 'cardiology' })).toBe(1);
  });
});

describe('who may name the caller’s address', () => {
  const before = { ...process.env };
  afterEach(() => {
    for (const key of ['TRUST_PROXY', 'VERCEL', 'RENDER', 'RATE_LIMIT_DISABLED']) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  });

  /** The contact form allows 5 messages an hour; a sixth arrives with a made-up address. */
  async function sixthMessage() {
    process.env.RATE_LIMIT_DISABLED = 'false';
    const agent = request(createApp());
    const send = (from: string) =>
      agent.post('/api/v1/contact').set('X-Forwarded-For', from).send(message('a@example.com'));
    for (let i = 0; i < 5; i++) expect((await send('203.0.113.1')).status).toBe(201);
    return (await send('203.0.113.99')).status;
  }

  it('ignores X-Forwarded-For when no proxy is known to be in front', async () => {
    delete process.env.VERCEL;
    delete process.env.RENDER;
    delete process.env.TRUST_PROXY;
    expect(await sixthMessage()).toBe(429);
  });

  it.each([
    ['TRUST_PROXY', '1'],
    ['RENDER', 'true'],
  ])('uses it when %s says there is a proxy', async (name, value) => {
    process.env[name] = value;
    expect(await sixthMessage()).toBe(201);
  });
});
