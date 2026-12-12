import type { AppointmentDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Seo } from '@/components/common';
import { AppointmentCard } from '@/components/appointment-card';
import { Button } from '@/components/ui/button';
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageHeader,
  Pagination,
  Tabs,
  TabsContent,
  TabsList,
} from '@/components/ui/display';
import { Switch } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

const EMPTY: Record<string, { title: string; text: string }> = {
  requests: { title: 'No requests waiting', text: 'New booking requests will appear here.' },
  upcoming: { title: 'Nothing coming up', text: 'Booked visits will show up here.' },
  past: { title: 'No past visits', text: 'Visits move here once their time has passed.' },
  cancelled: { title: 'Nothing cancelled', text: 'Cancelled and declined visits are listed here.' },
};

export function AppointmentsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const isDoctor = user?.role === 'doctor';
  const own = isDoctor && params.get('mine') === '1';
  const seesRequests = isDoctor && !own;
  const tabs = [
    ...(seesRequests ? [{ value: 'requests', label: 'Requests' }] : []),
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'past', label: 'Past' },
    { value: 'cancelled', label: 'Cancelled' },
  ];
  const requested = params.get('tab');
  const tab = tabs.some((t) => t.value === requested) ? requested! : 'upcoming';
  const page = Number(params.get('page')) || 1;

  const query = toQuery({
    tab: tab === 'requests' ? 'upcoming' : tab,
    status: tab === 'requests' ? 'pending' : undefined,
    as: own ? 'patient' : undefined,
    page,
  });
  const appointments = useQuery({
    queryKey: ['appointments', query],
    queryFn: () => api.get<Paginated<AppointmentDto>>(`/appointments${query}`),
    placeholderData: keepPreviousData,
  });

  const update = (values: Record<string, string>) =>
    setParams(toQuery({ tab, mine: own ? '1' : '', ...values }), { replace: true });

  return (
    <>
      <Seo title="Appointments" />
      <PageHeader
        title="Appointments"
        actions={
          isDoctor ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <Switch
                label="Show visits I booked as a patient"
                checked={own}
                onCheckedChange={(on) => update({ mine: on ? '1' : '', tab: 'upcoming' })}
              />
              Visits I booked
            </label>
          ) : (
            <Button asChild variant="accent">
              <Link to="/doctors">Book a visit</Link>
            </Button>
          )
        }
      />
      <Tabs value={tab} onValueChange={(value) => update({ tab: value })}>
        <TabsList label="Appointment lists" tabs={tabs} />
        <TabsContent value={tab}>
          <h2 className="sr-only">{tabs.find((t) => t.value === tab)!.label}</h2>
          {appointments.isPending ? (
            <ListSkeleton />
          ) : appointments.isError ? (
            <ErrorState error={appointments.error} onRetry={() => void appointments.refetch()} />
          ) : appointments.data.items.length === 0 ? (
            <EmptyState
              art={tab === 'requests' ? 'inbox' : 'calendar'}
              title={EMPTY[tab]!.title}
              action={
                tab === 'upcoming' && !seesRequests ? (
                  <Button asChild>
                    <Link to="/doctors">Find a doctor</Link>
                  </Button>
                ) : undefined
              }
            >
              {EMPTY[tab]!.text}
            </EmptyState>
          ) : (
            <>
              <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {appointments.data.items.map((a) => (
                  <li key={a.id} className="grid grid-cols-1">
                    <AppointmentCard appointment={a} />
                  </li>
                ))}
              </ul>
              <Pagination
                page={appointments.data.page}
                pages={appointments.data.pages}
                onChange={(next) => update({ page: String(next) })}
              />
            </>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
