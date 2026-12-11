import { apiRequest } from '../api/client';
import type {
  Booking,
  EventFilters,
  EventInput,
  EventItem,
  ListMeta,
  User,
} from './types';

interface Wrapped<T> {
  data: T;
  meta?: ListMeta;
}

export interface ListResult<T> {
  data: T[];
  meta: ListMeta;
}

export const authApi = {
  register: (input: { name: string; email: string; password: string }) =>
    apiRequest<Wrapped<User>>('/auth/register', { method: 'POST', body: input }).then(
      (response) => response.data,
    ),

  login: (input: { email: string; password: string }) =>
    apiRequest<Wrapped<{ token: string; user: User }>>('/auth/login', {
      method: 'POST',
      body: input,
    }).then((response) => response.data),
};

/** Date inputs give YYYY-MM-DD; the API needs ISO 8601 with a timezone. */
const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

/** The filter days are the user's local days, so build the bounds in local time. */
const toApiValue = (key: string, value: string): string => {
  if (!dateOnly.test(value)) return value;
  const [year, month, day] = value.split('-');
  const isEnd = key === 'dateTo';
  const local = isEnd
    ? new Date(Number(year), Number(month) - 1, Number(day), 23, 59, 59, 999)
    : new Date(Number(year), Number(month) - 1, Number(day), 0, 0, 0, 0);
  return local.toISOString();
};

const toQuery = (filters: EventFilters): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, toApiValue(key, value));
  }
  const query = params.toString();
  return query ? `?${query}` : '';
};

export const eventsApi = {
  /** No page or limit: the API returns every upcoming event. */
  list: () =>
    apiRequest<Wrapped<EventItem[]>>('/events').then((response) => ({
      data: response.data,
      meta: response.meta ?? { total: response.data.length },
    })),

  search: (filters: EventFilters) =>
    apiRequest<Wrapped<EventItem[]>>(`/events/search${toQuery(filters)}`).then((response) => ({
      data: response.data,
      meta: response.meta ?? { total: response.data.length },
    })),

  create: (input: EventInput) =>
    apiRequest<Wrapped<EventItem>>('/events', { method: 'POST', body: input }).then(
      (response) => response.data,
    ),

  update: (id: string, input: Partial<EventInput>) =>
    apiRequest<Wrapped<EventItem>>(`/events/${id}`, { method: 'PUT', body: input }).then(
      (response) => response.data,
    ),

  remove: (id: string) => apiRequest<void>(`/events/${id}`, { method: 'DELETE' }),

  addSeats: (id: string, seats: number) =>
    apiRequest<Wrapped<EventItem>>(`/events/${id}/add-seats`, {
      method: 'POST',
      body: { seats },
    }).then((response) => response.data),

  book: (id: string, tickets: number) =>
    apiRequest<Wrapped<Booking>>(`/events/${id}/book`, {
      method: 'POST',
      body: { tickets },
    }).then((response) => response.data),
};

export const bookingsApi = {
  mine: () =>
    apiRequest<Wrapped<Booking[]>>('/bookings/me').then((response) => ({
      data: response.data,
      meta: response.meta ?? { total: response.data.length },
    })),

  cancel: (id: string) =>
    apiRequest<Wrapped<Booking>>(`/bookings/${id}/cancel`, { method: 'POST' }).then(
      (response) => response.data,
    ),
};
