import { MODE_LABELS, PAYMENT_LABELS, type AppointmentDto } from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, MapPin } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { Seo } from '@/components/common';
import {
  AppointmentActionButtons,
  CalendarMenu,
  CutoffNote,
  JoinVideoButton,
} from '@/components/appointment-actions';
import { VisitNotes } from '@/components/visit-notes';
import { Button } from '@/components/ui/button';
import {
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  Photo,
  Stars,
  StatusPill,
} from '@/components/ui/display';
import { api, ApiError } from '@/lib/api';
import { formatFee, formatLongDate, formatTime } from '@/lib/format';
import { useAuth } from '@/lib/hooks';

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function View({ appointment }: { appointment: AppointmentDto }) {
  const forPatient = appointment.viewer === 'patient';
  const { doctor, patient } = appointment;
  const person = forPatient ? doctor : patient;
  const patientFacts = [patient.age ? `${patient.age} years` : '', patient.gender, patient.phone]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Photo src={person.avatarUrl} name={person.name} className="size-16" />
          {/* On phones the name takes the whole row under the photo and the status. */}
          <div className="order-last w-full min-w-0 wrap-break-word sm:order-none sm:w-auto sm:flex-1">
            <h1 className="text-2xl font-extrabold">{person.name}</h1>
            <p className="text-muted">{forPatient ? doctor.specialty : patientFacts}</p>
            {appointment.viewer === 'admin' && <p className="text-sm">with {doctor.name}</p>}
          </div>
          <span className="ml-auto sm:ml-0">
            <StatusPill status={appointment.status} />
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-2">
          <Detail label="Date">{formatLongDate(appointment.start)}</Detail>
          <Detail label="Time">
            {formatTime(appointment.start)} to {formatTime(appointment.end)} (India time)
          </Detail>
          <Detail label="Visit type">{MODE_LABELS[appointment.mode]}</Detail>
          <Detail label="Fee">
            {formatFee(appointment.fee)}, {PAYMENT_LABELS[appointment.paymentStatus].toLowerCase()}
          </Detail>
          {appointment.mode === 'clinic' && (
            <Detail label="Clinic">
              {doctor.clinic.name}, {doctor.clinic.address}, {doctor.clinic.city}
              <a
                className="mt-1 flex w-fit items-center gap-1 text-sm font-semibold text-brand hover:underline"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${doctor.clinic.name}, ${doctor.clinic.address}, ${doctor.clinic.city}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin className="size-4" aria-hidden /> Directions
              </a>
            </Detail>
          )}
          <Detail label="Reason for visit">{appointment.reason}</Detail>
          {appointment.cancelReason && (
            <Detail
              label={appointment.status === 'declined' ? 'Why it was declined' : 'Why it was cancelled'}
            >
              {appointment.cancelReason}
              {appointment.cancelledBy && (
                <span className="text-muted"> (by the {appointment.cancelledBy})</span>
              )}
            </Detail>
          )}
        </dl>

        <div className="mt-4 empty:hidden">
          <CutoffNote appointment={appointment} />
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t pt-4 empty:hidden">
          <JoinVideoButton appointment={appointment} />
          <AppointmentActionButtons appointment={appointment} />
          <CalendarMenu appointment={appointment} />
          {forPatient && (
            <Button asChild size="sm" variant="ghost">
              <Link to={`/doctors/${doctor.slug}`}>View doctor’s profile</Link>
            </Button>
          )}
        </div>
      </Card>

      <VisitNotes appointment={appointment} />

      {appointment.review && (
        <Card className="p-5">
          <h2 className="font-bold">{forPatient ? 'Your review' : 'Patient’s review'}</h2>
          <Stars value={appointment.review.rating} className="mt-2" />
          <p className="mt-1">{appointment.review.comment}</p>
        </Card>
      )}
    </div>
  );
}

export function AppointmentPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const appointment = useQuery({
    queryKey: ['appointment', id],
    queryFn: async () => (await api.get<{ appointment: AppointmentDto }>(`/appointments/${id}`)).appointment,
  });
  const listPath = user?.role === 'admin' ? '/admin/appointments' : '/app/appointments';

  return (
    <div className="max-w-3xl">
      <Seo title="Appointment" />
      <Link
        to={listPath}
        className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
      >
        <ChevronLeft className="size-4" aria-hidden /> All appointments
      </Link>
      {appointment.isPending ? (
        <ListSkeleton rows={3} />
      ) : appointment.isError ? (
        appointment.error instanceof ApiError && appointment.error.status === 404 ? (
          <EmptyState title="That appointment doesn’t exist">It may have been removed.</EmptyState>
        ) : (
          <ErrorState error={appointment.error} onRetry={() => void appointment.refetch()} />
        )
      ) : (
        <View appointment={appointment.data} />
      )}
    </div>
  );
}
