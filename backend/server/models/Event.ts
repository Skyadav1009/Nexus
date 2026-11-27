import mongoose, { Schema } from 'mongoose';
import { env } from '../config/env';

const customFieldSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    type: { type: String, enum: ['text', 'textarea', 'select', 'checkbox', 'number'], default: 'text' },
    required: { type: Boolean, default: false },
    options: { type: [String], default: [] },
  },
  { _id: false }
);

const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, required: true, maxlength: 5000 },
    category: {
      type: String,
      enum: ['Technical', 'Cultural', 'Sports', 'Workshop', 'Seminar', 'Hackathon', 'Other'],
      required: true,
      index: true,
    },
    tags: { type: [String], default: [] },
    poster: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    venue: { type: String, required: true, trim: true },
    mode: { type: String, enum: ['Offline', 'Online', 'Hybrid'], default: 'Offline' },
    meetingLink: { type: String, default: '' },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    registrationDeadline: { type: Date, required: true },
    capacity: { type: Number, required: true, min: 1 },
    registeredCount: { type: Number, default: 0, min: 0 },
    fee: { type: Number, default: 0, min: 0 },
    isPaid: { type: Boolean, default: false },
    organizer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organizerName: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, trim: true },
    contactPhone: { type: String, default: '' },
    status: {
      type: String,
      enum: ['draft', 'published', 'cancelled', 'completed'],
      default: 'published',
      index: true,
    },
    customFields: { type: [customFieldSchema], default: [] },
    viewsCount: { type: Number, default: 0 },
    reminder24hSent: { type: Boolean, default: false },
    reminder1hSent: { type: Boolean, default: false },
    deadlineReminderSent: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

eventSchema.index({ title: 'text', description: 'text', tags: 'text' });

eventSchema.virtual('shareLink').get(function getShareLink() {
  return `${env.CLIENT_URL.replace(/\/$/, '')}/events/${this.slug}`;
});

export const EventModel = mongoose.models.Event || mongoose.model('Event', eventSchema);
