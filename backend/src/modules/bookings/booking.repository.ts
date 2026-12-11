import mongoose, { type ClientSession } from 'mongoose';
import { BookingModel } from './booking.model';

export interface BookingEventSnapshot {
  code: string;
  name: string;
  venue: string;
  startsAt: Date;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  eventSnapshot: BookingEventSnapshot;
  tickets: number;
  /** Integer paise. */
  unitPrice: number;
  /** Integer paise. */
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
}

export interface CreateBookingInput {
  userId: string;
  eventId: string;
  eventSnapshot: BookingEventSnapshot;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: Date;
}

export interface BookingCounter {
  countConfirmedByEvent(eventId: string, session?: ClientSession): Promise<number>;
}

export interface BookingRepository extends BookingCounter {
  create(input: CreateBookingInput, session: ClientSession): Promise<BookingRecord>;
  findById(id: string, session?: ClientSession): Promise<BookingRecord | null>;
  listByUser(userId: string): Promise<{ items: BookingRecord[]; total: number }>;
  /** Conditional flip: only a confirmed booking of this owner changes. */
  markCancelled(
    id: string,
    userId: string,
    cancelledAt: Date,
    session: ClientSession,
  ): Promise<BookingRecord | null>;
}

type BookingDocumentShape = {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  eventSnapshot: BookingEventSnapshot;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
};

const toRecord = (document: BookingDocumentShape): BookingRecord => ({
  id: document._id.toString(),
  userId: document.userId.toString(),
  eventId: document.eventId.toString(),
  eventSnapshot: {
    code: document.eventSnapshot.code,
    name: document.eventSnapshot.name,
    venue: document.eventSnapshot.venue,
    startsAt: document.eventSnapshot.startsAt,
  },
  tickets: document.tickets,
  unitPrice: document.unitPrice,
  totalPrice: document.totalPrice,
  bookedAt: document.bookedAt,
  status: document.status,
  cancelledAt: document.cancelledAt ?? null,
});

export class MongoBookingRepository implements BookingRepository {
  async countConfirmedByEvent(eventId: string, session?: ClientSession): Promise<number> {
    return BookingModel.countDocuments({ eventId, status: 'confirmed' })
      .session(session ?? null)
      .exec();
  }

  async create(input: CreateBookingInput, session: ClientSession): Promise<BookingRecord> {
    const [document] = await BookingModel.create([input], { session });
    if (!document) throw new Error('Booking insert returned no document');
    return toRecord(document.toObject() as BookingDocumentShape);
  }

  async findById(id: string, session?: ClientSession): Promise<BookingRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await BookingModel.findById(id)
      .session(session ?? null)
      .lean<BookingDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }

  async listByUser(userId: string): Promise<{ items: BookingRecord[]; total: number }> {
    if (!mongoose.isValidObjectId(userId)) return { items: [], total: 0 };

    const filter = { userId };
    const [documents, total] = await Promise.all([
      BookingModel.find(filter)
        .sort({ bookedAt: -1, _id: -1 })
        .lean<BookingDocumentShape[]>()
        .exec(),
      BookingModel.countDocuments(filter).exec(),
    ]);

    return { items: documents.map(toRecord), total };
  }

  async markCancelled(
    id: string,
    userId: string,
    cancelledAt: Date,
    session: ClientSession,
  ): Promise<BookingRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await BookingModel.findOneAndUpdate(
      { _id: id, userId, status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt } },
      { returnDocument: 'after', session },
    )
      .lean<BookingDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }
}
