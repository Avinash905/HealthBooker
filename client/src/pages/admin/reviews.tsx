import type { Paginated, ReviewDto } from '@healthbooker/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { Toolbar } from '@/components/admin-toolbar';
import { Button } from '@/components/ui/button';
import {
  Badge,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageHeader,
  Pagination,
  Stars,
} from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatDate, plural } from '@/lib/format';
import { useListParams } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

export function AdminReviewsPage() {
  const client = useQueryClient();
  const { params, set, page } = useListParams();
  const filters = { show: params.get('show') ?? '', rating: params.get('rating') ?? '' };
  const query = toQuery({ ...filters, page });
  const reviews = useQuery({
    queryKey: ['admin', 'reviews', query],
    queryFn: () => api.get<Paginated<ReviewDto>>(`/admin/reviews${query}`),
    placeholderData: keepPreviousData,
  });
  const toggle = useMutation({
    mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) =>
      api.patch(`/admin/reviews/${id}`, { hidden }),
    onSuccess: (_d, { hidden }) =>
      toast.success(hidden ? 'Review hidden from the public' : 'Review is visible again'),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['admin'] }),
        client.invalidateQueries({ queryKey: ['public'] }),
      ]),
  });

  return (
    <>
      <Seo title="Reviews" />
      <PageHeader
        title="Reviews"
        description={
          reviews.data
            ? `${plural(reviews.data.total, 'review')}. Hidden reviews don’t count towards ratings.`
            : undefined
        }
      />
      <Toolbar
        filters={[
          {
            label: 'Visibility',
            value: filters.show,
            onChange: (show) => set({ show }),
            options: [
              ['', 'All reviews'],
              ['visible', 'Visible'],
              ['hidden', 'Hidden'],
            ],
          },
          {
            label: 'Rating',
            value: filters.rating,
            onChange: (rating) => set({ rating }),
            options: [
              ['', 'Any rating'],
              ['5', '5 stars'],
              ['4', '4 stars'],
              ['3', '3 stars'],
              ['2', '2 stars'],
              ['1', '1 star'],
            ],
          },
        ]}
      />
      {reviews.isPending ? (
        <ListSkeleton />
      ) : reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : reviews.data.items.length === 0 ? (
        <EmptyState art="search" title="No reviews match">
          Try a different filter.
        </EmptyState>
      ) : (
        <>
          <ul className="space-y-3">
            {reviews.data.items.map((r) => (
              <li key={r.id} className="card flex flex-wrap items-start gap-3 p-4">
                <div className="min-w-0 flex-1 basis-64">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={r.rating} />
                    <span className="text-sm font-semibold">{r.patientName}</span>
                    <span className="text-sm text-muted">{formatDate(r.createdAt)}</span>
                    {r.hidden && (
                      <Badge tone="bad">
                        <EyeOff /> Hidden
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1">{r.comment}</p>
                  <p className="mt-1 text-sm text-muted">
                    About{' '}
                    <Link
                      to={`/doctors/${r.doctor.slug}`}
                      className="font-semibold text-brand hover:underline"
                    >
                      {r.doctor.name}
                    </Link>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggle.mutate({ id: r.id, hidden: !r.hidden })}
                >
                  {r.hidden ? <Eye /> : <EyeOff />} {r.hidden ? 'Show' : 'Hide'}
                </Button>
              </li>
            ))}
          </ul>
          <Pagination
            page={reviews.data.page}
            pages={reviews.data.pages}
            onChange={(next) => set({ page: String(next) })}
          />
        </>
      )}
    </>
  );
}
