import {
  addDaysToKey,
  BOOKING_WINDOW_DAYS,
  istDateKey,
  type DayAvailability,
  type SlotDto,
  type SlotsResponse,
} from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ErrorState, Skeleton } from '@/components/ui/display';
import { Input } from '@/components/ui/form';
import { api } from '@/lib/api';
import { formatClock, formatKey } from '@/lib/format';
import { useMediaQuery, useNow } from '@/lib/hooks';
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

  // A chosen part of the day, and a fully opened list, only apply to the day they were chosen on.
  const [picked, setPicked] = useState<{ date: string; label: string } | null>(null);
  const [expanded, setExpanded] = useState('');
  const now = useNow(60_000);
  // Two rows of four on a short screen, three on a tall one: no scrolling inside the list.
  const room = useMediaQuery('(max-height: 56rem)') ? 8 : 12;
  const selectedDay = useRef<HTMLButtonElement>(null);
  const loaded = Boolean(days.data);
  useEffect(() => {
    selectedDay.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [loaded]);

  if (days.isError) return <ErrorState error={days.error} onRetry={() => void days.refetch()} />;

  // Times that have already gone by are left out.
  const open = (slots.data?.slots ?? []).filter((s) => Date.parse(s.start) > now);
  const hasFree = open.some((s) => s.available);

  // One part of the day at a time keeps the list short enough to sit beside the booking form.
  const periods = PERIODS.map((period) => {
    const group = open.filter((s) => s.time >= period.from && s.time < period.to);
    return { ...period, slots: group, free: group.filter((s) => s.available).length };
  }).filter((p) => p.slots.length);
  const current =
    periods.find((p) => picked?.date === date && p.label === picked.label) ??
    periods.find((p) => p.slots.some((s) => s.start === value.start)) ??
    periods.find((p) => p.free) ??
    periods[0];

  // Show the rows around the chosen time, or else the first open one; the rest is one tap away.
  const times = current?.slots ?? [];
  const key = `${date} ${current?.label}`;
  const chosen = times.findIndex((s) => s.start === value.start);
  const anchor =
    chosen >= 0
      ? chosen
      : Math.max(
          0,
          times.findIndex((s) => s.available),
        );
  const long = times.length > room;
  // One cell is kept for the "more" button.
  const cells = room - 1;
  // Start on the anchor's row, but no later than needed to fill the grid to the end of the list.
  const lastStart = Math.ceil((times.length - cells) / 4) * 4;
  const from = anchor < cells ? 0 : Math.min(anchor - (anchor % 4), lastStart);
  const all = !long || expanded === key;
  const shown = all ? times : times.slice(from, from + cells);

  /** The date strip is one tab stop; arrows, Home and End move along it. */
  const moveDay = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = days.data ?? [];
    const at = list.findIndex((d) => d.date === date);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[event.key];
    const day = to === undefined ? undefined : list[to];
    if (!day) return;
    event.preventDefault();
    const strip = event.currentTarget;
    onChange({ date: day.date, start: null });
    requestAnimationFrame(() => strip.querySelector<HTMLButtonElement>(`[data-date="${day.date}"]`)?.focus());
  };

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label="Choose a day"
        onKeyDown={moveDay}
        className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
      >
        {days.isPending
          ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[4.5rem] w-16 shrink-0" />)
          : days.data.map((day) => {
              const active = day.date === date;
              const note = day.free ? `${day.free} open` : day.closed ? 'Closed' : day.over ? 'Over' : 'Full';
              return (
                <button
                  key={day.date}
                  ref={active ? selectedDay : undefined}
                  type="button"
                  data-date={day.date}
                  tabIndex={active ? 0 : -1}
                  aria-pressed={active}
                  aria-label={`${formatKey(day.date, 'EEE d')} ${note}, ${formatKey(day.date, 'EEEE d MMMM')}`}
                  onClick={() => onChange({ date: day.date, start: null })}
                  className={cn(
                    'flex w-16 shrink-0 flex-col items-center rounded-field border py-1.5 transition-colors',
                    active ? 'border-brand bg-brand text-brand-ink' : 'border-field/50 hover:border-brand',
                    !active && !day.free && 'text-muted',
                  )}
                >
                  {/* The spaces keep the words apart for screen readers and voice control. */}
                  <span className="text-xs">{formatKey(day.date, 'EEE')}</span>{' '}
                  <span className="font-display text-lg leading-tight font-bold">
                    {formatKey(day.date, 'd')}
                  </span>{' '}
                  <span className="text-[0.6875rem]">{note}</span>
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
        <div className="grid grid-cols-4 gap-2" role="status" aria-label="Loading times">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : slots.isError ? (
        <ErrorState error={slots.error} onRetry={() => void slots.refetch()} />
      ) : !hasFree || !current ? (
        <p className="rounded-field bg-sunken px-4 py-5 text-center text-sm text-muted">
          No open times on this day. Try another one.
        </p>
      ) : (
        <div className="space-y-2">
          <div role="group" aria-label="Part of the day" className="flex gap-1 rounded-full bg-sunken p-1">
            {periods.map((period) => (
              <button
                key={period.label}
                type="button"
                aria-pressed={period.label === current.label}
                onClick={() => setPicked({ date, label: period.label })}
                className={cn(
                  'h-8 flex-1 rounded-full text-sm font-semibold',
                  period.label === current.label
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-muted hover:text-ink',
                )}
              >
                {period.label}
                <span className="sr-only">, {period.free} open</span>
              </button>
            ))}
          </div>
          <div role="group" aria-label={`${current.label} times`} className="grid grid-cols-4 gap-1.5">
            {shown.map((slot) => (
              <SlotButton
                key={slot.start}
                slot={slot}
                selected={value.start === slot.start}
                onSelect={() => onChange({ date, start: slot.start })}
              />
            ))}
            {long && (
              <button
                key="more"
                type="button"
                aria-expanded={all}
                onClick={() => setExpanded(all ? '' : key)}
                className="h-9 rounded-full border border-dashed border-field text-[0.8125rem] font-semibold whitespace-nowrap hover:border-brand"
              >
                {all ? 'Fewer' : `+${times.length - shown.length} more`}
              </button>
            )}
          </div>
        </div>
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
        'h-9 rounded-full border text-[0.8125rem] font-semibold whitespace-nowrap tabular-nums transition-colors',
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
