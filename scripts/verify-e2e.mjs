/**
 * End-to-end check against the real API, real MongoDB and (optionally) the SPA.
 * Run: node scripts/verify-e2e.mjs > docs/e2e-verification.md
 */
const API = process.env.API_URL ?? 'http://127.0.0.1:4000/api';
const SPA = process.env.SPA_URL ?? 'http://127.0.0.1:5173';

const results = [];
let failures = 0;

const log = (line) => process.stdout.write(`${line}\n`);

const check = (label, actual, expected) => {
  const ok = typeof expected === 'function' ? expected(actual) : actual === expected;
  results.push({ label, ok });
  if (!ok) failures += 1;
  log(`| ${ok ? 'PASS' : 'FAIL'} | ${label} | ${String(actual).slice(0, 120)} |`);
};

const request = async (path, options = {}) => {
  const response = await fetch(`${API}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
};

const future = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
const past = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

const main = async () => {
  log('# End-to-end verification against the running stack');
  log('');
  log(`API: ${API} · SPA: ${SPA}`);
  log('');
  log('| Result | Check | Observed |');
  log('| --- | --- | --- |');

  const stamp = Date.now();
  const email = `e2e-${stamp}@example.com`;
  const secondEmail = `e2e-other-${stamp}@example.com`;
  const code = `E2E-${stamp}`;

  const registered = await request('/auth/register', {
    method: 'POST',
    body: { name: 'E2E Buyer', email, password: 'buyer-password-1' },
  });
  check('Register a normal user', registered.status, 201);
  check('Registered user is not an admin', registered.body?.data?.role, 'user');

  const duplicate = await request('/auth/register', {
    method: 'POST',
    body: { name: 'E2E Buyer', email: email.toUpperCase(), password: 'buyer-password-1' },
  });
  check('Duplicate email is rejected', duplicate.status, 409);

  const roleAttempt = await request('/auth/register', {
    method: 'POST',
    body: { name: 'Sneaky', email: `sneaky-${stamp}@example.com`, password: 'sneaky-pass-1', role: 'admin' },
  });
  check('Registration rejects a role field', roleAttempt.status, 400);

  const login = await request('/auth/login', {
    method: 'POST',
    body: { email, password: 'buyer-password-1' },
  });
  check('Login returns a token', login.status, 200);
  const userToken = login.body?.data?.token;

  const wrong = await request('/auth/login', {
    method: 'POST',
    body: { email, password: 'wrong-password' },
  });
  check('Wrong password gives 401', wrong.status, 401);

  await request('/auth/register', {
    method: 'POST',
    body: { name: 'Other Buyer', email: secondEmail, password: 'other-password-1' },
  });
  const otherLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: secondEmail, password: 'other-password-1' },
  });
  const otherToken = otherLogin.body?.data?.token;

  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: {
      email: process.env.ADMIN_EMAIL ?? 'admin@example.com',
      password: process.env.ADMIN_PASSWORD ?? 'admin-password-123',
    },
  });
  check('Seeded admin can log in', adminLogin.status, 200);
  const adminToken = adminLogin.body?.data?.token;
  check('Seeded account has the admin role', adminLogin.body?.data?.user?.role, 'admin');

  const created = await request('/events', {
    method: 'POST',
    token: adminToken,
    body: {
      code: `${code}-a`,
      name: 'E2E Indie Night',
      venue: 'E2E Arena',
      category: 'concert',
      startsAt: future(10),
      ticketPrice: 499.5,
      seatsAvailable: 5,
    },
  });
  check('Admin creates an event', created.status, 201);
  const eventId = created.body?.data?.id;

  const duplicateCode = await request('/events', {
    method: 'POST',
    token: adminToken,
    body: {
      code: `${code}-a`.toLowerCase(),
      name: 'Duplicate',
      venue: 'E2E Arena',
      category: 'concert',
      startsAt: future(11),
      ticketPrice: 100,
      seatsAvailable: 2,
    },
  });
  check('Duplicate event code is rejected', duplicateCode.status, 409);

  const asUser = await request('/events', {
    method: 'POST',
    token: userToken,
    body: {
      code: `${code}-b`,
      name: 'Not allowed',
      venue: 'E2E Arena',
      category: 'concert',
      startsAt: future(12),
      ticketPrice: 100,
      seatsAvailable: 2,
    },
  });
  check('A normal user cannot create an event', asUser.status, 403);

  const listed = await request('/events', { token: userToken });
  check('User lists upcoming events', listed.status, 200);
  check('List is wrapped in data and meta', Array.isArray(listed.body?.data), true);

  const searched = await request('/events/search?name=e2e&category=concert&maxPrice=500', {
    token: userToken,
  });
  check('Search filters by name, category and price', searched.status, 200);
  check('Search finds the event', searched.body?.data?.some((item) => item.id === eventId), true);

  const reversed = await request('/events/search?minPrice=500&maxPrice=100', { token: userToken });
  check('Reversed price range is rejected', reversed.status, 400);

  const booked = await request(`/events/${eventId}/book`, {
    method: 'POST',
    token: userToken,
    body: { tickets: 2 },
  });
  check('Booking two tickets succeeds', booked.status, 201);
  check('Booking total uses the price at booking', booked.body?.data?.totalPrice, 999);
  const bookingId = booked.body?.data?.id;

  const afterBooking = await request('/events/search?name=e2e', { token: userToken });
  check(
    'Seats drop by the tickets booked',
    afterBooking.body?.data?.find((item) => item.id === eventId)?.seatsAvailable,
    3,
  );

  const tooMany = await request(`/events/${eventId}/book`, {
    method: 'POST',
    token: userToken,
    body: { tickets: 4 },
  });
  check('Booking more tickets than seats is rejected', tooMany.status, 409);

  const seatsNow = await request('/events/search?name=e2e', { token: userToken });
  const seatsAfterReject = seatsNow.body?.data?.find((item) => item.id === eventId)?.seatsAvailable;
  check('Failed booking leaves the seats unchanged', seatsAfterReject, 3);

  const badTickets = await request(`/events/${eventId}/book`, {
    method: 'POST',
    token: userToken,
    body: { tickets: '2' },
  });
  check('A string ticket count is rejected', badTickets.status, 400);

  const pastEvent = await request('/events', {
    method: 'POST',
    token: adminToken,
    body: {
      code: `${code}-past`,
      name: 'E2E Past Show',
      venue: 'E2E Arena',
      category: 'theatre',
      startsAt: past(1),
      ticketPrice: 200,
      seatsAvailable: 5,
    },
  });
  const pastBooking = await request(`/events/${pastEvent.body?.data?.id}/book`, {
    method: 'POST',
    token: userToken,
    body: { tickets: 1 },
  });
  check('A started event cannot be booked', pastBooking.status, 409);
  check('Started booking uses the EVENT_STARTED code', pastBooking.body?.error?.code, 'EVENT_STARTED');

  const mine = await request('/bookings/me', { token: userToken });
  check('My bookings are listed', mine.status, 200);
  check('canCancel is true before the start', mine.body?.data?.[0]?.canCancel, true);

  const foreignCancel = await request(`/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token: otherToken,
  });
  check("Cancelling another user's booking is refused", foreignCancel.status, 403);

  const cancelled = await request(`/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token: userToken,
  });
  check('The owner can cancel before the start', cancelled.status, 200);
  check('Cancelled booking reports canCancel false', cancelled.body?.data?.canCancel, false);

  const seatsRestored = await request('/events/search?name=e2e', { token: userToken });
  check(
    'Cancelling returns the seats',
    seatsRestored.body?.data?.find((item) => item.id === eventId)?.seatsAvailable,
    5,
  );

  const doubleCancel = await request(`/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token: userToken,
  });
  check('A booking cannot be cancelled twice', doubleCancel.status, 409);

  const adminAsUser = await request('/events', { method: 'POST', token: userToken, body: {} });
  check('Normal user event create stays forbidden', adminAsUser.status, 403);

  const userUpdate = await request(`/events/${eventId}`, {
    method: 'PUT',
    token: userToken,
    body: { name: 'Nope' },
  });
  check('Normal user update is forbidden', userUpdate.status, 403);

  const userSeats = await request(`/events/${eventId}/add-seats`, {
    method: 'POST',
    token: userToken,
    body: { seats: 5 },
  });
  check('Normal user add-seats is forbidden', userSeats.status, 403);

  const seatsUpdate = await request(`/events/${eventId}`, {
    method: 'PUT',
    token: adminToken,
    body: { seatsAvailable: 1 },
  });
  check('Update refuses seatsAvailable', seatsUpdate.status, 400);

  const added = await request(`/events/${eventId}/add-seats`, {
    method: 'POST',
    token: adminToken,
    body: { seats: 5 },
  });
  check('Admin adds seats', added.body?.data?.seatsAvailable, 10);

  const updated = await request(`/events/${eventId}`, {
    method: 'PUT',
    token: adminToken,
    body: { name: 'E2E Indie Night (Edited)' },
  });
  check('Admin updates an event', updated.status, 200);

  const deleteWithBookings = await request(`/events/${eventId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  check('Delete without confirmed bookings succeeds', deleteWithBookings.status, 204);

  const deleted = await request(`/events/${eventId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  check('Deleting a missing event returns 404', deleted.status, 404);

  const history = await request('/bookings/me', { token: userToken });
  check(
    'Cancelled history survives the event deletion',
    history.body?.data?.[0]?.event?.code,
    `${code}-a`.toUpperCase(),
  );

  const unauthorised = await request('/events');
  check('Events require a token', unauthorised.status, 401);

  try {
    const spa = await fetch(SPA);
    const html = await spa.text();
    check('SPA serves the app shell', spa.status, 200);
    check('SPA mounts React', html.includes('id="root"'), true);
  } catch {
    check('SPA serves the app shell', 'unreachable', 200);
  }

  log('');
  log(`**${results.length - failures}/${results.length} checks passed.**`);
  if (failures > 0) process.exitCode = 1;
};

main().catch((error) => {
  console.error('Verification aborted:', error);
  process.exit(1);
});
