import { z } from 'zod';
import { objectIdSchema } from '../events/event.schema';

export const bookTicketsSchema = z.strictObject({
  tickets: z.number().int('Tickets must be a whole number').min(1).max(10_000),
});

export const bookingIdParamsSchema = z.strictObject({ id: objectIdSchema });
