// Visits every page at phone, tablet and desktop widths in light and dark mode.
// It saves screenshots and reports sideways overflow, console errors and failed requests.
//
//   node scripts/shots.mjs <outDir> [--base http://localhost:5173] [--only substring] [--widths 375,1280] [--themes light]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const outDir = args[0];
const base = flag('base', 'http://localhost:5173');
const only = flag('only', '');
const widths = flag('widths', '375,768,1024,1280').split(',').map(Number);
const themes = flag('themes', 'light,dark').split(',');
mkdirSync(outDir, { recursive: true });

const ROUTES = {
  guest: [
    '/',
    '/doctors',
    '/doctors/dr-ananya-rao',
    '/specialties',
    '/specialties/cardiology',
    '/symptoms',
    '/for-doctors',
    '/about',
    '/contact',
    '/faq',
    '/privacy',
    '/login',
    '/nothing-here',
  ],
  patient: [
    '/app',
    '/app/appointments',
    '/app/favorites',
    '/app/notifications',
    '/app/settings',
    '/app/apply',
    // Signed in, these keep the sidebar.
    '/doctors',
    '/doctors/dr-ananya-rao',
  ],
  doctor: [
    '/app',
    '/app/appointments',
    '/app/calendar',
    '/app/availability',
    '/app/patients',
    '/app/profile',
    '/app/reviews',
    '/app/notifications',
    '/app/settings',
  ],
  admin: [
    '/admin',
    '/admin/users',
    '/admin/doctors',
    '/admin/applications',
    '/admin/appointments',
    '/admin/specialties',
    '/admin/reviews',
    '/admin/messages',
    '/admin/audit-log',
    '/admin/notifications',
    '/admin/settings',
  ],
};

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const problems = [];
let count = 0;

for (const [role, routes] of Object.entries(ROUTES)) {
  for (const theme of themes) {
    for (const width of widths) {
      const context = await browser.newContext({
        viewport: { width, height: width < 500 ? 812 : 900 },
        colorScheme: theme,
        baseURL: base,
        deviceScaleFactor: 1,
      });
      if (role !== 'guest') await context.request.post('/api/v1/auth/demo', { data: { role } });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('response', (r) => r.status() >= 500 && errors.push(`${r.status()} ${r.url()}`));

      for (const route of routes) {
        if (only && !`${role}${route}`.includes(only)) continue;
        errors.length = 0;
        await page.goto(route, { waitUntil: 'networkidle' }).catch(() => undefined);
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(() => {
          // eslint-disable-next-line no-undef -- this function runs inside the browser page
          const el = document.documentElement;
          return el.scrollWidth - el.clientWidth;
        });
        const name = `${role}${route === '/' ? '-home' : route.replaceAll('/', '-')}-${width}-${theme}.jpg`;
        await page.screenshot({ path: join(outDir, name), fullPage: true, type: 'jpeg', quality: 55 });
        count += 1;
        const notes = [];
        if (overflow > 1) notes.push(`sideways overflow ${overflow}px`);
        // 404 for the deliberately missing page is expected.
        const real = errors.filter((e) => !(route === '/nothing-here' && e.includes('404')));
        if (real.length) notes.push(`console: ${real.slice(0, 2).join(' | ')}`);
        if (notes.length) problems.push(`${role}${route} @${width} ${theme}: ${notes.join('; ')}`);
      }
      await context.close();
    }
  }
}
await browser.close();
writeFileSync(join(outDir, 'report.txt'), problems.join('\n'));
console.log(`${count} screenshots in ${outDir}`);
console.log(problems.length ? problems.join('\n') : 'No overflow or console errors');
