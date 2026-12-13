import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Appointment, User } from '../src/models';
import {
  anonymous,
  createDoctor,
  createUser,
  hoursFromNow,
  makeAppointment,
  signedIn,
  useDatabase,
} from './helpers';

useDatabase();

const ID = '0123456789abcdef01234567';
const ADMIN_ROUTES: [string, string][] = [
  ['get', '/stats'],
  ['get', '/users'],
  ['patch', `/users/${ID}`],
  ['delete', `/users/${ID}`],
  ['get', '/doctors'],
  ['patch', `/doctors/${ID}`],
  ['delete', `/doctors/${ID}`],
  ['get', '/applications'],
  ['post', `/applications/${ID}/approve`],
  ['post', `/applications/${ID}/reject`],
  ['get', '/appointments'],
  ['post', '/specialties'],
  ['patch', `/specialties/${ID}`],
  ['delete', `/specialties/${ID}`],
  ['get', '/reviews'],
  ['patch', `/reviews/${ID}`],
  ['get', '/messages'],
  ['patch', `/messages/${ID}`],
  ['delete', `/messages/${ID}`],
  ['get', '/audit-log'],
  ['post', '/demo-reset'],
];

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

describe('role checks', () => {
  it('gives 401 to visitors and 403 to patients and doctors on every admin route', async () => {
    const patient = await signedIn(await createUser());
    const doctor = await signedIn((await createDoctor()).account);
    for (const [method, path] of ADMIN_ROUTES) {
      const url = `/api/v1/admin${path}`;
      expect((await anonymous()[method as Method](url)).status, `anonymous ${method} ${path}`).toBe(401);
      expect((await patient[method as Method](url)).status, `patient ${method} ${path}`).toBe(403);
      expect((await doctor[method as Method](url)).status, `doctor ${method} ${path}`).toBe(403);
    }
  });

  it('keeps the doctor area for doctors', async () => {
    const patient = await signedIn(await createUser());
    const admin = await signedIn(await createUser({ role: 'admin' }));
    for (const path of ['', '/dashboard', '/calendar', '/patients', '/reviews']) {
      expect((await patient.get(`/api/v1/doctor/me${path}`)).status).toBe(403);
      expect((await admin.get(`/api/v1/doctor/me${path}`)).status).toBe(403);
    }
    expect((await patient.put('/api/v1/doctor/me/availability').send({})).status).toBe(403);
  });

  it('requires sign-in for private routes', async () => {
    for (const path of [
      '/appointments',
      '/notifications',
      '/me/dashboard',
      '/me/favorites',
      '/doctor-applications/mine',
    ]) {
      expect((await anonymous().get(`/api/v1${path}`)).status, path).toBe(401);
    }
  });

  it("hides other people's appointments and refuses to change them", async () => {
    const { doctor } = await createDoctor();
    const owner = await createUser();
    const appointment = await makeAppointment(owner._id, doctor._id, hoursFromNow(-3));
    const stranger = await signedIn(await createUser());
    const otherDoctor = await signedIn((await createDoctor()).account);

    for (const agent of [stranger, otherDoctor]) {
      expect((await agent.get(`/api/v1/appointments/${appointment.id}`)).status).toBe(404);
      expect((await agent.post(`/api/v1/appointments/${appointment.id}/complete`)).status).toBe(404);
      expect((await agent.get(`/api/v1/appointments/${appointment.id}/calendar.ics`)).status).toBe(404);
      expect((await agent.get('/api/v1/appointments')).body.items).toHaveLength(0);
    }
    // The patient can see it but only the doctor can complete it.
    const patient = await signedIn(owner);
    expect((await patient.post(`/api/v1/appointments/${appointment.id}/complete`)).status).toBe(403);
    expect((await Appointment.findById(appointment._id))?.status).toBe('confirmed');
  });
});

describe('private data', () => {
  it('never puts contact details or account ids in public doctor data', async () => {
    const { account, doctor } = await createDoctor();
    for (const url of [
      '/api/v1/doctors',
      `/api/v1/doctors/${doctor.slug}`,
      '/api/v1/specialties',
      '/api/v1/stats/public',
    ]) {
      const res = await anonymous().get(url);
      expect(res.status).toBe(200);
      const body = JSON.stringify(res.body);
      for (const secret of [account.email, account.phone, account.googleId!, account.id, 'REG-12345']) {
        expect(body, `${url} leaks ${secret}`).not.toContain(secret);
      }
    }
  });

  it('does not let a profile update change role, status or email', async () => {
    const user = await createUser();
    const agent = await signedIn(user);
    const res = await agent.patch('/api/v1/me').send({
      firstName: 'New',
      lastName: 'Name',
      phone: '',
      city: '',
      gender: '',
      dateOfBirth: '',
      role: 'admin',
      isAdmin: true,
      isDemo: true,
      status: 'suspended',
      email: 'someone.else@example.com',
    });
    expect(res.status).toBe(200);
    const saved = await User.findById(user._id);
    expect(saved).toMatchObject({
      firstName: 'New',
      role: 'patient',
      status: 'active',
      isDemo: false,
      email: user.email,
    });
  });
});

describe('API basics', () => {
  it('answers the health check', async () => {
    const res = await anonymous().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it.each(['/api/nope', '/api/v1/nope', '/api/v1/doctors/x/y/z'])(
    'returns a JSON 404 for %s',
    async (url) => {
      const res = await anonymous().get(url);
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toContain('application/json');
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('sends security headers and only allows listed origins', async () => {
    const res = await anonymous().get('/api/v1/config').set('Origin', 'https://evil.example');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  // On Vercel the HTML pages are static files, so their policy is written out again in vercel.json.
  it('gives the static pages the same content policy as the API', async () => {
    const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const forPages = vercel.headers
      .flatMap((h) => h.headers)
      .find((h) => h.key === 'Content-Security-Policy')!.value;
    const directives = (policy: string) =>
      new Map(
        policy.split(';').map((part) => {
          const [name, ...values] = part.trim().split(/\s+/);
          return [name!, values.join(' ')];
        }),
      );
    const api = directives((await anonymous().get('/api/v1/config')).headers['content-security-policy']!);
    const pages = directives(forPages);
    for (const name of ['default', 'script', 'style', 'img', 'font', 'connect', 'frame', 'worker']) {
      expect(pages.get(`${name}-src`), `${name}-src`).toBe(api.get(`${name}-src`));
    }
  });

  it('answers a malformed body with a 400', async () => {
    const res = await anonymous()
      .post('/api/v1/contact')
      .set('Content-Type', 'application/json')
      .send('{oops');
    expect(res.status).toBe(400);
  });

  it('protects the cron reset with its secret', async () => {
    expect((await anonymous().get('/api/v1/cron/reset-demo')).status).toBe(403);
    expect(
      (await anonymous().get('/api/v1/cron/reset-demo').set('Authorization', 'Bearer nope')).status,
    ).toBe(403);
  });
});
