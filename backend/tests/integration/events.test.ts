import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import { createAdminToken, createTestApp, registerAndToken } from '../support/api';

const daysFromNow = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const eventBody = (overrides: Record<string, unknown> = {}) => ({
  code: 'GIG-001',
  name: 'Indie Night',
  venue: 'Phoenix Arena',
  category: 'concert',
  startsAt: daysFromNow(7),
  ticketPrice: 499.5,
  seatsAvailable: 50,
  ...overrides,
});

const setup = async () => {
  const { app, services } = createTestApp();
  const token = await createAdminToken(app, services);
  return { app, services, token, auth: `Bearer ${token}` };
};

describe('POST /api/events', () => {
  it('lets an admin create an event and returns the event shape', async () => {
    const { app, auth } = await setup();

    const response = await request(app).post('/api/events').set('Authorization', auth).send(eventBody());

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      code: 'GIG-001',
      name: 'Indie Night',
      venue: 'Phoenix Arena',
      category: 'concert',
      ticketPrice: 499.5,
      seatsAvailable: 50,
    });
    expect(response.body.data.id).toEqual(expect.any(String));
    expect(response.body.data.startsAt).toMatch(/Z$/);
  });

  it('trims and uppercases the event code', async () => {
    const { app, auth } = await setup();

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ code: '  gig-002  ' }));

    expect(response.status).toBe(201);
    expect(response.body.data.code).toBe('GIG-002');
  });

  it.each([
    ['a string of digits', '50'],
    ['a fraction', 1.5],
    ['a negative number', -1],
    ['a missing value', undefined],
  ])('rejects %s for seatsAvailable', async (_label, seatsAvailable) => {
    const { app, auth } = await setup();

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ seatsAvailable }));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a price with more than two decimals', async () => {
    const { app, auth } = await setup();

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ ticketPrice: 10.005 }));

    expect(response.status).toBe(400);
  });

  it('rejects a start time without a timezone', async () => {
    const { app, auth } = await setup();

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ startsAt: '2030-05-01T19:00:00' }));

    expect(response.status).toBe(400);
  });

  it('rejects a start time in the past', async () => {
    const { app, auth } = await setup();

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ startsAt: daysFromNow(-1) }));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a duplicate code whatever the letter case', async () => {
    const { app, auth } = await setup();
    await request(app).post('/api/events').set('Authorization', auth).send(eventBody()).expect(201);

    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ code: 'gig-001' }));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_EVENT_CODE');
  });

  it('rejects a normal user with 403 and an anonymous request with 401', async () => {
    const { app } = await setup();
    const userToken = await registerAndToken(app, 'reader@example.com');

    const asUser = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send(eventBody());
    const anonymous = await request(app).post('/api/events').send(eventBody());

    expect(asUser.status).toBe(403);
    expect(anonymous.status).toBe(401);
  });
});

describe('GET /api/events', () => {
  it('returns upcoming events soonest first with a total', async () => {
    const { app, services, auth } = await setup();
    await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ code: 'LATER', startsAt: daysFromNow(30) }))
      .expect(201);
    await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ code: 'SOON', startsAt: daysFromNow(2) }))
      .expect(201);
    // Created through the repository: the API now refuses a past start time.
    await services.eventRepository.create({
      code: 'PAST',
      name: 'Past Night',
      venue: 'Old Hall',
      category: 'concert',
      startsAt: new Date(daysFromNow(-3)),
      ticketPrice: 49950,
      seatsAvailable: 10,
    });

    const response = await request(app).get('/api/events').set('Authorization', auth);

    expect(response.status).toBe(200);
    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual([
      'SOON',
      'LATER',
    ]);
    expect(response.body.meta).toEqual({ total: 2 });
  });

  it('pages through results and reports page and limit in meta', async () => {
    const { app, auth } = await setup();
    for (const [index, code] of ['A-1', 'A-2', 'A-3'].entries()) {
      await request(app)
        .post('/api/events')
        .set('Authorization', auth)
        .send(eventBody({ code, startsAt: daysFromNow(index + 1) }))
        .expect(201);
    }

    const response = await request(app)
      .get('/api/events?page=2&limit=2')
      .set('Authorization', auth);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta).toEqual({ total: 3, page: 2, limit: 2 });
  });

  it('rejects a limit above 100', async () => {
    const { app, auth } = await setup();

    const response = await request(app).get('/api/events?limit=101').set('Authorization', auth);

    expect(response.status).toBe(400);
  });

  it('requires a token', async () => {
    const { app } = await setup();

    await request(app).get('/api/events').expect(401);
  });
});

describe('PUT /api/events/:id', () => {
  const createEvent = async (app: Awaited<ReturnType<typeof setup>>['app'], auth: string) => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody());
    return response.body.data.id as string;
  };

  it('updates event details', async () => {
    const { app, auth } = await setup();
    const id = await createEvent(app, auth);

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', auth)
      .send({ name: 'Indie Night Deluxe', ticketPrice: 750 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ name: 'Indie Night Deluxe', ticketPrice: 750 });
  });

  it('rejects an empty update', async () => {
    const { app, auth } = await setup();
    const id = await createEvent(app, auth);

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', auth)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('refuses to change seats through update', async () => {
    const { app, auth } = await setup();
    const id = await createEvent(app, auth);

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', auth)
      .send({ seatsAvailable: 5 });

    expect(response.status).toBe(400);
  });

  it('rejects moving an event with confirmed bookings into the past', async () => {
    const { app, auth } = await setup();
    const id = await createEvent(app, auth);
    const holder = await registerAndToken(app, 'holder@example.com');
    const booking = await request(app)
      .post(`/api/events/${id}/book`)
      .set('Authorization', `Bearer ${holder}`)
      .send({ tickets: 1 })
      .expect(201);

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', auth)
      .send({ startsAt: daysFromNow(-1) });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    // The refused update must not stop the customer cancelling.
    const cancel = await request(app)
      .post(`/api/bookings/${booking.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${holder}`);
    expect(cancel.status).toBe(200);
  });

  it('rejects a duplicate code on update', async () => {
    const { app, auth } = await setup();
    const id = await createEvent(app, auth);
    await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ code: 'OTHER' }))
      .expect(201);

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', auth)
      .send({ code: 'other' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_EVENT_CODE');
  });

  it('returns 404 for an unknown event and 400 for a malformed id', async () => {
    const { app, auth } = await setup();
    const missing = await request(app)
      .put('/api/events/64b7f0f0f0f0f0f0f0f0f0f0')
      .set('Authorization', auth)
      .send({ name: 'Nope' });
    const malformed = await request(app)
      .put('/api/events/not-an-id')
      .set('Authorization', auth)
      .send({ name: 'Nope' });

    expect(missing.status).toBe(404);
    expect(malformed.status).toBe(400);
  });
});

describe('DELETE /api/events/:id', () => {
  it('deletes an event and returns 204 with an empty body', async () => {
    const { app, auth } = await setup();
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody())
      .expect(201);

    const response = await request(app)
      .delete(`/api/events/${created.body.data.id}`)
      .set('Authorization', auth);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
  });

  it('refuses to delete an event with confirmed bookings', async () => {
    const { app, auth } = await setup();
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody())
      .expect(201);
    const user = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ticket Holder', email: 'holder@example.com', password: 'holder-pass-1' })
      .expect(201);
    await BookingModel.create({
      userId: user.body.data.id,
      eventId: created.body.data.id,
      eventSnapshot: {
        code: 'GIG-001',
        name: 'Indie Night',
        venue: 'Phoenix Arena',
        startsAt: new Date(daysFromNow(7)),
      },
      tickets: 2,
      unitPrice: 49950,
      totalPrice: 99900,
      bookedAt: new Date(),
      status: 'confirmed',
    });

    const response = await request(app)
      .delete(`/api/events/${created.body.data.id}`)
      .set('Authorization', auth);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_HAS_BOOKINGS');
  });
});

describe('POST /api/events/:id/add-seats', () => {
  it('adds seats and returns the event', async () => {
    const { app, auth } = await setup();
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody())
      .expect(201);

    const response = await request(app)
      .post(`/api/events/${created.body.data.id}/add-seats`)
      .set('Authorization', auth)
      .send({ seats: 25 });

    expect(response.status).toBe(200);
    expect(response.body.data.seatsAvailable).toBe(75);
  });

  it('keeps the total capacity at 100000 seats across repeated additions', async () => {
    const { app, auth } = await setup();
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody({ seatsAvailable: 90_000 }))
      .expect(201);
    const id = created.body.data.id as string;

    const first = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set('Authorization', auth)
      .send({ seats: 10_000 });
    const over = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set('Authorization', auth)
      .send({ seats: 20_000 });

    expect(first.status).toBe(200);
    expect(first.body.data.seatsAvailable).toBe(100_000);
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('SEAT_LIMIT_EXCEEDED');

    const list = await request(app).get('/api/events').set('Authorization', auth);
    expect(list.body.data[0].seatsAvailable).toBe(100_000);
  });

  it('rejects zero or fractional seats', async () => {
    const { app, auth } = await setup();
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send(eventBody())
      .expect(201);

    const zero = await request(app)
      .post(`/api/events/${created.body.data.id}/add-seats`)
      .set('Authorization', auth)
      .send({ seats: 0 });
    const fraction = await request(app)
      .post(`/api/events/${created.body.data.id}/add-seats`)
      .set('Authorization', auth)
      .send({ seats: 2.5 });

    expect(zero.status).toBe(400);
    expect(fraction.status).toBe(400);
  });
});
