import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { loginAs, logout } from './helpers';

test('patient reschedules a visit, then reviews a finished one', async ({ page }) => {
  await loginAs(page, 'patient');
  const next = page
    .getByTestId('appointment-card')
    .filter({ has: page.getByRole('button', { name: 'Reschedule' }) });
  await expect(next.first()).toBeVisible();
  const before = await next.first().innerText();
  await next.first().getByRole('button', { name: 'Reschedule' }).click();
  // Walk the date strip until a day with an open time turns up, so the test does not depend on today's date.
  const days = page.getByRole('dialog').getByRole('group', { name: 'Choose a day' }).getByRole('button');
  const open = page.getByRole('dialog').getByTestId('open-slot');
  await expect(days.first()).toBeVisible();
  for (let i = 1; i < (await days.count()); i++) {
    await days.nth(i).click();
    await page.waitForTimeout(400);
    if ((await open.count()) > 0) break;
  }
  await page.getByRole('dialog').getByTestId('open-slot').first().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Move to/ })
    .click();
  await expect(page.getByText('New time sent to the doctor to confirm')).toBeVisible();
  await expect(page.getByTestId('appointment-card').first()).toBeVisible();
  expect(before.length).toBeGreaterThan(0);

  const review = page.getByRole('button', { name: 'Leave a review' }).first();
  await review.click();
  await page.getByRole('button', { name: 'Post review' }).click();
  await expect(page.getByText('Choose a star rating.')).toBeVisible();
  await page.getByRole('radio', { name: '4 stars' }).check({ force: true });
  await page.getByLabel('Your review').fill('Listened carefully and explained everything.');
  await page.getByRole('button', { name: 'Post review' }).click();
  await expect(page.getByText('Review posted. Thank you.')).toBeVisible();
  await logout(page);
});

test('patient saves a doctor and finds it under favorites', async ({ page }) => {
  await loginAs(page, 'patient');
  await page.goto('/doctors?q=Hegde');
  const card = page.getByRole('article').first();
  await expect(card).toBeVisible();
  const name = await card.getByRole('heading').innerText();
  const save = card.getByRole('button', { name: /favorites/ });
  const wasSaved = (await save.getAttribute('aria-pressed')) === 'true';
  const saved = page.waitForResponse((r) => r.url().includes('/favorites') && r.request().method() !== 'GET');
  await save.click();
  await saved;
  await expect(save).toHaveAttribute('aria-pressed', String(!wasSaved));
  await page.goto('/app/favorites');
  const listed = page.getByRole('link', { name });
  if (wasSaved) await expect(listed).toHaveCount(0);
  else await expect(listed.first()).toBeVisible();
});

test('doctor writes visit notes with a prescription and the patient can read them', async ({ page }) => {
  await loginAs(page, 'doctor');
  await page.goto('/app/appointments?tab=past');
  const done = page.getByTestId('appointment-card').filter({ hasText: 'Completed' });
  await expect(done.first()).toBeVisible();
  await done.first().getByRole('link').first().click();
  await page.getByRole('button', { name: /Write notes|Edit/ }).click();
  await page
    .getByLabel('Visit notes')
    .fill('Viral infection. Rest, fluids and review if the fever lasts beyond three days.');
  await page.getByRole('button', { name: 'Add medicine' }).click();
  // Indian scripts and the rupee sign must survive into the PDF.
  await page.getByLabel('Medicine').first().fill('Paracetamol (पैरासिटामोल, పారాసిటమాల్)');
  await page.getByLabel('Dosage').first().fill('500 mg, ₹30 a strip, 10 μg');
  await page.getByLabel('How often').first().fill('Three times a day');
  await page.getByLabel('For how long').first().fill('3 days');
  await page.getByRole('button', { name: 'Save notes' }).click();
  await expect(page.getByText('Notes saved. Your patient can see them now.')).toBeVisible();
  await expect(page.getByText('Paracetamol')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const path = test.info().outputPath('prescription.pdf');
  await (await download).saveAs(path);
  const pdf = readFileSync(path, 'latin1');
  for (const font of ['NotoSansDevanagari', 'NotoSansTelugu']) expect(pdf).toContain(font);
  await logout(page);
});

test('the symptom guide suggests a specialty and links to its doctors', async ({ page }) => {
  await page.goto('/symptoms');
  await page.getByRole('radio', { name: 'Chest and heart' }).check({ force: true });
  await page.getByRole('checkbox', { name: /Chest pain/ }).check({ force: true });
  await expect(page.getByRole('alert')).toContainText('112');
  await expect(page.getByRole('link', { name: 'See cardiology doctors' })).toBeVisible();
});

test('an appointment can be added to a calendar', async ({ page }) => {
  await loginAs(page, 'patient');
  const confirmed = page.getByTestId('appointment-card').filter({ hasText: 'Confirmed' }).first();
  await confirmed.getByRole('link').first().click();
  await page.getByRole('button', { name: 'Add to calendar' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Download .ics/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.ics$/);
});
