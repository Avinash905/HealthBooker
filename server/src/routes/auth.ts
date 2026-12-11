import { demoLoginSchema, googleLoginSchema, onboardingSchema } from '@healthbooker/shared';
import { Router } from 'express';
import { verifyGoogleToken, type GoogleProfile } from '../auth/google';
import { clearSessionCookie, setSessionCookie } from '../auth/session';
import { env } from '../env';
import { ApiError, forbidden, parse, unauthorized } from '../errors';
import { currentUser, limit, requireAuth } from '../middleware';
import { User, type UserDoc } from '../models';
import { toSessionUser } from '../services/serializers';

const assertActive = (user: UserDoc) => {
  if (user.status === 'suspended') {
    throw forbidden('This account is suspended. Contact us if you think this is a mistake.', 'SUSPENDED');
  }
};

/** Finds the account for a verified Google profile (by Google id, then email), or creates one. */
async function findOrCreateGoogleUser(g: GoogleProfile) {
  const isListedAdmin = env.adminEmails.includes(g.email);
  const user =
    (await User.findOne({ googleId: g.googleId })) ?? (await User.findOne({ email: g.email, isDemo: false }));

  if (!user) {
    return User.create({
      firstName: g.firstName,
      lastName: g.lastName,
      email: g.email,
      googleId: g.googleId,
      authProvider: 'google',
      avatarUrl: g.picture,
      role: isListedAdmin ? 'admin' : 'patient',
      onboarded: isListedAdmin,
    });
  }
  user.googleId = g.googleId;
  user.authProvider = 'google';
  user.seeded = false;
  if (!user.avatarUrl) user.avatarUrl = g.picture;
  if (isListedAdmin) user.role = 'admin';
  await user.save();
  return user;
}

export function authRouter() {
  const router = Router();
  const loginLimit = limit(30, 15, 'Too many sign-in attempts. Please wait a few minutes and try again.');

  router.post('/google', loginLimit, async (req, res) => {
    if (!env.googleClientId) {
      throw new ApiError(503, 'GOOGLE_DISABLED', 'Google sign-in is not set up on this server');
    }
    const { credential } = parse(googleLoginSchema, req.body);
    let profile: GoogleProfile;
    try {
      profile = await verifyGoogleToken(credential);
    } catch {
      throw unauthorized('Google sign-in failed. Please try again.');
    }
    const user = await findOrCreateGoogleUser(profile);
    assertActive(user);
    await setSessionCookie(res, user.id);
    res.json({ user: await toSessionUser(user) });
  });

  router.post('/demo', loginLimit, async (req, res) => {
    const { role } = parse(demoLoginSchema, req.body);
    const user = await User.findOne({ isDemo: true, role });
    if (!user)
      throw new ApiError(503, 'NO_DEMO_DATA', 'Demo accounts are not loaded yet. Run the seed script.');
    assertActive(user);
    await setSessionCookie(res, user.id);
    res.json({ user: await toSessionUser(user) });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.get('/me', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ user: req.user ? await toSessionUser(req.user) : null });
  });

  router.post('/onboarding', requireAuth, async (req, res) => {
    const user = currentUser(req);
    const { phone, city } = parse(onboardingSchema, req.body);
    user.set({ phone, city, onboarded: true });
    await user.save();
    res.json({ user: await toSessionUser(user) });
  });

  return router;
}
