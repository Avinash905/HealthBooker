import { STATUS_LABELS, type AdminStats } from '@healthbooker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, ErrorState, PageHeader, Photo, Skeleton, StatusPill } from '@/components/ui/display';
import { ConfirmDialog } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { formatCount, formatKey, plural, timeAgo } from '@/lib/format';
import { useAuth } from '@/lib/hooks';
import { cn } from '@/lib/utils';

function Kpi({
  label,
  value,
  to,
  alert,
}: {
  label: string;
  value: string | number;
  to?: string;
  alert?: boolean;
}) {
  const body = (
    <>
      <span className="block text-sm text-muted">{label}</span>
      <span className="block font-display text-2xl font-extrabold tabular-nums">
        {value}
        {alert && (
          <>
            <span className="ml-2 inline-block size-2 rounded-full bg-coral align-middle" aria-hidden />
            <span className="sr-only">, needs attention</span>
          </>
        )}
      </span>
    </>
  );
  return (
    <li className={cn('card', to && 'transition-colors hover:border-brand/50')}>
      {to ? (
        <Link to={to} className="block rounded-card p-4">
          {body}
        </Link>
      ) : (
        <div className="p-4">{body}</div>
      )}
    </li>
  );
}

/** Horizontal bars as plain HTML: each one is labelled and carries its own number. */
function BarList({
  rows,
  label,
}: {
  rows: { key: string; label: React.ReactNode; count: number }[];
  label: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-2.5" aria-label={label}>
      {rows.map((row) => (
        <li
          key={row.key}
          className="grid grid-cols-[minmax(0,9rem)_1fr_3rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_1fr_3rem]"
        >
          <span className="truncate">{row.label}</span>
          <span className="h-2.5 rounded-full bg-sunken" aria-hidden>
            <span
              className="block h-full rounded-full bg-brand"
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </span>
          <span className="text-right font-semibold tabular-nums">{formatCount(row.count)}</span>
        </li>
      ))}
    </ul>
  );
}

function PerDayChart({ data }: { data: AdminStats['bookingsPerDay'] }) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  return (
    <div>
      <p className="sr-only">
        {plural(total, 'appointment')} booked in the last 30 days. Daily counts:{' '}
        {data.map((d) => `${formatKey(d.date, 'd MMM')} ${d.count}`).join(', ')}.
      </p>
      <div className="h-56" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 4, bottom: 0, left: -20 }}
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => formatKey(d, 'd MMM')}
              interval={6}
              tickLine={false}
              axisLine={{ stroke: 'var(--color-line)' }}
              tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: 'var(--color-sunken)' }}
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <div className="rounded-field border bg-surface px-3 py-2 text-sm shadow-pop">
                    <p className="font-semibold">{formatKey(payload[0].payload.date, 'EEE, d MMM')}</p>
                    <p className="text-muted">{plural(Number(payload[0].value), 'appointment')}</p>
                  </div>
                ) : null
              }
            />
            <Bar dataKey="count" fill="var(--color-brand)" radius={[4, 4, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ResetDemo() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const reset = useMutation({
    mutationFn: () => api.post('/admin/demo-reset'),
    onSuccess: () => {
      toast.success('Demo data reset');
      void client.invalidateQueries();
    },
  });
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RotateCcw /> Reset demo data
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Reset the demo data?"
        description="Demo doctors, patients and appointments go back to their starting state. Real accounts and their own data are kept."
        confirmLabel="Reset demo data"
        onConfirm={() => reset.mutateAsync()}
      />
    </>
  );
}

export function OverviewPage() {
  const { user } = useAuth();
  const stats = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api.get<AdminStats>('/admin/stats'),
    refetchInterval: 60_000,
  });

  return (
    <>
      <Seo title="Admin overview" />
      <PageHeader
        title="Overview"
        description="How the platform is doing."
        actions={user?.isDemo ? <ResetDemo /> : undefined}
      />
      {stats.isPending ? (
        <div className="space-y-4" role="status" aria-label="Loading overview">
          <Skeleton className="h-24" />
          <Skeleton className="h-72" />
        </div>
      ) : stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <>
          <ul className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6" aria-label="Totals">
            <Kpi label="Users" value={formatCount(stats.data.totals.users)} to="/admin/users" />
            <Kpi label="Doctors" value={formatCount(stats.data.totals.doctors)} to="/admin/doctors" />
            <Kpi
              label="Appointments"
              value={formatCount(stats.data.totals.appointments)}
              to="/admin/appointments"
            />
            <Kpi
              label="Applications"
              value={stats.data.totals.pendingApplications}
              to="/admin/applications"
              alert={stats.data.totals.pendingApplications > 0}
            />
            <Kpi
              label="Unread messages"
              value={stats.data.totals.unreadMessages}
              to="/admin/messages"
              alert={stats.data.totals.unreadMessages > 0}
            />
            <Kpi
              label="Average rating"
              value={
                stats.data.totals.averageRating ? stats.data.totals.averageRating.toFixed(1) : 'None yet'
              }
            />
          </ul>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5 lg:col-span-2">
              <h2 className="mb-3 font-bold">Appointments booked per day, last 30 days</h2>
              <PerDayChart data={stats.data.bookingsPerDay} />
            </Card>
            <Card className="p-5">
              <h2 className="mb-4 font-bold">Appointments by specialty</h2>
              <BarList
                label="Appointments by specialty"
                rows={stats.data.bySpecialty
                  .slice(0, 8)
                  .map((s) => ({ key: s.name, label: s.name, count: s.count }))}
              />
            </Card>
            <Card className="p-5">
              <h2 className="mb-4 font-bold">Appointments by status</h2>
              <BarList
                label="Appointments by status"
                rows={stats.data.byStatus.map((s) => ({
                  key: s.status,
                  label: <StatusPill status={s.status} />,
                  count: s.count,
                }))}
              />
              <p className="sr-only">
                {stats.data.byStatus.map((s) => `${STATUS_LABELS[s.status]}: ${s.count}`).join(', ')}
              </p>
            </Card>
            <Card className="p-5 lg:col-span-2">
              <h2 className="mb-3 font-bold">Recent sign-ups</h2>
              <ul className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                {stats.data.recentSignups.map((u) => (
                  <li key={u.id} className="flex items-center gap-3">
                    <Photo src={u.avatarUrl} name={u.name} className="size-9 rounded-full" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{u.name}</span>
                      <span className="block text-sm text-muted">
                        <span className="capitalize">{u.role}</span>, {timeAgo(u.createdAt)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
