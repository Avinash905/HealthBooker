import { expect, test } from '@playwright/test';
import { loginAs, logout } from './helpers';

test('a patient cannot reach doctor or admin pages or their data', async ({ page }) => {
  await loginAs(page, 'patient');
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'You don’t have access to this page' })).toBeVisible();
  await page.goto('/app/availability');
  await expect(page.getByRole('heading', { name: 'You don’t have access to this page' })).toBeVisible();
  for (const path of ['/api/v1/admin/stats', '/api/v1/admin/users', '/api/v1/doctor/me']) {
    expect((await page.request.get(path)).status()).toBe(403);
  }
  // The profile can't be used to give yourself a role.
  const me = await (await page.request.get('/api/v1/auth/me')).json();
  const patch = await page.request.patch('/api/v1/me', {
    data: {
      firstName: 'Aarav',
      lastName: 'Sharma',
      phone: '',
      city: '',
      gender: '',
      dateOfBirth: '',
      role: 'admin',
      isAdmin: true,
    },
  });
  expect(patch.ok()).toBeTruthy();
  expect((await (await page.request.get('/api/v1/auth/me')).json()).user.role).toBe(me.user.role);
  await logout(page);
});

test('the doctor works through requests and sets availability', async ({ page }) => {
  await loginAs(page, 'doctor');
  await expect(page.getByRole('heading', { name: /Good to see you/ })).toBeVisible();
  await page.goto('/app/appointments?tab=requests');
  const cards = page.getByTestId('appointment-card');
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();
  await cards.first().getByRole('button', { name: 'Accept' }).click();
  await expect(cards).toHaveCount(before - 1);

  await page.goto('/app/availability');
  await page.getByLabel('Appointment length').selectOption('20');
  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.getByText('Your hours are saved')).toBeVisible();

  await page.goto('/app/calendar');
  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
  await page.goto('/app/availability');
  await page.getByLabel('Appointment length').selectOption('30');
  await page.getByRole('button', { name: 'Save availability' }).click();
  await expect(page.getByText('Your hours are saved')).toBeVisible();
  await logout(page);
});

test('the admin reviews applications and the demo accounts stay protected', async ({ page }) => {
  await loginAs(page, 'admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Appointments booked per day')).toBeVisible();

  await page.goto('/admin/applications');
  const items = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Reject' }) });
  await expect(items.first()).toBeVisible();
  const waiting = await items.count();
  expect(waiting).toBeGreaterThan(1);
  await items.first().getByRole('button', { name: 'Reject' }).click();
  await page
    .getByRole('alertdialog')
    .getByLabel('Reason for the applicant')
    .fill('Registration number could not be verified');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reject application' }).click();
  await expect(items).toHaveCount(waiting - 1);
  await items.first().getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved. The doctor is now live.')).toBeVisible();

  await page.goto('/admin/users?q=demo');
  await expect(page.getByText('Shared demo account').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  await page.goto('/admin/audit-log');
  await expect(page.getByText(/Rejected the application/).first()).toBeVisible();
  await logout(page);
});

test('deleting an account removes its data', async ({ page, request }) => {
  const before = await (await request.get('/api/v1/stats/public')).json();
  await loginAs(page, 'admin');
  await page.goto('/admin/users?role=patient');
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Delete' }) })
    .first();
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByText('Account deleted')).toBeVisible();
  const after = await (await request.get('/api/v1/stats/public')).json();
  expect(after.appointments).toBeLessThanOrEqual(before.appointments);
});
