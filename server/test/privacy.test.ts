import { addDaysToKey, istDateKey } from '@healthbooker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { env } from '../src/env';
import { Appointment, AuditLog, ContactMessage, DoctorProfile, Notification, User } from '../src/models';
import { resetDemoData } from '../src/seed/seed';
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

const message = (email: string, name: string) => ({
  name,
  email,
  subject: 'About my visit',
  message: 'Please call me on +91 99999 88888 about my visit.',
});

/** A seeded demo doctor, the three demo accounts and one real patient who has booked. */
async function world() {
  const { account: demoDoctor, doctor } = await createDoctor({ seeded: true }, demo);
  const demoAdmin = await createUser({ ...demo, role: 'admin', firstName: 'Demo' });
  const demoPatient = await createUser({ ...demo, firstName: 'Demo', lastName: 'Patient' });
  const real = await createUser({
    firstName: 'Zubin',
    lastName: 'Realperson',
    email: 'zubin.real@example.org',
    phone: '+91 91234 56789',
  });
  const booked = await (await signedIn(real)).post('/api/v1/appointments').send({
    doctorId: doctor.id,
    start: slotAt(2, '10:00').toISOString(),
    mode: 'video',
    reason: 'A private health matter',
  });
  return { demoDoctor, doctor, demoAdmin, demoPatient, real, booked };
}

const SECRETS = ['Zubin', 'Realperson', 'zubin.real', '91234', 'private health matter', '99999 88888'];
const expectNoRealPerson = (label: string, body: unknown) => {
  const text = JSON.stringify(body);
  for (const secret of SECRETS) expect(text, `${label} leaked ${secret}`).not.toContain(secret);
};

describe('the public demo accounts and real people', () => {
  it('confirms a real patient’s booking with a demo doctor at once', async () => {
    const { booked, demoDoctor } = await world();
    expect(booked.status).toBe(201);
    expect(booked.body.appointment.status).toBe('confirmed');
    expect(booked.body.appointment.meetingUrl).toContain('meet.jit.si');
    expect(await Notification.countDocuments({ user: demoDoctor._id })).toBe(0);
  });

  it('keeps a demo patient’s request waiting, so the accept flow can be shown', async () => {
    const { doctor, demoPatient, demoDoctor } = await world();
    const res = await (await signedIn(demoPatient)).post('/api/v1/appointments').send({
      doctorId: doctor.id,
      start: slotAt(3, '11:00').toISOString(),
      mode: 'clinic',
      reason: 'Demo check-up',
    });
    expect(res.body.appointment.status).toBe('pending');
    expect(await Notification.countDocuments({ user: demoDoctor._id })).toBe(1);
  });

  it('does not let a demo patient book a real doctor', async () => {
    const { demoPatient } = await world();
    const { doctor } = await createDoctor();
    const res = await (await signedIn(demoPatient)).post('/api/v1/appointments').send({
      doctorId: doctor.id,
      start: slotAt(3, '11:00').toISOString(),
      mode: 'clinic',
      reason: 'Demo check-up',
    });
    expect(res.status).toBe(403);
  });

  it('shows the demo doctor and demo admin nothing about a real patient', async () => {
    const { demoDoctor, demoAdmin, real, booked } = await world();
    await (await signedIn(real)).post('/api/v1/contact').send(message(real.email, 'Zubin Realperson'));
    await (await signedIn(real)).post('/api/v1/doctor-applications').send({
      specialtyId: String((await DoctorProfile.findOne())!.specialty),
      registrationNo: 'REG-99999',
      qualifications: ['MBBS'],
      experienceYears: 5,
      fee: 500,
      languages: ['English'],
      bio: 'A private health matter is not something this bio should reveal at all.',
      clinic: { name: 'Real Clinic', address: '12 Real Street', city: 'Pune' },
      modes: ['clinic'],
    });
    const id = booked.body.appointment.id as string;

    const doctor = await signedIn(demoDoctor);
    for (const url of [
      '/api/v1/appointments?limit=50',
      '/api/v1/doctor/me/dashboard',
      `/api/v1/doctor/me/calendar?from=${istDateKey()}`,
      '/api/v1/doctor/me/patients',
      '/api/v1/notifications',
    ]) {
      const res = await doctor.get(url);
      expect(res.status, url).toBe(200);
      expectNoRealPerson(`demo doctor ${url}`, res.body);
    }
    expect((await doctor.get('/api/v1/appointments')).body.total).toBe(0);
    expect((await doctor.get(`/api/v1/appointments/${id}`)).status).toBe(404);
    expect((await doctor.get(`/api/v1/appointments/${id}/calendar.ics`)).status).toBe(404);
    expect(
      (await doctor.post(`/api/v1/appointments/${id}/cancel`).send({ reason: 'Busy today' })).status,
    ).toBe(404);

    const admin = await signedIn(demoAdmin);
    for (const path of [
      '/users?limit=50',
      '/users?q=zubin.real%40example.org',
      '/users?q=91234+56789',
      '/appointments?limit=50',
      '/applications',
      '/messages',
      '/audit-log',
      '/stats',
      '/reviews',
      '/doctors',
    ]) {
      const res = await admin.get(`/api/v1/admin${path}`);
      expect(res.status, path).toBe(200);
      expectNoRealPerson(`demo admin ${path}`, res.body);
    }
    expect((await admin.get('/api/v1/admin/users?q=zubin')).body.total).toBe(0);
    expect((await admin.get('/api/v1/admin/appointments')).body.total).toBe(0);
    expect((await admin.get('/api/v1/admin/messages')).body.total).toBe(0);
    const stats = (await admin.get('/api/v1/admin/stats')).body;
    expect(stats.totals).toMatchObject({
      users: 3,
      appointments: 0,
      pendingApplications: 0,
      unreadMessages: 0,
    });
    expectNoRealPerson('demo admin notifications', (await admin.get('/api/v1/notifications')).body);
    expect((await admin.get(`/api/v1/appointments/${id}`)).status).toBe(404);

    const stored = await ContactMessage.findOne();
    const read = await admin.patch(`/api/v1/admin/messages/${stored!.id}`).send({ read: true });
    expect(read.body.error.code).toBe('DEMO_LOCKED');
  });

  it('stops the demo admin suspending or removing a doctor a real person has booked', async () => {
    const { doctor, demoAdmin, demoDoctor } = await world();
    // The shared demo accounts are protected anyway, so use an ordinary seeded doctor.
    await User.updateOne({ _id: demoDoctor._id }, { isDemo: false });
    const admin = await signedIn(demoAdmin);
    const attempts = [
      admin.patch(`/api/v1/admin/doctors/${doctor.id}`).send({ approvalStatus: 'suspended' }),
      admin.delete(`/api/v1/admin/doctors/${doctor.id}`),
      admin.patch(`/api/v1/admin/users/${demoDoctor.id}`).send({ status: 'suspended' }),
      admin.delete(`/api/v1/admin/users/${demoDoctor.id}`),
    ];
    for (const attempt of attempts) {
      const res = await attempt;
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('DEMO_LOCKED');
    }
    expect((await Appointment.findOne())?.status).toBe('confirmed');
  });

  it('keeps real accounts and their bookings through the daily reset', async () => {
    await resetDemoData();
    const real = await createUser();
    const agent = await signedIn(real);
    const doctor = await DoctorProfile.findOne({ approvalStatus: 'approved', seeded: true }).sort({
      name: 1,
    });
    const days = (await anonymous().get(`/api/v1/doctors/${doctor!.slug}/days?count=14`)).body.days;
    const open = days.find((d: { free: number; date: string }) => d.free > 3 && d.date > istDateKey());
    const slots = (await anonymous().get(`/api/v1/doctors/${doctor!.slug}/slots?date=${open.date}`)).body
      .slots;
    const booked = await agent.post('/api/v1/appointments').send({
      doctorId: doctor!.id,
      start: slots.find((s: { available: boolean }) => s.available).start,
      mode: 'clinic',
      reason: 'Real booking',
    });
    expect(booked.status).toBe(201);

    await resetDemoData();

    expect(await User.exists({ _id: real._id })).toBeTruthy();
    const kept = await Appointment.findById(booked.body.appointment.id);
    expect(kept?.status).toBe('confirmed');
    expect(await DoctorProfile.exists({ _id: kept!.doctor, approvalStatus: 'approved' })).toBeTruthy();
    const detail = await agent.get(`/api/v1/appointments/${booked.body.appointment.id}`);
    expect(detail.body.appointment.doctor.name).not.toBe('Former doctor');
  });

  it('removes a deleted account’s name from the inbox, notifications and audit log', async () => {
    const boss = await createUser({ role: 'admin' });
    const admin = await signedIn(boss);
    const real = await createUser({
      firstName: 'Zubin',
      lastName: 'Realperson',
      email: 'zubin.real@example.org',
    });
    const user = await signedIn(real);
    await user.post('/api/v1/contact').send(message(real.email, 'Zubin Realperson'));
    await anonymous().post('/api/v1/contact').send(message(real.email, 'Zubin Realperson'));
    await admin.patch(`/api/v1/admin/users/${real.id}`).send({ status: 'suspended' });
    await admin.patch(`/api/v1/admin/users/${real.id}`).send({ status: 'active' });
    expect(await Notification.countDocuments({ user: boss._id })).toBe(2);

    expect((await user.delete('/api/v1/me')).status).toBe(204);

    expect(await ContactMessage.countDocuments()).toBe(0);
    const left = JSON.stringify([await Notification.find().lean(), await AuditLog.find().lean()]);
    expect(left).not.toContain('Zubin');
    expect(left).not.toContain('zubin.real');
    expect(await AuditLog.countDocuments()).toBe(2);
  });
});

describe('configuration', () => {
  const before = { ...process.env };
  afterEach(() => {
    process.env.SESSION_SECRET = before.SESSION_SECRET;
    process.env.MONGO_URI = before.MONGO_URI;
  });

  it('refuses the development secret once a real database is configured', () => {
    process.env.SESSION_SECRET = '';
    process.env.MONGO_URI = '';
    expect(env.sessionSecret).toContain('development');
    process.env.MONGO_URI = 'mongodb://db.example.org/healthbooker';
    expect(() => env.sessionSecret).toThrow(/SESSION_SECRET/);
  });
});

describe('booking rules', () => {
  it('refuses the second of two overlapping requests sent at once', async () => {
    const patient = await createUser();
    const agent = await signedIn(patient);
    const first = await createDoctor();
    const second = await createDoctor({
      availability: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '00:20', end: '23:20' })),
    });
    for (let day = 2; day < 6; day++) {
      const book = (doctorId: string, time: string) =>
        agent
          .post('/api/v1/appointments')
          .send({ doctorId, start: slotAt(day, time).toISOString(), mode: 'clinic', reason: 'Check' });
      const results = await Promise.all([book(first.doctor.id, '10:00'), book(second.doctor.id, '10:20')]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    }
    expect(await Appointment.countDocuments({ patient: patient._id })).toBe(4);
  });

  it('expires a request nobody answered before its time', async () => {
    const patient = await createUser();
    const { account, doctor } = await createDoctor();
    const stale = await makeAppointment(patient._id, doctor._id, hoursFromNow(-2), { status: 'pending' });

    const mine = await (await signedIn(patient)).get('/api/v1/appointments?tab=past');
    expect(mine.body.items[0]).toMatchObject({ id: stale.id, status: 'expired' });
    expect(mine.body.items[0].actions).toMatchObject({ canPay: false, canCancel: false });
    const res = await (await signedIn(account)).post(`/api/v1/appointments/${stale.id}/confirm`);
    expect(res.status).toBe(409);
  });

  it('gives the doctor role back when a doctor is restored', async () => {
    const { account, doctor } = await createDoctor();
    const admin = await signedIn(await createUser({ role: 'admin' }));
    await admin.patch(`/api/v1/admin/users/${account.id}`).send({ role: 'patient' });
    expect((await DoctorProfile.findById(doctor._id))?.approvalStatus).toBe('suspended');
    await admin.patch(`/api/v1/admin/doctors/${doctor.id}`).send({ approvalStatus: 'approved' });
    expect((await User.findById(account._id))?.role).toBe('doctor');
  });

  it('names the doctor when their visits are cancelled, and tells both sides about admin actions', async () => {
    const patient = await createUser();
    const { account, doctor } = await createDoctor();
    const admin = await signedIn(await createUser({ role: 'admin' }));
    const pending = await makeAppointment(patient._id, doctor._id, slotAt(2), { status: 'pending' });
    await admin.post(`/api/v1/appointments/${pending.id}/confirm`);
    expect(await Notification.countDocuments({ user: account._id, type: 'confirmed' })).toBe(1);
    await admin.patch(`/api/v1/admin/doctors/${doctor.id}`).send({ approvalStatus: 'suspended' });
    const note = await Notification.findOne({ user: patient._id, type: 'cancelled' });
    expect(note?.body).toContain(`Dr. ${doctor.name}`);
  });

  it('rejects a day off in the past', async () => {
    const { account } = await createDoctor();
    const res = await (await signedIn(account)).put('/api/v1/doctor/me/availability').send({
      availability: [],
      slotMinutes: 30,
      daysOff: [addDaysToKey(istDateKey(), -5)],
    });
    expect(res.status).toBe(400);
  });
});
