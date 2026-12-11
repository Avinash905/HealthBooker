import {
  ACTIVE_STATUSES,
  APPOINTMENT_STATUSES,
  APPROVAL_STATUSES,
  GENDERS,
  NOTIFICATION_TYPES,
  PAYMENT_STATUSES,
  ROLES,
  SPECIALTY_ICONS,
  USER_STATUSES,
  VISIT_MODES,
} from '@healthbooker/shared';
import mongoose, { Schema, type HydratedDocument, type InferSchemaType, type Types } from 'mongoose';

const ref = (model: string) => ({ type: Schema.Types.ObjectId, ref: model, required: true as const });
/** Marks demo content so the daily reset can replace it without touching real accounts. */
const seeded = { type: Boolean, default: false };

const userSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, default: '', trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Left unset (not "") for non-Google accounts so the sparse unique index ignores them.
    googleId: { type: String },
    authProvider: { type: String, enum: ['google', 'demo'], required: true },
    isDemo: { type: Boolean, default: false },
    role: { type: String, enum: ROLES, default: 'patient', index: true },
    phone: { type: String, default: '' },
    city: { type: String, default: '' },
    gender: { type: String, enum: ['', ...GENDERS], default: '' },
    dateOfBirth: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    favorites: [{ type: Schema.Types.ObjectId, ref: 'DoctorProfile' }],
    onboarded: { type: Boolean, default: false },
    seeded,
  },
  { timestamps: true },
);
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

const specialtySchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true },
    icon: { type: String, enum: SPECIALTY_ICONS, default: 'stethoscope' },
    description: { type: String, required: true },
    seeded,
  },
  { timestamps: true },
);

const doctorProfileSchema = new Schema(
  {
    user: { ...ref('User'), unique: true },
    slug: { type: String, required: true, unique: true },
    /** Copy of the user's name, kept for search. */
    name: { type: String, required: true },
    specialty: { ...ref('Specialty'), index: true },
    qualifications: [{ type: String }],
    registrationNo: { type: String, required: true },
    experienceYears: { type: Number, required: true, min: 0 },
    fee: { type: Number, required: true, min: 0 },
    languages: [{ type: String }],
    bio: { type: String, default: '' },
    clinic: {
      name: { type: String, required: true },
      address: { type: String, required: true },
      city: { type: String, required: true },
    },
    modes: [{ type: String, enum: VISIT_MODES }],
    availability: [
      {
        _id: false,
        day: { type: Number, required: true },
        start: { type: String, required: true },
        end: { type: String, required: true },
      },
    ],
    slotMinutes: { type: Number, default: 30 },
    daysOff: [{ type: String }],
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    featured: { type: Boolean, default: false },
    approvalStatus: { type: String, enum: APPROVAL_STATUSES, default: 'pending', index: true },
    rejectionReason: { type: String, default: '' },
    submittedAt: { type: Date, default: Date.now },
    seeded,
  },
  { timestamps: true },
);

const appointmentSchema = new Schema(
  {
    patient: ref('User'),
    doctor: ref('DoctorProfile'),
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    mode: { type: String, enum: VISIT_MODES, required: true },
    reason: { type: String, required: true },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'pending' },
    cancelReason: { type: String, default: '' },
    cancelledBy: { type: String, enum: [...ROLES, null], default: null },
    /** Fee at the time of booking, so later price changes don't rewrite history. */
    fee: { type: Number, required: true },
    notes: { type: String, default: '' },
    prescription: [
      {
        _id: false,
        medicine: String,
        dosage: String,
        frequency: String,
        duration: String,
        instructions: { type: String, default: '' },
      },
    ],
    meetingUrl: { type: String, default: '' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'pay_at_clinic' },
    seeded,
  },
  { timestamps: true },
);
// The database itself guarantees a slot can only be held once, even under concurrent requests.
appointmentSchema.index(
  { doctor: 1, start: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUSES } }, name: 'doctor_slot_taken' },
);
appointmentSchema.index(
  { patient: 1, start: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUSES } }, name: 'patient_busy' },
);
appointmentSchema.index({ doctor: 1, status: 1, start: 1 });
appointmentSchema.index({ patient: 1, status: 1, start: 1 });

const reviewSchema = new Schema(
  {
    appointment: { ...ref('Appointment'), unique: true },
    patient: ref('User'),
    doctor: { ...ref('DoctorProfile'), index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    hidden: { type: Boolean, default: false },
    seeded,
  },
  { timestamps: true },
);

const notificationSchema = new Schema(
  {
    user: ref('User'),
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    link: { type: String, default: '' },
    appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    readAt: { type: Date, default: null },
    seeded,
  },
  { timestamps: true },
);
notificationSchema.index({ user: 1, createdAt: -1 });

const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
    seeded,
  },
  { timestamps: true },
);

const auditLogSchema = new Schema(
  {
    actor: ref('User'),
    actorName: { type: String, required: true },
    action: { type: String, required: true },
    summary: { type: String, required: true },
    seeded,
  },
  { timestamps: true },
);
auditLogSchema.index({ createdAt: -1 });

export const User = mongoose.model('User', userSchema);
export const Specialty = mongoose.model('Specialty', specialtySchema);
export const DoctorProfile = mongoose.model('DoctorProfile', doctorProfileSchema);
export const Appointment = mongoose.model('Appointment', appointmentSchema);
export const Review = mongoose.model('Review', reviewSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const ContactMessage = mongoose.model('ContactMessage', contactMessageSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

export const ALL_MODELS = [
  User,
  Specialty,
  DoctorProfile,
  Appointment,
  Review,
  Notification,
  ContactMessage,
  AuditLog,
];

export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;
export type SpecialtyDoc = HydratedDocument<InferSchemaType<typeof specialtySchema>>;
export type DoctorDoc = HydratedDocument<InferSchemaType<typeof doctorProfileSchema>>;
export type AppointmentDoc = HydratedDocument<InferSchemaType<typeof appointmentSchema>>;
export type ReviewDoc = HydratedDocument<InferSchemaType<typeof reviewSchema>>;
export type ObjectId = Types.ObjectId;
