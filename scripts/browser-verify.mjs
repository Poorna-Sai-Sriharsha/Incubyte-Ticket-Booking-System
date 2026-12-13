/**
 * Real-browser verification with Playwright against the running SPA and API.
 * Run (with playwright installed): node scripts/browser-verify.mjs
 * Screenshots are written to docs/screenshots/.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const SPA = process.env.SPA_URL ?? 'http://127.0.0.1:5173';
const API = process.env.API_URL ?? 'http://127.0.0.1:4000/api';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin-password-123';
const SHOTS = resolve(process.cwd(), 'docs/screenshots');

const stamp = Date.now();
const results = [];
let failures = 0;
const consoleErrors = [];

const check = (label, condition, observed = '') => {
  results.push({ label, ok: Boolean(condition) });
  if (!condition) failures += 1;
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}${observed ? `  [${observed}]` : ''}`);
};

const shot = async (page, name) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(SHOTS, name), fullPage: true });
  console.log(`SHOT  ${name}`);
};

/** Waits for the 5s toast to leave so screenshots stay clean. */
const waitForToastsToClear = async (page) => {
  await page
    .locator('[aria-live="polite"] p')
    .first()
    .waitFor({ state: 'detached', timeout: 8000 })
    .catch(() => undefined);
};

const wireErrors = (page, tag) => {
  page.on('pageerror', (error) => consoleErrors.push(`${tag} pageerror: ${error.message}`));
  page.on('console', (message) => {
    // The browser logs expected HTTP failures (401, 409) as resource errors.
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) {
      consoleErrors.push(`${tag} console: ${message.text()}`);
    }
  });
};

const localDateTime = (date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const signIn = async (page, email, password) => {
  await page.goto(`${SPA}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

const createEvent = async (page, event, screenshotName) => {
  await page.getByRole('button', { name: '+ New event' }).click();
  await page.getByLabel('Event code').fill(event.code);
  await page.getByLabel('Name').fill(event.name);
  await page.getByLabel('Venue').fill(event.venue);
  await page.getByLabel('Category').selectOption(event.category);
  await page.getByLabel('Starts at').fill(event.startsAt);
  await page.getByLabel('Ticket price (₹)').fill(String(event.price));
  await page.getByLabel('Seats available').fill(String(event.seats));
  if (screenshotName) await shot(page, screenshotName);
  await page.getByRole('button', { name: 'Add event' }).click();
  await page.getByText(`${event.name} added`).waitFor({ timeout: 10_000 });
};

const main = async () => {
  mkdirSync(SHOTS, { recursive: true });

  const browser = await chromium.launch();
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await desktop.newPage();
  wireErrors(page, 'desktop');

  // --- Sign in page -------------------------------------------------------
  await page.goto(`${SPA}/login`);
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  await shot(page, '01-sign-in.png');

  const wrong = await page.request.post(`${API}/auth/login`, {
    data: { email: ADMIN_EMAIL, password: 'definitely-wrong' },
  });
  check('API rejects a wrong password', wrong.status() === 401, `HTTP ${wrong.status()}`);

  await page.getByLabel('Email').fill(ADMIN_EMAIL);
  await page.getByLabel('Password').fill('definitely-wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('alert').waitFor();
  check(
    'Login page shows the server error',
    (await page.getByRole('alert').textContent())?.includes('incorrect') ?? false,
  );
  await shot(page, '02-sign-in-error.png');

  // --- Register -----------------------------------------------------------
  const userEmail = `ui-user-${stamp}@example.com`;
  const userPassword = 'ui-password-123';
  await page.goto(`${SPA}/register`);
  await page.getByLabel('Full name').fill('UI Buyer');
  await page.getByLabel('Email').fill(userEmail);
  await page.getByLabel('Password').fill(userPassword);
  await shot(page, '03-register.png');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  check('Registration signs the new user in', true);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto(`${SPA}/register`);
  await page.getByLabel('Full name').fill('UI Buyer');
  await page.getByLabel('Email').fill(userEmail);
  await page.getByLabel('Password').fill(userPassword);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('alert').waitFor();
  check(
    'Duplicate registration shows the server message',
    (await page.getByRole('alert').textContent())?.includes('already exists') ?? false,
    await page.getByRole('alert').textContent(),
  );
  await shot(page, '04-register-duplicate.png');

  // --- Admin: create, edit, add seats, delete ----------------------------
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  check('Admin can sign in', true);
  await page.goto(`${SPA}/admin`);
  await page.getByRole('heading', { name: 'Manage events' }).waitFor();

  const concert = {
    code: `UI-${stamp}`,
    name: `Fusion Night ${stamp}`,
    venue: 'Phoenix Arena',
    category: 'concert',
    startsAt: localDateTime(new Date(Date.now() + 7 * 86_400_000)),
    price: 750,
    seats: 5,
  };
  await createEvent(page, concert, '05-admin-add-event.png');
  check('Admin created an event through the form', true);
  await waitForToastsToClear(page);
  await shot(page, '06-admin-events.png');

  const soldOut = {
    code: `SOLD-${stamp}`,
    name: 'Sold Out Gala',
    venue: 'Blue Hall',
    category: 'theatre',
    startsAt: localDateTime(new Date(Date.now() + 9 * 86_400_000)),
    price: 300,
    seats: 0,
  };
  await createEvent(page, soldOut);

  const disposable = {
    code: `DROP-${stamp}`,
    name: 'Disposable Show',
    venue: 'Temporary Hall',
    category: 'conference',
    startsAt: localDateTime(new Date(Date.now() + 12 * 86_400_000)),
    price: 100,
    seats: 4,
  };
  await createEvent(page, disposable);

  // Edit the concert name.
  // Match rows by the unique event code: old runs leave events with the same name.
  const rowWithCode = (scope, tag, code) =>
    scope.locator(tag).filter({ has: scope.getByText(code, { exact: true }) });
  const concertRow = rowWithCode(page, 'li', concert.code);
  await concertRow.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Name').fill(`${concert.name} Deluxe`);
  await waitForToastsToClear(page);
  await shot(page, '07-admin-edit-event.png');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('updated').first().waitFor();
  check('Admin updated an event', true);

  // Add seats.
  const renamedRow = rowWithCode(page, 'li', concert.code);
  await renamedRow.getByRole('button', { name: 'Add seats' }).click();
  await page.getByLabel('Seats to add').fill('5');
  await waitForToastsToClear(page);
  await shot(page, '08-admin-add-seats.png');
  await page.getByRole('dialog').getByRole('button', { name: 'Add seats' }).click();
  await page.getByText('now has 10 seats').waitFor({ timeout: 10_000 });
  check('Admin added seats', true);

  // Delete confirmation dialog.
  await page
    .locator('li')
    .filter({ has: page.getByText(disposable.code, { exact: true }) })
    .getByRole('button', { name: 'Delete' })
    .click();
  await page.getByRole('dialog').waitFor();
  await waitForToastsToClear(page);
  await shot(page, '09-admin-delete-confirm.png');
  await page.getByRole('button', { name: 'Delete event' }).click();
  await page.getByText(`${disposable.name} deleted`).waitFor();
  check('Admin deleted an event', true);

  // --- Normal user: dashboard, filters, booking --------------------------
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, userEmail, userPassword);
  await page.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();

  const cards = page.getByRole('article');
  await cards.first().waitFor();
  check('Dashboard shows upcoming events', (await cards.count()) >= 2, `${await cards.count()} cards`);
  check(
    'Sold out event has a disabled Book control',
    await page.getByRole('button', { name: 'Sold out' }).first().isDisabled(),
  );
  await waitForToastsToClear(page);
  await shot(page, '10-dashboard.png');

  const totalBeforeFilter = await page.getByRole('article').count();
  const searchResponse = page.waitForResponse((response) =>
    response.url().includes('/api/events/search'),
  );
  await page.getByLabel('Name').fill('fusion');
  const searched = await searchResponse;
  check('Typing a filter calls the search endpoint', searched.url().includes('name=fusion'));
  check('The URL keeps the filter', page.url().includes('name=fusion'), page.url());
  await page.waitForTimeout(600);
  const filteredCount = await page.getByRole('article').count();
  check(
    'Filtering narrows the list',
    filteredCount > 0 && filteredCount < totalBeforeFilter,
    `${filteredCount} of ${totalBeforeFilter}`,
  );
  await shot(page, '11-filters.png');
  // A date input sends YYYY-MM-DD; the client must turn it into an ISO timestamp.
  const dateFilterResponse = page.waitForResponse((response) =>
    response.url().includes('/api/events/search'),
  );
  await page.getByLabel('From').fill(new Date().toISOString().slice(0, 10));
  const dateFiltered = await dateFilterResponse;
  check(
    'The date filter is accepted by the API',
    dateFiltered.status() === 200,
    `HTTP ${dateFiltered.status()}`,
  );
  check(
    'A valid date filter shows no error state',
    (await page.getByRole('alert').count()) === 0,
  );

  await page.getByRole('link', { name: 'Events' }).click();
  await page.waitForTimeout(800);
  check(
    'The Events link clears the filter form',
    (await page.getByLabel('Name').inputValue()) === '' &&
      !page.url().includes('dateFrom'),
  );

  // The URL is the source of truth, so Back must restore the form values.
  await page.getByLabel('Name').fill('fusion');
  await page.waitForTimeout(800);
  await page.getByRole('link', { name: 'My bookings' }).click();
  await page.goBack();
  await page.waitForTimeout(800);
  check(
    'Back restores the filter inputs',
    (await page.getByLabel('Name').inputValue()) === 'fusion' &&
      page.url().includes('name=fusion'),
  );

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.waitForTimeout(600);

  const concertCard = rowWithCode(page, 'article', concert.code);
  await concertCard.getByRole('button', { name: 'Book tickets' }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Add one ticket' }).click();
  check(
    'Booking total follows the ticket count',
    (await page.getByTestId('booking-total').textContent())?.includes('1,500') ?? false,
    await page.getByTestId('booking-total').textContent(),
  );
  await shot(page, '12-booking-dialog.png');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await page.getByText(/Booked 2 tickets/).waitFor({ timeout: 10_000 });
  await shot(page, '13-booking-toast.png');

  const seatsAfterBooking = await concertCard
    .getByText('8 seats left')
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  check('Seats drop after booking', seatsAfterBooking);

  // --- My bookings and cancellation --------------------------------------
  await page.getByRole('link', { name: 'My bookings' }).click();
  await page.getByRole('heading', { name: 'My bookings' }).waitFor();
  const bookingRow = rowWithCode(page, 'li', concert.code);
  await bookingRow.waitFor();
  check(
    'My bookings lists the booking with a Cancel control',
    await bookingRow.getByRole('button', { name: /Cancel booking/i }).isVisible(),
  );
  await waitForToastsToClear(page);
  await shot(page, '14-my-bookings.png');

  await bookingRow.getByRole('button', { name: /Cancel booking/i }).click();
  await page.getByText(/2 seat\(s\) returned/).waitFor({ timeout: 10_000 });
  await shot(page, '15-cancel-toast.png');
  await page.waitForTimeout(800);
  check(
    'Cancelled booking loses the Cancel control',
    (await rowWithCode(page, 'li', concert.code)
      .getByRole('button', { name: /Cancel booking/i })
      .count()) === 0,
  );

  await page.getByRole('link', { name: 'Events' }).click();
  await page.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  const restoredCard = rowWithCode(page, 'article', concert.code);
  await restoredCard.waitFor();
  const seatsRestored = await restoredCard
    .getByText('10 seats left')
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  check('Cancelling returns the seats', seatsRestored);

  // --- Book again, then checkdelete 409 through the API ------------------
  await restoredCard.getByRole('button', { name: 'Book tickets' }).click();
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await page.getByText(/Booked 1 ticket/).waitFor({ timeout: 10_000 });

  const adminLogin = await page.request.post(`${API}/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  const adminToken = (await adminLogin.json()).data.token;
  const list = await page.request.get(`${API}/events?limit=100`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const events = (await list.json()).data;
  const concertId = events.find((event) => event.code === concert.code)?.id;
  const blockedDelete = await page.request.delete(`${API}/events/${concertId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  check(
    'Deleting an event with a confirmed booking is refused',
    blockedDelete.status() === 409,
    `HTTP ${blockedDelete.status()}`,
  );

  // --- Admin UI shows the blocked delete as an error toast ---------------
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await page.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  await page.goto(`${SPA}/admin`);
  await page.getByRole('heading', { name: 'Manage events' }).waitFor();
  await rowWithCode(page, 'li', concert.code)
    .getByRole('button', { name: 'Delete' })
    .click();
  await page.getByRole('button', { name: 'Delete event' }).click();
  await page.getByText(/confirmed bookings/).waitFor({ timeout: 10_000 });
  check('Admin UI surfaces the blocked delete', true);
  await shot(page, '16-admin-delete-blocked.png');

  // --- Responsive --------------------------------------------------------
  const mobile = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await mobile.newPage();
  wireErrors(phone, 'mobile');
  await phone.goto(`${SPA}/login`);
  await phone.getByLabel('Email').fill(userEmail);
  await phone.getByLabel('Password').fill(userPassword);
  await phone.getByRole('button', { name: 'Sign in' }).click();
  await phone.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  await phone.waitForTimeout(600);

  const phoneOverflow = await phone.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  check('Mobile layout has no horizontal scroll', phoneOverflow <= 0, `${phoneOverflow}px`);
  await waitForToastsToClear(phone);
  await shot(phone, '17-mobile-dashboard.png');

  await rowWithCode(phone, 'article', concert.code)
    .getByRole('button', { name: 'Book tickets' })
    .click();
  await phone.getByRole('dialog').waitFor();
  const dialogBox = await phone.getByRole('dialog').boundingBox();
  check(
    'Booking dialog fits a 375px screen',
    Boolean(dialogBox && dialogBox.width <= 375),
    dialogBox ? `${Math.round(dialogBox.width)}px` : 'no box',
  );
  await shot(phone, '18-mobile-booking.png');

  const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const pad = await tablet.newPage();
  wireErrors(pad, 'tablet');
  await pad.goto(`${SPA}/login`);
  await pad.getByLabel('Email').fill(userEmail);
  await pad.getByLabel('Password').fill(userPassword);
  await pad.getByRole('button', { name: 'Sign in' }).click();
  await pad.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  await pad.waitForTimeout(600);
  await waitForToastsToClear(pad);
  await shot(pad, '19-tablet-dashboard.png');
  check(
    'Tablet layout has no horizontal scroll',
    (await pad.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0,
  );

  const small = await browser.newContext({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  const tiny = await small.newPage();
  wireErrors(tiny, '320px');
  await tiny.goto(`${SPA}/login`);
  await tiny.getByLabel('Email').fill(userEmail);
  await tiny.getByLabel('Password').fill(userPassword);
  await tiny.getByRole('button', { name: 'Sign in' }).click();
  await tiny.getByRole('heading', { name: 'Tonight at the box office' }).waitFor();
  await tiny.waitForTimeout(600);
  const tinyOverflow = await tiny.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  check('320px layout has no horizontal scroll', tinyOverflow <= 0, `${tinyOverflow}px`);
  check('320px dashboard lists events', (await tiny.getByRole('article').count()) > 0);
  await waitForToastsToClear(tiny);
  await shot(tiny, '20-mobile-320.png');

  check('No browser console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  await browser.close();

  console.log('');
  const passed = results.length - failures;
  console.log(`**${passed}/${results.length} browser checks passed.**`);
  if (failures > 0 || consoleErrors.length > 0) process.exitCode = 1;
};

main().catch((error) => {
  console.error('Browser verification aborted:', error);
  process.exit(1);
});
