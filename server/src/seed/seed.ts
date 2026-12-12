/**
 * Demo data. Safe to run again and again: it replaces everything marked `seeded`
 * (and anything the shared demo accounts created) and leaves real accounts alone.
 * Accounts, specialties and doctors get the same ids every time.
 */
import { base, en, en_IN, Faker } from '@faker-js/faker';
import { addDaysToKey, CITIES, istDateKey, LANGUAGES } from '@healthbooker/shared';
import { createHash, randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import {
  Appointment,
  AuditLog,
  ContactMessage,
  DoctorProfile,
  Notification,
  Review,
  Specialty,
  User,
} from '../models';
import { avatarPath } from '../services/avatar';
import { formatWhen, slugify } from '../services/common';
import { generateSlots, type Schedule } from '../services/slots';
import {
  CLINIC_AREAS,
  CLINIC_NAMES,
  CONTACT_MESSAGES,
  DEMO_EMAILS,
  DOCTOR_NAMES,
  REVIEW_TEXTS,
  SPECIALTIES,
  type SeedSpecialty,
} from './data';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const oid = (key: string) =>
  new Types.ObjectId(createHash('sha1').update(`healthbooker:${key}`).digest('hex').slice(0, 24));

const range = (days: number[], ...hours: [string, string][]) =>
  days.flatMap((day) => hours.map(([start, end]) => ({ day, start, end })));

const WEEK_PATTERNS = [
  range([1, 2, 3, 4, 5, 6], ['09:00', '13:00'], ['17:00', '20:00']),
  range([1, 2, 3, 4, 5], ['10:00', '14:00'], ['16:00', '18:30']),
  range([0, 2, 3, 4, 5, 6], ['11:00', '15:00'], ['16:00', '19:00']),
  range([1, 3, 5, 6], ['09:00', '13:00'], ['14:00', '17:00']),
];
/** The demo doctor works long days, every day, so the demo always has something to show. */
const DEMO_HOURS = range([0, 1, 2, 3, 4, 5, 6], ['08:00', '13:00'], ['14:00', '22:00']);

interface SeedDoctor extends Schedule {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  specialty: SeedSpecialty;
  fee: number;
  modes: string[];
}

interface SeedPerson {
  _id: Types.ObjectId;
  name: string;
}

type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export async function resetDemoData(now = new Date()) {
  await removeDemoData();

  const faker = new Faker({ locale: [en_IN, en, base] });
  faker.seed(20261211);
  const pick = <T>(items: readonly T[]) => faker.helpers.arrayElement(items as T[]);
  const chance = (p: number) => faker.number.float() < p;
  const today = istDateKey(now);
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  const phone = () => `+91 9${faker.string.numeric(4)} ${faker.string.numeric(5)}`;
  const dob = () =>
    faker.date.birthdate({ min: 19, max: 72, mode: 'age', refDate: now }).toISOString().slice(0, 10);

  // ---- Specialties ----
  // Some may have been kept because a real person's profile uses them (see removeDemoData). A kept
  // one with a seeded name or address stands in for it, since both have to be unique.
  const kept = await Specialty.find().select('name slug').lean();
  const specialtyIds = new Map<string, Types.ObjectId>();
  const writes = SPECIALTIES.flatMap((s) => {
    const _id = oid(`specialty:${s.slug}`);
    const other = kept.find((k) => !k._id.equals(_id) && (k.slug === s.slug || k.name === s.name));
    specialtyIds.set(s.slug, other?._id ?? _id);
    if (other) return [];
    const fields = { name: s.name, slug: s.slug, icon: s.icon, description: s.description, seeded: true };
    return [{ updateOne: { filter: { _id }, update: fields, upsert: true } }];
  });
  await Specialty.bulkWrite(writes);

  const users: Record<string, unknown>[] = [];
  const addUser = (key: string, fields: Record<string, unknown>) => {
    const created = ago(faker.number.int({ min: 1, max: 200 }));
    const user = {
      _id: oid(`user:${key}`),
      authProvider: 'demo',
      onboarded: true,
      seeded: true,
      avatarUrl: avatarPath(key.replace(/[^A-Za-z0-9]+/g, '-'), fields.gender),
      createdAt: created,
      updatedAt: created,
      ...fields,
    };
    users.push(user);
    return user._id;
  };

  // ---- Doctors ----
  const doctors: SeedDoctor[] = [];
  const profiles: Record<string, unknown>[] = [];
  DOCTOR_NAMES.forEach(([first, last, gender], i) => {
    const specialty = SPECIALTIES[Math.floor(i / 3)];
    const isDemo = i === 0;
    const city = isDemo ? 'Bengaluru' : CITIES[(i * 5 + Math.floor(i / 3)) % CITIES.length];
    // A super-specialty (DM) takes years after MBBS, so experience has to fit the degrees.
    const fewest = specialty.qualifications.some((q) => q.startsWith('DM')) ? 8 : 4;
    const experience = isDemo ? 11 : faker.number.int({ min: fewest, max: 30 });
    const fee = isDemo
      ? 500
      : Math.round(faker.number.int({ min: specialty.fee[0], max: specialty.fee[1] }) / 50) * 50;
    const userId = addUser(`doctor:${i}`, {
      firstName: first,
      lastName: last,
      email: isDemo
        ? DEMO_EMAILS.doctor
        : `${slugify(`${first} ${last}`).replace(/-/g, '.')}@doctors.example.com`,
      role: 'doctor',
      isDemo,
      gender,
      city,
      phone: phone(),
    });
    const languages = [
      ...new Set([
        'English',
        'Hindi',
        {
          Bengaluru: 'Kannada',
          Hyderabad: 'Telugu',
          Mumbai: 'Marathi',
          Delhi: 'Punjabi',
          Chennai: 'Tamil',
          Pune: 'Marathi',
        }[city],
        ...(chance(0.35) ? [pick(LANGUAGES)] : []),
      ]),
    ];
    const modes = isDemo || chance(0.7) ? ['clinic', 'video'] : ['clinic'];
    const doctor: SeedDoctor = {
      _id: oid(`profile:${i}`),
      userId,
      name: `${first} ${last}`,
      specialty,
      fee,
      modes,
      availability: isDemo ? DEMO_HOURS : WEEK_PATTERNS[i % WEEK_PATTERNS.length],
      slotMinutes: isDemo ? 30 : pick([20, 30, 30, 30, 45]),
      daysOff: isDemo ? [] : chance(0.25) ? [addDaysToKey(today, faker.number.int({ min: 3, max: 20 }))] : [],
    };
    doctors.push(doctor);
    const clinicName = CLINIC_NAMES[(i * 7) % CLINIC_NAMES.length];
    profiles.push({
      _id: doctor._id,
      user: userId,
      slug: `dr-${slugify(doctor.name)}`,
      name: doctor.name,
      specialty: specialtyIds.get(specialty.slug),
      qualifications: specialty.qualifications,
      registrationNo: `${city.slice(0, 3).toUpperCase()}-${faker.string.numeric(6)}`,
      experienceYears: experience,
      fee,
      languages,
      bio:
        `Dr. ${first} ${last} has spent ${experience} years helping patients with ${specialty.focus[0]}, ` +
        `${specialty.focus[1]} and ${specialty.focus[2]}. ` +
        pick([
          'Consultations are unhurried, with plenty of time for your questions.',
          'You can expect a plain-language explanation and a plan that fits your daily life.',
          'The approach is evidence-based, with no unnecessary tests or medicines.',
        ]) +
        ` Sees patients at ${clinicName} in ${city}.`,
      clinic: {
        name: clinicName,
        address: `${faker.number.int({ min: 4, max: 220 })}, ${CLINIC_AREAS[city][i % 3]}`,
        city,
      },
      modes,
      availability: doctor.availability,
      slotMinutes: doctor.slotMinutes,
      daysOff: doctor.daysOff,
      featured: [0, 3, 6, 9, 12, 15, 24, 31].includes(i),
      approvalStatus: 'approved',
      submittedAt: ago(220),
      seeded: true,
    });
  });
  const demoDoctor = doctors[0];

  // ---- Patients ----
  const demoPatientId = addUser('patient:demo', {
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: DEMO_EMAILS.patient,
    role: 'patient',
    isDemo: true,
    gender: 'male',
    city: 'Bengaluru',
    phone: '+91 90000 00001',
    dateOfBirth: '1994-04-18',
  });
  const demoPatient: SeedPerson = { _id: demoPatientId, name: 'Aarav Sharma' };

  const patients: SeedPerson[] = [];
  for (let i = 0; i < 59; i++) {
    const gender = i % 2 ? 'male' : 'female';
    const first = faker.person.firstName(gender);
    const last = faker.person.lastName();
    const id = addUser(`patient:${i}`, {
      firstName: first,
      lastName: last,
      email: `patient${i + 1}@patients.example.com`,
      role: 'patient',
      gender,
      city: pick(CITIES),
      phone: phone(),
      dateOfBirth: dob(),
      // A few have no picture, so the initials fallback is always on show.
      ...(i % 6 === 0 ? { avatarUrl: '' } : {}),
    });
    patients.push({ _id: id, name: `${first} ${last}` });
  }

  // ---- Admin ----
  const adminId = addUser('admin:demo', {
    firstName: 'Neha',
    lastName: 'Fernandes',
    email: DEMO_EMAILS.admin,
    role: 'admin',
    isDemo: true,
    gender: 'female',
    city: 'Mumbai',
  });

  // ---- Doctor applications: 5 waiting, 2 rejected ----
  const applicants: [string, string, string, string, string?][] = [
    ['Rakesh', 'Bhalla', 'cardiology', 'Delhi'],
    ['Sunita', 'Krishnan', 'pediatrics', 'Chennai'],
    ['Faizan', 'Ali', 'dermatology', 'Hyderabad'],
    ['Madhuri', 'Patil', 'gynecology', 'Pune'],
    ['Kunal', 'Sen', 'orthopedics', 'Mumbai'],
    [
      'Tara',
      'Dsouza',
      'psychiatry',
      'Bengaluru',
      'The registration number could not be verified. Please check it and apply again.',
    ],
    [
      'Mohan',
      'Lal',
      'general-physician',
      'Delhi',
      'Please add your medical degree to the qualifications and resubmit.',
    ],
  ];
  applicants.forEach(([first, last, slug, city, rejection], i) => {
    const specialty = SPECIALTIES.find((s) => s.slug === slug)!;
    const userId = addUser(`applicant:${i}`, {
      firstName: first,
      lastName: last,
      email: `${first}.${last}@applicants.example.com`.toLowerCase(),
      role: 'patient',
      city,
      phone: phone(),
    });
    profiles.push({
      _id: oid(`application:${i}`),
      user: userId,
      slug: `dr-${slugify(`${first} ${last}`)}`,
      name: `${first} ${last}`,
      specialty: specialtyIds.get(slug),
      qualifications: specialty.qualifications,
      registrationNo: `${city.slice(0, 3).toUpperCase()}-${faker.string.numeric(6)}`,
      experienceYears: faker.number.int({ min: 3, max: 18 }),
      fee: Math.round(faker.number.int({ min: specialty.fee[0], max: specialty.fee[1] }) / 50) * 50,
      languages: ['English', 'Hindi'],
      bio: `I have been practising for several years with a focus on ${specialty.focus[0]} and ${specialty.focus[1]}. I would like to offer both clinic and video consultations.`,
      clinic: { name: CLINIC_NAMES[i], address: `${20 + i}, ${CLINIC_AREAS[city][0]}`, city },
      modes: ['clinic', 'video'],
      availability: WEEK_PATTERNS[1],
      approvalStatus: rejection ? 'rejected' : 'pending',
      rejectionReason: rejection ?? '',
      submittedAt: ago(i + 1),
      seeded: true,
    });
  });

  await User.insertMany(users, { timestamps: false });
  await DoctorProfile.insertMany(profiles);
  await User.updateOne({ _id: demoPatient._id }, { favorites: [0, 6, 12, 30].map((i) => doctors[i]._id) });

  // ---- Appointments ----
  const appointments: Record<string, unknown>[] = [];
  const reviews: Record<string, unknown>[] = [];
  const doctorTaken = new Set<string>();
  const patientBusy = new Map<string, [number, number][]>();

  const isFree = (doctor: SeedDoctor, patient: SeedPerson, start: Date, end: Date) =>
    !doctorTaken.has(`${doctor._id}|${start.getTime()}`) &&
    !(patientBusy.get(String(patient._id)) ?? []).some(([s, e]) => start.getTime() < e && s < end.getTime());

  function book(
    doctor: SeedDoctor,
    patient: SeedPerson,
    slot: { start: Date; end: Date },
    status: Status,
    options: { mode?: string; reason?: string; review?: boolean; notes?: boolean } = {},
  ) {
    doctorTaken.add(`${doctor._id}|${slot.start.getTime()}`);
    patientBusy.set(String(patient._id), [
      ...(patientBusy.get(String(patient._id)) ?? []),
      [slot.start.getTime(), slot.end.getTime()],
    ]);
    const mode = options.mode ?? (doctor.modes.includes('video') && chance(0.3) ? 'video' : 'clinic');
    // Booked a few days before the visit, but never in the future.
    const created = new Date(
      Math.min(
        slot.start.getTime() - faker.number.int({ min: 1, max: 9 }) * DAY,
        now.getTime() - faker.number.int({ min: 1, max: 200 }) * HOUR,
      ),
    );
    const withNotes = status === 'completed' && (options.notes ?? chance(0.55));
    const appointment = {
      _id: new Types.ObjectId(),
      patient: patient._id,
      doctor: doctor._id,
      start: slot.start,
      end: slot.end,
      mode,
      reason: options.reason ?? pick(doctor.specialty.reasons),
      status,
      cancelReason:
        status === 'cancelled'
          ? pick(['Something came up at work', 'I am feeling better now', 'Travelling that day'])
          : '',
      cancelledBy: status === 'cancelled' ? 'patient' : null,
      fee: doctor.fee,
      meetingUrl:
        mode === 'video' && status === 'confirmed'
          ? `https://meet.jit.si/healthbooker-${randomBytes(12).toString('hex')}`
          : '',
      paymentStatus: status === 'completed' || chance(0.3) ? 'paid_test' : 'pay_at_clinic',
      notes: withNotes ? doctor.specialty.advice : '',
      prescription: withNotes
        ? doctor.specialty.prescription.map(([medicine, dosage, frequency, duration, instructions]) => ({
            medicine,
            dosage,
            frequency,
            duration,
            instructions,
          }))
        : [],
      seeded: true,
      createdAt: created,
      updatedAt: created,
    };
    appointments.push(appointment);

    if (status === 'completed' && (options.review ?? chance(0.9))) {
      const roll = faker.number.float();
      const rating = roll < 0.56 ? 5 : roll < 0.86 ? 4 : roll < 0.96 ? 3 : roll < 0.99 ? 2 : 1;
      const written = new Date(
        Math.min(slot.end.getTime() + faker.number.int({ min: 2, max: 60 }) * HOUR, now.getTime()),
      );
      reviews.push({
        appointment: appointment._id,
        patient: patient._id,
        doctor: doctor._id,
        rating,
        comment: pick(REVIEW_TEXTS[rating]),
        seeded: true,
        createdAt: written,
        updatedAt: written,
      });
    }
    return appointment;
  }

  /** Books a random free slot on a day between `fromDay` and `toDay` (relative to today). */
  function bookRandom(
    doctor: SeedDoctor,
    patient: SeedPerson,
    fromDay: number,
    toDay: number,
    status: Status,
    options = {},
  ) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const date = addDaysToKey(today, faker.number.int({ min: fromDay, max: toDay }));
      const slots = generateSlots(doctor, date).filter((s) => isFree(doctor, patient, s.start, s.end));
      if (slots.length) return book(doctor, patient, pick(slots), status, options);
    }
    return null;
  }

  // The demo patient's own story.
  const earliest = now.getTime() + 3 * HOUR;
  const soonDates = [today, addDaysToKey(today, 1)];
  const videoDoctor =
    [doctors[6], ...doctors.slice(1)].find(
      (d) =>
        d.modes.includes('video') &&
        soonDates.some((date) =>
          generateSlots(d, date).some(
            (s) => s.start.getTime() >= earliest && s.start.getTime() < now.getTime() + DAY,
          ),
        ),
    ) ?? demoDoctor;
  const soonSlot = soonDates
    .flatMap((date) => generateSlots(videoDoctor, date))
    .find((s) => s.start.getTime() >= earliest);
  const soon = soonSlot
    ? book(videoDoctor, demoPatient, soonSlot, 'confirmed', {
        mode: 'video',
        reason: 'Follow-up on a skin rash',
      })
    : null;
  const waiting = bookRandom(demoDoctor, demoPatient, 3, 4, 'pending', {
    mode: 'clinic',
    reason: 'Routine health check-up',
  });
  bookRandom(doctors[12], demoPatient, 8, 12, 'confirmed', { reason: 'Knee pain after running' });
  const toReview = [
    bookRandom(doctors[0], demoPatient, -6, -2, 'completed', { review: false, notes: true }),
    bookRandom(doctors[30], demoPatient, -15, -9, 'completed', { review: false, notes: true }),
  ];
  bookRandom(doctors[6], demoPatient, -28, -18, 'completed', { review: true, notes: true });
  bookRandom(doctors[12], demoPatient, -44, -32, 'completed', { review: true });
  bookRandom(doctors[0], demoPatient, -58, -46, 'completed', { review: true });
  bookRandom(doctors[18], demoPatient, -25, -12, 'cancelled');

  // The demo doctor's day: earlier visits to close, later ones lined up, requests to answer.
  const todaySlots = generateSlots(demoDoctor, today);
  const earlier = todaySlots.filter((s) => s.end.getTime() < now.getTime());
  const later = todaySlots.filter((s) => s.start.getTime() > now.getTime() + 30 * 60_000);
  const queue = faker.helpers.shuffle([...patients]);
  let next = 0;
  const bookToday = (slot: { start: Date; end: Date } | undefined, status: Status) => {
    const patient = queue[next++ % queue.length];
    if (slot && isFree(demoDoctor, patient, slot.start, slot.end))
      book(demoDoctor, patient, slot, status, { review: false });
  };
  bookToday(earlier.at(-1), 'confirmed');
  bookToday(earlier.at(-3), 'completed');
  bookToday(earlier.at(-5), 'completed');
  [0, 2, 5].forEach((i) => bookToday(later[i], 'confirmed'));
  bookToday(later[3], 'pending');
  const yesterday = generateSlots(demoDoctor, addDaysToKey(today, -1));
  bookToday(yesterday.at(-2), 'confirmed');
  bookToday(yesterday.at(-4), 'confirmed');
  for (let i = 0; i < 4; i++) bookRandom(demoDoctor, queue[next++ % queue.length], 1, 5, 'pending');
  for (let i = 0; i < 7; i++) bookRandom(demoDoctor, queue[next++ % queue.length], 1, 12, 'confirmed');
  for (let i = 0; i < 22; i++)
    bookRandom(demoDoctor, queue[next++ % queue.length], -60, -2, 'completed', { review: true });

  // Everyone else: about 400 appointments in all, from 60 days ago to 21 days ahead.
  const others = doctors.slice(1);
  for (let i = 0; i < 235; i++) {
    const roll = faker.number.float();
    const status: Status = roll < 0.82 ? 'completed' : roll < 0.93 ? 'cancelled' : 'no_show';
    bookRandom(others[i % others.length], pick(patients), -60, -1, status, {
      review: status === 'completed' && chance(0.86),
    });
  }
  for (let i = 0; i < 90; i++) {
    const roll = faker.number.float();
    const status: Status = roll < 0.56 ? 'confirmed' : roll < 0.9 ? 'pending' : 'cancelled';
    bookRandom(pick(others), pick(patients), 1, 21, status);
  }

  // `ordered: false` skips any slot a real patient already holds.
  await Appointment.insertMany(appointments, { timestamps: false, ordered: false }).catch(
    (error: { code?: number; writeErrors?: unknown[] }) => {
      if (!error.writeErrors && error.code !== 11000) throw error;
    },
  );
  const stored = new Set(
    (await Appointment.find({ seeded: true }).select('_id').lean()).map((a) => String(a._id)),
  );
  await Review.insertMany(
    reviews.filter((r) => stored.has(String(r.appointment))),
    { timestamps: false },
  );
  await recomputeRatings(doctors.map((d) => d._id));

  // ---- Notifications ----
  const notes: Record<string, unknown>[] = [];
  const addNote = (
    user: Types.ObjectId,
    hoursAgo: number,
    read: boolean,
    fields: Record<string, unknown>,
  ) => {
    const at = new Date(now.getTime() - hoursAgo * HOUR);
    notes.push({ user, readAt: read ? at : null, seeded: true, createdAt: at, updatedAt: at, ...fields });
  };
  const linkTo = (a: { _id: Types.ObjectId }) => ({ link: `/app/appointments/${a._id}`, appointment: a._id });
  const doctorName = (id: unknown) => `Dr. ${doctors.find((d) => String(d._id) === String(id))?.name}`;

  if (soon) {
    addNote(demoPatient._id, 5, false, {
      type: 'confirmed',
      title: 'Appointment confirmed',
      body: `${doctorName(soon.doctor)} confirmed your visit on ${formatWhen(soon.start)}.`,
      ...linkTo(soon),
    });
  }
  if (waiting) {
    addNote(demoPatient._id, 26, false, {
      type: 'booking',
      title: 'Request sent',
      body: `${doctorName(waiting.doctor)} will confirm your visit on ${formatWhen(waiting.start)}.`,
      ...linkTo(waiting),
    });
  }
  toReview.forEach((a, i) => {
    if (!a) return;
    addNote(demoPatient._id, 60 + i * 190, i > 0, {
      type: 'completed',
      title: 'Visit completed',
      body: `Your visit with ${doctorName(a.doctor)} on ${formatWhen(a.start)} is complete. How did it go?`,
      ...linkTo(a),
    });
  });

  const names = new Map(patients.concat(demoPatient).map((p) => [String(p._id), p.name]));
  const demoDoctorAppointments = appointments.filter((a) => String(a.doctor) === String(demoDoctor._id)) as {
    _id: Types.ObjectId;
    patient: Types.ObjectId;
    start: Date;
    status: Status;
  }[];
  demoDoctorAppointments
    .filter((a) => a.status === 'pending' && stored.has(String(a._id)))
    .forEach((a, i) =>
      addNote(demoDoctor.userId, 2 + i * 7, i > 2, {
        type: 'booking',
        title: 'New appointment request',
        body: `${names.get(String(a.patient))} asked for ${formatWhen(a.start)}.`,
        ...linkTo(a),
      }),
    );
  reviews
    .filter((r) => String(r.doctor) === String(demoDoctor._id))
    .slice(0, 3)
    .forEach((r, i) =>
      addNote(demoDoctor.userId, 30 + i * 50, i > 0, {
        type: 'review',
        title: `New ${r.rating as number}-star review`,
        body: `A patient wrote: "${r.comment as string}"`,
        link: '/app/reviews',
      }),
    );

  applicants
    .filter(([, , , , rejection]) => !rejection)
    .forEach(([first, last], i) =>
      addNote(adminId, 20 + i * 24, i > 1, {
        type: 'application',
        title: 'New doctor application',
        body: `${first} ${last} applied to join as a doctor.`,
        link: '/admin/applications',
      }),
    );
  await Notification.insertMany(notes, { timestamps: false });

  // ---- Contact inbox and audit history ----
  await ContactMessage.insertMany(
    CONTACT_MESSAGES.map(([name, email, subject, message], i) => {
      const at = new Date(now.getTime() - (i * 31 + 3) * HOUR);
      return { name, email, subject, message, read: i > 2, seeded: true, createdAt: at, updatedAt: at };
    }),
    { timestamps: false },
  );
  const history: [string, string, number][] = [
    ['application.approve', `Approved the application of ${doctors[35].name}`, 12],
    ['doctor.feature', `Featured Dr. ${doctors[31].name}`, 9],
    [
      'application.reject',
      'Rejected the application of Tara Dsouza: registration number could not be verified',
      5,
    ],
    ['application.reject', 'Rejected the application of Mohan Lal: missing medical degree', 4],
    ['specialty.update', 'Edited the specialty Gastroenterology', 2],
  ];
  await AuditLog.insertMany(
    history.map(([action, summary, days]) => ({
      actor: adminId,
      actorName: 'Neha Fernandes',
      action,
      summary,
      seeded: true,
      createdAt: ago(days),
      updatedAt: ago(days),
    })),
    { timestamps: false },
  );

  return {
    specialties: SPECIALTIES.length,
    doctors: doctors.length,
    users: users.length,
    appointments: stored.size,
    reviews: await Review.countDocuments({ seeded: true }),
  };
}

/** `recomputeRating` for many doctors in two round trips, to stay well inside a function's time limit. */
async function recomputeRatings(ids: Types.ObjectId[]) {
  const rows = await Review.aggregate<{ _id: Types.ObjectId; count: number; average: number }>([
    { $match: { doctor: { $in: ids }, hidden: false } },
    { $group: { _id: '$doctor', count: { $sum: 1 }, average: { $avg: '$rating' } } },
  ]);
  const byDoctor = new Map(rows.map((r) => [String(r._id), r]));
  await DoctorProfile.bulkWrite(
    ids.map((id) => {
      const row = byDoctor.get(String(id));
      return {
        updateOne: {
          filter: { _id: id },
          update: {
            ratingCount: row?.count ?? 0,
            ratingAvg: row ? Math.round(row.average * 10) / 10 : 0,
          },
        },
      };
    }),
  );
}

async function removeDemoData() {
  const demoUserIds = (
    await User.find({ $or: [{ seeded: true }, { isDemo: true }] })
      .select('_id')
      .lean()
  ).map((u) => u._id);
  // A specialty a real doctor or applicant chose stays, even if a demo account added it.
  const inUse = await DoctorProfile.distinct('specialty', { user: { $nin: demoUserIds } });
  // Bookings a real patient made with a demo doctor are kept: the doctor's id doesn't change.
  await Promise.all([
    Appointment.deleteMany({ $or: [{ seeded: true }, { patient: { $in: demoUserIds } }] }),
    Review.deleteMany({ $or: [{ seeded: true }, { patient: { $in: demoUserIds } }] }),
    Notification.deleteMany({ $or: [{ seeded: true }, { user: { $in: demoUserIds } }] }),
    ContactMessage.deleteMany({ seeded: true }),
    AuditLog.deleteMany({ $or: [{ seeded: true }, { actor: { $in: demoUserIds } }] }),
    Specialty.deleteMany({ seeded: true, _id: { $nin: inUse } }),
    DoctorProfile.deleteMany({ user: { $in: demoUserIds } }),
  ]);
  await User.deleteMany({ _id: { $in: demoUserIds } });
}
