import type { AdminUserDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  Photo,
} from '@/components/ui/display';
import { ConfirmDialog } from '@/components/ui/overlay';
import { DataTable } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate, plural } from '@/lib/format';
import { useAuth, useListParams } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';
import { useState } from 'react';
import { toast } from 'sonner';

type Pending = { user: AdminUserDto; kind: 'delete' | 'suspend' | 'admin' | 'patient' } | null;

export function UsersPage() {
  const { user: me } = useAuth();
  const client = useQueryClient();
  const { params, set, page } = useListParams();
  const [pending, setPending] = useState<Pending>(null);
  const filters = {
    q: params.get('q') ?? '',
    role: params.get('role') ?? '',
    status: params.get('status') ?? '',
  };
  const query = toQuery({ ...filters, page });
  const users = useQuery({
    queryKey: ['admin', 'users', query],
    queryFn: () => api.get<Paginated<AdminUserDto>>(`/admin/users${query}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['admin'] });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object; done: string }) =>
      api.patch(`/admin/users/${id}`, body),
    onSuccess: (_d, { done }) => toast.success(done),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/users/${id}`),
    onSuccess: () => toast.success('Account deleted'),
    onSettled: refresh,
  });

  const locked = (u: AdminUserDto) => u.id === me?.id || u.isDemo;
  const lockedReason = (u: AdminUserDto) =>
    u.id === me?.id ? 'This is you' : u.isDemo ? 'Shared demo account' : '';

  return (
    <>
      <Seo title="Users" />
      <PageHeader title="Users" description={users.data && plural(users.data.total, 'account')} />
      {me?.isDemo && <p className="mb-4 text-sm text-muted">Demo accounts can’t change anyone’s role.</p>}
      <Toolbar
        search={filters.q}
        searchLabel="Search by name, email or phone"
        onSearch={(q) => set({ q })}
        filters={[
          {
            label: 'Role',
            value: filters.role,
            onChange: (role) => set({ role }),
            options: [
              ['', 'All roles'],
              ['patient', 'Patients'],
              ['doctor', 'Doctors'],
              ['admin', 'Admins'],
            ],
          },
          {
            label: 'Status',
            value: filters.status,
            onChange: (status) => set({ status }),
            options: [
              ['', 'Any status'],
              ['active', 'Active'],
              ['suspended', 'Suspended'],
            ],
          },
        ]}
      />
      {users.isPending ? (
        <ListSkeleton rows={6} />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      ) : users.data.items.length === 0 ? (
        <EmptyState art="search" title="No users match">
          Try a different search or filter.
        </EmptyState>
      ) : (
        <>
          <DataTable
            label="Users"
            rows={users.data.items}
            rowKey={(u) => u.id}
            columns={[
              {
                header: 'User',
                cell: (u) => (
                  <span className="flex items-center gap-3">
                    <Photo src={u.avatarUrl} name={u.name} className="size-9 rounded-full" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{u.name}</span>
                      <span className="block truncate text-sm font-normal text-muted">{u.email}</span>
                    </span>
                  </span>
                ),
              },
              { header: 'Role', cell: (u) => <span className="capitalize">{u.role}</span> },
              {
                header: 'Status',
                cell: (u) => (
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={u.status === 'active' ? 'ok' : 'bad'}>
                      {u.status === 'active' ? 'Active' : 'Suspended'}
                    </Badge>
                    {u.isDemo && <Badge tone="warn">Demo</Badge>}
                  </span>
                ),
              },
              { header: 'Appointments', cell: (u) => u.appointmentCount, className: 'tabular-nums' },
              { header: 'Joined', cell: (u) => formatDate(u.createdAt) },
            ]}
            actions={(u) =>
              locked(u) ? (
                <span className="text-sm text-muted">{lockedReason(u)}</span>
              ) : (
                <>
                  {me?.isDemo ? null : u.role !== 'admin' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPending({ user: u, kind: 'admin' })}
                    >
                      Make admin
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPending({ user: u, kind: 'patient' })}
                    >
                      Make patient
                    </Button>
                  )}
                  {u.status === 'active' && u.role !== 'admin' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPending({ user: u, kind: 'suspend' })}
                    >
                      Suspend
                    </Button>
                  )}
                  {u.status === 'suspended' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        update.mutate({ id: u.id, body: { status: 'active' }, done: 'Account reactivated' })
                      }
                    >
                      Reactivate
                    </Button>
                  )}
                  {u.role !== 'admin' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setPending({ user: u, kind: 'delete' })}
                    >
                      Delete
                    </Button>
                  )}
                </>
              )
            }
          />
          <Pagination
            page={users.data.page}
            pages={users.data.pages}
            onChange={(next) => set({ page: String(next) })}
          />
        </>
      )}

      {pending && (
        <ConfirmDialog
          open
          onOpenChange={() => setPending(null)}
          destructive={pending.kind === 'delete' || pending.kind === 'suspend'}
          title={
            {
              delete: `Delete ${pending.user.name}?`,
              suspend: `Suspend ${pending.user.name}?`,
              admin: `Make ${pending.user.name} an admin?`,
              patient: `Make ${pending.user.name} a patient?`,
            }[pending.kind]
          }
          description={
            {
              delete:
                'Their profile, appointments, reviews and notifications are removed for good. This can’t be undone.',
              suspend:
                'They are signed out and can’t log in. Their upcoming appointments are cancelled and the other person is told.',
              admin: 'Admins can see every account and appointment.',
              patient:
                pending.user.role === 'doctor'
                  ? 'Their public doctor profile will be suspended and their upcoming appointments cancelled.'
                  : 'They lose admin access straight away. If they have a doctor profile, it will be suspended.',
            }[pending.kind]
          }
          confirmLabel={
            {
              delete: 'Delete account',
              suspend: 'Suspend account',
              admin: 'Make admin',
              patient: 'Make patient',
            }[pending.kind]
          }
          onConfirm={() =>
            pending.kind === 'delete'
              ? remove.mutateAsync(pending.user.id)
              : update.mutateAsync({
                  id: pending.user.id,
                  body: pending.kind === 'suspend' ? { status: 'suspended' } : { role: pending.kind },
                  done: pending.kind === 'suspend' ? 'Account suspended' : 'Role changed',
                })
          }
        />
      )}
    </>
  );
}
