import { Schema, model } from 'mongoose';

const eventSnapshotSchema = new Schema(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    venue: { type: String, required: true },
    startsAt: { type: Date, required: true },
  },
  { _id: false },
);

const bookingSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    // Snapshot keeps history readable even after the event is deleted.
    eventSnapshot: { type: eventSnapshotSchema, required: true },
    tickets: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    bookedAt: { type: Date, required: true },
    status: { type: String, enum: ['confirmed', 'cancelled'], required: true, default: 'confirmed' },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true },
);

bookingSchema.index({ userId: 1, bookedAt: -1 });
bookingSchema.index({ eventId: 1, status: 1 });

export const BookingModel = model('Booking', bookingSchema);
