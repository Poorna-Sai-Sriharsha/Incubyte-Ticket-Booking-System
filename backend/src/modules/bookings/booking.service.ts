import type { Connection } from 'mongoose';
import type { Clock } from '../../shared/clock';
import { conflict, forbidden, notFound } from '../../shared/errors';
import { inTransaction } from '../../shared/transaction';
import type { EventRecord, EventRepository } from '../events/event.repository';
import type { BookingRecord, BookingRepository } from './booking.repository';

export interface BookingServiceDeps {
  events: EventRepository;
  bookings: BookingRepository;
  clock: Clock;
  connection: Connection;
}

export interface BookingWithPermission {
  booking: BookingRecord;
  canCancel: boolean;
  /** Live event, or null when the event has been deleted and the snapshot is all that is left. */
  event: EventRecord | null;
}

export class BookingService {
  private readonly events: EventRepository;
  private readonly bookings: BookingRepository;
  private readonly clock: Clock;
  private readonly connection: Connection;

  constructor(deps: BookingServiceDeps) {
    this.events = deps.events;
    this.bookings = deps.bookings;
    this.clock = deps.clock;
    this.connection = deps.connection;
  }

  /**
   * One conditional update reserves the seats and inserts the booking in the
   * same transaction. If the insert fails, the transaction returns the seats.
   */
  async book(eventId: string, userId: string, tickets: number): Promise<BookingRecord> {
    return inTransaction(this.connection, async (session) => {
      const now = this.clock.now();
      const reserved = await this.events.reserveSeats(eventId, tickets, now, session);

      if (!reserved) {
        const event = await this.events.findById(eventId, session);
        if (!event) throw notFound('Event not found');
        if (event.startsAt.getTime() <= now.getTime()) {
          throw conflict('EVENT_STARTED', 'This event has already started');
        }
        throw conflict('INSUFFICIENT_SEATS', `Only ${event.seatsAvailable} seats are left`);
      }

      return this.bookings.create(
        {
          userId,
          eventId: reserved.id,
          eventSnapshot: {
            code: reserved.code,
            name: reserved.name,
            venue: reserved.venue,
            startsAt: reserved.startsAt,
          },
          tickets,
          unitPrice: reserved.ticketPrice,
          totalPrice: reserved.ticketPrice * tickets,
          bookedAt: now,
        },
        session,
      );
    });
  }

  async listMine(userId: string): Promise<{ items: BookingWithPermission[]; total: number }> {
    const { items, total } = await this.bookings.listByUser(userId);
    const now = this.clock.now();

    // The live event decides `canCancel` and supplies the displayed details; the
    // snapshot is only a fallback, so history stays readable after a deletion.
    const events = await this.events.findByIds([...new Set(items.map((item) => item.eventId))]);
    const eventById = new Map(events.map((event) => [event.id, event]));

    return {
      items: items.map((booking) => {
        const event = eventById.get(booking.eventId) ?? null;
        return {
          booking,
          event,
          canCancel:
            booking.status === 'confirmed' &&
            (event?.startsAt.getTime() ?? 0) > now.getTime(),
        };
      }),
      total,
    };
  }

  async cancel(bookingId: string, userId: string): Promise<BookingRecord> {
    return inTransaction(this.connection, async (session) => {
      const booking = await this.bookings.findById(bookingId, session);
      if (!booking) throw notFound('Booking not found');
      if (booking.userId !== userId) {
        throw forbidden('You can only cancel your own bookings');
      }

      const now = this.clock.now();
      const event = await this.events.findById(booking.eventId, session);
      if (event && event.startsAt.getTime() <= now.getTime()) {
        throw conflict('EVENT_STARTED', 'This event has already started');
      }

      const cancelled = await this.bookings.markCancelled(booking.id, userId, now, session);
      if (!cancelled) throw conflict('ALREADY_CANCELLED', 'This booking is already cancelled');

      if (event) await this.events.releaseSeats(booking.eventId, booking.tickets, session);
      return cancelled;
    });
  }
}
