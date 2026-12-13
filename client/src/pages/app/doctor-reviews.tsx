import type { Paginated, ReviewDto } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { Seo } from '@/components/common';
import {
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageHeader,
  Pagination,
  Stars,
} from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatDate, plural } from '@/lib/format';

type Response = Paginated<ReviewDto> & {
  ratingAvg: number;
  ratingCount: number;
  breakdown: { stars: number; count: number }[];
};

export function DoctorReviewsPage() {
  const [page, setPage] = useState(1);
  const reviews = useQuery({
    queryKey: ['doctor', 'reviews', page],
    queryFn: () => api.get<Response>(`/doctor/me/reviews?page=${page}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="max-w-3xl">
      <Seo title="Reviews" />
      <PageHeader title="Reviews" description="What patients said after their visits." />
      {reviews.isPending ? (
        <ListSkeleton />
      ) : reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : reviews.data.total === 0 ? (
        <EmptyState art="heart" title="No reviews yet">
          Patients can leave one after you mark their visit completed.
        </EmptyState>
      ) : (
        <>
          <Card className="mb-4 grid grid-cols-1 gap-5 p-5 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8">
            <div className="text-center">
              <p className="font-display text-5xl font-extrabold">{reviews.data.ratingAvg.toFixed(1)}</p>
              <Stars value={reviews.data.ratingAvg} />
              <p className="mt-1 text-sm text-muted">{plural(reviews.data.ratingCount, 'review')}</p>
            </div>
            <ul className="space-y-1.5">
              {[...reviews.data.breakdown]
                .sort((a, b) => b.stars - a.stars)
                .map((row) => (
                  <li key={row.stars} className="flex items-center gap-2 text-sm">
                    <span className="flex w-8 items-center gap-0.5">
                      {row.stars}
                      <Star className="size-3.5 fill-star text-star" aria-label="stars" />
                    </span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
                      <span
                        className="block h-full rounded-full bg-star"
                        style={{
                          width: `${reviews.data.ratingCount ? (row.count / reviews.data.ratingCount) * 100 : 0}%`,
                        }}
                      />
                    </span>
                    <span className="w-8 text-right text-muted tabular-nums">{row.count}</span>
                  </li>
                ))}
            </ul>
          </Card>
          <ul className="space-y-3">
            {reviews.data.items.map((r) => (
              <li key={r.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-x-3">
                  <Stars value={r.rating} />
                  <span className="text-sm font-semibold">{r.patientName}</span>
                  <span className="text-sm text-muted">{formatDate(r.createdAt)}</span>
                </div>
                <p className="mt-2">{r.comment}</p>
              </li>
            ))}
          </ul>
          <Pagination page={reviews.data.page} pages={reviews.data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
