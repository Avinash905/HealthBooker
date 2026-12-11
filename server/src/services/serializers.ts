/**
 * Turns database records into API responses. Every response is built field by field,
 * so a new database field can never leak by accident.
 */
import {
  CANCEL_CUTOFF_HOURS,
  istDateKey,
  type AppointmentActions,
  type AppointmentDto,
  type AppointmentStatus,
  type ApplicationDto,
  type ApprovalStatus,
  type AvailabilityRange,
  type DoctorCardDto,
  type DoctorDetailDto,
  type Gender,
  type NotificationDto,
  type NotificationType,
  type PaymentStatus,
  type PrescriptionItem,
  type ReviewDto,
  type Role,
  type SessionUser,
  type SpecialtyIcon,
  type VisitMode,
} from '@healthbooker/shared';
import { DoctorProfile, type ObjectId, type UserDoc } from '../models';

interface Person {
  _id: ObjectId;
  firstName: string;
  lastName?: string;
  avatarUrl?: string;
}

export const fullName = (p: { firstName: string; lastName?: string | null }) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ');

/** "Priya S." for reviews, so patients aren't fully identified in public. */
export const publicPatientName = (p: Person | null | undefined) => {
  if (!p) return 'A patient';
  return p.lastName ? `${p.firstName} ${p.lastName[0]}.` : p.firstName;
};

export function ageFrom(dateOfBirth: string | undefined, now = new Date()): number | null {
  if (!dateOfBirth) return null;
  const today = istDateKey(now);
  const years = Number(today.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  return today.slice(5) < dateOfBirth.slice(5) ? years - 1 : years;
}

export async function toSessionUser(user: UserDoc): Promise<SessionUser> {
  const profile = await DoctorProfile.findOne({ user: user._id, approvalStatus: 'approved' })
    .select('slug')
    .lean();
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    name: fullName(user),
    email: user.email,
    role: user.role as Role,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    city: user.city,
    gender: user.gender as Gender | '',
    dateOfBirth: user.dateOfBirth,
    isDemo: user.isDemo,
    onboarded: user.onboarded,
    favorites: user.favorites.map(String),
    doctorSlug: profile?.slug ?? null,
  };
}

export interface DoctorWithRefs {
  _id: ObjectId;
  slug: string;
  name: string;
  user: (Person & { status?: string }) | null;
  specialty: { _id: ObjectId; name: string; slug: string; icon: string } | null;
  qualifications: string[];
  experienceYears: number;
  fee: number;
  languages: string[];
  bio: string;
  clinic: { name: string; address: string; city: string };
  modes: string[];
  availability: AvailabilityRange[];
  slotMinutes: number;
  daysOff: string[];
  ratingAvg: number;
  ratingCount: number;
  featured: boolean;
  registrationNo: string;
  approvalStatus: string;
  rejectionReason: string;
  submittedAt: Date;
}

export const DOCTOR_POPULATE = [
  { path: 'user', select: 'firstName lastName avatarUrl status' },
  { path: 'specialty', select: 'name slug icon' },
];

const clinicDto = (c: { name: string; address: string; city: string }) => ({
  name: c.name,
  address: c.address,
  city: c.city,
});

export function toDoctorCard(d: DoctorWithRefs, nextSlot: Date | null = null): DoctorCardDto {
  return {
    id: String(d._id),
    slug: d.slug,
    name: `Dr. ${d.name}`,
    avatarUrl: d.user?.avatarUrl ?? '',
    specialty: {
      name: d.specialty?.name ?? 'General',
      slug: d.specialty?.slug ?? 'general-physician',
      icon: (d.specialty?.icon ?? 'stethoscope') as SpecialtyIcon,
    },
    qualifications: [...d.qualifications],
    experienceYears: d.experienceYears,
    fee: d.fee,
    languages: [...d.languages],
    clinic: clinicDto(d.clinic),
    modes: [...d.modes] as VisitMode[],
    ratingAvg: d.ratingAvg,
    ratingCount: d.ratingCount,
    featured: d.featured,
    nextSlot: nextSlot?.toISOString() ?? null,
  };
}

export function toDoctorDetail(d: DoctorWithRefs, nextSlot: Date | null = null): DoctorDetailDto {
  return {
    ...toDoctorCard(d, nextSlot),
    bio: d.bio,
    slotMinutes: d.slotMinutes,
    availability: d.availability.map(({ day, start, end }) => ({ day, start, end })),
  };
}

export function toApplication(d: DoctorWithRefs): ApplicationDto {
  return {
    id: String(d._id),
    status: d.approvalStatus as ApprovalStatus,
    rejectionReason: d.rejectionReason,
    submittedAt: d.submittedAt.toISOString(),
    specialtyId: d.specialty ? String(d.specialty._id) : '',
    specialtyName: d.specialty?.name ?? '',
    registrationNo: d.registrationNo,
    qualifications: [...d.qualifications],
    experienceYears: d.experienceYears,
    fee: d.fee,
    languages: [...d.languages],
    bio: d.bio,
    clinic: clinicDto(d.clinic),
    modes: [...d.modes] as VisitMode[],
  };
}

export interface AppointmentWithRefs {
  _id: ObjectId;
  patient: (Person & { phone?: string; gender?: string; dateOfBirth?: string }) | null;
  doctor: {
    _id: ObjectId;
    slug: string;
    name: string;
    user: { _id: ObjectId; avatarUrl?: string } | null;
    specialty: { name: string } | null;
    clinic: { name: string; address: string; city: string };
  } | null;
  start: Date;
  end: Date;
  mode: string;
  reason: string;
  status: string;
  cancelReason: string;
  cancelledBy: string | null;
  fee: number;
  meetingUrl: string;
  notes: string;
  prescription: PrescriptionItem[];
  paymentStatus: string;
  createdAt: Date;
}

export const APPOINTMENT_POPULATE = [
  { path: 'patient', select: 'firstName lastName avatarUrl phone gender dateOfBirth' },
  {
    path: 'doctor',
    select: 'slug name user specialty clinic',
    populate: [
      { path: 'user', select: 'avatarUrl' },
      { path: 'specialty', select: 'name' },
    ],
  },
];

/** The single source of truth for what each person may do with an appointment right now. */
export function appointmentActions(
  a: { status: string; start: Date; paymentStatus: string },
  viewer: Role,
  hasReview: boolean,
  now = new Date(),
): AppointmentActions {
  const status = a.status as AppointmentStatus;
  const active = status === 'pending' || status === 'confirmed';
  const started = now >= a.start;
  const beforeCutoff = a.start.getTime() - now.getTime() >= CANCEL_CUTOFF_HOURS * 3_600_000;
  const staff = viewer === 'doctor' || viewer === 'admin';
  const confirmedAndStarted = status === 'confirmed' && started;

  return {
    canCancel:
      viewer === 'patient'
        ? active && beforeCutoff
        : viewer === 'doctor'
          ? status === 'confirmed' && !started
          : active,
    canReschedule: viewer === 'patient' && active && beforeCutoff,
    canConfirm: staff && status === 'pending' && !started,
    canDecline: viewer === 'doctor' && status === 'pending',
    canComplete: staff && confirmedAndStarted,
    canNoShow: staff && confirmedAndStarted,
    canEditNotes: viewer === 'doctor' && (confirmedAndStarted || status === 'completed'),
    canReview: viewer === 'patient' && status === 'completed' && !hasReview,
    canPay: viewer === 'patient' && active && a.paymentStatus === 'pay_at_clinic',
  };
}

export function toAppointment(
  a: AppointmentWithRefs,
  viewer: Role,
  review: { rating: number; comment: string } | null = null,
): AppointmentDto {
  const staff = viewer !== 'patient';
  const active = a.status === 'pending' || a.status === 'confirmed';
  return {
    id: String(a._id),
    start: a.start.toISOString(),
    end: a.end.toISOString(),
    mode: a.mode as VisitMode,
    reason: a.reason,
    status: a.status as AppointmentStatus,
    cancelReason: a.cancelReason,
    cancelledBy: (a.cancelledBy as Role | null) ?? null,
    paymentStatus: a.paymentStatus as PaymentStatus,
    fee: a.fee,
    meetingUrl: active && viewer !== 'admin' ? a.meetingUrl : '',
    // Visit notes are between the patient and the doctor.
    notes: viewer === 'admin' ? '' : a.notes,
    prescription:
      viewer === 'admin'
        ? []
        : a.prescription.map((p) => ({
            medicine: p.medicine,
            dosage: p.dosage,
            frequency: p.frequency,
            duration: p.duration,
            instructions: p.instructions ?? '',
          })),
    createdAt: a.createdAt.toISOString(),
    viewer,
    patient: {
      id: a.patient ? String(a.patient._id) : '',
      name: a.patient ? fullName(a.patient) : 'Former patient',
      avatarUrl: a.patient?.avatarUrl ?? '',
      phone: staff ? (a.patient?.phone ?? '') : '',
      gender: (a.patient?.gender ?? '') as Gender | '',
      age: ageFrom(a.patient?.dateOfBirth),
    },
    doctor: {
      id: a.doctor ? String(a.doctor._id) : '',
      slug: a.doctor?.slug ?? '',
      name: a.doctor ? `Dr. ${a.doctor.name}` : 'Former doctor',
      avatarUrl: a.doctor?.user?.avatarUrl ?? '',
      specialty: a.doctor?.specialty?.name ?? '',
      clinic: a.doctor ? clinicDto(a.doctor.clinic) : { name: '', address: '', city: '' },
    },
    review: review ? { rating: review.rating, comment: review.comment } : null,
    actions: appointmentActions(a, viewer, Boolean(review)),
  };
}

export interface ReviewWithRefs {
  _id: ObjectId;
  rating: number;
  comment: string;
  hidden: boolean;
  createdAt: Date;
  patient: Person | null;
  doctor: { slug: string; name: string; specialty: { name: string } | null } | null;
}

export const REVIEW_POPULATE = [
  { path: 'patient', select: 'firstName lastName' },
  { path: 'doctor', select: 'slug name specialty', populate: { path: 'specialty', select: 'name' } },
];

export function toReview(r: ReviewWithRefs): ReviewDto {
  return {
    id: String(r._id),
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
    patientName: publicPatientName(r.patient),
    doctor: {
      name: r.doctor ? `Dr. ${r.doctor.name}` : 'Former doctor',
      slug: r.doctor?.slug ?? '',
      specialty: r.doctor?.specialty?.name ?? '',
    },
    hidden: r.hidden,
  };
}

export function toNotification(n: {
  _id: ObjectId;
  type: string;
  title: string;
  body: string;
  link: string;
  readAt?: Date | null;
  createdAt: Date;
}): NotificationDto {
  return {
    id: String(n._id),
    type: n.type as NotificationType,
    title: n.title,
    body: n.body,
    link: n.link,
    read: Boolean(n.readAt),
    createdAt: n.createdAt.toISOString(),
  };
}
