import { createAvatar } from '@dicebear/core';
import { lorelei } from '@dicebear/collection';

/**
 * Illustrated avatars for seeded people, drawn here from a seed so no image host is involved and no
 * real person's face is used. The Lorelei style is CC0 1.0 (public domain), checked in
 * node_modules/@dicebear/lorelei/LICENSE.
 *
 * Nothing is left to chance: every feature comes from a short list that was checked by eye, so each
 * face looks calm and friendly. Skin, hair and eye colours are fixed ranges too. The seed carries a
 * gender prefix ("f-", "m-") so men and women get different hair; anything else gets a neutral mix.
 */
export type AvatarGender = 'f' | 'm' | 'x';

const variants = (prefix: string, numbers: number[]) =>
  numbers.map((n) => `${prefix}${String(n).padStart(2, '0')}`);

const MEN_HAIR = variants('variant', [1, 2, 3, 7, 8, 9, 11, 12, 43, 46]);
const WOMEN_HAIR = variants('variant', [13, 14, 15, 16, 19, 21, 23, 31, 33, 35, 40, 41, 45]);
const NEUTRAL_HAIR = variants('variant', [2, 8, 12, 15, 16, 43]);

const FACE = {
  eyes: variants('variant', [2, 4, 6, 7, 10, 11, 13, 16, 20, 21, 24]),
  eyebrows: variants('variant', [2, 5]),
  mouth: variants('happy', [2, 5, 6]),
  nose: variants('variant', [1, 2, 3, 4, 5, 6]),
  head: variants('variant', [1, 2, 3, 4]),
  glasses: variants('variant', [1, 3, 4]),
};

// A range of South Asian skin tones, light wheatish to deep brown, and dark hair.
const SKIN = ['e3b48a', 'd9a173', 'cd9262', 'c08354', 'ad7048', '96603c'];
const HAIR = ['1b1310', '2b1b12', '3a2418'];
// Soft backgrounds that sit well on the teal and coral palette, in light and dark.
const BACKGROUNDS = ['d6f3ec', 'c7ece3', 'ffe4dd', 'fdebcf', 'e2edfb', 'ece4f8'];

const cache = new Map<string, string>();

/** `[fmx]-` then letters, digits, dots, dashes. A missing prefix means neutral. */
export const AVATAR_SEED = /^(?:[fmx]-)?[A-Za-z0-9._-]{1,80}$/;

export function avatarSvg(seed: string): string {
  const hit = cache.get(seed);
  if (hit) return hit;
  const gender: AvatarGender = /^[fm]-/.test(seed) ? (seed[0] as AvatarGender) : 'x';
  const svg = createAvatar(lorelei, {
    seed,
    hair: gender === 'm' ? MEN_HAIR : gender === 'f' ? WOMEN_HAIR : NEUTRAL_HAIR,
    ...FACE,
    skinColor: SKIN,
    hairColor: HAIR,
    eyesColor: ['1b1310'],
    eyebrowsColor: ['1b1310'],
    mouthColor: ['8a3b2f'],
    glassesProbability: 25,
    beard: ['variant02'],
    beardProbability: gender === 'm' ? 6 : 0,
    earrings: ['variant01'],
    earringsProbability: gender === 'f' ? 30 : 0,
    freckles: ['variant01'],
    frecklesProbability: 0,
    hairAccessories: ['flowers'],
    hairAccessoriesProbability: 0,
    backgroundColor: BACKGROUNDS,
    backgroundType: ['solid'],
    radius: 0,
  } as never).toString();
  // Bounded, so a stream of random seeds cannot grow memory.
  if (cache.size >= 500) cache.delete(cache.keys().next().value as string);
  cache.set(seed, svg);
  return svg;
}

/** The address stored on a seeded user. Served by `GET /api/v1/avatars/:seed.svg`. */
export const avatarPath = (key: string, gender: unknown) =>
  `/api/v1/avatars/${gender === 'female' ? 'f' : gender === 'male' ? 'm' : 'x'}-${key}.svg`;
