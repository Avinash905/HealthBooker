/**
 * The demo admin is open to anyone on the internet, so it may only change demo content
 * and must never see a real person's contact details.
 */
import { forbidden } from '../errors';
import type { UserDoc } from '../models';

export interface DemoOwned {
  seeded?: boolean | null;
  isDemo?: boolean | null;
}

export const isDemoContent = (record: DemoOwned) => Boolean(record.seeded || record.isDemo);

export function assertDemoSafe(actor: UserDoc, record: DemoOwned | null | undefined) {
  if (actor.isDemo && record && !isDemoContent(record)) {
    throw forbidden('The demo admin can only change demo data. Real accounts are protected.', 'DEMO_LOCKED');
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
