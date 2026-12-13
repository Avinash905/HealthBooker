import type { DoctorApplicationInput, DoctorOwnProfile } from '@healthbooker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { DoctorForm } from '@/components/doctor-form';
import { Button } from '@/components/ui/button';
import { Card, ErrorState, ListSkeleton, PageHeader } from '@/components/ui/display';
import { api } from '@/lib/api';
import { ownProfileQuery } from './own-profile';

const toInput = (p: DoctorOwnProfile): DoctorApplicationInput => ({
  specialtyId: p.specialtyId,
  registrationNo: p.registrationNo,
  qualifications: p.qualifications,
  experienceYears: p.experienceYears,
  fee: p.fee,
  languages: p.languages as DoctorApplicationInput['languages'],
  bio: p.bio,
  clinic: p.clinic as DoctorApplicationInput['clinic'],
  modes: p.modes,
});

export function DoctorProfilePage() {
  const client = useQueryClient();
  const profile = useQuery(ownProfileQuery);
  const save = useMutation({
    mutationFn: (values: DoctorApplicationInput) => api.patch('/doctor/me/profile', values),
    onSuccess: () => {
      toast.success('Public profile updated');
      void client.invalidateQueries({ queryKey: ['doctor'] });
      void client.invalidateQueries({ queryKey: ['public'] });
    },
  });

  return (
    <div className="max-w-3xl">
      <Seo title="Public profile" />
      <PageHeader
        title="Public profile"
        description="This is what patients see before they book."
        actions={
          profile.data && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/doctors/${profile.data.slug}`}>
                <ExternalLink /> View as a patient
              </Link>
            </Button>
          )
        }
      />
      {profile.isPending ? (
        <ListSkeleton rows={3} />
      ) : profile.isError ? (
        <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
      ) : (
        <Card className="p-5">
          <DoctorForm
            key={profile.data.id}
            defaultValues={toInput(profile.data)}
            submitLabel="Save profile"
            pending={save.isPending}
            onSubmit={(values) => save.mutate(values)}
          />
        </Card>
      )}
    </div>
  );
}
