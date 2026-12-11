import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAdminToken, createTestApp } from '../support/api';

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

const setup = async () => {
  const { app, services } = createTestApp();
  const token = await createAdminToken(app, services);
  const auth = `Bearer ${token}`;

  const create = async (overrides: Record<string, unknown>) => {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send({
        code: `EV-${Math.floor(Math.random() * 1_000_000)}`,
        name: 'Indie Night',
        venue: 'Phoenix Arena',
        category: 'concert',
        startsAt: at(10),
        ticketPrice: 500,
        seatsAvailable: 20,
        ...overrides,
      })
      .expect(201);
    return response.body.data as { id: string; code: string; name: string };
  };

  const search = (query: string) =>
    request(app).get(`/api/events/search?${query}`).set('Authorization', auth);

  return { app, services, auth, create, search };
};

describe('GET /api/events/search', () => {
  it('matches part of a name whatever the letter case', async () => {
    const { create, search } = await setup();
    await create({ name: 'Indie Night', code: 'INDIE-1' });
    await create({ name: 'Jazz Evening', code: 'JAZZ-1' });

    const response = await search('name=indie');

    expect(response.status).toBe(200);
    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual(['INDIE-1']);
    expect(response.body.meta.total).toBe(1);
  });

  it('matches part of a venue', async () => {
    const { create, search } = await setup();
    await create({ venue: 'Phoenix Arena', code: 'PHX-1' });
    await create({ venue: 'Blue Hall', code: 'BLUE-1' });

    const response = await search('venue=arena');

    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual(['PHX-1']);
  });

  it('filters by category', async () => {
    const { create, search } = await setup();
    await create({ category: 'concert', code: 'CONCERT-1' });
    await create({ category: 'sports', code: 'SPORT-1' });

    const response = await search('category=sports');

    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual(['SPORT-1']);
  });

  it('keeps date and price ranges inclusive', async () => {
    const { create, search } = await setup();
    const startsAt = at(5);
    await create({ code: 'EDGE-1', startsAt, ticketPrice: 300 });

    const onTheDay = await search(
      `dateFrom=${encodeURIComponent(startsAt)}&dateTo=${encodeURIComponent(startsAt)}`,
    );
    const exactPrice = await search('minPrice=300&maxPrice=300');
    const justOver = await search('minPrice=300.01');

    expect(onTheDay.body.data).toHaveLength(1);
    expect(exactPrice.body.data).toHaveLength(1);
    expect(justOver.body.data).toHaveLength(0);
  });

  it('combines filters', async () => {
    const { create, search } = await setup();
    await create({ code: 'HIT-1', name: 'Indie Night', category: 'concert', ticketPrice: 400 });
    await create({ code: 'MISS-1', name: 'Indie Night', category: 'theatre', ticketPrice: 400 });

    const response = await search('name=indie&category=concert&maxPrice=450');

    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual(['HIT-1']);
  });

  it('rejects a reversed date range and a reversed price range', async () => {
    const { search } = await setup();

    const dates = await search(
      `dateFrom=${encodeURIComponent(at(10))}&dateTo=${encodeURIComponent(at(2))}`,
    );
    const prices = await search('minPrice=900&maxPrice=100');

    expect(dates.status).toBe(400);
    expect(prices.status).toBe(400);
  });

  it('treats regular expression characters as plain text', async () => {
    const { create, search } = await setup();
    await create({ name: 'C++ Live (Special)', code: 'CPP-1' });
    await create({ name: 'Jazz Evening', code: 'JAZZ-2' });

    const literal = await search(`name=${encodeURIComponent('C++')}`);
    const wildcard = await search(`name=${encodeURIComponent('.*')}`);

    expect(literal.body.data.map((event: { code: string }) => event.code)).toEqual(['CPP-1']);
    expect(wildcard.body.data).toHaveLength(0);
  });

  it('returns upcoming events only', async () => {
    const { services, create, search } = await setup();
    // The API refuses past start times, so seed the past event through the repository.
    await services.eventRepository.create({
      code: 'PAST-1',
      name: 'Past Party',
      venue: 'Old Hall',
      category: 'concert',
      startsAt: new Date(at(-2)),
      ticketPrice: 50000,
      seatsAvailable: 20,
    });
    await create({ name: 'Past Party', code: 'FUTURE-1', startsAt: at(2) });

    const response = await search('name=past');

    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual(['FUTURE-1']);
  });

  it('rejects an unknown category, a malformed date and a missing token', async () => {
    const { app, search } = await setup();

    const category = await search('category=opera');
    const date = await search('dateFrom=yesterday');
    const anonymous = await request(app).get('/api/events/search?name=indie');

    expect(category.status).toBe(400);
    expect(date.status).toBe(400);
    expect(anonymous.status).toBe(401);
  });
});
