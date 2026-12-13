import { MODE_LABELS, type AdminApplicationDto, type Paginated } from '@healthbooker/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Badge,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PageHeader,
  Pagination,
  Photo,
  Tabs,
  TabsContent,
  TabsList,
} from '@/components/ui/display';
import { ConfirmDialog } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { formatDate, formatFee } from '@/lib/format';
import { useListParams } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

export function ApplicationsPage() {
  const client = useQueryClient();
  const { params, set, page } = useListParams();
  const status = params.get('status') === 'rejected' ? 'rejected' : 'pending';
  const [rejecting, setRejecting] = useState<AdminApplicationDto | null>(null);
  const query = toQuery({ status, page });
  const applications = useQuery({
    queryKey: ['admin', 'applications', query],
    queryFn: () => api.get<Paginated<AdminApplicationDto>>(`/admin/applications${query}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['admin'] });
  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/admin/applications/${id}/approve`),
    onSuccess: () => toast.success('Approved. The doctor is now live.'),
    onSettled: refresh,
  });
  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/admin/applications/${id}/reject`, { reason }),
    onSuccess: () => toast.success('Application rejected'),
    onSettled: refresh,
  });

  return (
    <>
      <Seo title="Applications" />
      <PageHeader
        title="Doctor applications"
        description="Check each one before approving. Approved doctors appear in search straight away."
      />
      <Tabs value={status} onValueChange={(value) => set({ status: value === 'pending' ? '' : value })}>
        <TabsList
          label="Application status"
          tabs={[
            { value: 'pending', label: 'To review' },
            { value: 'rejected', label: 'Rejected' },
          ]}
        />
        <TabsContent value={status}>
          {applications.isPending ? (
            <ListSkeleton />
          ) : applications.isError ? (
            <ErrorState error={applications.error} onRetry={() => void applications.refetch()} />
          ) : applications.data.items.length === 0 ? (
            <EmptyState
              art="inbox"
              title={status === 'pending' ? 'Nothing to review' : 'No rejected applications'}
            >
              {status === 'pending'
                ? 'New applications will appear here.'
                : 'Rejected applications are kept here.'}
            </EmptyState>
          ) : (
            <>
              <ul className="space-y-3">
                {applications.data.items.map((a) => (
                  <li key={a.id} className="card p-4 sm:p-5">
                    <div className="flex flex-wrap items-start gap-3">
                      <Photo
                        src={a.applicant.avatarUrl}
                        name={a.applicant.name}
                        className="size-12 rounded-full"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold wrap-break-word">
                          {a.applicant.name} {a.applicant.isDemo && <Badge tone="warn">Demo</Badge>}
                        </p>
                        <p className="text-sm [overflow-wrap:anywhere] text-muted">{a.applicant.email}</p>
                      </div>
                      <span className="w-full text-sm text-muted sm:w-auto">
                        Sent {formatDate(a.submittedAt)}
                      </span>
                    </div>
                    <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                      <Row label="Specialty">{a.specialtyName}</Row>
                      <Row label="Registration no.">{a.registrationNo}</Row>
                      <Row label="Qualifications">{a.qualifications.join(', ')}</Row>
                      <Row label="Experience">{a.experienceYears} years</Row>
                      <Row label="Fee">{formatFee(a.fee)}</Row>
                      <Row label="Visit types">{a.modes.map((m) => MODE_LABELS[m]).join(', ')}</Row>
                      <Row label="Languages">{a.languages.join(', ')}</Row>
                      <Row label="Clinic">
                        {a.clinic.name}, {a.clinic.address}, {a.clinic.city}
                      </Row>
                      <div className="sm:col-span-2">
                        <dt className="text-muted">About</dt>
                        <dd className="max-w-prose">{a.bio}</dd>
                      </div>
                      {a.status === 'rejected' && (
                        <div className="sm:col-span-2">
                          <dt className="text-muted">Rejection reason</dt>
                          <dd>{a.rejectionReason}</dd>
                        </div>
                      )}
                    </dl>
                    {a.status === 'pending' && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                        <Button
                          loading={approve.isPending && approve.variables === a.id}
                          onClick={() => approve.mutate(a.id)}
                        >
                          Approve
                        </Button>
                        <Button variant="danger" onClick={() => setRejecting(a)}>
                          Reject
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <Pagination
                page={applications.data.page}
                pages={applications.data.pages}
                onChange={(next) => set({ page: String(next) })}
              />
            </>
          )}
        </TabsContent>
      </Tabs>
      {rejecting && (
        <ConfirmDialog
          open
          onOpenChange={() => setRejecting(null)}
          destructive
          title={`Reject ${rejecting.applicant.name}?`}
          description="They are told why, and can fix the application and send it again."
          confirmLabel="Reject application"
          reason={{
            label: 'Reason for the applicant',
            placeholder: 'For example, the registration number could not be verified',
          }}
          onConfirm={(reason) => reject.mutateAsync({ id: rejecting.id, reason })}
        />
      )}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
