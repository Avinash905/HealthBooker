import { describe, expect, it, vi } from 'vitest';
import { signSession } from '../src/auth/session';
import { User } from '../src/models';
import { anonymous, app, createUser, signedIn, useDatabase } from './helpers';
import request from 'supertest';

// Google's verification is replaced, so no network or real Google account is needed.
vi.mock('../src/auth/google', () => ({
  verifyGoogleToken: vi.fn(async (token: string) => {
    const emails: Record<string, string> = {
      'good-google-token': 'priya@example.com',
      'admin-google-token': 'boss@example.com',
    };
    const email = emails[token];
    if (!email) throw new Error('Wrong audience or bad signature');
    return { googleId: `sub-${email}`, email, firstName: 'Priya', lastName: 'Shah', picture: '' };
  }),
}));

useDatabase();

const login = (credential: string, extra = {}) =>
  anonymous()
    .post('/api/v1/auth/google')
    .send({ credential, ...extra });

describe('Google sign-in', () => {
  it('creates a patient and sets an httpOnly session cookie', async () => {
    const res = await login('good-google-token');
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'priya@example.com', role: 'patient', onboarded: false });
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toContain('hb_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');

    const me = await anonymous().get('/api/v1/auth/me').set('Cookie', cookie);
    expect(me.body.user.email).toBe('priya@example.com');
  });

  it('reuses the account on the next sign-in', async () => {
    await login('good-google-token');
    await login('good-google-token');
    expect(await User.countDocuments()).toBe(1);
  });

  it('links an existing account with the same email', async () => {
    const existing = await createUser({ email: 'priya@example.com', googleId: undefined });
    const res = await login('good-google-token');
    expect(res.body.user.id).toBe(existing.id);
  });

  it('rejects a fake or foreign token', async () => {
    const res = await login('forged-token-value');
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await User.countDocuments()).toBe(0);
  });

  it('ignores a role sent by the browser', async () => {
    const res = await login('good-google-token', { role: 'admin', isAdmin: true });
    expect(res.body.user.role).toBe('patient');
  });

  it('makes listed emails admins', async () => {
    const res = await login('admin-google-token');
    expect(res.body.user.role).toBe('admin');
  });

  it('blocks suspended accounts', async () => {
    await createUser({ email: 'priya@example.com', status: 'suspended' });
    const res = await login('good-google-token');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SUSPENDED');
  });
});

describe('demo sign-in', () => {
  it.each(['patient', 'doctor', 'admin'])('signs in the demo %s', async (role) => {
    await createUser({ role, isDemo: true, authProvider: 'demo', googleId: undefined });
    const res = await anonymous().post('/api/v1/auth/demo').send({ role });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ role, isDemo: true });
  });

  it('explains when the demo data is missing', async () => {
    const res = await anonymous().post('/api/v1/auth/demo').send({ role: 'patient' });
    expect(res.status).toBe(503);
  });

  it('rejects an unknown role', async () => {
    const res = await anonymous().post('/api/v1/auth/demo').send({ role: 'root' });
    expect(res.status).toBe(400);
  });
});

describe('sessions', () => {
  it('answers immediately with 401 when there is no or a broken token', async () => {
    for (const cookie of ['', 'hb_session=garbage', 'hb_session=a.b.c']) {
      const res = await anonymous().get('/api/v1/appointments').set('Cookie', cookie).timeout(5000);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('logs an expired session out cleanly', async () => {
    const user = await createUser();
    const eightDaysAgo = Math.floor(Date.now() / 1000) - 8 * 86_400;
    const cookie = `hb_session=${await signSession(user.id, eightDaysAgo)}`;

    const me = await anonymous().get('/api/v1/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.user).toBeNull();
    expect(me.headers['set-cookie'][0]).toContain('hb_session=;');
    expect((await anonymous().get('/api/v1/appointments').set('Cookie', cookie)).status).toBe(401);
  });

  it('renews a session that is more than a day old', async () => {
    const user = await createUser();
    const twoDaysAgo = Math.floor(Date.now() / 1000) - 2 * 86_400;
    const res = await anonymous()
      .get('/api/v1/auth/me')
      .set('Cookie', `hb_session=${await signSession(user.id, twoDaysAgo)}`);
    expect(res.body.user.id).toBe(user.id);
    expect(res.headers['set-cookie'][0]).toMatch(/hb_session=ey/);
  });

  it('stops working as soon as the account is suspended', async () => {
    const user = await createUser();
    const agent = await signedIn(user);
    await User.updateOne({ _id: user._id }, { status: 'suspended' });
    expect((await agent.get('/api/v1/appointments')).status).toBe(401);
  });

  it('clears the cookie on logout', async () => {
    const res = await anonymous().post('/api/v1/auth/logout');
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toContain('hb_session=;');
  });

  it('saves phone and city on onboarding', async () => {
    const agent = await signedIn(await createUser({ onboarded: false, phone: '' }));
    const bad = await agent.post('/api/v1/auth/onboarding').send({ phone: '12', city: 'Pune' });
    expect(bad.status).toBe(400);
    const res = await agent.post('/api/v1/auth/onboarding').send({ phone: '+91 98765 43210', city: 'Pune' });
    expect(res.body.user).toMatchObject({ onboarded: true, city: 'Pune', phone: '+91 98765 43210' });
  });

  it('rate limits repeated sign-in attempts', async () => {
    process.env.RATE_LIMIT_DISABLED = 'false';
    try {
      let last = 0;
      for (let i = 0; i < 31; i++) {
        last = (await request(app).post('/api/v1/auth/google').send({ credential: 'forged-token-value' }))
          .status;
      }
      expect(last).toBe(429);
    } finally {
      process.env.RATE_LIMIT_DISABLED = 'true';
    }
  });
});
