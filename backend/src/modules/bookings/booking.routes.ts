import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate';
import type { BookingController } from './booking.controller';
import { bookingIdParamsSchema } from './booking.schema';

/** Booking history and cancellation. Booking a ticket lives under the event. */
export function createBookingRouter(deps: {
  controller: BookingController;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  const { controller, authenticate } = deps;

  router.get('/me', authenticate, controller.listMine);

  router.post(
    '/:id/cancel',
    authenticate,
    validate({ params: bookingIdParamsSchema }),
    controller.cancel,
  );

  return router;
}
