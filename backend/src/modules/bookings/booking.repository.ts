import type { ClientSession } from 'mongoose';
import { BookingModel } from './booking.model';

export interface BookingCounter {
  countConfirmedByEvent(eventId: string, session?: ClientSession): Promise<number>;
}

export class MongoBookingRepository implements BookingCounter {
  async countConfirmedByEvent(eventId: string, session?: ClientSession): Promise<number> {
    return BookingModel.countDocuments({ eventId, status: 'confirmed' })
      .session(session ?? null)
      .exec();
  }
}
