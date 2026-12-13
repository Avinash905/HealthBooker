/** Accessibility and layout checks on the signed-in pages, in both themes. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { loginAs, type DemoRole } from './helpers';

const PAGES: Record<DemoRole, string[]> = {
  patient: [
    '/app',
    '/app/appointments',
    '/app/appointments?tab=past',
    '/app/favorites',
    '/app/notifications',
    '/app/apply',
    '/app/settings',
    '/doctors',
    '/doctors/dr-ananya-rao',
  ],
  doctor: [
    '/app',
    '/app/appointments?tab=requests',
    '/app/calendar',
    '/app/availability',
    '/app/patients',
    '/app/profile',
    '/app/reviews',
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
  ],
};

async function problemsOn(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(600);
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical' || v.id === 'heading-order')
    .map(
      (v) =>
        `${v.id}: ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(', ')}`,
    );
}

for (const role of ['patient', 'doctor', 'admin'] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`accessibility: ${role} pages, ${colorScheme}`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await loginAs(page, role);
      const found: string[] = [];
      for (const path of PAGES[role]) {
        await page.goto(path);
        found.push(...(await problemsOn(page)).map((problem) => `${path} ${problem}`));
      }
      expect(found).toEqual([]);
    });
  }
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
]) {
  test(`the whole booking form fits beside the profile at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await loginAs(page, 'patient');
    await page.goto('/doctors/dr-ananya-rao');
    const panel = page.getByRole('complementary', { name: 'Book an appointment' });
    await panel.getByRole('group', { name: 'Choose a day' }).getByRole('button').nth(5).click();
    // The last part of the day is usually the longest list of times.
    await panel.getByRole('group', { name: 'Part of the day' }).getByRole('button').last().click();
    await panel.getByTestId('open-slot').first().click();
    for (const control of [
      panel.getByRole('radio').first().locator('..'),
      panel.getByLabel('Reason for visit'),
      panel.getByRole('button', { name: /^Book / }),
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    const hidden = await panel.evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(hidden, 'pixels of the panel that need scrolling').toBeLessThanOrEqual(1);
  });
}
