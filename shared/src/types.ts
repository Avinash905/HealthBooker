/** Shapes returned by the API. Private fields are only present where noted. */
import type {
  AppointmentStatus,
  ApprovalStatus,
  Gender,
  NotificationType,
  PaymentStatus,
  Role,
  SpecialtyIcon,
  UserStatus,
  VisitMode,
} from './constants';
import type { PrescriptionItem } from './schemas';

export interface Paginated<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
}

export interface PublicConfig {
  googleEnabled: boolean;
  uploadsEnabled: boolean;
}

/** The signed-in user. Only ever sent to that user. */
export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string;
  phone: string;
  city: string;
  gender: Gender | '';
  dateOfBirth: string;
  isDemo: boolean;
  onboarded: boolean;
  favorites: string[];
  /** Set when this user has a public doctor profile. */
  doctorSlug: string | null;
}

export interface SpecialtyDto {
  id: string;
  name: string;
  slug: string;
  icon: SpecialtyIcon;
  description: string;
  doctorCount: number;
}

export interface ClinicDto {
  name: string;
  address: string;
  city: string;
}

/** Public doctor card. Must never contain email, phone or account ids. */
export interface DoctorCardDto {
  id: string;
  slug: string;
  name: string;
  avatarUrl: string;
  specialty: { name: string; slug: string; icon: SpecialtyIcon };
  qualifications: string[];
  experienceYears: number;
  fee: number;
  languages: string[];
  clinic: ClinicDto;
  modes: VisitMode[];
  ratingAvg: number;
  ratingCount: number;
  featured: boolean;
  /** Next free slot within the coming week, if any. */
  nextSlot: string | null;
}

export interface AvailabilityRange {
  day: number;
  start: string;
  end: string;
}

export interface DoctorDetailDto extends DoctorCardDto {
  bio: string;
  slotMinutes: number;
  availability: AvailabilityRange[];
}

export interface SlotDto {
  start: string;
  time: string;
  available: boolean;
}

export interface SlotsResponse {
  date: string;
  slots: SlotDto[];
}

export interface DayAvailability {
  date: string;
  free: number;
  /** The doctor has no hours that day. */
  closed: boolean;
  /** The day's hours have already passed. */
  over: boolean;
}

export interface ReviewDto {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  patientName: string;
  doctor: { name: string; slug: string; specialty: string };
  hidden: boolean;
}

export interface AppointmentActions {
  canCancel: boolean;
  canReschedule: boolean;
  canConfirm: boolean;
  canDecline: boolean;
  canComplete: boolean;
  canNoShow: boolean;
  canEditNotes: boolean;
  canReview: boolean;
  canPay: boolean;
}

export interface AppointmentDto {
  id: string;
  start: string;
  end: string;
  mode: VisitMode;
  reason: string;
  status: AppointmentStatus;
  cancelReason: string;
  cancelledBy: Role | null;
  paymentStatus: PaymentStatus;
  fee: number;
  meetingUrl: string;
  notes: string;
  prescription: PrescriptionItem[];
  createdAt: string;
  /** How the signed-in user relates to this appointment. */
  viewer: Role;
  patient: {
    id: string;
    name: string;
    avatarUrl: string;
    /** Contact details are only sent to the treating doctor and admins. */
    phone: string;
    gender: Gender | '';
    age: number | null;
  };
  doctor: {
    id: string;
    slug: string;
    name: string;
    avatarUrl: string;
    specialty: string;
    clinic: ClinicDto;
  };
  review: { rating: number; comment: string } | null;
  actions: AppointmentActions;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface PublicStats {
  doctors: number;
  specialties: number;
  appointments: number;
  averageRating: number;
}

export interface PatientDashboard {
  upcoming: AppointmentDto[];
  awaitingReview: AppointmentDto[];
  recentDoctors: DoctorCardDto[];
  counts: { upcoming: number; completed: number; favorites: number };
}

export interface DoctorOwnProfile extends DoctorDetailDto {
  specialtyId: string;
  registrationNo: string;
  daysOff: string[];
  approvalStatus: ApprovalStatus;
}

export interface DoctorDashboard {
  today: AppointmentDto[];
  pending: AppointmentDto[];
  /** Confirmed visits whose time has passed and still need to be closed. */
  needsClosing: AppointmentDto[];
  stats: {
    todayCount: number;
    weekCount: number;
    pendingCount: number;
    completedTotal: number;
    ratingAvg: number;
    ratingCount: number;
    earningsThisMonth: number;
  };
}

export interface DoctorPatientDto {
  id: string;
  name: string;
  avatarUrl: string;
  phone: string;
  gender: Gender | '';
  age: number | null;
  visits: number;
  lastVisit: string | null;
  nextVisit: string | null;
}

export interface ApplicationDto {
  id: string;
  status: ApprovalStatus;
  rejectionReason: string;
  submittedAt: string;
  specialtyId: string;
  specialtyName: string;
  registrationNo: string;
  qualifications: string[];
  experienceYears: number;
  fee: number;
  languages: string[];
  bio: string;
  clinic: ClinicDto;
  modes: VisitMode[];
}

export interface AdminApplicationDto extends ApplicationDto {
  applicant: { id: string; name: string; email: string; avatarUrl: string; isDemo: boolean };
}

export interface AdminUserDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  avatarUrl: string;
  role: Role;
  status: UserStatus;
  isDemo: boolean;
  createdAt: string;
  appointmentCount: number;
}

export interface AdminDoctorDto {
  id: string;
  slug: string;
  name: string;
  email: string;
  avatarUrl: string;
  specialty: string;
  city: string;
  fee: number;
  ratingAvg: number;
  ratingCount: number;
  featured: boolean;
  approvalStatus: ApprovalStatus;
  appointmentCount: number;
}

export interface AdminStats {
  totals: {
    users: number;
    doctors: number;
    appointments: number;
    pendingApplications: number;
    unreadMessages: number;
    averageRating: number;
  };
  bookingsPerDay: { date: string; count: number }[];
  bySpecialty: { name: string; count: number }[];
  byStatus: { status: AppointmentStatus; count: number }[];
  recentSignups: { id: string; name: string; avatarUrl: string; role: Role; createdAt: string }[];
}

export interface ContactMessageDto {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  actorName: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  signature: string;
}
