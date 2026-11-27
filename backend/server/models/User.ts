import mongoose, { Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new Schema(
  {
    tenantId: { type: String, default: 'tenant_nexus', index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ['student', 'admin', 'superadmin'], default: 'student', index: true },
    college: { type: String, required: true, trim: true },
    department: { type: String, default: 'General', trim: true },
    year: { type: String, default: '' },
    rollNo: { type: String, default: '' },
    phone: { type: String, default: '' },
    avatar: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    interests: { type: [String], default: [] },
    skills: { type: [String], default: [] },
    bookmarks: { type: [String], default: [] },
    dismissedEvents: { type: [String], default: [] },
    trackingConsent: { type: Boolean, default: true },
    consentVersion: { type: String, default: 'v1.0' },
    consentUpdatedAt: { type: String, default: '' },
    nonPersonalizedMode: { type: Boolean, default: false },
    isApproved: { type: Boolean, default: true, index: true },
    isBlocked: { type: Boolean, default: false },
    pushSubscriptions: {
      type: [
        {
          endpoint: String,
          keys: {
            p256dh: String,
            auth: String,
          },
        },
      ],
      default: [],
    },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpire: { type: Date, select: false },
  },
  { timestamps: true, strict: false }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function comparePassword(candidate: string): Promise<boolean> {
  return bcrypt.compare(candidate, this.password);
};

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
