import type { AuditLogDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Seo } from '@/components/common';
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Pagination } from '@/components/ui/display';
import { DataTable } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/format';
import { useListParams } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

export function AuditLogPage() {
  const { set, page } = useListParams();
  const log = useQuery({
    queryKey: ['admin', 'audit', page],
    queryFn: () => api.get<Paginated<AuditLogDto>>(`/admin/audit-log${toQuery({ page })}`),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <Seo title="Audit log" />
      <PageHeader title="Audit log" description="Every change an admin makes is recorded here." />
      {log.isPending ? (
        <ListSkeleton rows={6} />
      ) : log.isError ? (
        <ErrorState error={log.error} onRetry={() => void log.refetch()} />
      ) : log.data.items.length === 0 ? (
        <EmptyState title="Nothing recorded yet">Admin actions will be listed here.</EmptyState>
      ) : (
        <>
          <DataTable
            label="Audit log"
            rows={log.data.items}
            rowKey={(r) => r.id}
            columns={[
              { header: 'What happened', cell: (r) => r.summary },
              { header: 'By', cell: (r) => r.actorName },
              {
                header: 'When',
                cell: (r) => `${formatDate(r.createdAt)}, ${formatTime(r.createdAt)}`,
                className: 'whitespace-nowrap',
              },
            ]}
          />
          <Pagination
            page={log.data.page}
            pages={log.data.pages}
            onChange={(next) => set({ page: String(next) })}
          />
        </>
      )}
    </>
  );
}
