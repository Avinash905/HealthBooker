import { addDaysToKey, fromIst, istDateKey } from '@healthbooker/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import app from '../src/app';
import { SESSION_COOKIE, signSession } from '../src/auth/session';
import { connectDb, disconnectDb } from '../src/db';
import {
  ALL_MODELS,
  Appointment,
  DoctorProfile,
  Specialty,
  User,
  type AppointmentDoc,
  type ObjectId,
  type UserDoc,
} from '../src/models';

export { app };

/** Gives each test file its own database, emptied before every test unless told otherwise. */
export function useDatabase({ clearEach = true } = {}) {
  beforeAll(async () => {
    process.env.MONGO_URI = `${inject('mongoUri')}test-${randomUUID().slice(0, 8)}`;
    await connectDb();
    await Promise.all(ALL_MODELS.map((m) => m.init()));
  });
  if (clearEach) {
    beforeEach(async () => {
      await Promise.all(ALL_MODELS.map((m) => m.collection.deleteMany({})));
    });
  }
  afterAll(async () => {
    const { default: mongoose } = await import('mongoose');
    await mongoose.connection.dropDatabase();
    await disconnectDb();
  });
}

let counter = 0;

export async function createUser(overrides: Record<string, unknown> = {}): Promise<UserDoc> {
  counter += 1;
  const user = await User.create({
    firstName: 'Test',
    lastName: `Person${counter}`,
    email: `person${counter}-${randomUUID().slice(0, 6)}@example.com`,
    phone: '+91 98765 43210',
    authProvider: 'google',
    googleId: `google-${randomUUID()}`,
    role: 'patient',
    onboarded: true,
    ...overrides,
  } as object);
  return user as unknown as UserDoc;
}

export async function createSpecialty(name = 'Cardiology') {
  const slug = name.toLowerCase().replace(/\s+/g, '-');
  return (
    (await Specialty.findOne({ slug })) ??
    Specialty.create({ name, slug, icon: 'heart', description: 'Heart and blood pressure care.' })
  );
}

const ALL_DAY = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '00:00', end: '23:30' }));

export async function createDoctor(
  profile: Record<string, unknown> = {},
  user: Record<string, unknown> = {},
) {
  const account = await createUser({
    role: 'doctor',
    firstName: 'Asha',
    lastName: `Doc${counter + 1}`,
    ...user,
  });
  const specialty = await createSpecialty();
  const doctor = await DoctorProfile.create({
    user: account._id,
    slug: `dr-${randomUUID().slice(0, 8)}`,
    name: `${account.firstName} ${account.lastName}`,
    specialty: specialty._id,
    qualifications: ['MBBS'],
    registrationNo: 'REG-12345',
    experienceYears: 8,
    fee: 600,
    languages: ['English'],
    bio: 'An experienced doctor who takes time to listen to every patient.',
    clinic: { name: 'Test Clinic', address: '1 Test Street', city: 'Pune' },
    modes: ['clinic', 'video'],
    availability: ALL_DAY,
    slotMinutes: 30,
    approvalStatus: 'approved',
    ...profile,
  });
  return { account, doctor };
}

/** A supertest agent that is signed in as `user`. */
export async function signedIn(user: UserDoc) {
  const cookie = `${SESSION_COOKIE}=${await signSession(user.id)}`;
  const agent = request.agent(app);
  agent.set('Cookie', cookie);
  return agent;
}

export const anonymous = () => request(app);

/** A slot `days` from today at `time` IST. */
export const slotAt = (days = 2, time = '10:00') => fromIst(addDaysToKey(istDateKey(), days), time);

/** Inserts an appointment directly, which is the only way to create one in the past. */
export async function makeAppointment(
  patientId: ObjectId,
  doctorId: ObjectId,
  start: Date,
  overrides: Record<string, unknown> = {},
): Promise<AppointmentDoc> {
  const appointment = await Appointment.create({
    patient: patientId,
    doctor: doctorId,
    start,
    end: new Date(start.getTime() + 30 * 60_000),
    mode: 'clinic',
    reason: 'Check-up',
    status: 'confirmed',
    fee: 600,
    ...overrides,
  } as object);
  return appointment as unknown as AppointmentDoc;
}

export const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000);
