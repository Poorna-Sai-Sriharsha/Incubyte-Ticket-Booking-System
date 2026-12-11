import { describe, expect, it, vi } from 'vitest';
import type { Connection } from 'mongoose';
import { EventService } from '../../src/modules/events/event.service';
import type {
  EventRecord,
  EventRepository,
  EventSearchFilter,
  ListOptions,
} from '../../src/modules/events/event.repository';
import type { BookingCounter } from '../../src/modules/bookings/booking.repository';
import type { Clock } from '../../src/shared/clock';

const NOW = new Date('2026-05-01T10:00:00.000Z');

const clock: Clock = { now: () => NOW };

const fakeConnection = {
  startSession: async () => ({
    withTransaction: async (work: () => Promise<unknown>) => work(),
    endSession: async () => undefined,
  }),
} as unknown as Connection;

const event: EventRecord = {
  id: '64b7f0f0f0f0f0f0f0f0f0f0',
  code: 'GIG-1',
  name: 'Indie Night',
  venue: 'Phoenix Arena',
  category: 'concert',
  startsAt: new Date('2026-06-01T18:00:00.000Z'),
  ticketPrice: 49950,
  seatsAvailable: 10,
};

const makeService = (
  events: Partial<EventRepository>,
  bookings: Partial<BookingCounter> = {},
): EventService =>
  new EventService(
    events as EventRepository,
    bookings as BookingCounter,
    clock,
    fakeConnection,
  );

const createInput = {
  code: 'gig-1',
  name: 'Indie Night',
  venue: 'Phoenix Arena',
  category: 'concert' as const,
  startsAt: '2026-06-01T18:00:00.000Z',
  ticketPrice: 499.5,
  seatsAvailable: 10,
};

describe('EventService.create', () => {
  it('stores the code uppercased and the price in paise', async () => {
    const create = vi.fn(async () => event);
    const service = makeService({ findByCode: async () => null, create });

    await service.create(createInput);

    expect(create).toHaveBeenCalledWith({
      code: 'GIG-1',
      name: 'Indie Night',
      venue: 'Phoenix Arena',
      category: 'concert',
      startsAt: new Date('2026-06-01T18:00:00.000Z'),
      ticketPrice: 49950,
      seatsAvailable: 10,
    });
  });

  it('refuses a code that already exists without writing', async () => {
    const create = vi.fn(async () => event);
    const service = makeService({ findByCode: async () => event, create });

    await expect(service.create(createInput)).rejects.toMatchObject({
      status: 409,
      code: 'DUPLICATE_EVENT_CODE',
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('maps a unique index error from a racing request to 409', async () => {
    const service = makeService({
      findByCode: async () => null,
      create: async () => {
        throw Object.assign(new Error('duplicate'), { code: 11000 });
      },
    });

    await expect(service.create(createInput)).rejects.toMatchObject({
      code: 'DUPLICATE_EVENT_CODE',
    });
  });
});

describe('EventService.update', () => {
  it('refuses a code that belongs to another event', async () => {
    const service = makeService({ findByCode: async () => event });

    await expect(
      service.update('64b7f0f0f0f0f0f0f0f0f0f1', { code: 'gig-1' }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_EVENT_CODE' });
  });

  it('converts the price and reports a missing event', async () => {
    const updateById = vi.fn(async () => event);
    const service = makeService({ updateById });

    await service.update(event.id, { ticketPrice: 10.25 });
    expect(updateById).toHaveBeenCalledWith(event.id, { ticketPrice: 1025 });

    const missing = makeService({ updateById: async () => null });
    await expect(missing.update(event.id, { name: 'New' })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('EventService.remove', () => {
  it('refuses to delete an event that still has confirmed bookings', async () => {
    const deleteById = vi.fn(async () => true);
    const service = makeService({ deleteById }, { countConfirmedByEvent: async () => 2 });

    await expect(service.remove(event.id)).rejects.toMatchObject({
      code: 'EVENT_HAS_BOOKINGS',
    });
    expect(deleteById).not.toHaveBeenCalled();
  });

  it('deletes an event with no confirmed bookings', async () => {
    const deleteById = vi.fn(async () => true);
    const service = makeService({ deleteById }, { countConfirmedByEvent: async () => 0 });

    await service.remove(event.id);

    expect(deleteById).toHaveBeenCalledWith(event.id, expect.anything());
  });

  it('reports a missing event when nothing was deleted', async () => {
    const service = makeService({ deleteById: async () => false }, {
      countConfirmedByEvent: async () => 0,
    });

    await expect(service.remove(event.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('EventService.list and search', () => {
  it('turns page and limit into a skip', async () => {
    const listUpcoming = vi.fn(async (_now: Date, _options: ListOptions) => ({
      items: [event],
      total: 1,
    }));
    const service = makeService({ listUpcoming });

    await service.list({ page: 3, limit: 10 });

    expect(listUpcoming).toHaveBeenCalledWith(NOW, { skip: 20, limit: 10 });
  });

  it('returns everything when no page is asked for', async () => {
    const listUpcoming = vi.fn(async (_now: Date, _options: ListOptions) => ({
      items: [event],
      total: 1,
    }));
    const service = makeService({ listUpcoming });

    await service.list({});

    expect(listUpcoming).toHaveBeenCalledWith(NOW, { skip: 0, limit: 0 });
  });

  it('converts price filters to paise', async () => {
    const search = vi.fn(async (_now: Date, _filter: EventSearchFilter, _options: ListOptions) => ({
      items: [],
      total: 0,
    }));
    const service = makeService({ search });

    await service.search({ name: 'indie', minPrice: 100.5, maxPrice: 200 });

    expect(search).toHaveBeenCalledWith(
      NOW,
      { name: 'indie', venue: undefined, category: undefined, dateFrom: undefined, dateTo: undefined, minPrice: 10050, maxPrice: 20000 },
      { skip: 0, limit: 0 },
    );
  });

  it('rejects reversed date and price ranges', async () => {
    const service = makeService({});

    await expect(
      service.search({ dateFrom: '2026-06-02T00:00:00.000Z', dateTo: '2026-06-01T00:00:00.000Z' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(service.search({ minPrice: 500, maxPrice: 100 })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });
});

describe('EventService.addSeats', () => {
  it('reports a missing event', async () => {
    const service = makeService({ addSeats: async () => null, findById: async () => null });

    await expect(service.addSeats(event.id, 5)).rejects.toMatchObject({ status: 404 });
  });

  it('reports the seat cap when the event exists', async () => {
    const service = makeService({ addSeats: async () => null, findById: async () => event });

    await expect(service.addSeats(event.id, 5)).rejects.toMatchObject({
      code: 'SEAT_LIMIT_EXCEEDED',
    });
  });
});
