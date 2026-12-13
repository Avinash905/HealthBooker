import type { AppointmentDto, DoctorDashboard } from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { Video } from 'lucide-react';
import { Link } from 'react-router';
import { AppointmentCard, appointmentLink } from '@/components/appointment-card';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, ErrorState, ListSkeleton, PageHeader, StatusPill } from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatFee, formatTime } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { cn } from '@/lib/utils';

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <Card className="p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-display text-2xl font-extrabold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </Card>
  );
}

function Timeline({ today }: { today: AppointmentDto[] }) {
  const now = useNow(60_000);
  return (
    <ol className="relative space-y-3 border-l-2 border-line pl-5">
      {today.map((a) => {
        const past = Date.parse(a.end) < now;
        return (
          <li key={a.id} className="relative">
            <span
              className={cn(
                'absolute top-4 -left-[1.6875rem] size-3 rounded-full border-2 border-canvas',
                past ? 'bg-field' : 'bg-brand',
              )}
              aria-hidden
            />
            <Link
              to={appointmentLink(a)}
              className="card flex flex-wrap items-center gap-x-4 gap-y-1 p-3 hover:border-brand/50"
            >
              <span className="w-20 shrink-0 font-display font-bold tabular-nums">{formatTime(a.start)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className="min-w-0 wrap-break-word">{a.patient.name}</span>
                  {a.mode === 'video' && (
                    <Video className="size-4 shrink-0 text-muted" aria-label="Video visit" />
                  )}
                </span>
                <span className="block truncate text-sm text-muted">{a.reason}</span>
                <span className="mt-1 block sm:hidden">
                  <StatusPill status={a.status} />
                </span>
              </span>
              <span className="hidden sm:block">
                <StatusPill status={a.status} />
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export function DoctorDashboardView({ name }: { name: string }) {
  const dashboard = useQuery({
    queryKey: ['dashboard', 'doctor'],
    queryFn: () => api.get<DoctorDashboard>('/doctor/me/dashboard'),
    refetchInterval: 60_000,
  });
  const header = <PageHeader title={`Good to see you, Dr. ${name}`} description="Your day at a glance." />;
  if (dashboard.isPending) {
    return (
      <>
        {header}
        <ListSkeleton />
      </>
    );
  }
  if (dashboard.isError)
    return <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />;
  const { today, pending, needsClosing, stats } = dashboard.data;

  return (
    <>
      {header}
      <dl className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Today" value={stats.todayCount} note={`${stats.weekCount} this week`} />
        <Stat label="Completed visits" value={stats.completedTotal} />
        <Stat
          label="Rating"
          value={stats.ratingCount ? stats.ratingAvg.toFixed(1) : 'None yet'}
          note={stats.ratingCount ? `From ${stats.ratingCount} reviews` : undefined}
        />
        <Stat
          label="Earnings this month"
          value={formatFee(stats.earningsThisMonth)}
          note="Estimate from completed visits"
        />
      </dl>

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-2">
        <section aria-labelledby="requests-title">
          <h2 id="requests-title" className="mb-3 text-lg font-bold">
            Requests waiting{stats.pendingCount ? ` (${stats.pendingCount})` : ''}
          </h2>
          {pending.length === 0 ? (
            <EmptyState art="inbox" title="No requests waiting">
              New booking requests will appear here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {pending.slice(0, 5).map((a) => (
                <AppointmentCard key={a.id} appointment={a} />
              ))}
              {stats.pendingCount > 5 && (
                <Button asChild variant="outline" className="w-full">
                  <Link to="/app/appointments?tab=requests">See all {stats.pendingCount} requests</Link>
                </Button>
              )}
            </div>
          )}
        </section>

        <div className="space-y-8">
          <section aria-labelledby="today-title">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="today-title" className="text-lg font-bold">
                Today
              </h2>
              <Link to="/app/calendar" className="text-sm font-semibold text-brand hover:underline">
                Week calendar
              </Link>
            </div>
            {today.length === 0 ? (
              <EmptyState title="No visits today">Enjoy the quiet, or check your hours.</EmptyState>
            ) : (
              <Timeline today={today} />
            )}
          </section>
          {needsClosing.length > 0 && (
            <section aria-labelledby="closing-title">
              <h2 id="closing-title" className="text-lg font-bold">
                To wrap up
              </h2>
              <p className="mb-3 text-sm text-muted">
                These visits have passed. Mark them completed or no-show.
              </p>
              <div className="space-y-3">
                {needsClosing.slice(0, 3).map((a) => (
                  <AppointmentCard key={a.id} appointment={a} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
