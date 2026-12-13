/** Keyboard focus and edge cases that axe can't see. */
import { expect, test, type Page } from '@playwright/test';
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

/** Makes the sign-in check fail, and counts how often the app asks. */
async function breakSignInCheck(page: Page, status: number | 'offline') {
  const calls = { count: 0 };
  await page.route('**/api/v1/auth/me', (route) => {
    calls.count += 1;
    if (status === 'offline') return route.abort('internetdisconnected');
    return route.fulfill({ status, json: { error: { code: 'NO', message: 'The server said no.' } } });
  });
  return calls;
}

for (const status of [500, 429, 'offline'] as const) {
  for (const path of ['/doctors', '/doctors/dr-ananya-rao']) {
    test(`${path} still shows when the sign-in check fails with ${status}`, async ({ page }) => {
      const calls = await breakSignInCheck(page, status);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
      await page.waitForTimeout(3000);
      // One request, plus one retry unless the server refused outright.
      expect(calls.count).toBeLessThanOrEqual(2);
    });
  }

  test(`a signed-in page offers a retry, not a sign-out, after ${status}`, async ({ page }) => {
    await loginAs(page, 'patient');
    const calls = await breakSignInCheck(page, status);
    await page.goto('/app');
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();
    await expect(page).toHaveURL('/app');
    await page.waitForTimeout(2000);
    expect(calls.count).toBeLessThanOrEqual(2);
    await page.unroute('**/api/v1/auth/me');
    await retry.click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello');
  });
}

for (const status of [500, 429] as const) {
  test(`a signed-in view comes back by itself after a brief ${status}`, async ({ page }) => {
    await loginAs(page, 'patient');
    // A 500 fails twice; a 429 once, and says how long to wait.
    const failures = status === 500 ? 2 : 1;
    const asked: number[] = [];
    await page.route('**/api/v1/auth/me', (route) => {
      asked.push(Date.now());
      if (asked.length > failures) return route.continue();
      return route.fulfill({
        status,
        headers: status === 429 ? { 'Retry-After': '3' } : {},
        json: { error: { code: 'NO', message: 'The server said no.' } },
      });
    });
    await page.goto('/doctors/dr-ananya-rao');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in to book' })).toBeVisible();
    await heading.evaluate((el) => (el.dataset.kept = 'yes'));

    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('link', { name: 'Log in to book' })).toHaveCount(0);
    // The same heading: the page was never rebuilt.
    await expect(heading).toHaveAttribute('data-kept', 'yes');
    expect(asked).toHaveLength(failures + 1);
    expect(asked[1]! - asked[0]!).toBeGreaterThan(status === 429 ? 2500 : 800);
    if (status === 500) expect(asked[2]! - asked[1]!).toBeGreaterThan(3500);

    // The sidebar is back with the next page.
    await page.getByRole('link', { name: 'Find doctors' }).first().click();
    await expect(page.getByRole('link', { name: 'Favorites' })).toBeVisible();
  });
}

test('a refused sign-in check means signed out, and is not asked again', async ({ page }) => {
  const calls = await breakSignInCheck(page, 401);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
  await page.waitForTimeout(3000);
  expect(calls.count).toBe(1);
});

test('a long name has the full row on a small phone', async ({ page }) => {
  const longName = 'Venkatanarasimharajuvaripeta';
  await loginAs(page, 'patient');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route('**/api/v1/appointments**', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body: body.replace(/"name":"Dr\. [^"]*"/g, `"name":"${longName}"`) });
  });
  await page.goto('/app/appointments');
  const card = page.getByTestId('appointment-card').first();
  await card.getByRole('link', { name: longName }).click();
  const heading = page.getByRole('heading', { level: 1, name: longName });
  const chip = page.getByText(/^(Pending|Confirmed)$/).first();
  const [name, badge] = [await heading.boundingBox(), await chip.boundingBox()];
  expect(name!.y).toBeGreaterThanOrEqual(badge!.y + badge!.height);
  expect(name!.x + name!.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

/** Words cut in two by a line break, and text that has left its card. Overflow checks see neither. */
const brokenText = () => {
  const found: string[] = [];
  const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node; (node = walker.nextNode());) {
    const parent = node.parentElement!;
    if (parent.closest('.sr-only, option')) continue;
    for (const word of node.textContent!.matchAll(/[^\s\-/.,]+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      if (lines.size > 1) found.push(`split: ${word[0]}`);
    }
    const card = parent.closest('.card')?.getBoundingClientRect();
    range.selectNodeContents(node);
    if (card && [...range.getClientRects()].some((r) => r.right > card.right + 1)) {
      found.push(`outside its card: ${node.textContent}`);
    }
  }
  return found;
};

test('seeded names and specialties stay whole, and inside their cards', async ({ page }) => {
  await loginAs(page, 'patient');
  for (const path of ['/app', '/app/favorites', '/doctors', '/doctors?page=2', '/doctors?page=3']) {
    await page.goto(path);
    await expect(page.locator('main article').first()).toBeVisible();
    for (const width of [1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(brokenText), `${path} at ${width}`).toEqual([]);
    }
  }
});

for (const size of [
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
  { width: 375, height: 667 },
]) {
  test(`a lone late time is in sight at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    // A day with a full morning and only the very last evening time left.
    await page.route('**/api/v1/doctors/dr-ananya-rao/slots?*', (route) => {
      const times = [8, 9, 10, 11, 17, 18, 19, 20, 21].flatMap((h) => [`${h}:00`, `${h}:30`]);
      const slots = times.map((time, i) => ({
        start: new Date(Date.now() + 86_400_000 + i * 60_000).toISOString(),
        time: time.padStart(5, '0'),
        available: i === times.length - 1,
      }));
      // And two that have already gone by, which should not be listed.
      slots.unshift(
        { start: new Date(Date.now() - 3_600_000).toISOString(), time: '07:00', available: false },
        { start: new Date(Date.now() - 1_800_000).toISOString(), time: '07:30', available: false },
      );
      return route.fulfill({ json: { date: '2030-01-01', slots } });
    });
    await loginAs(page, 'patient');
    await page.goto('/doctors/dr-ananya-rao');
    if (size.width < 1024) await page.getByRole('button', { name: 'Book appointment' }).click();
    const panel = size.width < 1024 ? page.getByRole('dialog') : page.getByRole('complementary');

    await expect(panel.getByRole('button', { name: /^Evening/ })).toHaveAttribute('aria-pressed', 'true');
    const open = panel.getByTestId('open-slot');
    await expect(open).toHaveText('9:30 PM');
    await expect(open).toBeInViewport({ ratio: 1 });
    // Not covered by the fee bar pinned to the bottom, and nothing to scroll inside the list.
    await open.click({ trial: true });
    const list = panel.getByRole('group', { name: 'Evening times' });
    expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);

    const more = panel.getByRole('button', { name: '+4 more' });
    await more.click();
    await expect(panel.getByTestId('taken-slot')).toHaveCount(9);
    await panel.getByRole('button', { name: 'Fewer' }).click();
    await open.click();
    await expect(panel.getByRole('button', { name: /^Book / })).toBeInViewport({ ratio: 1 });

    // 7:00 and 7:30 have gone by, so the morning starts at 8:00.
    await panel.getByRole('button', { name: /^Morning/ }).click();
    await expect(panel.getByTestId('taken-slot').first()).toContainText('8:00 AM');
  });
}

test('focus moves to the heading when an action uses up its button', async ({ page }) => {
  await loginAs(page, 'doctor');
  const heading = page.getByRole('heading', { level: 1 });
  const press = async (name: string) => {
    await page.getByRole('button', { name, exact: true }).first().focus();
    await page.keyboard.press('Enter');
  };
  const confirm = async (name: string) => {
    const dialog = page.getByRole('alertdialog');
    const reason = dialog.getByRole('textbox');
    if (await reason.count()) await reason.fill('Away that afternoon');
    await dialog.getByRole('button', { name, exact: true }).press('Enter');
    await expect(dialog).toBeHidden();
  };

  await page.goto('/app/appointments?tab=requests');
  await press('Accept');
  await expect(heading).toBeFocused();
  await heading.blur();
  await press('Decline');
  await confirm('Decline request');
  await expect(heading).toBeFocused();

  await page.goto('/app/appointments?tab=upcoming');
  await press('Cancel visit');
  await confirm('Cancel appointment');
  await expect(heading).toBeFocused();

  // A visit waiting to be closed has to be in the past, which the app can't book. So this one
  // is made for the browser: a real past visit, served as still open until it is completed.
  let completed = false;
  await page.route('**/api/v1/appointments?*', async (route) => {
    const response = await route.fetch();
    const list = await response.json();
    const [visit] = list.items;
    const actions = Object.fromEntries(Object.keys(visit.actions).map((key) => [key, false]));
    visit.status = completed ? 'completed' : 'confirmed';
    visit.actions = { ...actions, canComplete: !completed };
    await route.fulfill({ response, json: { ...list, items: [visit], total: 1, pages: 1 } });
  });
  await page.route('**/api/v1/appointments/*/complete', (route) => {
    completed = true;
    return route.fulfill({ json: {} });
  });
  await page.goto('/app/appointments?tab=past');
  await press('Mark completed');
  await confirm('Mark completed');
  await expect(page.getByRole('button', { name: 'Mark completed' })).toHaveCount(0);
  await expect(heading).toBeFocused();
  expect(completed).toBe(true);
});

test('the phone search opens ready to type', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await loginAs(page, 'admin');
  const opener = page.getByRole('button', { name: 'Search users' });
  await opener.click();
  await expect(page.getByRole('dialog').getByRole('searchbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test('printing a prescription gives the same facts as the PDF and nothing else', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {};
  });
  await loginAs(page, 'doctor');
  await page.goto('/app/appointments?tab=past');
  await page
    .getByTestId('appointment-card')
    .filter({ hasText: 'Completed' })
    .first()
    .getByRole('link')
    .click();
  await page.getByRole('button', { name: /Write notes|Edit/ }).click();
  // Tamil isn't in the PDF's fonts, so the browser prints it instead.
  await page.getByLabel('Visit notes').fill('ஓய்வு எடுங்கள். Rest well.');
  await page.getByRole('button', { name: 'Save notes' }).click();
  const patient = await page.getByRole('heading', { level: 1 }).innerText();
  await page.getByRole('button', { name: 'Download PDF' }).click();

  await page.emulateMedia({ media: 'print' });
  const sheet = page.locator('.print-sheet');
  for (const fact of [patient, 'Dr. Ananya Rao', 'ஓய்வு', 'not a real prescription']) {
    await expect(sheet.getByText(fact).first()).toBeVisible();
  }
  await expect(page.getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
});
