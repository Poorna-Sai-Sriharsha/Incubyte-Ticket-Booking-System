import mongoose, { type ClientSession } from 'mongoose';
import { EventModel } from './event.model';

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  /** Integer paise. */
  ticketPrice: number;
  seatsAvailable: number;
}

export interface EventWriteInput {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable?: number;
}

export interface ListOptions {
  skip: number;
  limit: number;
}

export interface EventList {
  items: EventRecord[];
  total: number;
}

export interface EventRepository {
  create(input: EventWriteInput & { seatsAvailable: number }): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  findByCode(code: string): Promise<EventRecord | null>;
  listUpcoming(now: Date, options: ListOptions): Promise<EventList>;
  updateById(
    id: string,
    changes: Partial<Omit<EventRecord, 'id' | 'seatsAvailable'>>,
  ): Promise<EventRecord | null>;
  deleteById(id: string, session?: ClientSession): Promise<boolean>;
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
}

type EventDocumentShape = {
  _id: mongoose.Types.ObjectId;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable: number;
};

const toRecord = (document: EventDocumentShape): EventRecord => ({
  id: document._id.toString(),
  code: document.code,
  name: document.name,
  venue: document.venue,
  category: document.category,
  startsAt: document.startsAt,
  ticketPrice: document.ticketPrice,
  seatsAvailable: document.seatsAvailable,
});

export class MongoEventRepository implements EventRepository {
  async create(input: EventWriteInput & { seatsAvailable: number }): Promise<EventRecord> {
    const document = await EventModel.create(input);
    return toRecord(document.toObject() as EventDocumentShape);
  }

  async findById(id: string): Promise<EventRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await EventModel.findById(id).lean<EventDocumentShape>().exec();
    return document ? toRecord(document) : null;
  }

  async findByCode(code: string): Promise<EventRecord | null> {
    const document = await EventModel.findOne({ code }).lean<EventDocumentShape>().exec();
    return document ? toRecord(document) : null;
  }

  async listUpcoming(now: Date, options: ListOptions): Promise<EventList> {
    const filter = { startsAt: { $gt: now } };
    const query = EventModel.find(filter)
      .sort({ startsAt: 1, _id: 1 })
      .skip(options.skip)
      .lean<EventDocumentShape[]>();

    if (options.limit > 0) query.limit(options.limit);

    const [documents, total] = await Promise.all([
      query.exec(),
      EventModel.countDocuments(filter).exec(),
    ]);

    return { items: documents.map(toRecord), total };
  }

  async updateById(
    id: string,
    changes: Partial<Omit<EventRecord, 'id' | 'seatsAvailable'>>,
  ): Promise<EventRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await EventModel.findByIdAndUpdate(id, { $set: changes }, { new: true })
      .lean<EventDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }

  async deleteById(id: string, session?: ClientSession): Promise<boolean> {
    if (!mongoose.isValidObjectId(id)) return false;
    const result = await EventModel.deleteOne({ _id: id }, { session }).exec();
    return result.deletedCount === 1;
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await EventModel.findByIdAndUpdate(
      id,
      { $inc: { seatsAvailable: seats } },
      { new: true },
    )
      .lean<EventDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }
}
