import type { NotificationDto, Paginated, PatientDashboard } from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { BellRing, Search } from 'lucide-react';
import { Link } from 'react-router';
import { SpecialtyIcon } from '@/components/brand';
import { Seo } from '@/components/common';
import { AppointmentCard, appointmentLink } from '@/components/appointment-card';
import { JoinVideoButton } from '@/components/appointment-actions';
import { DoctorCard } from '@/components/doctor-card';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, ErrorState, ListSkeleton, PageHeader } from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatWhen, timeAgo } from '@/lib/format';
import { useAuth, useNow, useSpecialties } from '@/lib/hooks';
import { DoctorDashboardView } from './doctor-dashboard';

const DAY = 24 * 3_600_000;

/** A heads-up for anything happening in the next 24 hours. */
function Reminder({ data }: { data: PatientDashboard }) {
  const now = useNow(60_000);
  const soon = data.upcoming.find((a) => a.status === 'confirmed' && Date.parse(a.start) - now < DAY);
  if (!soon) return null;
  return (
    <div
      className="mb-6 flex flex-wrap items-center gap-3 rounded-card border border-coral/50 bg-warn-soft p-4"
      role="status"
    >
      <BellRing className="size-5 shrink-0 text-warn" aria-hidden />
      <p className="min-w-0 flex-1 basis-56 text-sm">
        <strong>Reminder:</strong> you see {soon.doctor.name}{' '}
        {formatWhen(soon.start).replace(/^(Today|Tomorrow)/, (m) => m.toLowerCase())}
        {soon.mode === 'video' ? ' on video.' : ` at ${soon.doctor.clinic.name}.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <JoinVideoButton appointment={soon} />
        <Button asChild size="sm" variant="outline">
          <Link to={appointmentLink(soon)}>View details</Link>
        </Button>
      </div>
    </div>
  );
}

function UnreadNotices() {
  const latest = useQuery({
    queryKey: ['notifications', 'list', 1],
    queryFn: () => api.get<Paginated<NotificationDto>>('/notifications?page=1'),
  });
  const unread = latest.data?.items.filter((n) => !n.read).slice(0, 3) ?? [];
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">New for you</h2>
        <Link to="/app/notifications" className="text-sm font-semibold text-brand hover:underline">
          All notifications
        </Link>
      </div>
      {unread.length === 0 ? (
        <p className="mt-3 text-sm text-muted">You’re all caught up.</p>
      ) : (
        <ul className="mt-2 divide-y">
          {unread.map((n) => (
            <li key={n.id}>
              <Link to={n.link || '/app/notifications'} className="block py-2.5 text-sm hover:text-brand">
                <span className="block font-semibold">{n.title}</span>
                <span className="block text-muted">{n.body}</span>
                <span className="block text-xs text-muted">{timeAgo(n.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function QuickBook() {
  const specialties = useSpecialties();
  return (
    <Card className="p-4">
      <h2 className="font-bold">Book a visit</h2>
      <ul className="mt-3 grid grid-cols-1 gap-1.5">
        {specialties.data?.slice(0, 6).map((s) => (
          <li key={s.id}>
            <Link
              to={`/doctors?specialty=${s.slug}`}
              className="flex h-full items-center gap-2 rounded-field bg-sunken p-2.5 text-sm leading-tight font-semibold hover:bg-soft hover:text-soft-ink"
            >
              <SpecialtyIcon name={s.icon} className="size-5 shrink-0 text-brand" />
              {s.name}
            </Link>
          </li>
        ))}
      </ul>
      <Button asChild variant="outline" className="mt-3 w-full">
        <Link to="/doctors">
          <Search /> Search all doctors
        </Link>
      </Button>
    </Card>
  );
}

function PatientDashboardView({ firstName }: { firstName: string }) {
  const dashboard = useQuery({
    queryKey: ['dashboard', 'patient'],
    queryFn: () => api.get<PatientDashboard>('/me/dashboard'),
  });
  const header = (
    <PageHeader
      title={`Hello, ${firstName}`}
      description={
        dashboard.data &&
        `${dashboard.data.counts.upcoming} upcoming, ${dashboard.data.counts.completed} completed, ${dashboard.data.counts.favorites} saved`
      }
    />
  );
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
  const { upcoming, awaitingReview, recentDoctors } = dashboard.data;
  const [next, ...later] = upcoming;

  return (
    <>
      {header}
      <Reminder data={dashboard.data} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="next-title">
            <h2 id="next-title" className="mb-3 text-lg font-bold">
              Your next appointment
            </h2>
            {next ? (
              <AppointmentCard appointment={next} />
            ) : (
              <EmptyState
                title="Nothing booked yet"
                action={
                  <Button asChild variant="accent">
                    <Link to="/doctors">Find a doctor</Link>
                  </Button>
                }
              >
                When you book a visit it will show up here.
              </EmptyState>
            )}
          </section>

          {later.length > 0 && (
            <section aria-labelledby="later-title">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="later-title" className="text-lg font-bold">
                  Coming up later
                </h2>
                <Link to="/app/appointments" className="text-sm font-semibold text-brand hover:underline">
                  All appointments
                </Link>
              </div>
              <div className="space-y-3">
                {later.slice(0, 3).map((a) => (
                  <AppointmentCard key={a.id} appointment={a} actions={false} />
                ))}
              </div>
            </section>
          )}

          {awaitingReview.length > 0 && (
            <section aria-labelledby="review-title">
              <h2 id="review-title" className="mb-3 text-lg font-bold">
                How did it go?
              </h2>
              <div className="space-y-3">
                {awaitingReview.slice(0, 2).map((a) => (
                  <AppointmentCard key={a.id} appointment={a} />
                ))}
              </div>
            </section>
          )}

          {recentDoctors.length > 0 && (
            <section aria-labelledby="recent-title">
              <h2 id="recent-title" className="mb-3 text-lg font-bold">
                Doctors you’ve seen
              </h2>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-4">
                {recentDoctors.slice(0, 4).map((d) => (
                  <li key={d.id} className="grid grid-cols-1">
                    <DoctorCard doctor={d} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="space-y-4">
          <UnreadNotices />
          <QuickBook />
        </div>
      </div>
    </>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <Seo title="Dashboard" />
      {user.role === 'doctor' ? (
        <DoctorDashboardView name={user.lastName || user.firstName} />
      ) : (
        <PatientDashboardView firstName={user.firstName} />
      )}
    </>
  );
}
