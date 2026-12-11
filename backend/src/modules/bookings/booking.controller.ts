import type { Request, Response } from 'express';
import { getCurrentUser } from '../../middleware/authenticate';
import { toBookingDto } from './booking.presenter';
import type { BookingService } from './booking.service';

export interface BookingController {
  book(req: Request, res: Response): Promise<void>;
  listMine(_req: Request, res: Response): Promise<void>;
  cancel(_req: Request, res: Response): Promise<void>;
}

export const createBookingController = (service: BookingService): BookingController => ({
  async book(req, res) {
    const { id } = res.locals.params as { id: string };
    const user = getCurrentUser(res);
    const booking = await service.book(id, user.id, req.body.tickets);
    res.status(201).json({ data: toBookingDto(booking, true) });
  },

  async listMine(_req, res) {
    const user = getCurrentUser(res);
    const { items, total } = await service.listMine(user.id);
    res.status(200).json({
      data: items.map(({ booking, canCancel, event }) => toBookingDto(booking, canCancel, event)),
      meta: { total },
    });
  },

  async cancel(_req, res) {
    const { id } = res.locals.params as { id: string };
    const user = getCurrentUser(res);
    const booking = await service.cancel(id, user.id);
    res.status(200).json({ data: toBookingDto(booking, false) });
  },
});
