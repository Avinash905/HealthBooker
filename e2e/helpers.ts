import { expect, type Page } from '@playwright/test';

export type DemoRole = 'patient' | 'doctor' | 'admin';

/** Signs in through the demo button, as a visitor would. */
export async function loginAs(page: Page, role: DemoRole) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(`Continue as ${role}`, 'i') }).click();
  await expect(page).toHaveURL(role === 'admin' ? /\/admin$/ : /\/app$/);
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/');
}
