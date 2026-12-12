import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { Appointment, ContactMessage, DoctorProfile, Review, Specialty, User } from '../src/models';
import { resetDemoData } from '../src/seed/seed';
import { anonymous, app, createUser, makeAppointment, slotAt, useDatabase } from './helpers';

useDatabase({ clearEach: false });

beforeAll(async () => {
  await resetDemoData();
});

const counts = async () => ({
  specialties: await Specialty.countDocuments(),
  approved: await DoctorProfile.countDocuments({ approvalStatus: 'approved' }),
  pending: await DoctorProfile.countDocuments({ approvalStatus: 'pending' }),
  rejected: await DoctorProfile.countDocuments({ approvalStatus: 'rejected' }),
  patients: await User.countDocuments({ email: /(@patients\.example\.com|^demo\.patient@)/ }),
  demo: await User.countDocuments({ isDemo: true }),
  messages: await ContactMessage.countDocuments(),
});

describe('seed data', () => {
  it('fills the database as planned', async () => {
    expect(await counts()).toEqual({
      specialties: 12,
      approved: 36,
      pending: 5,
      rejected: 2,
      patients: 60,
      demo: 3,
      messages: 6,
    });
    const appointments = await Appointment.countDocuments();
    expect(appointments).toBeGreaterThan(350);
    expect(appointments).toBeLessThan(460);
    const reviews = await Review.countDocuments();
    expect(reviews).toBeGreaterThan(180);
    expect(reviews).toBeLessThan(280);
  });

  it('can run again without duplicating, keeping real accounts and their bookings', async () => {
    const real = await createUser({ email: 'real@gmail.com' });
    const doctor = await DoctorProfile.findOne({ slug: 'dr-sameer-khanna' });
    // A time the seed never uses.
    await makeAppointment(real._id, doctor!._id, slotAt(45, '03:00'));
    const before = await counts();

    await resetDemoData();

    expect(await counts()).toEqual(before);
    expect(await User.findById(real._id)).not.toBeNull();
    expect(await Appointment.countDocuments({ patient: real._id })).toBe(1);
    expect((await DoctorProfile.findOne({ slug: 'dr-sameer-khanna' }))?.id).toBe(doctor!.id);
  });

  it('gives each demo account something to look at', async () => {
    const signIn = async (role: string) => {
      const agent = request.agent(app);
      expect((await agent.post('/api/v1/auth/demo').send({ role })).status).toBe(200);
      return agent;
    };
    const patient = await signIn('patient');
    const home = await patient.get('/api/v1/me/dashboard');
    expect(home.body.upcoming.length).toBeGreaterThanOrEqual(2);
    expect(home.body.awaitingReview.length).toBeGreaterThanOrEqual(1);
    expect(new Date(home.body.upcoming[0].start).getTime() - Date.now()).toBeLessThan(48 * 3_600_000);

    const doctor = await signIn('doctor');
    const desk = await doctor.get('/api/v1/doctor/me/dashboard');
    expect(desk.body.pending.length).toBeGreaterThan(0);
    expect(desk.body.needsClosing.length).toBeGreaterThan(0);

    const admin = await signIn('admin');
    const overview = await admin.get('/api/v1/admin/stats');
    expect(overview.body.totals).toMatchObject({ doctors: 36, pendingApplications: 5 });
  });

  it('feeds the public home page', async () => {
    const stats = await anonymous().get('/api/v1/stats/public');
    expect(stats.body).toMatchObject({ doctors: 36, specialties: 12 });
    expect(stats.body.averageRating).toBeGreaterThan(3.5);
    expect((await anonymous().get('/api/v1/reviews/highlights')).body.items.length).toBeGreaterThanOrEqual(3);
    expect((await anonymous().get('/api/v1/doctors?featured=true')).body.total).toBe(8);
  });
});

describe('avatars', () => {
  it('seeded people use illustrated avatars served by this app, never another host', async () => {
    const withUrl = await User.find({ seeded: true, avatarUrl: { $ne: '' } })
      .select('avatarUrl')
      .lean();
    expect(withUrl.length).toBeGreaterThan(90);
    for (const user of withUrl) expect(user.avatarUrl).toMatch(/^\/api\/v1\/avatars\/[fmx]-[\w-]+\.svg$/);
    // Some patients have no picture on purpose, so the initials fallback stays visible.
    expect(await User.countDocuments({ seeded: true, role: 'patient', avatarUrl: '' })).toBeGreaterThan(0);
  });

  it('serves a cacheable SVG and refuses odd seeds', async () => {
    const ok = await request(app).get('/api/v1/avatars/doctor-3.svg');
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toContain('image/svg+xml');
    expect(ok.headers['cache-control']).toContain('immutable');
    expect(Buffer.from(ok.body).toString().startsWith('<svg')).toBe(true);
    const again = await request(app).get('/api/v1/avatars/doctor-3.svg');
    expect(Buffer.from(again.body).equals(Buffer.from(ok.body))).toBe(true);
    // The gender prefix changes the picture; an unknown prefix is treated as neutral and still works.
    const woman = await request(app).get('/api/v1/avatars/f-doctor-3.svg');
    const man = await request(app).get('/api/v1/avatars/m-doctor-3.svg');
    expect(woman.status).toBe(200);
    expect(Buffer.from(woman.body).equals(Buffer.from(man.body))).toBe(false);
    expect((await request(app).get('/api/v1/avatars/q-doctor-3.svg')).status).toBe(200);
    expect((await request(app).get('/api/v1/avatars/%3Cscript%3E.svg')).status).toBe(404);
    expect((await request(app).get('/api/v1/avatars/doctor-3.png')).status).toBe(404);
  });
});
