import { describe, expect, it } from 'vitest';
import { Appointment, AuditLog, DoctorProfile, Notification, Review, User } from '../src/models';
import {
  anonymous,
  createDoctor,
  createSpecialty,
  createUser,
  hoursFromNow,
  makeAppointment,
  signedIn,
  slotAt,
  useDatabase,
} from './helpers';

useDatabase();

const application = async () => ({
  specialtyId: (await createSpecialty()).id,
  registrationNo: 'KA-998877',
  qualifications: ['MBBS', 'MD'],
  experienceYears: 6,
  fee: 700,
  languages: ['English', 'Hindi'],
  bio: 'I have spent six years in family practice and enjoy explaining things clearly.',
  clinic: { name: 'Green Clinic', address: '4 Park Road', city: 'Pune' },
  modes: ['clinic'],
});

const asNewAdmin = async () => signedIn(await createUser({ role: 'admin' }));

describe('doctor applications', () => {
  it('goes from applied to rejected to re-applied to approved', async () => {
    const admin = await createUser({ role: 'admin' });
    const asAdmin = await signedIn(admin);
    const applicant = await createUser();
    const asApplicant = await signedIn(applicant);

    const sent = await asApplicant.post('/api/v1/doctor-applications').send(await application());
    expect(sent.status).toBe(201);
    expect(sent.body.application.status).toBe('pending');
    const again = await asApplicant.post('/api/v1/doctor-applications').send(await application());
    expect(again.status).toBe(409);
    expect(await Notification.countDocuments({ user: admin._id, type: 'application' })).toBe(1);

    const id = sent.body.application.id;
    await asAdmin.post(`/api/v1/admin/applications/${id}/reject`).send({ reason: 'Number unclear' });
    const rejected = await asApplicant.get('/api/v1/doctor-applications/mine');
    expect(rejected.body.application).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Number unclear',
    });

    const reapplied = await asApplicant.post('/api/v1/doctor-applications').send(await application());
    expect(reapplied.status).toBe(201);
    expect((await asAdmin.post(`/api/v1/admin/applications/${id}/approve`)).status).toBe(204);
    expect((await User.findById(applicant._id))?.role).toBe('doctor');
    expect((await anonymous().get('/api/v1/doctors')).body.total).toBe(1);
    expect(await Notification.countDocuments({ user: applicant._id, type: 'application_approved' })).toBe(1);
    expect(await AuditLog.countDocuments()).toBe(2);
  });

  it('rejects bad numbers and unknown specialties', async () => {
    const agent = await signedIn(await createUser());
    for (const bad of [{ fee: -5 }, { experienceYears: -1 }, { specialtyId: '0123456789abcdef01234567' }]) {
      const res = await agent.post('/api/v1/doctor-applications').send({ ...(await application()), ...bad });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
  });
});

describe('deleting data leaves nothing behind', () => {
  async function world() {
    const { account, doctor } = await createDoctor();
    const patient = await createUser();
    const past = await makeAppointment(patient._id, doctor._id, hoursFromNow(-48), { status: 'completed' });
    await makeAppointment(patient._id, doctor._id, slotAt(2));
    await makeAppointment(patient._id, doctor._id, slotAt(3));
    await Review.create({
      appointment: past._id,
      patient: patient._id,
      doctor: doctor._id,
      rating: 5,
      comment: 'Good',
    });
    await DoctorProfile.updateOne({ _id: doctor._id }, { ratingAvg: 5, ratingCount: 1 });
    const note = { type: 'booking' as const, title: 't', body: 'b', appointment: past._id };
    await Notification.create({ ...note, user: patient._id });
    await Notification.create({ ...note, user: account._id });
    await User.updateOne({ _id: patient._id }, { favorites: [doctor._id] });
    return { account, doctor, patient };
  }

  it('when a patient deletes their account', async () => {
    const { account, doctor, patient } = await world();
    const res = await (await signedIn(patient)).delete('/api/v1/me');
    expect(res.status).toBe(204);
    expect(await User.findById(patient._id)).toBeNull();
    expect(await Appointment.countDocuments()).toBe(0);
    expect(await Review.countDocuments()).toBe(0);
    expect(await Notification.countDocuments({ user: patient._id })).toBe(0);
    expect(await DoctorProfile.findById(doctor._id)).toMatchObject({ ratingCount: 0, ratingAvg: 0 });
    // The doctor hears about the two cancelled future visits, and nothing points at removed records.
    expect(await Notification.countDocuments({ user: account._id, type: 'cancelled' })).toBe(2);
    expect(await Notification.countDocuments({ appointment: { $exists: true } })).toBe(0);
  });

  it('when an admin deletes a doctor account', async () => {
    const { account, patient } = await world();
    const res = await (await asNewAdmin()).delete(`/api/v1/admin/users/${account.id}`);
    expect(res.status).toBe(204);
    expect(await DoctorProfile.countDocuments()).toBe(0);
    expect(await Appointment.countDocuments()).toBe(0);
    expect(await Review.countDocuments()).toBe(0);
    expect((await User.findById(patient._id))?.favorites).toHaveLength(0);
  });

  it('when an admin removes only the doctor profile', async () => {
    const { account, doctor, patient } = await world();
    const res = await (await asNewAdmin()).delete(`/api/v1/admin/doctors/${doctor.id}`);
    expect(res.status).toBe(204);
    expect(await Appointment.countDocuments()).toBe(0);
    expect((await User.findById(account._id))?.role).toBe('patient');
    expect(await Notification.countDocuments({ user: patient._id, type: 'cancelled' })).toBe(2);
  });
});

describe('account protections', () => {
  it('never deletes or suspends an admin, or yourself', async () => {
    const admin = await createUser({ role: 'admin' });
    const other = await createUser({ role: 'admin' });
    const agent = await signedIn(admin);
    expect((await agent.delete(`/api/v1/admin/users/${other.id}`)).status).toBe(403);
    const suspend = await agent.patch(`/api/v1/admin/users/${other.id}`).send({ status: 'suspended' });
    expect(suspend.status).toBe(403);
    expect((await agent.delete(`/api/v1/admin/users/${admin.id}`)).status).toBe(403);
  });

  it('keeps the only admin from deleting themselves', async () => {
    const agent = await asNewAdmin();
    expect((await agent.delete('/api/v1/me')).status).toBe(403);
  });

  it('does not let demo accounts be deleted or change roles', async () => {
    const demoPatient = await createUser({ isDemo: true, seeded: true });
    const demoAdmin = await createUser({ role: 'admin', isDemo: true, seeded: true });
    const seededUser = await createUser({ seeded: true });
    expect((await (await signedIn(demoPatient)).delete('/api/v1/me')).status).toBe(403);

    const asDemoAdmin = await signedIn(demoAdmin);
    const change = await asDemoAdmin.patch(`/api/v1/admin/users/${seededUser.id}`).send({ role: 'admin' });
    expect(change.body.error.code).toBe('DEMO_LOCKED');
    expect((await asDemoAdmin.delete(`/api/v1/admin/users/${demoPatient.id}`)).status).toBe(403);

    const realAdmin = await asNewAdmin();
    expect((await realAdmin.delete(`/api/v1/admin/users/${demoPatient.id}`)).status).toBe(403);
  });

  it('shields real people from the public demo admin', async () => {
    const real = await createUser({ email: 'real.person@gmail.com' });
    const seededUser = await createUser({ seeded: true });
    const agent = await signedIn(await createUser({ role: 'admin', isDemo: true, seeded: true }));

    const list = await agent.get('/api/v1/admin/users?limit=50');
    const body = JSON.stringify(list.body);
    expect(body).not.toContain('real.person@gmail.com');
    expect(body).toContain(seededUser.email);

    expect((await agent.delete(`/api/v1/admin/users/${real.id}`)).status).toBe(403);
    const suspend = await agent.patch(`/api/v1/admin/users/${real.id}`).send({ status: 'suspended' });
    expect(suspend.status).toBe(403);
    expect((await agent.delete(`/api/v1/admin/users/${seededUser.id}`)).status).toBe(204);
  });

  it('will not approve an application from a demo account', async () => {
    const demo = await createUser({ isDemo: true, seeded: true });
    const sent = await (await signedIn(demo)).post('/api/v1/doctor-applications').send(await application());
    const admin = await asNewAdmin();
    const res = await admin.post(`/api/v1/admin/applications/${sent.body.application.id}/approve`);
    expect(res.status).toBe(403);
    expect((await User.findById(demo._id))?.role).toBe('patient');
  });

  it('suspending a doctor hides them and cancels their upcoming visits', async () => {
    const { account, doctor } = await createDoctor();
    const patient = await createUser();
    await makeAppointment(patient._id, doctor._id, slotAt(2));
    const admin = await asNewAdmin();
    const res = await admin.patch(`/api/v1/admin/users/${account.id}`).send({ status: 'suspended' });
    expect(res.status).toBe(204);
    expect((await anonymous().get('/api/v1/doctors')).body.total).toBe(0);
    expect((await Appointment.findOne())?.status).toBe('cancelled');
    expect(await Notification.countDocuments({ user: patient._id, type: 'cancelled' })).toBe(1);
  });
});

describe('admin tools', () => {
  it('manages specialties and protects ones in use', async () => {
    const agent = await asNewAdmin();
    const body = { name: 'Allergy Care', icon: 'activity', description: 'Allergies and asthma management.' };
    expect((await agent.post('/api/v1/admin/specialties').send(body)).status).toBe(201);
    expect((await agent.post('/api/v1/admin/specialties').send(body)).status).toBe(409);
    const { doctor } = await createDoctor();
    const res = await agent.delete(`/api/v1/admin/specialties/${String(doctor.specialty)}`);
    expect(res.body.error.code).toBe('IN_USE');
  });

  it('hides a review and recalculates the rating', async () => {
    const { doctor } = await createDoctor({ ratingAvg: 1, ratingCount: 1 });
    const patient = await createUser();
    const visit = await makeAppointment(patient._id, doctor._id, hoursFromNow(-48), { status: 'completed' });
    const review = await Review.create({
      appointment: visit._id,
      patient: patient._id,
      doctor: doctor._id,
      rating: 1,
      comment: 'Rude words',
    });
    const agent = await asNewAdmin();
    expect((await agent.patch(`/api/v1/admin/reviews/${review.id}`).send({ hidden: true })).status).toBe(204);
    expect((await anonymous().get(`/api/v1/doctors/${doctor.slug}/reviews`)).body.total).toBe(0);
    expect((await DoctorProfile.findById(doctor._id))?.ratingCount).toBe(0);
  });

  it('delivers contact messages to the admin inbox', async () => {
    const sent = await anonymous().post('/api/v1/contact').send({
      name: 'Ravi',
      email: 'ravi@example.com',
      subject: 'Question',
      message: 'Do you have dentists in Pune?',
    });
    expect(sent.status).toBe(201);
    const agent = await asNewAdmin();
    const inbox = await agent.get('/api/v1/admin/messages');
    expect(inbox.body.items[0]).toMatchObject({ name: 'Ravi', read: false });
    expect((await anonymous().post('/api/v1/contact').send({ name: 'x' })).status).toBe(400);
  });

  it('returns overview numbers', async () => {
    const res = await (await asNewAdmin()).get('/api/v1/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.bookingsPerDay).toHaveLength(30);
  });

  it('explains that uploads are off when Cloudinary is not configured', async () => {
    const agent = await signedIn(await createUser());
    const res = await agent.post('/api/v1/me/avatar-signature');
    expect(res.status).toBe(503);
    expect(res.body.error.message).toContain('current photo stays');
  });
});

describe('doctor area', () => {
  it('saves hours and rejects overlapping ones', async () => {
    const { account } = await createDoctor();
    const agent = await signedIn(account);
    const overlap = await agent.put('/api/v1/doctor/me/availability').send({
      availability: [
        { day: 1, start: '09:00', end: '12:00' },
        { day: 1, start: '11:00', end: '14:00' },
      ],
      slotMinutes: 30,
      daysOff: [],
    });
    expect(overlap.status).toBe(400);
    const ok = await agent.put('/api/v1/doctor/me/availability').send({
      availability: [{ day: 1, start: '09:00', end: '12:00' }],
      slotMinutes: 20,
      daysOff: ['2099-01-01'],
    });
    expect(ok.body.profile).toMatchObject({ slotMinutes: 20, daysOff: ['2099-01-01'] });
  });

  it('builds the dashboard, patient list and reviews', async () => {
    const { account, doctor } = await createDoctor();
    const patient = await createUser({ firstName: 'Kiran', lastName: 'Rao' });
    await makeAppointment(patient._id, doctor._id, hoursFromNow(-50), { status: 'completed' });
    await makeAppointment(patient._id, doctor._id, slotAt(2), { status: 'pending' });
    await makeAppointment(patient._id, doctor._id, hoursFromNow(-26));
    const agent = await signedIn(account);

    const dash = await agent.get('/api/v1/doctor/me/dashboard');
    expect(dash.body.stats).toMatchObject({ pendingCount: 1, completedTotal: 1 });
    expect(dash.body.needsClosing).toHaveLength(1);
    const patients = await agent.get('/api/v1/doctor/me/patients');
    expect(patients.body.items[0]).toMatchObject({ name: 'Kiran Rao', visits: 1 });
    expect((await agent.get('/api/v1/doctor/me/reviews')).body.breakdown).toHaveLength(5);
  });
});
