import { createAvatar } from '@dicebear/core';
import { lorelei } from '@dicebear/collection';

/**
 * Illustrated avatars for seeded people. The Lorelei style is CC0 1.0 (public domain),
 * checked in node_modules/@dicebear/lorelei/LICENSE. They are drawn here, from a seed, so no
 * image host is involved and no real person's face is used.
 */
const BACKGROUNDS = ['d6f3ec', 'c7ece3', 'ffe4dd', 'fdebcf', 'e2edfb', 'ece4f8'];

const cache = new Map<string, string>();

export const AVATAR_SEED = /^[A-Za-z0-9._-]{1,80}$/;

export function avatarSvg(seed: string): string {
  const hit = cache.get(seed);
  if (hit) return hit;
  const svg = createAvatar(lorelei, {
    seed,
    backgroundColor: BACKGROUNDS,
    backgroundType: ['solid'],
    radius: 0,
  }).toString();
  // Bounded, so a stream of random seeds cannot grow memory.
  if (cache.size >= 500) cache.delete(cache.keys().next().value as string);
  cache.set(seed, svg);
  return svg;
}

/** The address stored on a seeded user. Served by `GET /api/v1/avatars/:seed.svg`. */
export const avatarPath = (seed: string) => `/api/v1/avatars/${seed}.svg`;
