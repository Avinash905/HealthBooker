/**
 * The Express app. It never calls `listen`, so it can run as a Vercel Function
 * (see /api/index.js) or inside a normal server (see index.ts).
 */
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinoHttp } from 'pino-http';
import { connectDb } from './db';
import { env } from './env';
import { forbidden } from './errors';
import { logger } from './logger';
import { apiNotFound, errorHandler, limit, loadUser } from './middleware';
import { adminRouter } from './routes/admin';
import { appointmentsRouter, reviewsRouter } from './routes/appointments';
import { authRouter } from './routes/auth';
import { applicationsRouter, doctorAreaRouter } from './routes/doctor';
import { meRouter } from './routes/me';
import { notificationsRouter } from './routes/notifications';
import { publicDoctorFilter, publicRouter } from './routes/public';
import { DoctorProfile, Specialty } from './models';
import { resetDemoData } from './seed/seed';
import { sweepAppointments } from './services/appointments';

/** Allows Google's sign-in button and Cloudinary uploads, and little else. */
const securityHeaders = () =>
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'https://accounts.google.com/gsi/client'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://accounts.google.com/gsi/',
          'https://api.cloudinary.com',
        ],
        frameSrc: ['https://accounts.google.com/gsi/'],
        workerSrc: ["'self'", 'blob:'],
        upgradeInsecureRequests: env.isProduction ? [] : null,
      },
    },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

export function createApp() {
  const app = express();
  // Believing X-Forwarded-For with no proxy in front would let anyone dodge the rate limits.
  app.set('trust proxy', env.trustProxy);
  app.use(securityHeaders());
  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        autoLogging: { ignore: (req) => !req.url?.startsWith('/api') || req.url === '/api/health' },
        serializers: {
          req: (req: { method: string; url: string }) => ({ method: req.method, url: req.url }),
          res: (res: { statusCode: number }) => ({ status: res.statusCode }),
        },
      }),
    );
  }

  // Answers without touching the database, so uptime pingers stay cheap.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'idle' });
  });

  const api = Router();
  api.use(
    cors({
      origin: (origin, done) => done(null, !origin || env.clientOrigins.includes(origin)),
      credentials: true,
    }),
  );
  api.use(limit(600, 5, 'Too many requests. Please slow down a little.'));
  api.use(express.json({ limit: '100kb' }));
  api.use(cookieParser());
  api.use(async (_req, _res, next) => {
    await connectDb();
    next();
  });

  /** Called daily by Vercel Cron, which sends `Authorization: Bearer <CRON_SECRET>`. */
  api.get('/v1/cron/reset-demo', async (req, res) => {
    if (!env.cronSecret || req.get('authorization') !== `Bearer ${env.cronSecret}`) throw forbidden();
    await resetDemoData();
    res.json({ ok: true });
  });

  api.use('/v1', loadUser);
  api.use('/v1', async (req, _res, next) => {
    // Housekeeping: if it fails, the request the user actually made still runs.
    if (req.user) {
      await sweepAppointments().catch((error: unknown) => logger.error({ err: error }, 'Sweep failed'));
    }
    next();
  });
  api.use('/v1/auth', authRouter());
  api.use('/v1/appointments', appointmentsRouter());
  api.use('/v1/reviews', reviewsRouter());
  api.use('/v1/notifications', notificationsRouter());
  api.use('/v1/me', meRouter());
  api.use('/v1/doctor-applications', applicationsRouter());
  api.use('/v1/doctor/me', doctorAreaRouter());
  api.use('/v1/admin', adminRouter());
  api.use('/v1', publicRouter());

  // Public pages for search engines. Vercel routes /sitemap.xml here (see vercel.json).
  app.get('/sitemap.xml', async (req, res) => {
    await connectDb();
    const origin = `${env.isProduction ? 'https' : req.protocol}://${req.get('host')}`;
    const [specialties, doctors] = await Promise.all([
      Specialty.find().select('slug').lean(),
      DoctorProfile.find(await publicDoctorFilter())
        .select('slug')
        .lean(),
    ]);
    const paths = [
      ...[
        '/',
        '/doctors',
        '/specialties',
        '/symptoms',
        '/for-doctors',
        '/about',
        '/faq',
        '/contact',
        '/privacy',
        '/terms',
      ],
      ...specialties.map((s) => `/specialties/${s.slug}`),
      ...doctors.map((d) => `/doctors/${d.slug}`),
    ];
    const urls = paths.map((p) => `  <url><loc>${origin}${p}</loc></url>`).join('\n');
    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=3600')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      );
  });

  app.use('/api', api);
  // Unknown API paths get a JSON 404, never the web page.
  app.use('/api', apiNotFound);

  // On Vercel the CDN serves the web app. Elsewhere (Render, local preview) Express does.
  const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (!process.env.VERCEL && existsSync(join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false }));
    app.get('/{*path}', (_req, res) => res.sendFile(join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;
