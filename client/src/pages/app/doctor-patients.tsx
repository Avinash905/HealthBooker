import type { DoctorPatientDto, Paginated } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Phone, Search } from 'lucide-react';
import { useState } from 'react';
import { Seo } from '@/components/common';
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Pagination, Photo } from '@/components/ui/display';
import { Input } from '@/components/ui/form';
import { api } from '@/lib/api';
import { formatDate, formatWhen, plural } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

export function PatientsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  const patients = useQuery({
    queryKey: ['doctor', 'patients', q, page],
    queryFn: () => api.get<Paginated<DoctorPatientDto>>(`/doctor/me/patients${toQuery({ q, page })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <Seo title="My patients" />
      <PageHeader title="My patients" description={patients.data && plural(patients.data.total, 'patient')} />
      <div className="relative mb-4 max-w-sm">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <Input
          type="search"
          className="pl-9"
          aria-label="Search patients by name"
          placeholder="Search by name"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {patients.isPending ? (
        <ListSkeleton />
      ) : patients.isError ? (
        <ErrorState error={patients.error} onRetry={() => void patients.refetch()} />
      ) : patients.data.items.length === 0 ? (
        <EmptyState art="search" title={q ? 'No patient by that name' : 'No patients yet'}>
          {q ? 'Check the spelling and try again.' : 'People who book with you will be listed here.'}
        </EmptyState>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {patients.data.items.map((p) => (
              <li key={p.id} className="card flex gap-3 p-4">
                <Photo src={p.avatarUrl} name={p.name} className="size-12" />
                <div className="min-w-0 flex-1 wrap-break-word">
                  <p className="font-bold">{p.name}</p>
                  <p className="text-sm text-muted">
                    {[p.age && `${p.age} years`, p.gender].filter(Boolean).join(', ')}
                  </p>
                  {p.phone && (
                    <a
                      href={`tel:${p.phone}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
                    >
                      <Phone className="size-3.5" aria-hidden /> {p.phone}
                    </a>
                  )}
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                    <dt className="text-muted">Visits</dt>
                    <dd>{p.visits}</dd>
                    <dt className="text-muted">Last visit</dt>
                    <dd>{p.lastVisit ? formatDate(p.lastVisit) : 'None yet'}</dd>
                    <dt className="text-muted">Next visit</dt>
                    <dd>{p.nextVisit ? formatWhen(p.nextVisit) : 'Not booked'}</dd>
                  </dl>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={patients.data.page} pages={patients.data.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}
