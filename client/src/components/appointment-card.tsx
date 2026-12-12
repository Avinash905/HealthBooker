import { MODE_LABELS, type AppointmentDto } from '@healthbooker/shared';
import { Building2, Video } from 'lucide-react';
import { Link } from 'react-router';
import { AppointmentActionButtons, CutoffNote, JoinVideoButton } from '@/components/appointment-actions';
import { Photo, StatusPill } from '@/components/ui/display';
import { formatDay, formatTime } from '@/lib/format';

export const appointmentLink = (a: AppointmentDto) =>
  `/${a.viewer === 'admin' ? 'admin' : 'app'}/appointments/${a.id}`;

/** One appointment in a list, from the point of view of whoever is looking. */
export function AppointmentCard({
  appointment,
  actions = true,
}: {
  appointment: AppointmentDto;
  actions?: boolean;
}) {
  const forDoctor = appointment.viewer === 'doctor';
  const person = forDoctor ? appointment.patient : appointment.doctor;
  const ModeIcon = appointment.mode === 'video' ? Video : Building2;
  // Notes are edited on the visit's own page, so they don't need a row of buttons here.
  const hasActions =
    actions && Object.entries(appointment.actions).some(([key, on]) => on && key !== 'canEditNotes');

  return (
    <article className="card p-4" data-testid="appointment-card">
      <div className="flex gap-3 sm:gap-4">
        <Photo src={person.avatarUrl} name={person.name} className="size-12 sm:size-14" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <h3 className="min-w-0 font-bold wrap-break-word">
              <Link to={appointmentLink(appointment)} className="rounded hover:text-brand hover:underline">
                {person.name}
              </Link>
            </h3>
            <StatusPill status={appointment.status} />
          </div>
          <p className="text-sm text-muted">
            {forDoctor ? appointment.reason : appointment.doctor.specialty}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold">
              {formatDay(appointment.start)}, {formatTime(appointment.start)}
            </span>
            <span className="flex items-center gap-1.5 text-muted">
              <ModeIcon className="size-4" aria-hidden />
              {MODE_LABELS[appointment.mode]}
            </span>
          </p>
          {appointment.review && (
            <p className="mt-1 text-sm text-muted">
              {forDoctor ? 'Reviewed by the patient' : 'You reviewed this visit'}: {appointment.review.rating}{' '}
              out of 5 stars
            </p>
          )}
          {actions && <CutoffNote appointment={appointment} />}
          {appointment.cancelReason && (
            <p className="mt-1 text-sm text-muted">Reason: {appointment.cancelReason}</p>
          )}
        </div>
      </div>
      {(hasActions || (actions && appointment.mode === 'video' && appointment.status === 'confirmed')) && (
        <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
          <JoinVideoButton appointment={appointment} />
          <AppointmentActionButtons appointment={appointment} />
        </div>
      )}
    </article>
  );
}
