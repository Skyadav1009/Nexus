import mongoose, { Schema } from 'mongoose';

const registrationSchema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    answers: { type: Map, of: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['registered', 'waitlisted', 'cancelled', 'attended'],
      default: 'registered',
      index: true,
    },
    ticketCode: { type: String, required: true, unique: true, index: true },
    qrDataUrl: { type: String, required: true },
    checkedInAt: { type: Date },
  },
  { timestamps: true }
);

registrationSchema.index({ event: 1, student: 1 }, { unique: true });

export const RegistrationModel =
  mongoose.models.Registration || mongoose.model('Registration', registrationSchema);
