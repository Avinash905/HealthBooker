import {
  MODE_LABELS,
  PAYMENT_LABELS,
  PAYMENT_STATUSES,
  type AppointmentDto,
  type DoctorDetailDto,
  type PaymentStatus,
  type VisitMode,
} from '@healthbooker/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, CircleCheck, Video } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { SlotPicker, type SlotChoice } from '@/components/slot-picker';
import { Button } from '@/components/ui/button';
import { ChoiceChip, Field, Fieldset, Textarea } from '@/components/ui/form';
import { api, ApiError } from '@/lib/api';
import { formatFee, formatWhen } from '@/lib/format';
import { useAuth } from '@/lib/hooks';

const STALE_SLOT = ['SLOT_TAKEN', 'PATIENT_BUSY', 'PAST_SLOT', 'OUTSIDE_HOURS'];

export function BookingPanel({ doctor }: { doctor: DoctorDetailDto }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [params] = useSearchParams();
  // Restores the choice made before being sent to sign in.
  const [choice, setChoice] = useState<SlotChoice>({ date: params.get('date'), start: params.get('time') });
  const wanted = params.get('mode') as VisitMode | null;
  const [mode, setMode] = useState<VisitMode>(
    wanted && doctor.modes.includes(wanted) ? wanted : doctor.modes[0]!,
  );
  const [reason, setReason] = useState('');
  const [payment, setPayment] = useState<PaymentStatus>('pay_at_clinic');
  const [errors, setErrors] = useState<{ slot?: string; reason?: string }>({});

  const refreshAvailability = () => {
    void client.invalidateQueries({ queryKey: ['public'] });
  };

  const book = useMutation({
    mutationFn: () =>
      api.post<{ appointment: AppointmentDto }>('/appointments', {
        doctorId: doctor.id,
        start: choice.start,
        mode,
        reason: reason.trim(),
        paymentStatus: payment,
      }),
    onSuccess: () => {
      refreshAvailability();
      void client.invalidateQueries({ queryKey: ['appointments'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      void client.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => {
      if (error instanceof ApiError && STALE_SLOT.includes(error.code)) {
        setChoice((c) => ({ ...c, start: null }));
        setErrors({ slot: error.message });
        refreshAvailability();
      }
    },
  });

  if (book.isSuccess) {
    const { appointment } = book.data;
    return (
      <div className="py-4 text-center" role="status">
        <CircleCheck className="mx-auto size-12 text-brand" aria-hidden />
        <h2 className="mt-3 text-lg font-bold">Request sent</h2>
        <p className="mt-1 text-sm text-muted">
          {doctor.name} will confirm your visit on{' '}
          <strong className="text-ink">{formatWhen(appointment.start)}</strong>. We’ll notify you here when
          they do.
        </p>
        <div className="mt-5 grid gap-2">
          <Button asChild>
            <Link to={`/app/appointments/${appointment.id}`}>View appointment</Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              book.reset();
              setChoice({ date: null, start: null });
              setReason('');
            }}
          >
            Book another time
          </Button>
        </div>
      </div>
    );
  }

  const returnTo = () => {
    const query = new URLSearchParams({ mode });
    if (choice.date) query.set('date', choice.date);
    if (choice.start) query.set('time', choice.start);
    return `/login?next=${encodeURIComponent(`/doctors/${doctor.slug}?${query}`)}`;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!choice.start) next.slot = 'Choose a time first.';
    if (reason.trim().length < 3) next.reason = 'Tell the doctor briefly why you are visiting.';
    setErrors(next);
    if (!next.slot && !next.reason) book.mutate();
  };

  const blocked =
    user?.role === 'admin'
      ? 'Admin accounts manage the platform and can’t book visits.'
      : user?.doctorSlug === doctor.slug
        ? 'This is your own profile, so you can’t book it.'
        : null;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <SlotPicker
        slug={doctor.slug}
        value={choice}
        onChange={(value) => {
          setChoice(value);
          setErrors((e) => ({ ...e, slot: undefined }));
        }}
      />
      {errors.slot && (
        <p className="text-sm font-medium text-bad" role="alert">
          {errors.slot}
        </p>
      )}

      {blocked ? (
        <p className="rounded-field bg-sunken px-4 py-3 text-sm">{blocked}</p>
      ) : (
        <>
          <Fieldset legend="Visit type">
            <div className="flex flex-wrap gap-2">
              {doctor.modes.map((value) => (
                <ChoiceChip
                  key={value}
                  type="radio"
                  name="mode"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                >
                  {value === 'video' ? <Video aria-hidden /> : <Building2 aria-hidden />}
                  {MODE_LABELS[value]}
                </ChoiceChip>
              ))}
            </div>
          </Fieldset>

          {user ? (
            <>
              <Field label="Reason for visit" error={errors.reason}>
                <Textarea
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setErrors((current) => ({ ...current, reason: undefined }));
                  }}
                  placeholder="For example, a cough that has lasted a week"
                  maxLength={500}
                  className="min-h-20"
                />
              </Field>
              <Fieldset legend="Payment">
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_STATUSES.map((value) => (
                    <ChoiceChip
                      key={value}
                      type="radio"
                      name="payment"
                      checked={payment === value}
                      onChange={() => setPayment(value)}
                    >
                      {value === 'paid_test' ? 'Pay now (test)' : PAYMENT_LABELS[value]}
                    </ChoiceChip>
                  ))}
                </div>
                {payment === 'paid_test' && (
                  <p className="text-sm text-muted">
                    This is a pretend payment. No card is needed and nothing is charged.
                  </p>
                )}
              </Fieldset>
            </>
          ) : null}

          <div className="flex items-baseline justify-between gap-3 border-t pt-4">
            <span className="text-sm text-muted">Consultation fee</span>
            <span className="font-display text-xl font-extrabold">{formatFee(doctor.fee)}</span>
          </div>

          {user ? (
            <Button type="submit" variant="accent" size="lg" className="w-full" loading={book.isPending}>
              {choice.start ? `Book ${formatWhen(choice.start)}` : 'Book appointment'}
            </Button>
          ) : (
            <Button asChild variant="accent" size="lg" className="w-full">
              <Link to={returnTo()}>Log in to book</Link>
            </Button>
          )}
        </>
      )}
    </form>
  );
}
