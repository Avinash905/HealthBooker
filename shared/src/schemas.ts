/**
 * Input rules shared by the API (to validate requests) and the web app (to validate forms).
 * Unknown keys are stripped, so a request can never set fields such as `role` through them.
 */
import { z } from 'zod';
import {
  CITIES,
  GENDERS,
  LANGUAGES,
  PAYMENT_STATUSES,
  ROLES,
  SLOT_LENGTHS,
  SPECIALTY_ICONS,
  USER_STATUSES,
  VISIT_MODES,
} from './constants';
import { isDateKey, minutesOf } from './time';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min <= 1 ? `${label} is required` : `${label} needs at least ${min} characters`)
    .max(max, `${label} can be at most ${max} characters`);

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]+$/, 'Use digits, spaces and an optional + at the start')
  .refine((v) => {
    const digits = v.replace(/\D/g, '').length;
    return digits >= 10 && digits <= 15;
  }, 'Enter a phone number with 10 to 15 digits');

const dateKeySchema = z.string().refine(isDateKey, 'Enter a valid date');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 09:30');
const instantSchema = z.iso.datetime({ offset: true, error: 'Pick a time slot' });

export const googleLoginSchema = z.object({ credential: z.string().min(10).max(8192) });
export const demoLoginSchema = z.object({ role: z.enum(ROLES) });

export const onboardingSchema = z.object({
  phone: z.string().trim().min(1, 'Enter your mobile number').pipe(phoneSchema),
  city: z.enum(CITIES, { error: 'Choose your city' }),
});

export const profileSchema = z.object({
  firstName: text('First name', 1, 50),
  lastName: z.string().trim().max(50),
  phone: z.union([z.literal(''), phoneSchema]),
  city: z.union([z.literal(''), z.enum(CITIES)]),
  gender: z.union([z.literal(''), z.enum(GENDERS)]),
  dateOfBirth: z.union([
    z.literal(''),
    dateKeySchema.refine(
      (v) => v >= '1900-01-01' && new Date(`${v}T00:00:00Z`) <= new Date(),
      'Enter a date of birth in the past',
    ),
  ]),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const avatarSchema = z.object({ url: z.url().max(500) });

export const contactSchema = z.object({
  name: text('Name', 2, 80),
  email: z.email('Enter a valid email address').max(120),
  subject: text('Subject', 3, 120),
  message: text('Message', 10, 2000),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const bookingSchema = z.object({
  doctorId: objectId,
  start: instantSchema,
  mode: z.enum(VISIT_MODES, { error: 'Choose how you want to meet' }),
  reason: text('Reason for visit', 3, 500),
  paymentStatus: z.enum(PAYMENT_STATUSES).default('pay_at_clinic'),
});
export type BookingInput = z.input<typeof bookingSchema>;

export const rescheduleSchema = z.object({ start: instantSchema });

export const reasonSchema = z.object({ reason: text('Reason', 3, 300) });
export type ReasonInput = z.infer<typeof reasonSchema>;

export const prescriptionItemSchema = z.object({
  medicine: text('Medicine', 1, 100),
  dosage: text('Dosage', 1, 60),
  frequency: text('How often', 1, 60),
  duration: text('For how long', 1, 60),
  instructions: z.string().trim().max(200).default(''),
});
export type PrescriptionItem = z.infer<typeof prescriptionItemSchema>;

export const notesSchema = z.object({
  notes: z.string().trim().max(4000),
  prescription: z.array(prescriptionItemSchema).max(20),
});
export type NotesInput = z.input<typeof notesSchema>;

export const paymentSchema = z.object({ paymentStatus: z.enum(PAYMENT_STATUSES) });

export const reviewSchema = z.object({
  appointmentId: objectId,
  rating: z.number().int().min(1, 'Pick a star rating').max(5),
  comment: text('Review', 3, 1000),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

const clinicSchema = z.object({
  name: text('Clinic name', 2, 100),
  address: text('Clinic address', 5, 200),
  city: z.enum(CITIES, { error: 'Choose a city' }),
});

export const doctorProfileSchema = z.object({
  specialtyId: z.string().regex(/^[a-f\d]{24}$/i, 'Choose a specialty'),
  qualifications: z
    .array(text('Qualification', 2, 80))
    .min(1, 'Add at least one qualification')
    .max(8),
  experienceYears: z
    .number({ error: 'Enter your years of experience' })
    .int('Use whole years')
    .min(0, 'Experience cannot be negative')
    .max(60, 'Enter 60 years or less'),
  fee: z
    .number({ error: 'Enter your consultation fee' })
    .int('Use whole rupees')
    .min(100, 'The minimum fee is ₹100')
    .max(10000, 'The maximum fee is ₹10,000'),
  languages: z.array(z.enum(LANGUAGES)).min(1, 'Choose at least one language'),
  bio: text('About you', 40, 2000),
  clinic: clinicSchema,
  modes: z.array(z.enum(VISIT_MODES)).min(1, 'Offer at least one visit type'),
});
export type DoctorProfileInput = z.infer<typeof doctorProfileSchema>;

export const doctorApplicationSchema = doctorProfileSchema.extend({
  registrationNo: text('Medical registration number', 4, 40),
});
export type DoctorApplicationInput = z.infer<typeof doctorApplicationSchema>;

const rangeSchema = z
  .object({ day: z.number().int().min(0).max(6), start: timeSchema, end: timeSchema })
  .refine((r) => minutesOf(r.end) > minutesOf(r.start), {
    message: 'End time must be after start time',
    path: ['end'],
  });

export const availabilitySchema = z.object({
  availability: z
    .array(rangeSchema)
    .max(28)
    .refine((ranges) => {
      const sorted = [...ranges].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
      return sorted.every((r, i) => i === 0 || sorted[i - 1].day !== r.day || sorted[i - 1].end <= r.start);
    }, 'Time ranges on the same day must not overlap'),
  slotMinutes: z
    .number()
    .refine((n) => (SLOT_LENGTHS as readonly number[]).includes(n), 'Pick a slot length'),
  daysOff: z.array(dateKeySchema).max(120),
});
export type AvailabilityInput = z.infer<typeof availabilitySchema>;

export const adminUserUpdateSchema = z.object({
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
});

export const adminDoctorUpdateSchema = z.object({
  featured: z.boolean().optional(),
  approvalStatus: z.enum(['approved', 'suspended']).optional(),
});

export const adminAppointmentUpdateSchema = z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show']),
  reason: z.string().trim().max(300).optional(),
});

export const specialtySchema = z.object({
  name: text('Name', 2, 60),
  icon: z.enum(SPECIALTY_ICONS),
  description: text('Description', 10, 240),
});
export type SpecialtyInput = z.infer<typeof specialtySchema>;
