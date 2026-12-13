import { describe, expect, it, vi } from 'vitest';
import { verifyGoogleToken } from '../src/auth/google';

const verifyIdToken = vi.hoisted(() => vi.fn());
vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = verifyIdToken;
  },
}));

const ticket = (payload: object) => ({ getPayload: () => payload });

describe('verifyGoogleToken', () => {
  it('asks Google to check the token was issued for this app', async () => {
    verifyIdToken.mockResolvedValue(
      ticket({ sub: '1', email: 'A@Example.com', email_verified: true, name: 'Asha Rao' }),
    );
    const profile = await verifyGoogleToken('token');
    expect(verifyIdToken).toHaveBeenCalledWith({ idToken: 'token', audience: process.env.GOOGLE_CLIENT_ID });
    expect(profile).toMatchObject({
      googleId: '1',
      email: 'a@example.com',
      firstName: 'Asha',
      lastName: 'Rao',
    });
  });

  it('rejects an unverified email', async () => {
    verifyIdToken.mockResolvedValue(ticket({ sub: '1', email: 'a@example.com', email_verified: false }));
    await expect(verifyGoogleToken('token')).rejects.toThrow('Unverified');
  });

  it('passes on Google rejecting the token', async () => {
    verifyIdToken.mockRejectedValue(new Error('Wrong recipient'));
    await expect(verifyGoogleToken('token')).rejects.toThrow('Wrong recipient');
  });
});
