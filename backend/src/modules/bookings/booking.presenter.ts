import { minorUnitsToRupees } from '../../shared/money';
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

export const toBookingDto = (booking: BookingRecord, canCancel: boolean): BookingDto => ({
  id: booking.id,
  userId: booking.userId,
  event: {
    id: booking.eventId,
    code: booking.eventSnapshot.code,
    name: booking.eventSnapshot.name,
    venue: booking.eventSnapshot.venue,
    startsAt: booking.eventSnapshot.startsAt.toISOString(),
  },
  tickets: booking.tickets,
  unitPrice: minorUnitsToRupees(booking.unitPrice),
  totalPrice: minorUnitsToRupees(booking.totalPrice),
  bookedAt: booking.bookedAt.toISOString(),
  status: booking.status,
  cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
  canCancel,
});
