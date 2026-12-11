import {
  addDaysToKey,
  BOOKING_WINDOW_DAYS,
  istDateKey,
  type DayAvailability,
  type SlotDto,
  type SlotsResponse,
} from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { ErrorState, Skeleton } from '@/components/ui/display';
import { Input } from '@/components/ui/form';
import { api } from '@/lib/api';
import { formatClock, formatKey } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface SlotChoice {
  date: string | null;
  start: string | null;
}

const PERIODS = [
  { label: 'Morning', from: '00:00', to: '12:00' },
  { label: 'Afternoon', from: '12:00', to: '17:00' },
  { label: 'Evening', from: '17:00', to: '24:00' },
];

interface Props {
  slug: string;
  value: SlotChoice;
  onChange: (value: SlotChoice) => void;
}

/** A strip of days, then the open times on the chosen day. */
export function SlotPicker({ slug, value, onChange }: Props) {
  const days = useQuery({
    queryKey: ['public', 'days', slug],
    queryFn: async () => (await api.get<{ days: DayAvailability[] }>(`/doctors/${slug}/days?count=31`)).days,
    staleTime: 15_000,
  });
  // Until the visitor picks a day, show the first one with a free time.
  const date = value.date ?? days.data?.find((d) => d.free > 0)?.date ?? istDateKey();
  const slots = useQuery({
    queryKey: ['public', 'slots', slug, date],
    queryFn: () => api.get<SlotsResponse>(`/doctors/${slug}/slots?date=${date}`),
    enabled: Boolean(days.data),
    staleTime: 15_000,
    refetchInterval: 60_000,
  });

  const selectedDay = useRef<HTMLButtonElement>(null);
  const loaded = Boolean(days.data);
  useEffect(() => {
    selectedDay.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [loaded]);

  if (days.isError) return <ErrorState error={days.error} onRetry={() => void days.refetch()} />;

  const open = slots.data?.slots ?? [];
  const hasFree = open.some((s) => s.available);

  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Choose a day"
        className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
      >
        {days.isPending
          ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[4.5rem] w-16 shrink-0" />)
          : days.data.map((day) => {
              const active = day.date === date;
              return (
                <button
                  key={day.date}
                  ref={active ? selectedDay : undefined}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${formatKey(day.date, 'EEEE d MMMM')}, ${day.free ? `${day.free} open times` : 'no open times'}`}
                  onClick={() => onChange({ date: day.date, start: null })}
                  className={cn(
                    'flex w-16 shrink-0 flex-col items-center rounded-field border py-1.5 transition-colors',
                    active ? 'border-brand bg-brand text-brand-ink' : 'border-field/50 hover:border-brand',
                    !active && !day.free && 'text-muted opacity-60',
                  )}
                >
                  <span className="text-xs">{formatKey(day.date, 'EEE')}</span>
                  <span className="font-display text-lg leading-tight font-bold">
                    {formatKey(day.date, 'd')}
                  </span>
                  <span className="text-[0.6875rem]">{day.free ? `${day.free} open` : 'Full'}</span>
                </button>
              );
            })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{formatKey(date, 'EEEE, d MMMM')}</p>
        <Input
          type="date"
          aria-label="Jump to a date"
          className="h-9 w-40"
          value={date}
          min={istDateKey()}
          max={addDaysToKey(istDateKey(), BOOKING_WINDOW_DAYS - 1)}
          onChange={(e) => e.target.value && onChange({ date: e.target.value, start: null })}
        />
      </div>

      {slots.isPending ? (
        <div className="grid grid-cols-3 gap-2" role="status" aria-label="Loading times">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : slots.isError ? (
        <ErrorState error={slots.error} onRetry={() => void slots.refetch()} />
      ) : !hasFree ? (
        <p className="rounded-field bg-sunken px-4 py-5 text-center text-sm text-muted">
          No open times on this day. Try another one.
        </p>
      ) : (
        PERIODS.map((period) => {
          const group = open.filter((s) => s.time >= period.from && s.time < period.to);
          if (!group.length) return null;
          return (
            <div key={period.label} role="group" aria-label={`${period.label} times`}>
              <p className="mb-1.5 text-sm text-muted">{period.label}</p>
              <div className="grid grid-cols-3 gap-2">
                {group.map((slot) => (
                  <SlotButton
                    key={slot.start}
                    slot={slot}
                    selected={value.start === slot.start}
                    onSelect={() => onChange({ date, start: slot.start })}
                  />
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

function SlotButton({
  slot,
  selected,
  onSelect,
}: {
  slot: SlotDto;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={slot.available ? 'open-slot' : 'taken-slot'}
      disabled={!slot.available}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'h-10 rounded-full border text-sm font-semibold tabular-nums transition-colors',
        selected
          ? 'border-brand bg-brand text-brand-ink'
          : 'border-brand/30 bg-soft text-soft-ink hover:border-brand',
        !slot.available && 'border-transparent bg-sunken font-normal text-muted line-through opacity-60',
      )}
    >
      {formatClock(slot.time)}
      {!slot.available && <span className="sr-only"> (taken)</span>}
    </button>
  );
}
