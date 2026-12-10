import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAdminToken, createTestApp, registerAndToken } from '../support/api';

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

const setup = async (seatsAvailable = 5) => {
  const { app, services } = createTestApp();
  const adminToken = await createAdminToken(app, services);
  const adminAuth = `Bearer ${adminToken}`;

  const created = await request(app)
    .post('/api/events')
    .set('Authorization', adminAuth)
    .send({
      code: 'CANCEL-1',
      name: 'Indie Night',
      venue: 'Phoenix Arena',
      category: 'concert',
      startsAt: at(10),
      ticketPrice: 500,
      seatsAvailable,
    })
    .expect(201);
  const eventId = created.body.data.id as string;

  const ownerToken = await registerAndToken(app, 'owner@example.com');
  const ownerAuth = `Bearer ${ownerToken}`;
  const otherToken = await registerAndToken(app, 'intruder@example.com');

  const booking = await request(app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', ownerAuth)
    .send({ tickets: 2 })
    .expect(201);

  const cancel = (bookingId: string, auth = ownerAuth) =>
    request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', auth);

  const eventSeats = async () => (await services.eventRepository.findById(eventId))?.seatsAvailable;

  return {
    app,
    services,
    adminAuth,
    ownerAuth,
    otherAuth: `Bearer ${otherToken}`,
    eventId,
    bookingId: booking.body.data.id as string,
    cancel,
    eventSeats,
  };
};

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels a booking before the event starts and returns the seats', async () => {
    const { app, ownerAuth, cancel, bookingId, eventSeats } = await setup();
    expect(await eventSeats()).toBe(3);

    const response = await cancel(bookingId);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: 'cancelled', canCancel: false });
    expect(response.body.data.cancelledAt).toMatch(/Z$/);
    expect(await eventSeats()).toBe(5);

    const mine = await request(app).get('/api/bookings/me').set('Authorization', ownerAuth);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].status).toBe('cancelled');
    expect(mine.body.meta.total).toBe(1);
  });

  it('refuses a user who did not make the booking', async () => {
    const { cancel, otherAuth, bookingId, eventSeats } = await setup();

    const response = await cancel(bookingId, otherAuth);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await eventSeats()).toBe(3);
  });

  it('refuses a second cancellation and returns the seats only once', async () => {
    const { cancel, bookingId, eventSeats } = await setup();
    await cancel(bookingId).expect(200);

    const second = await cancel(bookingId);

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_CANCELLED');
    expect(await eventSeats()).toBe(5);
  });

  it('refuses cancellation after the event started', async () => {
    const { cancel, bookingId, eventSeats, services, eventId } = await setup();
    await services.eventRepository.updateById(eventId, { startsAt: new Date(at(-1)) });

    const response = await cancel(bookingId);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await eventSeats()).toBe(3);
  });

  it('returns 404 for an unknown booking, 400 for a malformed id and 401 without a token', async () => {
    const { app, cancel } = await setup();

    const missing = await cancel('64b7f0f0f0f0f0f0f0f0f0f0');
    const malformed = await cancel('not-an-id');
    const anonymous = await request(app).post(
      '/api/bookings/64b7f0f0f0f0f0f0f0f0f0f0/cancel',
    );

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
    expect(anonymous.status).toBe(401);
  });

  it('returns the seats exactly once for parallel cancellations', async () => {
    const { cancel, bookingId, eventSeats } = await setup();

    const attempts = await Promise.all(Array.from({ length: 10 }, () => cancel(bookingId)));

    expect(attempts.filter((attempt) => attempt.status === 200)).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 409)).toHaveLength(9);
    expect(await eventSeats()).toBe(5);
  }, 60_000);

  it('reports canCancel false for a booking whose event has started', async () => {
    const { app, ownerAuth, services, eventId } = await setup();
    await services.eventRepository.updateById(eventId, { startsAt: new Date(at(-1)) });

    const mine = await request(app).get('/api/bookings/me').set('Authorization', ownerAuth);

    expect(mine.body.data[0].canCancel).toBe(false);
  });
});

describe('history after event deletion', () => {
  it('keeps the cancelled booking and its snapshot when the event is deleted', async () => {
    const { app, adminAuth, ownerAuth, cancel, bookingId, eventId } = await setup();
    await cancel(bookingId).expect(200);

    const deleted = await request(app).delete(`/api/events/${eventId}`).set('Authorization', adminAuth);
    const mine = await request(app).get('/api/bookings/me').set('Authorization', ownerAuth);

    expect(deleted.status).toBe(204);
    expect(mine.body.data[0]).toMatchObject({
      status: 'cancelled',
      canCancel: false,
      event: { code: 'CANCEL-1', name: 'Indie Night', venue: 'Phoenix Arena' },
    });
  });

  it('refuses to delete an event with a confirmed booking', async () => {
    const { app, adminAuth, eventId } = await setup();

    const response = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', adminAuth);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_HAS_BOOKINGS');
  });
});
