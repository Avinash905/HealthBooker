import { describe, expect, it } from 'vitest';
import { Appointment, DoctorProfile, Notification, Review } from '../src/models';
import {
  createDoctor,
  createUser,
  hoursFromNow,
  makeAppointment,
  signedIn,
  slotAt,
  useDatabase,
} from './helpers';

useDatabase();

async function setup(start: Date, overrides: Record<string, unknown> = {}) {
  const { account, doctor } = await createDoctor({ name: 'Asha Menon' });
  const patient = await createUser({ firstName: 'Priya', lastName: 'Shah' });
  const appointment = await makeAppointment(patient._id, doctor._id, start, overrides);
  return {
    account,
    doctor,
    patient,
    appointment,
    asDoctor: await signedIn(account),
    asPatient: await signedIn(patient),
    url: `/api/v1/appointments/${appointment.id}`,
  };
}

const lastNotice = (user: object) => Notification.findOne({ user }).sort({ createdAt: -1, _id: -1 });

describe('appointment life cycle', () => {
  it('confirms a pending video visit, creating a meeting link and telling the patient', async () => {
    const s = await setup(slotAt(), { status: 'pending', mode: 'video' });
    const res = await s.asDoctor.post(`${s.url}/confirm`);
    expect(res.body.appointment.status).toBe('confirmed');
    expect(res.body.appointment.meetingUrl).toMatch(/^https:\/\/meet\.jit\.si\/healthbooker-[a-f0-9]{24}$/);
    expect((await lastNotice(s.patient._id))?.body).toContain('Dr. Asha Menon confirmed');
  });

  it('does not create a meeting link for a clinic visit', async () => {
    const s = await setup(slotAt(), { status: 'pending' });
    expect((await s.asDoctor.post(`${s.url}/confirm`)).body.appointment.meetingUrl).toBe('');
  });

  it('completes only after the start time, and tells the patient with the doctor’s name', async () => {
    const future = await setup(hoursFromNow(5));
    expect((await future.asDoctor.post(`${future.url}/complete`)).status).toBe(409);

    const past = await setup(hoursFromNow(-2));
    const res = await past.asDoctor.post(`${past.url}/complete`);
    expect(res.body.appointment.status).toBe('completed');
    const notice = await lastNotice(past.patient._id);
    expect(notice?.body).toContain('Your visit with Dr. Asha Menon');
    expect(notice?.body).not.toContain('Priya');
    expect(await Notification.countDocuments({ user: past.account._id })).toBe(0);
  });

  it('sends the completion notice to the patient even when an admin completes it', async () => {
    const s = await setup(hoursFromNow(-2));
    const admin = await createUser({ role: 'admin' });
    expect((await (await signedIn(admin)).post(`${s.url}/complete`)).status).toBe(200);
    expect((await lastNotice(s.patient._id))?.title).toBe('Visit completed');
    expect(await Notification.countDocuments({ user: admin._id })).toBe(0);
  });

  it('marks a missed visit', async () => {
    const s = await setup(hoursFromNow(-2));
    expect((await s.asDoctor.post(`${s.url}/no-show`)).body.appointment.status).toBe('no_show');
  });

  it('declines with a reason', async () => {
    const s = await setup(slotAt(), { status: 'pending' });
    expect((await s.asDoctor.post(`${s.url}/decline`).send({})).status).toBe(400);
    const res = await s.asDoctor.post(`${s.url}/decline`).send({ reason: 'At a conference' });
    expect(res.body.appointment).toMatchObject({ status: 'declined', cancelReason: 'At a conference' });
    expect((await lastNotice(s.patient._id))?.body).toContain('At a conference');
  });

  it('only lets the doctor accept', async () => {
    const s = await setup(slotAt(), { status: 'pending' });
    expect((await s.asPatient.post(`${s.url}/confirm`)).status).toBe(403);
  });

  it('lets a patient cancel more than 2 hours ahead and tells the doctor', async () => {
    const s = await setup(hoursFromNow(3));
    const res = await s.asPatient.post(`${s.url}/cancel`).send({ reason: 'Feeling better' });
    expect(res.body.appointment).toMatchObject({ status: 'cancelled', cancelledBy: 'patient' });
    expect((await lastNotice(s.account._id))?.body).toContain('Priya Shah cancelled');
  });

  it('stops a patient cancelling or moving within 2 hours', async () => {
    const s = await setup(hoursFromNow(1));
    expect((await s.asPatient.post(`${s.url}/cancel`).send({ reason: 'Too late' })).status).toBe(409);
    const move = await s.asPatient.post(`${s.url}/reschedule`).send({ start: slotAt().toISOString() });
    expect(move.status).toBe(409);
  });

  it('tells the patient when the doctor cancels', async () => {
    const s = await setup(hoursFromNow(1));
    await s.asDoctor.post(`${s.url}/cancel`).send({ reason: 'Emergency surgery' });
    expect((await lastNotice(s.patient._id))?.body).toContain('Dr. Asha Menon cancelled');
  });

  it('reschedules to a free slot and asks the doctor to confirm again', async () => {
    const s = await setup(slotAt(2, '10:00'), { meetingUrl: 'https://meet.jit.si/old', mode: 'video' });
    const res = await s.asPatient
      .post(`${s.url}/reschedule`)
      .send({ start: slotAt(3, '11:00').toISOString() });
    expect(res.body.appointment).toMatchObject({
      status: 'pending',
      start: slotAt(3, '11:00').toISOString(),
      meetingUrl: '',
    });
    expect((await lastNotice(s.account._id))?.title).toBe('Appointment moved');
  });

  it('will not reschedule onto a taken slot', async () => {
    const s = await setup(slotAt(2, '10:00'));
    await makeAppointment((await createUser())._id, s.doctor._id, slotAt(3, '11:00'));
    const res = await s.asPatient
      .post(`${s.url}/reschedule`)
      .send({ start: slotAt(3, '11:00').toISOString() });
    expect(res.body.error.code).toBe('SLOT_TAKEN');
  });
});

describe('notes, calendar and payment', () => {
  it('shares visit notes and prescription with the patient but not with admins', async () => {
    const s = await setup(hoursFromNow(-3), { status: 'completed' });
    const body = {
      notes: 'Rest for two days.',
      prescription: [
        { medicine: 'Paracetamol', dosage: '500 mg', frequency: 'Twice a day', duration: '3 days' },
      ],
    };
    expect((await s.asPatient.put(`${s.url}/notes`).send(body)).status).toBe(403);
    expect((await s.asDoctor.put(`${s.url}/notes`).send(body)).status).toBe(200);
    const seen = await s.asPatient.get(s.url);
    expect(seen.body.appointment.notes).toBe('Rest for two days.');
    expect(seen.body.appointment.prescription[0].medicine).toBe('Paracetamol');
    const admin = await signedIn(await createUser({ role: 'admin' }));
    expect((await admin.get(s.url)).body.appointment).toMatchObject({ notes: '', prescription: [] });
  });

  it('offers a calendar file', async () => {
    const s = await setup(slotAt());
    const res = await s.asPatient.get(`${s.url}/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/calendar');
    expect(res.text).toContain('BEGIN:VCALENDAR');
    expect(res.text).toContain('Dr. Asha Menon');
  });

  it('records a test payment once', async () => {
    const s = await setup(slotAt());
    const res = await s.asPatient.post(`${s.url}/payment`).send({ paymentStatus: 'paid_test' });
    expect(res.body.appointment.paymentStatus).toBe('paid_test');
    expect((await s.asPatient.post(`${s.url}/payment`).send({ paymentStatus: 'paid_test' })).status).toBe(
      409,
    );
  });
});

describe('reviews', () => {
  it('accepts one review per completed visit and updates the rating', async () => {
    const s = await setup(hoursFromNow(-30), { status: 'completed' });
    const review = { appointmentId: s.appointment.id, rating: 4, comment: 'Very patient and clear.' };
    expect((await s.asPatient.post('/api/v1/reviews').send(review)).status).toBe(201);
    expect((await s.asPatient.post('/api/v1/reviews').send(review)).status).toBe(409);
    expect(await Review.countDocuments()).toBe(1);
    expect(await DoctorProfile.findById(s.doctor._id)).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
    expect((await lastNotice(s.account._id))?.title).toBe('New 4-star review');
  });

  it('refuses reviews of unfinished or someone else’s visits', async () => {
    const s = await setup(slotAt());
    const review = { appointmentId: s.appointment.id, rating: 5, comment: 'Great!' };
    expect((await s.asPatient.post('/api/v1/reviews').send(review)).status).toBe(409);
    await Appointment.updateOne({ _id: s.appointment._id }, { status: 'completed' });
    const stranger = await signedIn(await createUser());
    expect((await stranger.post('/api/v1/reviews').send(review)).status).toBe(404);
  });
});

describe('notifications', () => {
  it('lists newest first, counts unread, and can be read and cleared', async () => {
    const user = await createUser();
    const other = await createUser();
    for (const [i, owner] of [user, user, other].entries()) {
      await Notification.create({
        user: owner._id,
        type: 'booking',
        title: `Notice ${i}`,
        body: 'Body',
        link: '',
        createdAt: new Date(Date.now() - (10 - i) * 60_000),
      });
    }
    const agent = await signedIn(user);
    const list = await agent.get('/api/v1/notifications');
    expect(list.body.items.map((n: { title: string }) => n.title)).toEqual(['Notice 1', 'Notice 0']);
    expect((await agent.get('/api/v1/notifications/unread-count')).body.count).toBe(2);

    await agent.post(`/api/v1/notifications/${list.body.items[0].id}/read`);
    expect((await agent.get('/api/v1/notifications/unread-count')).body.count).toBe(1);
    await agent.post('/api/v1/notifications/read-all');
    expect((await agent.get('/api/v1/notifications/unread-count')).body.count).toBe(0);

    const theirs = await Notification.findOne({ user: other._id });
    expect((await agent.post(`/api/v1/notifications/${theirs?.id}/read`)).status).toBe(404);
    await agent.delete('/api/v1/notifications');
    expect(await Notification.countDocuments()).toBe(1);
  });
});
