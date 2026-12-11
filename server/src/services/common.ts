/** Small helpers used across routes. */
import { TIMEZONE, type NotificationType, type Paginated } from '@healthbooker/shared';
import type { Request } from 'express';
import { AuditLog, DoctorProfile, Notification, Review, User, type ObjectId, type UserDoc } from '../models';
import { fullName } from './serializers';

export function formatWhen(date: Date) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export interface NotificationInput {
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  appointment?: ObjectId | string;
}

export async function notify(userId: ObjectId | string, input: NotificationInput) {
  await Notification.create({ user: userId, ...input });
}

export async function notifyAdmins(input: NotificationInput) {
  const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').lean();
  if (admins.length) await Notification.insertMany(admins.map((a) => ({ user: a._id, ...input })));
}

export async function audit(actor: UserDoc, action: string, summary: string) {
  await AuditLog.create({
    actor: actor._id,
    actorName: fullName(actor),
    action,
    summary,
    seeded: actor.isDemo,
  });
}

export async function recomputeRating(doctorId: ObjectId | string) {
  const reviews = await Review.find({ doctor: doctorId, hidden: false }).select('rating').lean();
  const total = reviews.reduce((sum, r) => sum + r.rating, 0);
  await DoctorProfile.updateOne(
    { _id: doctorId },
    {
      ratingCount: reviews.length,
      ratingAvg: reviews.length ? Math.round((total / reviews.length) * 10) / 10 : 0,
    },
  );
}

export function pageParams(req: Request, defaultLimit = 10) {
  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const limit = Math.min(50, Math.max(1, Math.floor(Number(req.query.limit)) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function paginated<T>(items: T[], total: number, page: number, limit: number): Paginated<T> {
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** A query-string value as a trimmed string ("" when absent or repeated). */
export function queryString(req: Request, name: string): string {
  const value = req.query[name];
  return typeof value === 'string' ? value.trim().slice(0, 100) : '';
}

export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function uniqueDoctorSlug(name: string) {
  const base = `dr-${slugify(name) || 'doctor'}`;
  let slug = base;
  for (let n = 2; await DoctorProfile.exists({ slug }); n++) slug = `${base}-${n}`;
  return slug;
}
