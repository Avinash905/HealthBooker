import {
  addDaysToKey,
  istDateKey,
  istTimeKey,
  minutesOf,
  weekdayOf,
  type AppointmentDto,
} from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Video } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Seo } from '@/components/common';
import { appointmentLink } from '@/components/appointment-card';
import { Button } from '@/components/ui/button';
import { Card, ErrorState, PageHeader, Skeleton, StatusPill } from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatKey, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ownProfileQuery } from './own-profile';

/** Monday of the week containing `date`. */
const mondayOf = (date: string) => addDaysToKey(date, -((weekdayOf(date) + 6) % 7));

const HOUR_HEIGHT = 56;

const BLOCK: Record<string, string> = {
  pending: 'border-warn bg-warn-soft',
  confirmed: 'border-brand bg-soft',
  completed: 'border-ok bg-ok-soft',
  no_show: 'border-bad bg-bad-soft',
};

interface WeekProps {
  days: string[];
  items: AppointmentDto[];
  daysOff: string[];
}

const onDay = (items: AppointmentDto[], day: string) =>
  items.filter((a) => istDateKey(new Date(a.start)) === day);

/** A time grid for wide screens. */
function Grid({ days, items, daysOff }: WeekProps) {
  const minutes = items.map((a) => minutesOf(istTimeKey(new Date(a.start))));
  const first = Math.min(8, ...minutes.map((m) => Math.floor(m / 60)));
  const last = Math.max(20, ...minutes.map((m) => Math.floor(m / 60) + 2));
  const hours = Array.from({ length: Math.min(24, last) - first }, (_, i) => first + i);
  const today = istDateKey();

  return (
    <Card className="hidden overflow-hidden lg:block">
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b text-center text-sm">
        <span />
        {days.map((day) => (
          <div key={day} className={cn('border-l py-2', day === today && 'bg-soft text-soft-ink')}>
            <span className="block text-xs">{formatKey(day, 'EEE')}</span>
            <span className="font-display text-lg font-bold">{formatKey(day, 'd')}</span>
            {daysOff.includes(day) && <span className="block text-xs font-semibold text-warn">Day off</span>}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
        <div aria-hidden>
          {hours.map((h) => (
            <div key={h} style={{ height: HOUR_HEIGHT }} className="pr-2 text-right text-xs text-muted">
              <span className="relative top-0.5">{`${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`}</span>
            </div>
          ))}
        </div>
        {days.map((day) => (
          <ul
            key={day}
            aria-label={formatKey(day, 'EEEE d MMMM')}
            className={cn('relative border-l', daysOff.includes(day) && 'bg-sunken')}
            style={{
              height: hours.length * HOUR_HEIGHT,
              backgroundImage: `repeating-linear-gradient(to bottom, var(--color-line) 0 1px, transparent 1px ${HOUR_HEIGHT}px)`,
            }}
          >
            {onDay(items, day).map((a) => {
              const start = minutesOf(istTimeKey(new Date(a.start)));
              const length = (Date.parse(a.end) - Date.parse(a.start)) / 60_000;
              return (
                <li
                  key={a.id}
                  className="absolute inset-x-0.5"
                  style={{
                    top: ((start - first * 60) / 60) * HOUR_HEIGHT,
                    height: Math.max(26, (length / 60) * HOUR_HEIGHT - 2),
                  }}
                >
                  <Link
                    to={appointmentLink(a)}
                    title={`${formatTime(a.start)} ${a.patient.name}: ${a.reason}`}
                    className={cn(
                      'block h-full overflow-hidden rounded-md border-l-[3px] px-1.5 text-xs leading-tight hover:brightness-95',
                      BLOCK[a.status],
                    )}
                  >
                    {length <= 30 ? (
                      <span className="block truncate pt-1">
                        <span className="font-semibold">{a.patient.name}</span> {formatTime(a.start)}
                      </span>
                    ) : (
                      <>
                        <span className="block truncate pt-0.5 font-semibold">{a.patient.name}</span>
                        <span className="block truncate">{formatTime(a.start)}</span>
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </Card>
  );
}

/** A day-by-day list for narrow screens. */
function Agenda({ days, items, daysOff }: WeekProps) {
  return (
    <ul className="space-y-4 lg:hidden">
      {days.map((day) => {
        const list = onDay(items, day);
        return (
          <li key={day}>
            <h2 className={cn('mb-2 font-bold', day === istDateKey() && 'text-brand')}>
              {formatKey(day, 'EEEE, d MMMM')}
              {daysOff.includes(day) && <span className="ml-2 text-sm font-semibold text-warn">Day off</span>}
            </h2>
            {list.length === 0 ? (
              <p className="text-sm text-muted">No visits</p>
            ) : (
              <ul className="space-y-2">
                {list.map((a) => (
                  <li key={a.id}>
                    <Link to={appointmentLink(a)} className="card flex items-center gap-3 p-3">
                      <span className="w-[4.5rem] shrink-0 text-sm font-bold tabular-nums">
                        {formatTime(a.start)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <span className="min-w-0 truncate">{a.patient.name}</span>
                          {a.mode === 'video' && (
                            <Video className="size-4 shrink-0 text-muted" aria-label="Video visit" />
                          )}
                        </span>
                        <span className="mt-1 block sm:hidden">
                          <StatusPill status={a.status} />
                        </span>
                      </span>
                      <span className="hidden sm:block">
                        <StatusPill status={a.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const from = mondayOf(params.get('from') || istDateKey());
  const days = Array.from({ length: 7 }, (_, i) => addDaysToKey(from, i));
  const week = useQuery({
    queryKey: ['doctor', 'calendar', from],
    queryFn: () => api.get<{ items: AppointmentDto[] }>(`/doctor/me/calendar?from=${from}`),
    placeholderData: keepPreviousData,
  });
  const profile = useQuery(ownProfileQuery);
  const go = (date: string) => setParams({ from: date }, { replace: true });

  return (
    <>
      <Seo title="Calendar" />
      <PageHeader
        title="Calendar"
        description={`${formatKey(from, 'd MMM')} to ${formatKey(days[6]!, 'd MMM yyyy')}`}
        actions={
          <>
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous week"
              onClick={() => go(addDaysToKey(from, -7))}
            >
              <ChevronLeft />
            </Button>
            <Button variant="outline" onClick={() => go(istDateKey())}>
              This week
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next week"
              onClick={() => go(addDaysToKey(from, 7))}
            >
              <ChevronRight />
            </Button>
          </>
        }
      />
      {week.isPending ? (
        <Skeleton className="h-96" />
      ) : week.isError ? (
        <ErrorState error={week.error} onRetry={() => void week.refetch()} />
      ) : (
        <div className={cn(week.isPlaceholderData && 'opacity-60')}>
          <Grid days={days} items={week.data.items} daysOff={profile.data?.daysOff ?? []} />
          <Agenda days={days} items={week.data.items} daysOff={profile.data?.daysOff ?? []} />
        </div>
      )}
    </>
  );
}
