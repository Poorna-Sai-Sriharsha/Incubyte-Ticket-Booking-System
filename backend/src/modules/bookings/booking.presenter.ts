import { minorUnitsToRupees } from '../../shared/money';
import type { EventRecord } from '../events/event.repository';
import type { BookingRecord } from './booking.repository';

export interface BookingDto {
  id: string;
  userId: string;
  event: { id: string; code: string; name: string; venue: string; startsAt: string };
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  cancelledAt: string | null;
  canCancel: boolean;
}

/** Uses the live event when it exists, otherwise the snapshot taken at booking time. */
export const toBookingDto = (
  booking: BookingRecord,
  canCancel: boolean,
  liveEvent?: EventRecord | null,
): BookingDto => ({
  id: booking.id,
  userId: booking.userId,
  event: {
    id: booking.eventId,
    code: liveEvent?.code ?? booking.eventSnapshot.code,
    name: liveEvent?.name ?? booking.eventSnapshot.name,
    venue: liveEvent?.venue ?? booking.eventSnapshot.venue,
    startsAt: (liveEvent?.startsAt ?? booking.eventSnapshot.startsAt).toISOString(),
  },
  tickets: booking.tickets,
  unitPrice: minorUnitsToRupees(booking.unitPrice),
  totalPrice: minorUnitsToRupees(booking.totalPrice),
  bookedAt: booking.bookedAt.toISOString(),
  status: booking.status,
  cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
  canCancel,
});
