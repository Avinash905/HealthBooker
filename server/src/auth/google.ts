import { OAuth2Client } from 'google-auth-library';
import { env } from '../env';

const client = new OAuth2Client();

export interface GoogleProfile {
  googleId: string;
  email: string;
  firstName: string;
  lastName: string;
  picture: string;
}

/** Checks signature, expiry and audience with Google, then requires a verified email. */
export async function verifyGoogleToken(idToken: string): Promise<GoogleProfile> {
  const ticket = await client.verifyIdToken({ idToken, audience: env.googleClientId });
  const p = ticket.getPayload();
  if (!p?.sub || !p.email || !p.email_verified) throw new Error('Unverified Google account');
  const [first = '', ...rest] = (p.name ?? '').split(' ');
  return {
    googleId: p.sub,
    email: p.email.toLowerCase(),
    firstName: p.given_name || first || p.email.split('@')[0],
    lastName: p.family_name || rest.join(' '),
    picture: p.picture ?? '',
  };
}
