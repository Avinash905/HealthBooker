/** Every button that changes an appointment. The server says which ones are allowed. */
import {
  CANCEL_CUTOFF_HOURS,
  istDateKey,
  VIDEO_JOIN_EARLY_MINUTES,
  type AppointmentDto,
} from '@healthbooker/shared';
import { useMutation } from '@tanstack/react-query';
import { CalendarPlus, Check, Download, Star, Video } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { SlotPicker, type SlotChoice } from '@/components/slot-picker';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/form';
import { ConfirmDialog, Menu, MenuContent, MenuItem, MenuTrigger, Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { googleCalendarUrl, isActive, useRefreshAppointments, videoState } from '@/lib/appointments';
import { formatWhen } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { cn } from '@/lib/utils';

type Size = 'sm' | 'md';

export function JoinVideoButton({ appointment, size = 'sm' }: { appointment: AppointmentDto; size?: Size }) {
  const state = videoState(appointment, useNow(15_000));
  if (state === 'none' || state === 'over') return null;
  if (state === 'early') {
    return (
      <Button
        size={size}
        variant="outline"
        disabled
        title={`Opens ${VIDEO_JOIN_EARLY_MINUTES} minutes before the visit`}
      >
        <Video /> Join opens {VIDEO_JOIN_EARLY_MINUTES} min before
      </Button>
    );
  }
  return (
    <Button asChild size={size} variant="accent">
      <a href={appointment.meetingUrl} target="_blank" rel="noreferrer">
        <Video /> Join video visit
      </a>
    </Button>
  );
}

export function CalendarMenu({ appointment, size = 'sm' }: { appointment: AppointmentDto; size?: Size }) {
  if (!isActive(appointment)) return null;
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button size={size} variant="outline">
          <CalendarPlus /> Add to calendar
        </Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuItem asChild>
          <a href={googleCalendarUrl(appointment)} target="_blank" rel="noreferrer">
            <CalendarPlus /> Google Calendar
          </a>
        </MenuItem>
        <MenuItem asChild>
          <a href={`/api/v1/appointments/${appointment.id}/calendar.ics`} download>
            <Download /> Download .ics file
          </a>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function RescheduleDialog({
  appointment,
  open,
  onClose,
}: {
  appointment: AppointmentDto;
  open: boolean;
  onClose: () => void;
}) {
  // Opens on the day the visit is booked for.
  const [choice, setChoice] = useState<SlotChoice>(() => {
    const booked = istDateKey(new Date(appointment.start));
    return { date: booked >= istDateKey() ? booked : null, start: null };
  });
  const refresh = useRefreshAppointments();
  const move = useMutation({
    mutationFn: () =>
      api.post<{ appointment: AppointmentDto }>(`/appointments/${appointment.id}/reschedule`, {
        start: choice.start,
      }),
    onSuccess: ({ appointment: moved }) => {
      toast.success(
        moved.status === 'confirmed'
          ? 'Visit moved to the new time'
          : 'New time sent to the doctor to confirm',
      );
      refresh();
      onClose();
    },
    onError: () => {
      setChoice((c) => ({ ...c, start: null }));
      refresh();
    },
  });
  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Pick a new time"
      description={`Currently ${formatWhen(appointment.start)} with ${appointment.doctor.name}`}
    >
      <SlotPicker slug={appointment.doctor.slug} value={choice} onChange={setChoice} />
      <Button
        className="mt-5 w-full"
        disabled={!choice.start}
        loading={move.isPending}
        onClick={() => move.mutate()}
      >
        {choice.start ? `Move to ${formatWhen(choice.start)}` : 'Choose a time'}
      </Button>
    </Modal>
  );
}

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

function ReviewDialog({
  appointment,
  open,
  onClose,
}: {
  appointment: AppointmentDto;
  open: boolean;
  onClose: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<{ rating?: string; comment?: string }>({});
  const refresh = useRefreshAppointments();
  const send = useMutation({
    mutationFn: () =>
      api.post('/reviews', { appointmentId: appointment.id, rating, comment: comment.trim() }),
    onSuccess: () => {
      toast.success('Review posted. Thank you.');
      refresh();
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      rating: rating ? undefined : 'Choose a star rating.',
      comment: comment.trim().length >= 3 ? undefined : 'Write a few words about your visit.',
    };
    setErrors(next);
    if (!next.rating && !next.comment) send.mutate();
  };
  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Rate your visit"
      description={appointment.doctor.name}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Your rating</legend>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className="cursor-pointer rounded-lg p-1 has-focus-visible:outline-2 has-focus-visible:outline-brand"
              >
                <input
                  type="radio"
                  name="rating"
                  className="sr-only"
                  checked={rating === n}
                  onChange={() => setRating(n)}
                />
                <Star
                  className={cn('size-8', n <= rating ? 'fill-star text-star' : 'text-field')}
                  aria-hidden
                />
                <span className="sr-only">
                  {n} {n === 1 ? 'star' : 'stars'}
                </span>
              </label>
            ))}
            <span className="ml-2 text-sm text-muted">{RATING_WORDS[rating]}</span>
          </div>
          {errors.rating && (
            <p className="mt-1 text-sm font-medium text-bad" role="alert">
              {errors.rating}
            </p>
          )}
        </fieldset>
        <Field
          label="Your review"
          error={errors.comment}
          hint="Shown publicly with your first name and last initial."
        >
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
        </Field>
        <Button type="submit" className="w-full" loading={send.isPending}>
          Post review
        </Button>
      </form>
    </Modal>
  );
}

/** Says why a patient's upcoming visit has no Cancel or Reschedule button. */
export const changesClosed = (a: AppointmentDto) =>
  a.viewer === 'patient' && isActive(a) && !a.actions.canCancel;

export function CutoffNote({ appointment }: { appointment: AppointmentDto }) {
  if (!changesClosed(appointment)) return null;
  return (
    <p className="text-sm text-muted">
      Changes close {CANCEL_CUTOFF_HOURS} hours before the visit, so it can’t be cancelled or moved now.
    </p>
  );
}

type Dialog = 'cancel' | 'decline' | 'reschedule' | 'review' | 'complete' | 'noshow' | null;

export function AppointmentActionButtons({
  appointment,
  size = 'sm',
}: {
  appointment: AppointmentDto;
  size?: Size;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const refresh = useRefreshAppointments();
  const { actions, id } = appointment;
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown; done: string }) =>
      api.post(`/appointments/${id}/${path}`, body),
    onSuccess: (_data, { done }) => toast.success(done),
    // Refresh either way: a refused action usually means what is on screen is stale.
    onSettled: refresh,
  });
  const close = () => setDialog(null);
  const other = appointment.viewer === 'patient' ? appointment.doctor.name : appointment.patient.name;
  const when = formatWhen(appointment.start);

  return (
    <>
      {actions.canConfirm && (
        <Button
          size={size}
          loading={act.isPending && act.variables.path === 'confirm'}
          onClick={() => act.mutate({ path: 'confirm', done: 'Appointment confirmed' })}
        >
          <Check /> Accept
        </Button>
      )}
      {actions.canComplete && (
        <Button size={size} onClick={() => setDialog('complete')}>
          Mark completed
        </Button>
      )}
      {actions.canNoShow && (
        <Button size={size} variant="outline" onClick={() => setDialog('noshow')}>
          No-show
        </Button>
      )}
      {actions.canReview && (
        <Button size={size} onClick={() => setDialog('review')}>
          <Star /> Leave a review
        </Button>
      )}
      {actions.canPay && (
        <Button
          size={size}
          variant="soft"
          loading={act.isPending && act.variables.path === 'payment'}
          onClick={() =>
            act.mutate({
              path: 'payment',
              body: { paymentStatus: 'paid_test' },
              done: 'Test payment recorded. Nothing was charged.',
            })
          }
        >
          Pay now (test)
        </Button>
      )}
      {actions.canReschedule && (
        <Button size={size} variant="outline" onClick={() => setDialog('reschedule')}>
          Reschedule
        </Button>
      )}
      {actions.canDecline && (
        <Button size={size} variant="danger" onClick={() => setDialog('decline')}>
          Decline
        </Button>
      )}
      {actions.canCancel && !actions.canDecline && (
        <Button size={size} variant="danger" onClick={() => setDialog('cancel')}>
          Cancel visit
        </Button>
      )}

      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={close}
        title="Cancel this appointment?"
        description={`${when} with ${other}. They will be told, with your reason.`}
        confirmLabel="Cancel appointment"
        destructive
        reason={{ label: 'Reason', placeholder: 'For example, something came up at work' }}
        onConfirm={(reason) =>
          act.mutateAsync({ path: 'cancel', body: { reason }, done: 'Appointment cancelled' })
        }
      />
      <ConfirmDialog
        open={dialog === 'decline'}
        onOpenChange={close}
        title="Decline this request?"
        description={`${when} with ${other}. The time opens up again for other patients.`}
        confirmLabel="Decline request"
        destructive
        reason={{ label: 'Reason for the patient', placeholder: 'For example, I am away that afternoon' }}
        onConfirm={(reason) =>
          act.mutateAsync({ path: 'decline', body: { reason }, done: 'Request declined' })
        }
      />
      <ConfirmDialog
        open={dialog === 'complete'}
        onOpenChange={close}
        title="Mark this visit completed?"
        description={`${other} will be able to leave a review.`}
        confirmLabel="Mark completed"
        onConfirm={() => act.mutateAsync({ path: 'complete', done: 'Visit marked completed' })}
      />
      <ConfirmDialog
        open={dialog === 'noshow'}
        onOpenChange={close}
        title="Mark as a no-show?"
        description={`Use this if ${other} didn't attend.`}
        confirmLabel="Mark no-show"
        destructive
        onConfirm={() => act.mutateAsync({ path: 'no-show', done: 'Marked as a no-show' })}
      />
      {dialog === 'reschedule' && <RescheduleDialog appointment={appointment} open onClose={close} />}
      {dialog === 'review' && <ReviewDialog appointment={appointment} open onClose={close} />}
    </>
  );
}
