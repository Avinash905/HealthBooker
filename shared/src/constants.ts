export const TIMEZONE = 'Asia/Kolkata';
/** India has no daylight saving, so a fixed offset is exact. */
export const IST_OFFSET_MINUTES = 330;

export const ROLES = ['patient', 'doctor', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['active', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'declined',
  'no_show',
  /** A request nobody answered before its start time. */
  'expired',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Statuses that hold a time slot. */
export const ACTIVE_STATUSES: AppointmentStatus[] = ['pending', 'confirmed'];

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  declined: 'Declined',
  no_show: 'No-show',
  expired: 'Expired',
};

export const VISIT_MODES = ['clinic', 'video'] as const;
export type VisitMode = (typeof VISIT_MODES)[number];
export const MODE_LABELS: Record<VisitMode, string> = { clinic: 'In clinic', video: 'Video visit' };

/** What a patient can choose. `refunded_test` is only ever set by the server. */
export const PAYMENT_CHOICES = ['pay_at_clinic', 'paid_test'] as const;
export const PAYMENT_STATUSES = [...PAYMENT_CHOICES, 'refunded_test'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pay_at_clinic: 'Pay at clinic',
  paid_test: 'Paid (test)',
  refunded_test: 'Refunded (test)',
};

export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const CITIES = ['Bengaluru', 'Hyderabad', 'Mumbai', 'Delhi', 'Chennai', 'Pune'] as const;

export const LANGUAGES = [
  'English',
  'Hindi',
  'Kannada',
  'Telugu',
  'Tamil',
  'Marathi',
  'Malayalam',
  'Bengali',
  'Gujarati',
  'Punjabi',
] as const;

export const GENDERS = ['female', 'male', 'other'] as const;
export type Gender = (typeof GENDERS)[number];

export const SLOT_LENGTHS = [15, 20, 30, 45, 60] as const;

/** Patients can cancel or reschedule until this many hours before the visit. */
export const CANCEL_CUTOFF_HOURS = 2;
export const BOOKING_WINDOW_DAYS = 60;
export const VIDEO_JOIN_EARLY_MINUTES = 10;
/** The video link stays usable this long after the visit's scheduled end. */
export const VIDEO_JOIN_LATE_MINUTES = 30;

export const NOTIFICATION_TYPES = [
  'booking',
  'confirmed',
  'declined',
  'cancelled',
  'rescheduled',
  'completed',
  'no_show',
  'application',
  'application_approved',
  'application_rejected',
  'review',
  'message',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const SPECIALTY_ICONS = [
  'stethoscope',
  'heart',
  'sparkles',
  'baby',
  'bone',
  'venus',
  'ear',
  'eye',
  'brain',
  'smile',
  'tooth',
  'stomach',
  'activity',
  'syringe',
] as const;
export type SpecialtyIcon = (typeof SPECIALTY_ICONS)[number];

export const DOCTOR_SORTS = ['rating', 'fee_low', 'fee_high', 'experience'] as const;
export type DoctorSort = (typeof DOCTOR_SORTS)[number];
