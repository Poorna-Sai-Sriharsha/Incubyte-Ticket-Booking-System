import { minorUnitsToRupees } from '../../shared/money';
import type { EventCategory, EventRecord } from './event.repository';

export interface EventDto {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export const toEventDto = (event: EventRecord): EventDto => ({
  id: event.id,
  code: event.code,
  name: event.name,
  venue: event.venue,
  category: event.category,
  startsAt: event.startsAt.toISOString(),
  ticketPrice: minorUnitsToRupees(event.ticketPrice),
  seatsAvailable: event.seatsAvailable,
});
