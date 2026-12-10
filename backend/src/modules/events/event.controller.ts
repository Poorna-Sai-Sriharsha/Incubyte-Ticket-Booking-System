import type { Request, Response } from 'express';
import type { ListQuery } from './event.service';
import type { EventService } from './event.service';
import { toEventDto } from './event.presenter';

export interface EventController {
  create(req: Request, res: Response): Promise<void>;
  list(_req: Request, res: Response): Promise<void>;
  update(req: Request, res: Response): Promise<void>;
  remove(_req: Request, res: Response): Promise<void>;
  addSeats(req: Request, res: Response): Promise<void>;
}

export const createEventController = (service: EventService): EventController => ({
  async create(req, res) {
    const event = await service.create(req.body);
    res.status(201).json({ data: toEventDto(event) });
  },

  async list(_req, res) {
    const query = (res.locals.query ?? {}) as ListQuery;
    const { items, total } = await service.list(query);

    const meta: { total: number; page?: number; limit?: number } = { total };
    if (query.page !== undefined || query.limit !== undefined) {
      meta.page = query.page ?? 1;
      meta.limit = query.limit ?? 0;
    }

    res.status(200).json({ data: items.map(toEventDto), meta });
  },

  async update(req, res) {
    const { id } = res.locals.params as { id: string };
    const event = await service.update(id, req.body);
    res.status(200).json({ data: toEventDto(event) });
  },

  async remove(_req, res) {
    const { id } = res.locals.params as { id: string };
    await service.remove(id);
    res.status(204).send();
  },

  async addSeats(req, res) {
    const { id } = res.locals.params as { id: string };
    const event = await service.addSeats(id, req.body.seats);
    res.status(200).json({ data: toEventDto(event) });
  },
});
