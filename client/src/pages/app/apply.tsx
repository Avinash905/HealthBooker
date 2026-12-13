import type { ApplicationDto, DoctorApplicationInput } from '@healthbooker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { DoctorForm, EMPTY_DOCTOR } from '@/components/doctor-form';
import { PhotoSection } from '@/components/photo-upload';
import { ApprovalBadge, Card, ErrorState, ListSkeleton, PageHeader } from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatDate, formatFee } from '@/lib/format';
import { useAuth } from '@/lib/hooks';

const toInput = (a: ApplicationDto): DoctorApplicationInput => ({
  specialtyId: a.specialtyId,
  registrationNo: a.registrationNo,
  qualifications: a.qualifications,
  experienceYears: a.experienceYears,
  fee: a.fee,
  languages: a.languages as DoctorApplicationInput['languages'],
  bio: a.bio,
  clinic: a.clinic as DoctorApplicationInput['clinic'],
  modes: a.modes,
});

function Status({ application }: { application: ApplicationDto }) {
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Your application</h2>
        <ApprovalBadge status={application.status} />
      </div>
      <p className="mt-2 text-muted">
        {application.status === 'pending'
          ? `Sent on ${formatDate(application.submittedAt)}. An admin will review it and you’ll get a notification.`
          : application.status === 'suspended'
            ? 'Your doctor profile is suspended. Use the contact page to ask about it.'
            : 'Your profile is approved.'}
      </p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border-t pt-4 text-sm">
        <dt className="text-muted">Specialty</dt>
        <dd>{application.specialtyName}</dd>
        <dt className="text-muted">Registration</dt>
        <dd>{application.registrationNo}</dd>
        <dt className="text-muted">Clinic</dt>
        <dd>
          {application.clinic.name}, {application.clinic.city}
        </dd>
        <dt className="text-muted">Fee</dt>
        <dd>{formatFee(application.fee)}</dd>
      </dl>
    </Card>
  );
}

export function ApplyPage() {
  const { user } = useAuth();
  const client = useQueryClient();
  const mine = useQuery({
    queryKey: ['application'],
    queryFn: async () =>
      (await api.get<{ application: ApplicationDto | null }>('/doctor-applications/mine')).application,
  });
  const send = useMutation({
    mutationFn: (values: DoctorApplicationInput) => api.post('/doctor-applications', values),
    onSuccess: () => {
      toast.success('Application sent');
      window.scrollTo({ top: 0 });
      return client.invalidateQueries({ queryKey: ['application'] });
    },
  });

  const application = mine.data;
  const showForm = user?.role === 'patient' && (!application || application.status === 'rejected');

  return (
    <div className="max-w-3xl">
      <Seo title="Become a doctor" />
      <PageHeader
        title="Become a doctor"
        description="Tell us about your practice. An admin checks every application."
      />
      {mine.isPending ? (
        <ListSkeleton rows={3} />
      ) : mine.isError ? (
        <ErrorState error={mine.error} onRetry={() => void mine.refetch()} />
      ) : (
        <div className="space-y-4">
          {application?.status === 'rejected' && (
            <div className="rounded-card border border-bad/30 bg-bad-soft p-4" role="status">
              <p className="font-bold">Your last application wasn’t approved</p>
              <p className="mt-1 text-sm">Reason: {application.rejectionReason}</p>
              <p className="mt-1 text-sm">You can fix it and send it again.</p>
            </div>
          )}
          {showForm && user.isDemo && (
            <p className="rounded-card border border-warn/40 bg-warn-soft p-4 text-sm" role="note">
              You’re on a shared demo account. You can send this form to see how it works, but a demo
              application can’t be approved.
            </p>
          )}
          {showForm ? (
            <Card className="space-y-6 p-5">
              <div>
                <p className="mb-2 text-sm font-medium">Your photo (optional)</p>
                <PhotoSection user={user} />
              </div>
              <DoctorForm
                withRegistration
                defaultValues={application ? toInput(application) : EMPTY_DOCTOR}
                submitLabel="Send application"
                pending={send.isPending}
                onSubmit={(values) => send.mutate(values)}
              />
            </Card>
          ) : application ? (
            <Status application={application} />
          ) : (
            <Card className="p-5">
              <p>Your account is already set up as a doctor.</p>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
