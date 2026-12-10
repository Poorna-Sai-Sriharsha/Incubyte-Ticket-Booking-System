import type { Booking, EventItem, User } from '../api/types';

const daysFromNow = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

export const normalUser: User = {
  id: '64b7f0f0f0f0f0f0f0f0f0f1',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'user',
};

export const adminUser: User = {
  id: '64b7f0f0f0f0f0f0f0f0f0f2',
  name: 'Box Office Admin',
  email: 'admin@example.com',
  role: 'admin',
};

export const upcomingEvent: EventItem = {
  id: '64b7f0f0f0f0f0f0f0f0f0f10',
  code: 'GIG-1',
  name: 'Indie Night',
  venue: 'Phoenix Arena',
  category: 'concert',
  startsAt: daysFromNow(7),
  ticketPrice: 500,
  seatsAvailable: 12,
};

export const soldOutEvent: EventItem = {
  ...upcomingEvent,
  id: '64b7f0f0f0f0f0f0f0f0f0f11',
  code: 'SOLD-1',
  name: 'Sold Out Show',
  seatsAvailable: 0,
};

export const startedEvent: EventItem = {
  ...upcomingEvent,
  id: '64b7f0f0f0f0f0f0f0f0f0f12',
  code: 'PAST-1',
  name: 'Yesterday Live',
  startsAt: daysFromNow(-1),
};

export const cancellableBooking: Booking = {
  id: '64b7f0f0f0f0f0f0f0f0f0f20',
  userId: normalUser.id,
  event: {
    id: upcomingEvent.id,
    code: upcomingEvent.code,
    name: upcomingEvent.name,
    venue: upcomingEvent.venue,
    startsAt: upcomingEvent.startsAt,
  },
  tickets: 2,
  unitPrice: 500,
  totalPrice: 1000,
  bookedAt: new Date().toISOString(),
  status: 'confirmed',
  cancelledAt: null,
  canCancel: true,
};

export const pastBooking: Booking = {
  ...cancellableBooking,
  id: '64b7f0f0f0f0f0f0f0f0f0f21',
  event: {
    ...cancellableBooking.event,
    id: startedEvent.id,
    code: startedEvent.code,
    name: startedEvent.name,
    startsAt: startedEvent.startsAt,
  },
  status: 'cancelled',
  cancelledAt: new Date().toISOString(),
  canCancel: false,
};
