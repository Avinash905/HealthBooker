import type { DoctorCardDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { SpecialtyIcon } from '@/components/brand';
import { Seo } from '@/components/common';
import { DoctorCard, DoctorGridSkeleton } from '@/components/doctor-card';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Pagination, Skeleton } from '@/components/ui/display';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { useSpecialties } from '@/lib/hooks';

export function SpecialtiesPage() {
  const specialties = useSpecialties();
  return (
    <div className="container-page py-8">
      <Seo title="Specialties" description="Browse doctors by medical specialty." />
      <h1 className="text-3xl font-extrabold">Specialties</h1>
      <p className="mt-2 max-w-xl text-muted">
        Choose the kind of doctor you need. If you aren’t sure, the{' '}
        <Link to="/symptoms" className="font-semibold text-brand underline underline-offset-4">
          symptom guide
        </Link>{' '}
        can point you in the right direction.
      </p>
      {specialties.isError ? (
        <div className="mt-6">
          <ErrorState error={specialties.error} onRetry={() => void specialties.refetch()} />
        </div>
      ) : (
        <ul className="mt-7 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          {specialties.data
            ? specialties.data.map((s) => (
                <li key={s.id} className="border-t">
                  <Link to={`/specialties/${s.slug}`} className="group flex gap-4 py-5">
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-card bg-soft text-soft-ink group-hover:bg-brand group-hover:text-brand-ink">
                      <SpecialtyIcon name={s.icon} className="size-7" />
                    </span>
                    <span>
                      <span className="block text-lg font-bold group-hover:text-brand">{s.name}</span>
                      <span className="block text-sm text-muted">{s.description}</span>
                      <span className="mt-1 block text-sm font-semibold">
                        {plural(s.doctorCount, 'doctor')}
                      </span>
                    </span>
                  </Link>
                </li>
              ))
            : Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="my-2 h-20" />)}
        </ul>
      )}
    </div>
  );
}

export function SpecialtyPage() {
  const { slug = '' } = useParams();
  const specialties = useSpecialties();
  const specialty = specialties.data?.find((s) => s.slug === slug);
  const [page, setPage] = useState(1);
  const doctors = useQuery({
    queryKey: ['public', 'doctors', 'specialty', slug, page],
    queryFn: () =>
      api.get<Paginated<DoctorCardDto>>(`/doctors?specialty=${encodeURIComponent(slug)}&page=${page}`),
    placeholderData: keepPreviousData,
  });

  if (specialties.data && !specialty) {
    return (
      <div className="container-page py-12">
        <Seo title="Specialty not found" />
        <EmptyState
          art="search"
          title="We don’t have that specialty"
          action={
            <Button asChild>
              <Link to="/specialties">See all specialties</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="container-page py-8">
      <Seo
        title={specialty ? `${specialty.name} doctors` : 'Specialty'}
        description={specialty?.description}
      />
      <nav aria-label="Breadcrumb" className="mb-3 text-sm">
        <Link to="/specialties" className="font-semibold text-brand hover:underline">
          Specialties
        </Link>
      </nav>
      <div className="mb-7 flex items-start gap-4">
        {specialty && (
          <span className="flex size-14 shrink-0 items-center justify-center rounded-card bg-soft text-soft-ink">
            <SpecialtyIcon name={specialty.icon} className="size-7" />
          </span>
        )}
        <div>
          {specialty ? (
            <h1 className="text-3xl font-extrabold">{specialty.name}</h1>
          ) : (
            <Skeleton className="h-9 w-56" />
          )}
          <p className="mt-1 max-w-2xl text-muted">{specialty?.description}</p>
        </div>
      </div>
      {doctors.isPending ? (
        <DoctorGridSkeleton />
      ) : doctors.isError ? (
        <ErrorState error={doctors.error} onRetry={() => void doctors.refetch()} />
      ) : doctors.data.total === 0 ? (
        <EmptyState
          art="search"
          title="No doctors here yet"
          action={
            <Button asChild>
              <Link to="/doctors">Browse all doctors</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {doctors.data.items.map((doctor) => (
              <li key={doctor.id} className="grid grid-cols-1">
                <DoctorCard doctor={doctor} />
              </li>
            ))}
          </ul>
          <Pagination page={doctors.data.page} pages={doctors.data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
