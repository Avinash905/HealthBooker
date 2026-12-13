import {
  APPOINTMENT_STATUSES,
  MODE_LABELS,
  STATUS_LABELS,
  type AppointmentDto,
  type Paginated,
} from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Seo } from '@/components/common';
import { AppointmentActionButtons } from '@/components/appointment-actions';
import { Toolbar } from '@/components/admin-toolbar';
import { Button } from '@/components/ui/button';
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageHeader,
  Pagination,
  StatusPill,
} from '@/components/ui/display';
import { Input } from '@/components/ui/form';
import { DataTable } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate, formatTime, plural } from '@/lib/format';
import { useListParams } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

export function AdminAppointmentsPage() {
  const { params, set, page } = useListParams();
  const filters = {
    q: params.get('q') ?? '',
    status: params.get('status') ?? '',
    date: params.get('date') ?? '',
  };
  const query = toQuery({ ...filters, page });
  const appointments = useQuery({
    queryKey: ['appointments', 'admin', query],
    queryFn: () => api.get<Paginated<AppointmentDto>>(`/admin/appointments${query}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <Seo title="Appointments" />
      <PageHeader
        title="Appointments"
        description={appointments.data && plural(appointments.data.total, 'appointment')}
      />
      <Toolbar
        search={filters.q}
        searchLabel="Search by patient or doctor"
        onSearch={(q) => set({ q })}
        filters={[
          {
            label: 'Status',
            value: filters.status,
            onChange: (status) => set({ status }),
            options: [
              ['', 'Any status'],
              ...APPOINTMENT_STATUSES.map((s): [string, string] => [s, STATUS_LABELS[s]]),
            ],
          },
        ]}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          type="date"
          className="w-44"
          aria-label="Show a single day"
          value={filters.date}
          onChange={(e) => set({ date: e.target.value })}
        />
        {filters.date && (
          <Button variant="link" size="inline" onClick={() => set({ date: '' })}>
            Clear date
          </Button>
        )}
      </div>
      {appointments.isPending ? (
        <ListSkeleton rows={6} />
      ) : appointments.isError ? (
        <ErrorState error={appointments.error} onRetry={() => void appointments.refetch()} />
      ) : appointments.data.items.length === 0 ? (
        <EmptyState art="search" title="No appointments match">
          Try a different search, status or date.
        </EmptyState>
      ) : (
        <>
          <DataTable
            label="Appointments"
            rows={appointments.data.items}
            rowKey={(a) => a.id}
            columns={[
              {
                header: 'When',
                cell: (a) => (
                  <Link
                    to={`/admin/appointments/${a.id}`}
                    className="font-semibold hover:text-brand hover:underline"
                  >
                    {formatDate(a.start)}, {formatTime(a.start)}
                  </Link>
                ),
              },
              { header: 'Patient', cell: (a) => a.patient.name },
              { header: 'Doctor', cell: (a) => a.doctor.name },
              { header: 'Type', cell: (a) => MODE_LABELS[a.mode] },
              { header: 'Status', cell: (a) => <StatusPill status={a.status} /> },
            ]}
            actions={(a) => <AppointmentActionButtons appointment={a} />}
          />
          <Pagination
            page={appointments.data.page}
            pages={appointments.data.pages}
            onChange={(next) => set({ page: String(next) })}
          />
        </>
      )}
    </>
  );
}
