import type { NotificationDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Pagination } from '@/components/ui/display';
import { ConfirmDialog } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';

export function NotificationsPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [clearing, setClearing] = useState(false);
  const notifications = useQuery({
    queryKey: ['notifications', 'list', page],
    queryFn: () => api.get<Paginated<NotificationDto>>(`/notifications?page=${page}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['notifications'] });
  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: refresh,
  });
  const markAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/notifications/${id}`),
    onSuccess: refresh,
  });
  const clearAll = useMutation({
    mutationFn: () => api.delete('/notifications'),
    onSuccess: () => {
      setPage(1);
      return refresh();
    },
  });
  const items = notifications.data?.items ?? [];

  return (
    <div className="max-w-3xl">
      <Seo title="Notifications" />
      <PageHeader
        title="Notifications"
        actions={
          items.length > 0 && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => markAll.mutate()}
                loading={markAll.isPending}
              >
                <CheckCheck /> Mark all read
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setClearing(true)}>
                <Trash2 /> Clear all
              </Button>
            </>
          )
        }
      />
      {notifications.isPending ? (
        <ListSkeleton />
      ) : notifications.isError ? (
        <ErrorState error={notifications.error} onRetry={() => void notifications.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState art="inbox" title="No notifications">
          Updates about your appointments will land here.
        </EmptyState>
      ) : (
        <>
          <ul className="card divide-y overflow-hidden">
            {items.map((n) => (
              <li
                key={n.id}
                className={cn('flex items-start gap-3 p-4', !n.read && 'bg-soft/40')}
                data-testid="notification"
              >
                <span
                  className={cn('mt-2 size-2 shrink-0 rounded-full', n.read ? 'bg-line' : 'bg-coral')}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className={cn(!n.read && 'font-bold')}>
                    {n.link ? (
                      <Link
                        to={n.link}
                        className="hover:text-brand hover:underline"
                        onClick={() => !n.read && markRead.mutate(n.id)}
                      >
                        {n.title}
                      </Link>
                    ) : (
                      n.title
                    )}
                    {!n.read && <span className="sr-only"> (unread)</span>}
                  </p>
                  <p className="text-sm text-muted">{n.body}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted">
                    <span>{timeAgo(n.createdAt)}</span>
                    {!n.read && (
                      <Button
                        variant="link"
                        size="inline"
                        className="text-xs"
                        onClick={() => markRead.mutate(n.id)}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mt-1.5 -mr-1.5 rounded-full text-muted"
                  aria-label={`Delete “${n.title}”`}
                  onClick={() => remove.mutate(n.id)}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
          <Pagination page={notifications.data.page} pages={notifications.data.pages} onChange={setPage} />
        </>
      )}
      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title="Clear all notifications?"
        description="This removes every notification. It can't be undone."
        confirmLabel="Clear all"
        destructive
        onConfirm={() => clearAll.mutateAsync()}
      />
    </div>
  );
}
