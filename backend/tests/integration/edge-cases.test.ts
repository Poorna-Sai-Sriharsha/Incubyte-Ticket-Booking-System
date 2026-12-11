import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { UserModel } from '../../src/modules/auth/user.model';
import { createAdminToken, createTestApp, registerAndToken } from '../support/api';

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

const setup = async () => {
  const { app, services } = createTestApp();
  const adminToken = await createAdminToken(app, services);
  return { app, services, adminAuth: `Bearer ${adminToken}` };
};

const createEvent = async (
  app: Awaited<ReturnType<typeof setup>>['app'],
  auth: string,
  overrides: Record<string, unknown> = {},
) =>
  request(app)
    .post('/api/events')
    .set('Authorization', auth)
    .send({
      code: `EDGE-${Math.floor(Math.random() * 1_000_000)}`,
      name: 'Edge Night',
      venue: 'Edge Arena',
      category: 'concert',
      startsAt: at(10),
      ticketPrice: 500,
      seatsAvailable: 10,
      ...overrides,
    })
    .expect(201);

describe('authentication edge cases', () => {
  it('rejects a token signed with a different algorithm', async () => {
    const { app, services } = await setup();
    const token = jwt.sign({ role: 'user' }, services.config.jwtSecret, {
      subject: '64b7f0f0f0f0f0f0f0f0f0f1',
      algorithm: 'HS512',
    });

    const response = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
  });

  it('rejects the token of a user that was deleted', async () => {
    const { app } = await setup();
    const token = await registerAndToken(app, 'gone@example.com');
    await UserModel.deleteOne({ email: 'gone@example.com' });

    const response = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
  });

  it('returns 400 for malformed JSON', async () => {
    const { app } = await setup();

    const response = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});

describe('concurrent event writes', () => {
  it('creates 100 events with distinct codes at the same time', async () => {
    const { app, adminAuth } = await setup();

    const attempts = await Promise.all(
      Array.from({ length: 100 }, (_, index) =>
        request(app)
          .post('/api/events')
          .set('Authorization', adminAuth)
          .send({
            code: `BULK-${index}`,
            name: `Bulk Night ${index}`,
            venue: 'Bulk Arena',
            category: 'concert',
            startsAt: at(10),
            ticketPrice: 100,
            seatsAvailable: 5,
          }),
      ),
    );

    const list = await request(app).get('/api/events').set('Authorization', adminAuth);
    expect(attempts.filter((attempt) => attempt.status === 201)).toHaveLength(100);
    expect(list.body.meta.total).toBe(100);
    expect(new Set(list.body.data.map((event: { code: string }) => event.code)).size).toBe(100);
  }, 60_000);

  it('lets only one of two simultaneous creations use the same code', async () => {
    const { app, adminAuth } = await setup();
    const body = {
      code: 'SAME-CODE',
      name: 'Same Night',
      venue: 'Same Hall',
      category: 'theatre',
      startsAt: at(10),
      ticketPrice: 100,
      seatsAvailable: 5,
    };

    const attempts = await Promise.all(
      Array.from({ length: 2 }, () =>
        request(app).post('/api/events').set('Authorization', adminAuth).send(body),
      ),
    );

    expect(attempts.filter((attempt) => attempt.status === 201)).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 409)).toHaveLength(1);
  }, 30_000);

  it('keeps the event and the booking consistent when a delete races a booking', async () => {
    const { app, services, adminAuth } = await setup();
    const created = await createEvent(app, adminAuth, { seatsAvailable: 3 });
    const eventId = created.body.data.id as string;
    const userToken = await registerAndToken(app, 'racer@example.com');

    const [deleted, booked] = await Promise.all([
      request(app).delete(`/api/events/${eventId}`).set('Authorization', adminAuth),
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 }),
    ]);

    const event = await services.eventRepository.findById(eventId);
    const bookings = await services.bookingRepository.listByUser(
      (await services.userRepository.findByEmail('racer@example.com'))?.id ?? '',
    );

    if (deleted.status === 204) {
      expect(booked.status).toBe(404);
      expect(event).toBeNull();
      expect(bookings.total).toBe(0);
    } else {
      expect(deleted.status).toBe(409);
      expect(event).not.toBeNull();
      expect(booked.status).toBe(201);
      expect(bookings.total).toBe(1);
      expect(event?.seatsAvailable).toBe(1);
    }
  }, 30_000);

  it('applies a price update while a booking is created without losing seats', async () => {
    const { app, services, adminAuth } = await setup();
    const created = await createEvent(app, adminAuth, { seatsAvailable: 5, ticketPrice: 500 });
    const eventId = created.body.data.id as string;
    const userToken = await registerAndToken(app, 'updateracer@example.com');

    const [updated, booked] = await Promise.all([
      request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', adminAuth)
        .send({ ticketPrice: 750 }),
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 }),
    ]);

    const event = await services.eventRepository.findById(eventId);

    expect(updated.status).toBe(200);
    expect(booked.status).toBe(201);
    expect([500, 750]).toContain(booked.body.data.unitPrice);
    expect(event?.seatsAvailable).toBe(4);
  }, 30_000);

  it('keeps the capacity at the cap when many add-seat requests run together', async () => {
    const { app, services, adminAuth } = await setup();
    const created = await createEvent(app, adminAuth, { seatsAvailable: 99_000 });
    const eventId = created.body.data.id as string;

    const attempts = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/events/${eventId}/add-seats`)
          .set('Authorization', adminAuth)
          .send({ seats: 1_000 }),
      ),
    );

    const succeeded = attempts.filter((attempt) => attempt.status === 200);
    const event = await services.eventRepository.findById(eventId);

    expect(succeeded).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 409)).toHaveLength(9);
    expect(event?.seatsAvailable).toBe(100_000);
  }, 30_000);
});

describe('concurrent bookings and cancellations', () => {
  it('sells the last seat to exactly one of two racing users', async () => {
    const { app, services, adminAuth } = await setup();
    const created = await createEvent(app, adminAuth, { seatsAvailable: 1 });
    const eventId = created.body.data.id as string;
    const firstToken = await registerAndToken(app, 'last-one@example.com');
    const secondToken = await registerAndToken(app, 'last-two@example.com');

    const attempts = await Promise.all(
      [firstToken, secondToken].map((token) =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${token}`)
          .send({ tickets: 1 }),
      ),
    );

    const event = await services.eventRepository.findById(eventId);

    expect(attempts.filter((attempt) => attempt.status === 201)).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 409)).toHaveLength(1);
    expect(event?.seatsAvailable).toBe(0);
  }, 30_000);

  it('returns the seats when two users cancel different bookings together', async () => {
    const { app, services, adminAuth } = await setup();
    const created = await createEvent(app, adminAuth, { seatsAvailable: 5 });
    const eventId = created.body.data.id as string;
    const firstToken = await registerAndToken(app, 'cancel-one@example.com');
    const secondToken = await registerAndToken(app, 'cancel-two@example.com');

    const first = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${firstToken}`)
      .send({ tickets: 1 })
      .expect(201);
    const second = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${secondToken}`)
      .send({ tickets: 1 })
      .expect(201);

    const cancels = await Promise.all([
      request(app)
        .post(`/api/bookings/${first.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${firstToken}`),
      request(app)
        .post(`/api/bookings/${second.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${secondToken}`),
    ]);

    const event = await services.eventRepository.findById(eventId);

    expect(cancels.map((cancel) => cancel.status)).toEqual([200, 200]);
    expect(event?.seatsAvailable).toBe(5);
  }, 30_000);
});
