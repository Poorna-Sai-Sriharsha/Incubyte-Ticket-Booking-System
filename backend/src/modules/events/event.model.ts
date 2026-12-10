import { Schema, model } from 'mongoose';

const eventSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['concert', 'conference', 'sports', 'theatre'],
      required: true,
    },
    startsAt: { type: Date, required: true },
    // Stored in paise so arithmetic stays exact.
    ticketPrice: { type: Number, required: true, min: 1 },
    seatsAvailable: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

eventSchema.index({ startsAt: 1 });
eventSchema.index({ category: 1, startsAt: 1 });
eventSchema.index({ ticketPrice: 1 });

export const EventModel = model('Event', eventSchema);
