import request from 'supertest';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { BookingService } from '../../src/modules/bookings/booking.service';
import { systemClock } from '../../src/shared/clock';
import {
  createAdminToken,
  createTestApp,
  createTestServices,
  registerAndToken,
} from '../support/api';

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

const setup = async (seatsAvailable = 10) => {
  const { app, services } = createTestApp();
  const adminToken = await createAdminToken(app, services);
  const auth = `Bearer ${adminToken}`;

  const created = await request(app)
    .post('/api/events')
    .set('Authorization', auth)
    .send({
      code: `BOOK-${Math.floor(Math.random() * 1_000_000)}`,
      name: 'Indie Night',
      venue: 'Phoenix Arena',
      category: 'concert',
      startsAt: at(10),
      ticketPrice: 499.5,
      seatsAvailable,
    })
    .expect(201);

  const userToken = await registerAndToken(app, `buyer-${Date.now()}@example.com`);
  const userAuth = `Bearer ${userToken}`;

  return {
    app,
    services,
    adminAuth: auth,
    userAuth,
    eventId: created.body.data.id as string,
    event: created.body.data as { id: string; seatsAvailable: number },
  };
};

describe('POST /api/events/:id/book', () => {
  it('books tickets and returns the booking shape', async () => {
    const { app, userAuth, eventId } = await setup(10);

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 2 });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      tickets: 2,
      unitPrice: 499.5,
      totalPrice: 999,
      status: 'confirmed',
      cancelledAt: null,
      canCancel: true,
      event: { code: expect.any(String), name: 'Indie Night', venue: 'Phoenix Arena' },
    });
    expect(response.body.data.userId).toEqual(expect.any(String));
    expect(response.body.data.bookedAt).toMatch(/Z$/);
  });

  it('reduces the seats available', async () => {
    const { app, userAuth, adminAuth, eventId } = await setup(10);
    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 3 })
      .expect(201);

    const events = await request(app).get('/api/events').set('Authorization', adminAuth);

    expect(events.body.data[0].seatsAvailable).toBe(7);
  });

  it.each([
    ['zero', 0],
    ['a negative number', -2],
    ['a fraction', 1.5],
    ['a string', '2'],
    ['a missing value', undefined],
  ])('rejects %s tickets and leaves seats unchanged', async (_label, tickets) => {
    const { app, userAuth, adminAuth, eventId } = await setup(10);

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets });

    const events = await request(app).get('/api/events').set('Authorization', adminAuth);

    expect(response.status).toBe(400);
    expect(events.body.data[0].seatsAvailable).toBe(10);
  });

  it('refuses more tickets than are available and leaves seats unchanged', async () => {
    const { app, userAuth, adminAuth, eventId } = await setup(3);

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 4 });

    const events = await request(app).get('/api/events').set('Authorization', adminAuth);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 seats are left',
    });
    expect(events.body.data[0].seatsAvailable).toBe(3);
  });

  it('refuses to book an event that already started', async () => {
    const { app, services, userAuth, eventId } = await setup(10);
    await services.eventRepository.updateById(eventId, { startsAt: new Date(at(-1)) });

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 1 });

    const event = await services.eventRepository.findById(eventId);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(event?.seatsAvailable).toBe(10);
  });

  it('returns 404 for an unknown event, 400 for a malformed id and 401 without a token', async () => {
    const { app, userAuth } = await setup();

    const missing = await request(app)
      .post('/api/events/64b7f0f0f0f0f0f0f0f0f0f0/book')
      .set('Authorization', userAuth)
      .send({ tickets: 1 });
    const malformed = await request(app)
      .post('/api/events/not-an-id/book')
      .set('Authorization', userAuth)
      .send({ tickets: 1 });
    const anonymous = await request(app).post('/api/events/64b7f0f0f0f0f0f0f0f0f0f0/book').send({
      tickets: 1,
    });

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
    expect(anonymous.status).toBe(401);
  });
});

describe('booking price and history', () => {
  it('keeps the price from the moment of booking after the event price changes', async () => {
    const { app, userAuth, adminAuth, eventId } = await setup(10);
    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 2 })
      .expect(201);

    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', adminAuth)
      .send({ ticketPrice: 750 })
      .expect(200);

    const second = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 1 })
      .expect(201);

    const mine = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', userAuth)
      .expect(200);

    expect(first.body.data.totalPrice).toBe(999);
    expect(second.body.data.totalPrice).toBe(750);
    expect(mine.body.data.map((booking: { totalPrice: number }) => booking.totalPrice)).toEqual([
      750, 999,
    ]);
  });

  it('shows the live event details and falls back to the snapshot once the event is deleted', async () => {
    const { app, userAuth, adminAuth, eventId } = await setup(10);
    const booked = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', userAuth)
      .send({ tickets: 2 })
      .expect(201);

    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', adminAuth)
      .send({ name: 'Renamed Night', venue: 'New Hall', startsAt: at(20) })
      .expect(200);

    const live = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', userAuth)
      .expect(200);

    expect(live.body.data[0].event).toMatchObject({
      name: 'Renamed Night',
      venue: 'New Hall',
    });
    expect(live.body.data[0].event.startsAt).not.toBe(booked.body.data.event.startsAt);

    await request(app)
      .post(`/api/bookings/${booked.body.data.id}/cancel`)
      .set('Authorization', userAuth)
      .expect(200);
    await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', adminAuth)
      .expect(204);

    const snapshot = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', userAuth)
      .expect(200);

    expect(snapshot.body.data[0].event).toMatchObject({
      name: 'Indie Night',
      venue: 'Phoenix Arena',
    });
  });

  it('lists only the bookings of the logged-in user, newest first', async () => {
    const { app, eventId } = await setup(10);
    const otherToken = await registerAndToken(app, 'other-buyer@example.com');
    const otherAuth = `Bearer ${otherToken}`;

    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', otherAuth)
      .send({ tickets: 1 })
      .expect(201);
    const secondToken = await registerAndToken(app, 'second-buyer@example.com');
    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${secondToken}`)
      .send({ tickets: 2 })
      .expect(201);

    const mine = await request(app).get('/api/bookings/me').set('Authorization', otherAuth);
    const other = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${secondToken}`)
      .expect(200);

    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].tickets).toBe(1);
    expect(mine.body.meta.total).toBe(1);
    expect(other.body.data[0].tickets).toBe(2);
  });
});

describe('concurrency', () => {
  it('sells exactly 5 seats to 20 parallel bookings', async () => {
    const { app, services, userAuth, eventId } = await setup(5);

    const attempts = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', userAuth)
          .send({ tickets: 1 }),
      ),
    );

    const created = attempts.filter((attempt) => attempt.status === 201);
    const rejected = attempts.filter((attempt) => attempt.status === 409);
    const event = await services.eventRepository.findById(eventId);
    const confirmed = await services.bookingRepository.listByUser(
      created[0]?.body.data.userId as string,
    );

    expect(created).toHaveLength(5);
    expect(rejected).toHaveLength(15);
    expect(event?.seatsAvailable).toBe(0);
    expect(confirmed.total).toBe(5);
  }, 60_000);

  it('restores the seats when the booking insert fails', async () => {
    const services = createTestServices();
    const failingRepository = Object.assign(Object.create(services.bookingRepository), {
      create: async () => {
        throw new Error('insert failed');
      },
    });
    const bookingService = new BookingService({
      events: services.eventRepository,
      bookings: failingRepository,
      clock: systemClock,
      connection: mongoose.connection,
    });
    const app = createApp({ ...services, bookingService });

    const adminToken = await createAdminToken(app, services);
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'FAIL-1',
        name: 'Insert Failure',
        venue: 'Nowhere',
        category: 'theatre',
        startsAt: at(5),
        ticketPrice: 100,
        seatsAvailable: 4,
      })
      .expect(201);
    const userToken = await registerAndToken(app, 'failure-buyer@example.com');

    const response = await request(app)
      .post(`/api/events/${created.body.data.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    const event = await services.eventRepository.findById(created.body.data.id);
    expect(response.status).toBe(500);
    expect(event?.seatsAvailable).toBe(4);
  });
});
