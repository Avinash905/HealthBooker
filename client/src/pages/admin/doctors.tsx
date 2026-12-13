import type { AdminDoctorDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { Toolbar } from '@/components/admin-toolbar';
import { Button } from '@/components/ui/button';
import {
  ApprovalBadge,
  Badge,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageHeader,
  Pagination,
  Photo,
} from '@/components/ui/display';
import { ConfirmDialog } from '@/components/ui/overlay';
import { DataTable } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatFee, plural } from '@/lib/format';
import { useListParams } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

export function AdminDoctorsPage() {
  const client = useQueryClient();
  const { params, set, page } = useListParams();
  const [suspending, setSuspending] = useState<AdminDoctorDto | null>(null);
  const filters = { q: params.get('q') ?? '', status: params.get('status') ?? '' };
  const query = toQuery({ ...filters, page });
  const doctors = useQuery({
    queryKey: ['admin', 'doctors', query],
    queryFn: () => api.get<Paginated<AdminDoctorDto>>(`/admin/doctors${query}`),
    placeholderData: keepPreviousData,
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object; done: string }) =>
      api.patch(`/admin/doctors/${id}`, body),
    onSuccess: (_d, { done }) => toast.success(done),
    onSettled: () => client.invalidateQueries({ queryKey: ['admin'] }),
  });

  return (
    <>
      <Seo title="Doctors" />
      <PageHeader title="Doctors" description={doctors.data && plural(doctors.data.total, 'doctor')} />
      <Toolbar
        search={filters.q}
        searchLabel="Search by name or email"
        onSearch={(q) => set({ q })}
        filters={[
          {
            label: 'Status',
            value: filters.status,
            onChange: (status) => set({ status }),
            options: [
              ['', 'All doctors'],
              ['approved', 'Approved'],
              ['suspended', 'Suspended'],
            ],
          },
        ]}
      />
      {doctors.isPending ? (
        <ListSkeleton rows={6} />
      ) : doctors.isError ? (
        <ErrorState error={doctors.error} onRetry={() => void doctors.refetch()} />
      ) : doctors.data.items.length === 0 ? (
        <EmptyState art="search" title="No doctors match">
          Try a different search.
        </EmptyState>
      ) : (
        <>
          <DataTable
            label="Doctors"
            rows={doctors.data.items}
            rowKey={(d) => d.id}
            columns={[
              {
                header: 'Doctor',
                cell: (d) => (
                  <span className="flex items-center gap-3 xl:max-w-56">
                    <Photo src={d.avatarUrl} name={d.name} className="size-9 rounded-full" />
                    <span className="min-w-0">
                      <Link
                        to={`/doctors/${d.slug}`}
                        className="block truncate font-semibold hover:text-brand hover:underline"
                      >
                        {d.name}
                      </Link>
                      <span className="block truncate text-sm font-normal text-muted" title={d.email}>
                        {d.email}
                      </span>
                    </span>
                  </span>
                ),
              },
              { header: 'Specialty', cell: (d) => d.specialty },
              { header: 'City', cell: (d) => d.city },
              { header: 'Fee', cell: (d) => formatFee(d.fee) },
              {
                header: 'Rating',
                cell: (d) => (d.ratingCount ? `${d.ratingAvg.toFixed(1)} (${d.ratingCount})` : 'None yet'),
              },
              {
                header: 'Status',
                cell: (d) => (
                  <span className="flex flex-wrap gap-1">
                    <ApprovalBadge status={d.approvalStatus} />
                    {d.featured && <Badge tone="brand">Featured</Badge>}
                  </span>
                ),
              },
            ]}
            actions={(d) => (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  aria-pressed={d.featured}
                  onClick={() =>
                    update.mutate({
                      id: d.id,
                      body: { featured: !d.featured },
                      done: d.featured ? 'Removed from the home page' : 'Featured on the home page',
                    })
                  }
                >
                  <Star className={d.featured ? 'fill-star text-star' : undefined} />{' '}
                  {d.featured ? 'Unfeature' : 'Feature'}
                </Button>
                {d.approvalStatus === 'approved' ? (
                  <Button size="sm" variant="danger" onClick={() => setSuspending(d)}>
                    Suspend
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      update.mutate({
                        id: d.id,
                        body: { approvalStatus: 'approved' },
                        done: 'Doctor restored',
                      })
                    }
                  >
                    Restore
                  </Button>
                )}
              </>
            )}
          />
          <Pagination
            page={doctors.data.page}
            pages={doctors.data.pages}
            onChange={(next) => set({ page: String(next) })}
          />
        </>
      )}
      {suspending && (
        <ConfirmDialog
          open
          onOpenChange={() => setSuspending(null)}
          destructive
          title={`Suspend ${suspending.name}?`}
          description="They disappear from search and their upcoming appointments are cancelled. Patients are told."
          confirmLabel="Suspend doctor"
          onConfirm={() =>
            update.mutateAsync({
              id: suspending.id,
              body: { approvalStatus: 'suspended' },
              done: 'Doctor suspended',
            })
          }
        />
      )}
    </>
  );
}
