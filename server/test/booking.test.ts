import { addDaysToKey, fromIst, istDateKey, weekdayOf } from '@healthbooker/shared';
import { describe, expect, it } from 'vitest';
import { Appointment, Notification } from '../src/models';
import { anonymous, createDoctor, createUser, signedIn, slotAt, useDatabase } from './helpers';

useDatabase();

const booking = (doctorId: string, start: Date, extra = {}) => ({
  doctorId,
  start: start.toISOString(),
  mode: 'clinic',
  reason: 'Chest feels tight on the stairs',
  ...extra,
});

async function setup() {
  const { account, doctor } = await createDoctor();
  const patient = await createUser({ firstName: 'Priya', lastName: 'Shah' });
  return { account, doctor, patient, agent: await signedIn(patient) };
}

describe('booking a slot', () => {
  it('books a free slot and tells both people, with the right names', async () => {
    const { account, doctor, patient, agent } = await setup();
    const res = await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt()));
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ status: 'pending', fee: 600, mode: 'clinic' });
    expect(res.body.appointment.doctor.name).toBe(`Dr. ${doctor.name}`);

    const toDoctor = await Notification.findOne({ user: account._id });
    expect(toDoctor?.body).toContain('Priya Shah');
    const toPatient = await Notification.findOne({ user: patient._id });
    expect(toPatient?.body).toContain(`Dr. ${doctor.name}`);
  });

  it('rejects a time in the past', async () => {
    const { doctor, agent } = await setup();
    const res = await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt(-1)));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PAST_SLOT');
  });

  it('rejects a time more than 60 days away', async () => {
    const { doctor, agent } = await setup();
    const res = await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt(75)));
    expect(res.body.error.code).toBe('TOO_FAR');
  });

  it('rejects times outside working hours, off the slot grid or on a day off', async () => {
    const date = addDaysToKey(istDateKey(), 3);
    const { doctor } = await createDoctor({
      availability: [{ day: weekdayOf(date), start: '10:00', end: '12:00' }],
      daysOff: [addDaysToKey(date, 7)],
    });
    const agent = await signedIn(await createUser());
    for (const start of [
      fromIst(date, '03:00'),
      fromIst(date, '10:10'),
      fromIst(date, '12:00'),
      fromIst(addDaysToKey(date, 1), '10:00'),
      fromIst(addDaysToKey(date, 7), '10:00'),
    ]) {
      const res = await agent.post('/api/v1/appointments').send(booking(doctor.id, start));
      expect(res.body.error?.code, start.toISOString()).toBe('OUTSIDE_HOURS');
    }
    const ok = await agent.post('/api/v1/appointments').send(booking(doctor.id, fromIst(date, '11:30')));
    expect(ok.status).toBe(201);
  });

  it('does not let a doctor book themselves', async () => {
    const { account, doctor } = await createDoctor();
    const agent = await signedIn(account);
    const res = await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt()));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OWN_BOOKING');
  });

  it('does not book a slot twice', async () => {
    const { doctor, agent } = await setup();
    await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt()));
    const other = await signedIn(await createUser());
    const res = await other.post('/api/v1/appointments').send(booking(doctor.id, slotAt()));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_TAKEN');
  });

  it('lets only one of several simultaneous requests win', async () => {
    const { doctor } = await setup();
    const agents = await Promise.all(Array.from({ length: 5 }, async () => signedIn(await createUser())));
    const results = await Promise.all(
      agents.map((a) => a.post('/api/v1/appointments').send(booking(doctor.id, slotAt()))),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await Appointment.countDocuments({ doctor: doctor._id })).toBe(1);
    // Losing requests must not leave notifications behind.
    expect(await Notification.countDocuments()).toBe(2);
  });

  it('does not let a patient be in two places at once', async () => {
    const { doctor, agent } = await setup();
    const second = (await createDoctor()).doctor;
    await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt()));
    const res = await agent.post('/api/v1/appointments').send(booking(second.id, slotAt()));
    expect(res.body.error.code).toBe('PATIENT_BUSY');
  });

  it('frees the slot again after a cancellation', async () => {
    const { doctor, agent } = await setup();
    const first = await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt()));
    await agent
      .post(`/api/v1/appointments/${first.body.appointment.id}/cancel`)
      .send({ reason: 'Plans changed' });
    const other = await signedIn(await createUser());
    expect((await other.post('/api/v1/appointments').send(booking(doctor.id, slotAt()))).status).toBe(201);
  });

  it('validates the input', async () => {
    const { doctor, agent } = await setup();
    const noReason = await agent
      .post('/api/v1/appointments')
      .send(booking(doctor.id, slotAt(), { reason: '' }));
    expect(noReason.status).toBe(400);
    const noTime = await agent
      .post('/api/v1/appointments')
      .send({ doctorId: doctor.id, mode: 'clinic', reason: 'Hello there' });
    expect(noTime.status).toBe(400);
    const clinicOnly = (await createDoctor({ modes: ['clinic'] })).doctor;
    const video = await agent
      .post('/api/v1/appointments')
      .send(booking(clinicOnly.id, slotAt(), { mode: 'video' }));
    expect(video.body.error.code).toBe('MODE_UNAVAILABLE');
  });

  it('refuses doctors who are not approved', async () => {
    const pending = (await createDoctor({ approvalStatus: 'pending' })).doctor;
    const agent = await signedIn(await createUser());
    expect((await agent.post('/api/v1/appointments').send(booking(pending.id, slotAt()))).status).toBe(404);
  });
});

describe('slots', () => {
  it('shows taken and past slots as unavailable', async () => {
    const { doctor, agent } = await setup();
    await agent.post('/api/v1/appointments').send(booking(doctor.id, slotAt(2, '10:00')));
    const date = istDateKey(slotAt(2));
    const res = await anonymous().get(`/api/v1/doctors/${doctor.slug}/slots?date=${date}`);
    const byTime = Object.fromEntries(
      res.body.slots.map((s: { time: string; available: boolean }) => [s.time, s.available]),
    );
    expect(byTime['10:00']).toBe(false);
    expect(byTime['10:30']).toBe(true);

    const today = await anonymous().get(`/api/v1/doctors/${doctor.slug}/slots?date=${istDateKey()}`);
    for (const slot of today.body.slots) {
      if (new Date(slot.start) < new Date()) expect(slot.available).toBe(false);
    }
  });

  it('returns nothing for past or nonsense dates', async () => {
    const { doctor } = await createDoctor();
    for (const date of ['2001-01-01', 'not-a-date', '2026-13-45']) {
      const res = await anonymous().get(`/api/v1/doctors/${doctor.slug}/slots?date=${date}`);
      expect(res.body.slots).toEqual([]);
    }
  });
});

describe('doctor directory', () => {
  it('searches, filters, sorts and pages', async () => {
    await createDoctor({
      name: 'Meera Nair',
      fee: 300,
      experienceYears: 3,
      ratingAvg: 4.1,
      clinic: { name: 'A', address: 'Street 1', city: 'Pune' },
    });
    await createDoctor({
      name: 'Rohan Kapoor',
      fee: 900,
      experienceYears: 20,
      ratingAvg: 4.9,
      modes: ['clinic'],
      clinic: { name: 'B', address: 'Street 2', city: 'Delhi' },
    });
    await createDoctor({ name: 'Hidden One', approvalStatus: 'pending' });

    const get = async (query: string) =>
      (await anonymous().get(`/api/v1/doctors?${query}`)).body as {
        items: { name: string }[];
        total: number;
        pages: number;
      };
    const names = async (query: string) => (await get(query)).items.map((d) => d.name);

    expect(await names('')).toEqual(['Dr. Rohan Kapoor', 'Dr. Meera Nair']);
    expect(await names('sort=fee_low')).toEqual(['Dr. Meera Nair', 'Dr. Rohan Kapoor']);
    expect(await names('q=dr.+meera')).toEqual(['Dr. Meera Nair']);
    expect(await names('city=Delhi')).toEqual(['Dr. Rohan Kapoor']);
    expect(await names('maxFee=500')).toEqual(['Dr. Meera Nair']);
    expect(await names('minExp=10')).toEqual(['Dr. Rohan Kapoor']);
    expect(await names('minRating=4.5')).toEqual(['Dr. Rohan Kapoor']);
    expect(await names('mode=video')).toEqual(['Dr. Meera Nair']);
    expect(await names('specialty=does-not-exist')).toEqual([]);
    expect(await names('q=(.*')).toEqual([]);
    expect(await get('limit=1&page=2')).toMatchObject({ total: 2, pages: 2 });
    expect((await get('availableToday=true')).total).toBeLessThanOrEqual(2);
  });
});
