export type Role = 'user' | 'admin';
export type Category = 'concert' | 'conference' | 'sports' | 'theatre';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface EventItem {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface BookingEvent {
  id: string;
  code: string;
  name: string;
  venue: string;
  startsAt: string;
}

export interface Booking {
  id: string;
  userId: string;
  event: BookingEvent;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  cancelledAt: string | null;
  canCancel: boolean;
}

export interface ListMeta {
  total: number;
  page?: number;
  limit?: number;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: { field?: string; message: string }[];
  };
}

export interface EventFilters {
  name?: string;
  venue?: string;
  category?: Category | '';
  dateFrom?: string;
  dateTo?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface EventInput {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable?: number;
}
