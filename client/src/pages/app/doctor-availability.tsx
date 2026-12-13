import {
  availabilitySchema,
  istDateKey,
  minutesOf,
  SLOT_LENGTHS,
  timeFromMinutes,
  type AvailabilityInput,
  type DoctorOwnProfile,
} from '@healthbooker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, ErrorState, ListSkeleton, PageHeader } from '@/components/ui/display';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { api } from '@/lib/api';
import { formatKey } from '@/lib/format';
import { ownProfileQuery } from './own-profile';

const DAYS = [
  [1, 'Monday'],
  [2, 'Tuesday'],
  [3, 'Wednesday'],
  [4, 'Thursday'],
  [5, 'Friday'],
  [6, 'Saturday'],
  [0, 'Sunday'],
] as const;

type Range = AvailabilityInput['availability'][number];
type Row = Range & { key: number };

let nextKey = 0;
const withKey = (range: Range): Row => ({ ...range, key: nextKey++ });

function Editor({ profile }: { profile: DoctorOwnProfile }) {
  const client = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() => profile.availability.map(withKey));
  const [slotMinutes, setSlotMinutes] = useState(profile.slotMinutes);
  const [daysOff, setDaysOff] = useState(() => profile.daysOff.filter((d) => d >= istDateKey()).sort());
  const [newDayOff, setNewDayOff] = useState('');
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: (values: AvailabilityInput) => api.put('/doctor/me/availability', values),
    onSuccess: () => {
      toast.success('Your hours are saved');
      void client.invalidateQueries({ queryKey: ['doctor'] });
      void client.invalidateQueries({ queryKey: ['public'] });
    },
  });

  const change = (update: Row[]) => {
    setRows(update);
    setError('');
  };
  const addRange = (day: number) => {
    const last = rows
      .filter((r) => r.day === day)
      .sort((a, b) => a.end.localeCompare(b.end))
      .at(-1);
    // A second range starts an hour after the first ends, which leaves a break.
    const start = last ? Math.min(minutesOf(last.end) + 60, 22 * 60) : 9 * 60;
    const end = Math.min(start + (last ? 3 : 4) * 60, 23 * 60 + 45);
    change([...rows, withKey({ day, start: timeFromMinutes(start), end: timeFromMinutes(end) })]);
  };

  const submit = () => {
    const parsed = availabilitySchema.safeParse({
      availability: rows.map(({ day, start, end }) => ({ day, start, end })),
      slotMinutes,
      daysOff,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      const index =
        issue.path[0] === 'availability' && typeof issue.path[1] === 'number' ? issue.path[1] : null;
      const day = index === null ? undefined : DAYS.find(([d]) => d === rows[index]?.day)?.[1];
      setError(day ? `${day}: ${issue.message}` : issue.message);
      return;
    }
    save.mutate(parsed.data);
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <h2 className="text-lg font-bold">Weekly hours</h2>
        <p className="mt-1 text-sm text-muted">
          Add a second set of hours on a day to leave a break in between.
        </p>
        <ul className="mt-3 divide-y">
          {DAYS.map(([day, name]) => {
            const ranges = rows.filter((r) => r.day === day);
            return (
              <li key={day} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-start lg:gap-4">
                <div className="flex w-40 shrink-0 items-center gap-3 lg:h-11">
                  <Switch
                    label={`Open on ${name}`}
                    checked={ranges.length > 0}
                    onCheckedChange={(on) => (on ? addRange(day) : change(rows.filter((r) => r.day !== day)))}
                  />
                  <span className="font-semibold">{name}</span>
                </div>
                {ranges.length === 0 ? (
                  <span className="text-muted lg:leading-[2.75rem]">Closed</span>
                ) : (
                  <div className="min-w-0 space-y-2">
                    {ranges.map((row, i) => (
                      <div key={row.key} className="flex items-center gap-1.5 sm:gap-2">
                        {(['start', 'end'] as const).map((edge) => (
                          <Input
                            key={edge}
                            type="time"
                            step={900}
                            className="min-w-0 flex-1 px-2 text-sm [&::-webkit-calendar-picker-indicator]:hidden sm:[&::-webkit-calendar-picker-indicator]:block sm:w-36 sm:flex-none sm:px-3 sm:text-base"
                            aria-label={`${name} ${edge === 'start' ? 'from' : 'to'}, hours ${i + 1}`}
                            value={row[edge]}
                            onChange={(e) =>
                              change(
                                rows.map((r) => (r.key === row.key ? { ...r, [edge]: e.target.value } : r)),
                              )
                            }
                          />
                        ))}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9 shrink-0 sm:size-11"
                          aria-label={`Remove ${name} hours ${i + 1}`}
                          onClick={() => change(rows.filter((r) => r.key !== row.key))}
                        >
                          <X />
                        </Button>
                      </div>
                    ))}
                    <Button variant="link" size="inline" onClick={() => addRange(day)}>
                      <Plus /> Add more hours
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="p-5">
        <Field label="Appointment length" className="max-w-56">
          <Select value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))}>
            {SLOT_LENGTHS.map((n) => (
              <option key={n} value={n}>
                {n} minutes
              </option>
            ))}
          </Select>
        </Field>
      </Card>

      <Card className="p-5">
        <h2 className="text-lg font-bold">Days off</h2>
        <p className="mt-1 text-sm text-muted">
          Patients can’t book these dates. Visits already booked stay in your calendar.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field
            label="Date"
            error={newDayOff && newDayOff < istDateKey() ? 'Pick today or a later date.' : undefined}
          >
            <Input
              type="date"
              min={istDateKey()}
              value={newDayOff}
              onChange={(e) => setNewDayOff(e.target.value)}
              className="w-44"
            />
          </Field>
          <Button
            variant="outline"
            disabled={!newDayOff || newDayOff < istDateKey()}
            onClick={() => {
              setDaysOff([...new Set([...daysOff, newDayOff])].sort());
              setNewDayOff('');
            }}
          >
            Add day off
          </Button>
        </div>
        {daysOff.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {daysOff.map((date) => (
              <li
                key={date}
                className="flex items-center gap-1 rounded-full bg-warn-soft py-1 pr-1 pl-3 text-sm font-semibold text-warn"
              >
                {formatKey(date, 'EEE, d MMM')}
                <button
                  type="button"
                  className="rounded-full p-1 hover:bg-surface"
                  aria-label={`Remove day off ${formatKey(date, 'd MMMM')}`}
                  onClick={() => setDaysOff(daysOff.filter((d) => d !== date))}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-wrap items-center gap-3 border-t bg-canvas/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 md:bottom-0">
        <Button size="lg" onClick={submit} loading={save.isPending} className="shadow-pop">
          Save availability
        </Button>
        {error && (
          <p className="rounded-field bg-bad-soft px-3 py-2 text-sm font-semibold text-bad" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function AvailabilityPage() {
  const profile = useQuery(ownProfileQuery);
  return (
    <div className="max-w-3xl">
      <Seo title="Availability" />
      <PageHeader
        title="Availability"
        description="Set when patients can book you. Times are in India time."
      />
      {profile.isPending ? (
        <ListSkeleton rows={5} />
      ) : profile.isError ? (
        <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
      ) : (
        <Editor key={profile.data.id} profile={profile.data} />
      )}
    </div>
  );
}
