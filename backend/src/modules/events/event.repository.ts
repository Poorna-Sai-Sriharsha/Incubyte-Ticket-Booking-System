import mongoose, { type ClientSession, type QueryFilter } from 'mongoose';
import { escapeRegex } from '../../shared/regex';
import { EventModel } from './event.model';
import { MAX_SEATS } from './event.schema';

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

export interface EventSearchFilter {
  name?: string;
  venue?: string;
  category?: EventCategory;
  dateFrom?: Date;
  dateTo?: Date;
  /** Integer paise. */
  minPrice?: number;
  /** Integer paise. */
  maxPrice?: number;
}

export interface EventRepository {
  create(input: EventWriteInput & { seatsAvailable: number }): Promise<EventRecord>;
  findById(id: string, session?: ClientSession): Promise<EventRecord | null>;
  findByCode(code: string): Promise<EventRecord | null>;
  listUpcoming(now: Date, options: ListOptions): Promise<EventList>;
  search(now: Date, filter: EventSearchFilter, options: ListOptions): Promise<EventList>;
  updateById(
    id: string,
    changes: Partial<Omit<EventRecord, 'id' | 'seatsAvailable'>>,
  ): Promise<EventRecord | null>;
  deleteById(id: string, session?: ClientSession): Promise<boolean>;
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
  findByIds(ids: string[]): Promise<EventRecord[]>;
  /** Conditional update: only reserves when enough seats are left and the event has not started. */
  reserveSeats(
    id: string,
    tickets: number,
    now: Date,
    session: ClientSession,
  ): Promise<EventRecord | null>;
  releaseSeats(id: string, tickets: number, session: ClientSession): Promise<void>;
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

  async findById(id: string, session?: ClientSession): Promise<EventRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await EventModel.findById(id)
      .session(session ?? null)
      .lean<EventDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }

  async findByCode(code: string): Promise<EventRecord | null> {
    const document = await EventModel.findOne({ code }).lean<EventDocumentShape>().exec();
    return document ? toRecord(document) : null;
  }

  async listUpcoming(now: Date, options: ListOptions): Promise<EventList> {
    return this.find({ startsAt: { $gt: now } }, options);
  }

  async search(now: Date, filter: EventSearchFilter, options: ListOptions): Promise<EventList> {
    // Upcoming is always part of the filter, then each optional filter narrows it.
    const startsAt: Record<string, Date> = { $gt: now };
    if (filter.dateFrom) startsAt.$gte = filter.dateFrom;
    if (filter.dateTo) startsAt.$lte = filter.dateTo;

    const query: QueryFilter<unknown> = { startsAt };
    if (filter.name) query.name = { $regex: escapeRegex(filter.name), $options: 'i' };
    if (filter.venue) query.venue = { $regex: escapeRegex(filter.venue), $options: 'i' };
    if (filter.category) query.category = filter.category;
    if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
      const price: Record<string, number> = {};
      if (filter.minPrice !== undefined) price.$gte = filter.minPrice;
      if (filter.maxPrice !== undefined) price.$lte = filter.maxPrice;
      query.ticketPrice = price;
    }

    return this.find(query, options);
  }

  private async find(filter: QueryFilter<unknown>, options: ListOptions): Promise<EventList> {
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
    const document = await EventModel.findByIdAndUpdate(id, { $set: changes }, {
      returnDocument: 'after',
    })
      .lean<EventDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }

  async deleteById(id: string, session?: ClientSession): Promise<boolean> {
    if (!mongoose.isValidObjectId(id)) return false;
    const result = await EventModel.deleteOne({ _id: id }, { session }).exec();
    return result.deletedCount === 1;
  }

  async findByIds(ids: string[]): Promise<EventRecord[]> {
    const validIds = ids.filter((id) => mongoose.isValidObjectId(id));
    if (validIds.length === 0) return [];
    const documents = await EventModel.find({ _id: { $in: validIds } })
      .lean<EventDocumentShape[]>()
      .exec();
    return documents.map(toRecord);
  }

  async reserveSeats(
    id: string,
    tickets: number,
    now: Date,
    session: ClientSession,
  ): Promise<EventRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await EventModel.findOneAndUpdate(
      { _id: id, seatsAvailable: { $gte: tickets }, startsAt: { $gt: now } },
      { $inc: { seatsAvailable: -tickets } },
      { returnDocument: 'after', session },
    )
      .lean<EventDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }

  async releaseSeats(id: string, tickets: number, session: ClientSession): Promise<void> {
    if (!mongoose.isValidObjectId(id)) return;
    await EventModel.updateOne({ _id: id }, { $inc: { seatsAvailable: tickets } }, { session }).exec();
  }

  /** Atomic cap: the update applies only when the new available-seat count stays at or below MAX_SEATS. */
  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await EventModel.findOneAndUpdate(
      { _id: id, seatsAvailable: { $lte: MAX_SEATS - seats } },
      { $inc: { seatsAvailable: seats } },
      { returnDocument: 'after' },
    )
      .lean<EventDocumentShape>()
      .exec();
    return document ? toRecord(document) : null;
  }
}
