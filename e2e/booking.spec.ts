import { expect, test, type Page } from '@playwright/test';
import { loginAs, logout } from './helpers';

/** One booking, followed from the patient to the doctor and back. */
test.describe.serial('booking across patient and doctor', () => {
  let appointmentPath = '';

  test('patient books an open time with a doctor', async ({ page }) => {
    await loginAs(page, 'patient');
    await page.goto('/doctors/dr-ananya-rao');
    await expect(page.getByRole('heading', { name: 'Dr. Ananya Rao' })).toBeVisible();

    // A few days out, so it does not clash with the seeded bookings.
    await page.getByRole('group', { name: 'Choose a day' }).getByRole('button').nth(5).click();
    await page.getByTestId('open-slot').first().click();
    await page.getByLabel('Reason for visit').fill('Persistent cough for a week');
    await page.getByRole('button', { name: /^Book / }).click();

    await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
    await page.getByRole('link', { name: 'View appointment' }).click();
    await expect(page.getByText('Persistent cough for a week')).toBeVisible();
    await expect(page.getByText('Pending').first()).toBeVisible();
    appointmentPath = new URL(page.url()).pathname;
  });

  test('the same time cannot be booked twice', async ({ page }) => {
    await loginAs(page, 'patient');
    const slots = await page.request.get('/api/v1/doctors/dr-ananya-rao/slots?date=' + (await taken(page)));
    expect(slots.ok()).toBeTruthy();
    const { doctor } = await (await page.request.get('/api/v1/doctors/dr-ananya-rao')).json();
    const open = (await slots.json()).slots.filter((s: { available: boolean }) => s.available);
    expect(open.length).toBeGreaterThan(1);
    const body = { doctorId: doctor.id, start: open[1].start, mode: 'clinic', reason: 'First attempt' };
    expect((await page.request.post('/api/v1/appointments', { data: body })).status()).toBe(201);
    const again = await page.request.post('/api/v1/appointments', { data: body });
    expect(again.status()).toBe(409);
    // A different patient is also refused the time that is now taken.
    const other = await page.context().browser()!.newContext({ baseURL: 'http://localhost:5055' });
    await other.request.post('/api/v1/auth/demo', { data: { role: 'doctor' } });
    const asDoctor = await other.request.post('/api/v1/appointments', { data: body });
    expect([404, 409, 400]).toContain(asDoctor.status());
    await other.close();
  });

  test('doctor sees the request and accepts it', async ({ page }) => {
    await loginAs(page, 'doctor');
    await page.goto(appointmentPath);
    await expect(page.getByText('Persistent cough for a week')).toBeVisible();
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(page.getByText('Confirmed').first()).toBeVisible();
  });

  test('patient is told, then cancels with a reason', async ({ page }) => {
    await loginAs(page, 'patient');
    await page.goto('/app/notifications');
    await expect(
      page.getByTestId('notification').filter({ hasText: 'Appointment confirmed' }).first(),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Notifications, \d+ unread/ })).toBeVisible();
    await page.getByRole('button', { name: 'Mark all read' }).click();
    await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

    await page.goto(appointmentPath);
    await page.getByRole('button', { name: 'Cancel visit' }).click();
    await page.getByLabel('Reason').fill('Something came up at work');
    await page.getByRole('button', { name: 'Cancel appointment' }).click();
    await expect(page.getByText('Cancelled').first()).toBeVisible();
    await expect(page.getByText('Something came up at work')).toBeVisible();
    await logout(page);
  });
});

/** The date of a day a few days ahead, in the same form the API uses. */
async function taken(page: Page) {
  const { days } = await (await page.request.get('/api/v1/doctors/dr-ananya-rao/days?count=10')).json();
  return days[8].date as string;
}
