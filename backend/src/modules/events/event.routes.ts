import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate';
import type { BookingController } from '../bookings/booking.controller';
import { bookTicketsSchema } from '../bookings/booking.schema';
import type { EventController } from './event.controller';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamsSchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from './event.schema';
import type { EventService } from './event.service';

export function createEventRouter(deps: {
  controller: EventController;
  bookingController: BookingController;
  authenticate: RequestHandler;
  requireAdmin: RequestHandler;
  service: EventService;
}): Router {
  const router = Router();
  const { controller, bookingController, authenticate, requireAdmin } = deps;

  router.post(
    '/',
    authenticate,
    requireAdmin,
    validate({ body: createEventSchema }),
    controller.create,
  );

  router.get(
    '/',
    authenticate,
    validate({ query: listEventsQuerySchema }),
    controller.list,
  );

  router.get(
    '/search',
    authenticate,
    validate({ query: searchEventsQuerySchema }),
    controller.search,
  );

  router.put(
    '/:id',
    authenticate,
    requireAdmin,
    validate({ params: eventIdParamsSchema, body: updateEventSchema }),
    controller.update,
  );

  router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    validate({ params: eventIdParamsSchema }),
    controller.remove,
  );

  router.post(
    '/:id/book',
    authenticate,
    validate({ params: eventIdParamsSchema, body: bookTicketsSchema }),
    bookingController.book,
  );

  router.post(
    '/:id/add-seats',
    authenticate,
    requireAdmin,
    validate({ params: eventIdParamsSchema, body: addSeatsSchema }),
    controller.addSeats,
  );

  return router;
}
