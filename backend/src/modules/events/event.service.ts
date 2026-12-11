import type { Clock } from '../../shared/clock';
import { conflict, notFound, validationError } from '../../shared/errors';
import { inTransaction } from '../../shared/transaction';
import type { Connection } from 'mongoose';
import type { BookingCounter } from '../bookings/booking.repository';
import { rupeesToMinorUnits } from '../../shared/money';
import { MAX_SEATS } from './event.schema';
import type {
  CreateEventInput,
  SearchEventsQuery,
  UpdateEventInput,
} from './event.schema';
import type { EventList, EventRecord, EventRepository } from './event.repository';

export interface ListQuery {
  page?: number;
  limit?: number;
}

const duplicateCode = () => conflict('DUPLICATE_EVENT_CODE', 'An event with this code exists');

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: number }).code === 11000;

export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingCounter,
    private readonly clock: Clock,
    private readonly connection: Connection,
  ) {}

  async create(input: CreateEventInput): Promise<EventRecord> {
    const code = input.code.toUpperCase();
    const startsAt = new Date(input.startsAt);

    if (startsAt.getTime() <= this.clock.now().getTime()) {
      throw validationError('Event start time must be in the future', [
        { field: 'startsAt', message: 'Event start time must be in the future' },
      ]);
    }

    if (await this.events.findByCode(code)) throw duplicateCode();

    try {
      return await this.events.create({
        code,
        name: input.name,
        venue: input.venue,
        category: input.category,
        startsAt,
        ticketPrice: rupeesToMinorUnits(input.ticketPrice),
        seatsAvailable: input.seatsAvailable,
      });
    } catch (error) {
      if (isDuplicateKey(error)) throw duplicateCode();
      throw error;
    }
  }

  async list(query: ListQuery): Promise<EventList> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 0;
    const skip = limit > 0 ? (page - 1) * limit : 0;

    return this.events.listUpcoming(this.clock.now(), { skip, limit });
  }

  async search(query: SearchEventsQuery): Promise<EventList> {
    const dateFrom = query.dateFrom ? new Date(query.dateFrom) : undefined;
    const dateTo = query.dateTo ? new Date(query.dateTo) : undefined;

    if (dateFrom && dateTo && dateFrom.getTime() > dateTo.getTime()) {
      throw validationError('dateFrom must be before or equal to dateTo', [
        { field: 'dateFrom', message: 'dateFrom must be before or equal to dateTo' },
      ]);
    }

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw validationError('minPrice must be less than or equal to maxPrice', [
        { field: 'minPrice', message: 'minPrice must be less than or equal to maxPrice' },
      ]);
    }

    const limit = query.limit ?? 0;
    const page = query.page ?? 1;

    return this.events.search(
      this.clock.now(),
      {
        name: query.name,
        venue: query.venue,
        category: query.category,
        dateFrom,
        dateTo,
        minPrice: query.minPrice === undefined ? undefined : rupeesToMinorUnits(query.minPrice),
        maxPrice: query.maxPrice === undefined ? undefined : rupeesToMinorUnits(query.maxPrice),
      },
      { skip: limit > 0 ? (page - 1) * limit : 0, limit },
    );
  }

  async update(id: string, input: UpdateEventInput): Promise<EventRecord> {
    const code = input.code?.toUpperCase();

    // A past start time would hide the event and block every cancellation.
    if (input.startsAt !== undefined) {
      const nextStart = new Date(input.startsAt);
      if (nextStart.getTime() <= this.clock.now().getTime()) {
        throw validationError('Event start time must be in the future', [
          { field: 'startsAt', message: 'Event start time must be in the future' },
        ]);
      }
    }

    if (code) {
      const existing = await this.events.findByCode(code);
      if (existing && existing.id !== id) throw duplicateCode();
    }

    const changes: Record<string, unknown> = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.venue !== undefined) changes.venue = input.venue;
    if (input.category !== undefined) changes.category = input.category;
    if (input.startsAt !== undefined) changes.startsAt = new Date(input.startsAt);
    if (input.ticketPrice !== undefined) {
      changes.ticketPrice = rupeesToMinorUnits(input.ticketPrice);
    }
    if (code !== undefined) changes.code = code;

    try {
      const updated = await this.events.updateById(id, changes);
      if (!updated) throw notFound('Event not found');
      return updated;
    } catch (error) {
      if (isDuplicateKey(error)) throw duplicateCode();
      throw error;
    }
  }

  /** Delete and the booking check share one transaction, so it cannot race a booking. */
  async remove(id: string): Promise<void> {
    await inTransaction(this.connection, async (session) => {
      const confirmed = await this.bookings.countConfirmedByEvent(id, session);
      if (confirmed > 0) {
        throw conflict('EVENT_HAS_BOOKINGS', 'This event still has confirmed bookings');
      }

      const deleted = await this.events.deleteById(id, session);
      if (!deleted) throw notFound('Event not found');
    });
  }

  async addSeats(id: string, seats: number): Promise<EventRecord> {
    const updated = await this.events.addSeats(id, seats);
    if (updated) return updated;

    // The update can miss for two reasons: no such event, or the seat cap.
    if (!(await this.events.findById(id))) throw notFound('Event not found');
    throw conflict('SEAT_LIMIT_EXCEEDED', `An event cannot hold more than ${MAX_SEATS} seats`);
  }
}
