import { describe, expect, it, vi } from 'vitest';
import type { ClientSession, Connection } from 'mongoose';
import { BookingService } from '../../src/modules/bookings/booking.service';
import type {
  BookingRecord,
  BookingRepository,
  CreateBookingInput,
} from '../../src/modules/bookings/booking.repository';
import type { EventRecord, EventRepository } from '../../src/modules/events/event.repository';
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
  seatsAvailable: 8,
};

const booking: BookingRecord = {
  id: '64b7f0f0f0f0f0f0f0f0f0f9',
  userId: '64b7f0f0f0f0f0f0f0f0f0f1',
  eventId: event.id,
  eventSnapshot: {
    code: event.code,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt,
  },
  tickets: 2,
  unitPrice: 49950,
  totalPrice: 99900,
  bookedAt: NOW,
  status: 'confirmed',
  cancelledAt: null,
};

const makeService = (
  events: Partial<EventRepository>,
  bookings: Partial<BookingRepository>,
): BookingService =>
  new BookingService({
    events: events as EventRepository,
    bookings: bookings as BookingRepository,
    clock,
    connection: fakeConnection,
  });

describe('BookingService.book', () => {
  it('writes the snapshot, price and total from the reserved event', async () => {
    const create = vi.fn(async (_input: CreateBookingInput) => booking);
    const service = makeService(
      { reserveSeats: async () => ({ ...event, seatsAvailable: 8 }) },
      { create },
    );

    await service.book(event.id, booking.userId, 2);

    expect(create).toHaveBeenCalledWith(
      {
        userId: booking.userId,
        eventId: event.id,
        eventSnapshot: {
          code: 'GIG-1',
          name: 'Indie Night',
          venue: 'Phoenix Arena',
          startsAt: new Date('2026-06-01T18:00:00.000Z'),
        },
        tickets: 2,
        unitPrice: 49950,
        totalPrice: 99900,
        bookedAt: NOW,
      },
      expect.anything(),
    );
  });

  it('returns 404 when the event does not exist', async () => {
    const service = makeService({ reserveSeats: async () => null, findById: async () => null }, {});

    await expect(service.book(event.id, booking.userId, 1)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('returns 409 when the event already started', async () => {
    const service = makeService(
      {
        reserveSeats: async () => null,
        findById: async () => ({ ...event, startsAt: new Date('2026-04-01T00:00:00.000Z') }),
      },
      {},
    );

    await expect(service.book(event.id, booking.userId, 1)).rejects.toMatchObject({
      code: 'EVENT_STARTED',
    });
  });

  it('reads the event inside the transaction session', async () => {
    const findById = vi.fn(async (_id: string, _session?: ClientSession) => null);
    const service = makeService({ reserveSeats: async () => null, findById }, {});

    await expect(service.book(event.id, booking.userId, 1)).rejects.toMatchObject({ status: 404 });

    expect(findById.mock.calls[0]?.[1]).toBeDefined();
  });

  it('reports how many seats are left', async () => {
    const service = makeService(
      { reserveSeats: async () => null, findById: async () => ({ ...event, seatsAvailable: 3 }) },
      {},
    );

    await expect(service.book(event.id, booking.userId, 4)).rejects.toMatchObject({
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 seats are left',
    });
  });
});

describe('BookingService.cancel', () => {
  it('returns 404 for an unknown booking', async () => {
    const service = makeService({}, { findById: async () => null });

    await expect(service.cancel(booking.id, booking.userId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('returns 403 when another user tries to cancel', async () => {
    const service = makeService({}, { findById: async () => booking });

    await expect(service.cancel(booking.id, 'someone-else')).rejects.toMatchObject({
      status: 403,
    });
  });

  it('refuses to cancel after the event started', async () => {
    const service = makeService(
      { findById: async () => ({ ...event, startsAt: new Date('2026-04-01T00:00:00.000Z') }) },
      { findById: async () => booking },
    );

    await expect(service.cancel(booking.id, booking.userId)).rejects.toMatchObject({
      code: 'EVENT_STARTED',
    });
  });

  it('refuses to cancel a booking twice', async () => {
    const service = makeService(
      { findById: async () => event },
      { findById: async () => booking, markCancelled: async () => null },
    );

    await expect(service.cancel(booking.id, booking.userId)).rejects.toMatchObject({
      code: 'ALREADY_CANCELLED',
    });
  });

  it('reads the event inside the transaction session on cancel', async () => {
    const findById = vi.fn(async (_id: string, _session?: ClientSession) => event);
    const service = makeService(
      { findById, releaseSeats: async () => undefined },
      {
        findById: async () => booking,
        markCancelled: async () => ({ ...booking, status: 'cancelled', cancelledAt: NOW }),
      },
    );

    await service.cancel(booking.id, booking.userId);

    expect(findById.mock.calls[0]?.[1]).toBeDefined();
  });

  it('returns the seats once the booking is cancelled', async () => {
    const releaseSeats = vi.fn(async () => undefined);
    const service = makeService(
      { findById: async () => event, releaseSeats },
      {
        findById: async () => booking,
        markCancelled: async () => ({ ...booking, status: 'cancelled', cancelledAt: NOW }),
      },
    );

    const result = await service.cancel(booking.id, booking.userId);

    expect(result.status).toBe('cancelled');
    expect(releaseSeats).toHaveBeenCalledWith(event.id, 2, expect.anything());
  });
});

describe('BookingService.listMine', () => {
  it('marks a booking as cancellable while the event is in the future', async () => {
    const service = makeService(
      { findByIds: async () => [event] },
      { listByUser: async () => ({ items: [booking], total: 1 }) },
    );

    const result = await service.listMine(booking.userId);

    expect(result.items[0]?.canCancel).toBe(true);
    expect(result.total).toBe(1);
  });

  it('does not mark a cancelled booking as cancellable', async () => {
    const service = makeService(
      { findByIds: async () => [event] },
      {
        listByUser: async () => ({
          items: [{ ...booking, status: 'cancelled', cancelledAt: NOW }],
          total: 1,
        }),
      },
    );

    const result = await service.listMine(booking.userId);

    expect(result.items[0]?.canCancel).toBe(false);
  });
});
