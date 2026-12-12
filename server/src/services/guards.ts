/**
 * The one place that decides what a public demo account may see and change.
 *
 * Anyone on the internet can sign in as the demo patient, doctor or admin with one click, so
 * those accounts are limited to demo records: seeded data and the demo accounts themselves.
 * Nothing about a real person is listed, searched, opened, counted or changed by them.
 * Every query a demo account can reach is narrowed with `scopeFor`, every write is checked
 * with the `assert…` helpers, and `notify` (services/common.ts) never tells a demo account
 * about a real person.
 */
import { forbidden } from '../errors';
import { Appointment, DoctorProfile, User, type ObjectId, type UserDoc } from '../models';

export interface DemoOwned {
  seeded?: boolean | null;
  isDemo?: boolean | null;
}

export const isDemoContent = (record: DemoOwned) => Boolean(record.seeded || record.isDemo);

const DEMO_USERS = { $or: [{ seeded: true }, { isDemo: true }] };

export async function demoUserIds(): Promise<ObjectId[]> {
  const users = await User.find(DEMO_USERS).select('_id').lean();
  return users.map((u) => u._id);
}

type Filter = Record<string, unknown>;

/** One filter per kind of record, to be combined with a query using `within`. */
export interface Scope {
  users: Filter;
  /** Doctor profiles and applications. */
  doctors: Filter;
  appointments: Filter;
  reviews: Filter;
  messages: Filter;
  auditLog: Filter;
}

const EVERYTHING: Scope = {
  users: {},
  doctors: {},
  appointments: {},
  reviews: {},
  messages: {},
  auditLog: {},
};

export async function scopeFor(viewer: UserDoc): Promise<Scope> {
  if (!viewer.isDemo) return EVERYTHING;
  const ids = await demoUserIds();
  return {
    users: DEMO_USERS,
    doctors: { user: { $in: ids } },
    appointments: { patient: { $in: ids } },
    reviews: { patient: { $in: ids } },
    // A message typed into the public form is a real person's, whoever was signed in.
    messages: { seeded: true },
    // Entries written by demo accounts and the seed. A real admin's actions stay private.
    auditLog: { seeded: true },
  };
}

export const within = (filter: Filter, scope: Filter): Filter => ({ $and: [filter, scope] });

const locked = (message = 'The demo admin can only change demo data. Real accounts are protected.') =>
  forbidden(message, 'DEMO_LOCKED');

export function assertDemoSafe(actor: UserDoc, record: DemoOwned | null | undefined) {
  if (actor.isDemo && record && !isDemoContent(record)) throw locked();
}

/**
 * Suspending or removing a doctor cancels or erases their appointments, so the demo admin
 * may not do it once a real person has booked them.
 */
export async function assertNoRealBookings(actor: UserDoc, doctorUserId: ObjectId) {
  if (!actor.isDemo) return;
  const profile = await DoctorProfile.findOne({ user: doctorUserId }).select('_id').lean();
  if (!profile) return;
  const real = await Appointment.exists({ doctor: profile._id, patient: { $nin: await demoUserIds() } });
  if (real) {
    throw locked("A real person has booked this doctor, so the demo admin can't suspend or remove them.");
  }
}

export function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}•••@${domain ?? ''}`;
}

export const emailFor = (viewer: UserDoc, record: DemoOwned & { email: string }) =>
  viewer.isDemo && !isDemoContent(record) ? maskEmail(record.email) : record.email;

export const phoneFor = (viewer: UserDoc, record: DemoOwned & { phone?: string | null }) =>
  viewer.isDemo && !isDemoContent(record) ? '' : (record.phone ?? '');
