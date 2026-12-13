import type { ContactMessageDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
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
import { ConfirmDialog } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useListParams } from '@/lib/hooks';
import { cn, toQuery } from '@/lib/utils';

export function MessagesPage() {
  const client = useQueryClient();
  const { params, set, page } = useListParams();
  const show = params.get('show') === 'unread' ? 'unread' : 'all';
  const [deleting, setDeleting] = useState<ContactMessageDto | null>(null);
  const query = toQuery({ show: show === 'unread' ? 'unread' : '', page });
  const messages = useQuery({
    queryKey: ['admin', 'messages', query],
    queryFn: () => api.get<Paginated<ContactMessageDto>>(`/admin/messages${query}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['admin'] });
  const mark = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => api.patch(`/admin/messages/${id}`, { read }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/messages/${id}`),
    onSuccess: () => toast.success('Message deleted'),
    onSettled: refresh,
  });

  return (
    <>
      <Seo title="Messages" />
      <PageHeader title="Messages" description="Sent from the contact page." />
      <Tabs value={show} onValueChange={(value) => set({ show: value === 'unread' ? 'unread' : '' })}>
        <TabsList
          label="Message filter"
          tabs={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
          ]}
        />
        <TabsContent value={show}>
          {messages.isPending ? (
            <ListSkeleton />
          ) : messages.isError ? (
            <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />
          ) : messages.data.items.length === 0 ? (
            <EmptyState art="inbox" title={show === 'unread' ? 'No unread messages' : 'No messages yet'}>
              Messages from the contact form show up here.
            </EmptyState>
          ) : (
            <>
              <ul className="space-y-3">
                {messages.data.items.map((m) => (
                  <li key={m.id} className={cn('card p-4', !m.read && 'border-brand/50')}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className={cn(!m.read && 'font-bold')}>
                          {m.subject}
                          {!m.read && <span className="sr-only"> (unread)</span>}
                        </p>
                        <p className="text-sm text-muted">
                          {m.name},{' '}
                          <a href={`mailto:${m.email}`} className="text-brand underline underline-offset-4">
                            {m.email}
                          </a>
                          , {timeAgo(m.createdAt)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => mark.mutate({ id: m.id, read: !m.read })}
                        >
                          <MailCheck /> {m.read ? 'Mark unread' : 'Mark read'}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          aria-label={`Delete message “${m.subject}”`}
                          onClick={() => setDeleting(m)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    <p className="mt-3 max-w-prose whitespace-pre-line">{m.message}</p>
                  </li>
                ))}
              </ul>
              <Pagination
                page={messages.data.page}
                pages={messages.data.pages}
                onChange={(next) => set({ page: String(next) })}
              />
            </>
          )}
        </TabsContent>
      </Tabs>
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={() => setDeleting(null)}
          destructive
          title="Delete this message?"
          description={`“${deleting.subject}” from ${deleting.name} is removed for good.`}
          confirmLabel="Delete message"
          onConfirm={() => remove.mutateAsync(deleting.id)}
        />
      )}
    </>
  );
}
