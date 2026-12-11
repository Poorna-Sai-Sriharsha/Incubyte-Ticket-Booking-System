import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

const codeSchema = z
  .string()
  .trim()
  .min(3, 'Event code must be at least 3 characters')
  .max(24, 'Event code must be at most 24 characters')
  .regex(/^[A-Za-z0-9-]+$/, 'Event code allows letters, digits and hyphens only');

/** Prices allow at most 2 decimals and are stored as integer paise. */
const ticketPriceSchema = z
  .number()
  .positive('Ticket price must be greater than 0')
  .max(1_000_000, 'Ticket price is too large')
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-9,
    'Ticket price allows at most 2 decimals',
  );

const startsAtSchema = z.iso.datetime({ offset: true, error: 'Use an ISO 8601 date with a timezone' });

/**
 * Maximum initial availability and the available-seat threshold for creation and add-seats.
 * Cancellations always return previously booked seats, so availability can pass this value.
 */
export const MAX_SEATS = 100_000;

const seatsSchema = z.number().int('Seats must be a whole number').min(0).max(MAX_SEATS);

export const createEventSchema = z.strictObject({
  code: codeSchema,
  name: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(160),
  category: z.enum(['concert', 'conference', 'sports', 'theatre']),
  startsAt: startsAtSchema,
  ticketPrice: ticketPriceSchema,
  seatsAvailable: seatsSchema,
});

/** Seats are deliberately absent: they change only through booking, cancel and add-seats. */
export const updateEventSchema = z
  .strictObject({
    code: codeSchema,
    name: z.string().trim().min(2).max(120),
    venue: z.string().trim().min(2).max(160),
    category: z.enum(['concert', 'conference', 'sports', 'theatre']),
    startsAt: startsAtSchema,
    ticketPrice: ticketPriceSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
    path: ['body'],
  });

export const addSeatsSchema = z.strictObject({
  seats: z.number().int('Seats must be a whole number').min(1).max(100_000),
});

const paginationFields = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
};

export const listEventsQuerySchema = z.strictObject(paginationFields);

const categorySchema = z.enum(['concert', 'conference', 'sports', 'theatre']);

/** All filters are optional and combinable. Reversed ranges are rejected by the service. */
export const searchEventsQuerySchema = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  venue: z.string().trim().min(1).max(160).optional(),
  category: categorySchema.optional(),
  dateFrom: z.iso.datetime({ offset: true, error: 'Use an ISO 8601 date with a timezone' }).optional(),
  dateTo: z.iso.datetime({ offset: true, error: 'Use an ISO 8601 date with a timezone' }).optional(),
  minPrice: z.coerce.number().min(0).max(1_000_000).optional(),
  maxPrice: z.coerce.number().min(0).max(1_000_000).optional(),
  ...paginationFields,
});

export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;

export const eventIdParamsSchema = z.strictObject({ id: objectIdSchema });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
