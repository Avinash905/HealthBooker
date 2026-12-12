/** Keyboard focus and edge cases that axe can't see. */
import { expect, test } from '@playwright/test';
import { loginAs } from './helpers';

test('closing a dialog returns focus to the button that opened it', async ({ page }) => {
  await loginAs(page, 'patient');
  for (const name of ['Cancel visit', 'Reschedule']) {
    const button = page.getByRole('button', { name }).first();
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[role="dialog"], [role="alertdialog"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  }
});

test('the date strip is one tab stop that arrow keys move along', async ({ page }) => {
  await page.goto('/doctors/dr-ananya-rao');
  const days = page.getByRole('group', { name: 'Choose a day' }).getByRole('button');
  await days.first().click();
  await expect(days.and(page.locator('[tabindex="0"]'))).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(days.nth(1)).toBeFocused();
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true');
});

test('a page number past the end shows the last page', async ({ page }) => {
  await page.goto('/doctors?page=99');
  await expect(page).toHaveURL(/page=3$/);
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('sending a message offline says so', async ({ page, context }) => {
  await page.goto('/contact');
  await page.getByLabel('Your name').fill('Test Visitor');
  await page.getByLabel('Email').fill('visitor@example.com');
  await page.getByLabel('Subject').fill('A question');
  await page.getByLabel('Message').fill('Is this message going to be sent?');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'offline' }).first()).toBeVisible();
});
