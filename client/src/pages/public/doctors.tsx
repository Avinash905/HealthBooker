import { CITIES, MODE_LABELS, VISIT_MODES, type DoctorCardDto, type Paginated } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Seo } from '@/components/common';
import { DoctorCard, DoctorGridSkeleton } from '@/components/doctor-card';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Pagination } from '@/components/ui/display';
import { Field, Fieldset, Input, Select, Switch } from '@/components/ui/form';
import { Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { formatFee, plural } from '@/lib/format';
import { useDebounced, useSpecialties } from '@/lib/hooks';
import { cn, toQuery } from '@/lib/utils';

const FILTER_KEYS = [
  'specialty',
  'city',
  'minFee',
  'maxFee',
  'minExp',
  'minRating',
  'mode',
  'availableToday',
] as const;

const FEES = [300, 500, 800, 1200, 2000];

type SetParam = (key: string, value: string) => void;

function Filters({ params, set }: { params: URLSearchParams; set: SetParam }) {
  const specialties = useSpecialties();
  const select = (key: string) => ({
    value: params.get(key) ?? '',
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => set(key, e.target.value),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium" aria-hidden>
          Available today
        </span>
        <Switch
          label="Available today"
          checked={params.get('availableToday') === 'true'}
          onCheckedChange={(on) => set('availableToday', on ? 'true' : '')}
        />
      </div>
      <Field label="Specialty">
        <Select {...select('specialty')}>
          <option value="">All specialties</option>
          {specialties.data?.map((s) => (
            <option key={s.id} value={s.slug}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="City">
        <Select {...select('city')}>
          <option value="">All cities</option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </Field>
      <Field label="Visit type">
        <Select {...select('mode')}>
          <option value="">Clinic or video</option>
          {VISIT_MODES.map((m) => (
            <option key={m} value={m}>
              {MODE_LABELS[m]}
            </option>
          ))}
        </Select>
      </Field>
      <Fieldset legend="Fee">
        <div className="grid grid-cols-2 gap-2">
          <Select aria-label="Lowest fee" {...select('minFee')}>
            <option value="">No min</option>
            {FEES.map((fee) => (
              <option key={fee} value={fee}>
                {formatFee(fee)}
              </option>
            ))}
          </Select>
          <Select aria-label="Highest fee" {...select('maxFee')}>
            <option value="">No max</option>
            {FEES.map((fee) => (
              <option key={fee} value={fee}>
                {formatFee(fee)}
              </option>
            ))}
          </Select>
        </div>
      </Fieldset>
      <Field label="Experience">
        <Select {...select('minExp')}>
          <option value="">Any experience</option>
          <option value="5">5+ years</option>
          <option value="10">10+ years</option>
          <option value="15">15+ years</option>
        </Select>
      </Field>
      <Field label="Rating">
        <Select {...select('minRating')}>
          <option value="">Any rating</option>
          <option value="4">4 stars and up</option>
          <option value="4.5">4.5 stars and up</option>
        </Select>
      </Field>
    </div>
  );
}

export function DoctorsPage() {
  const [params, setParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);
  const urlQuery = params.get('q') ?? '';
  const [search, setSearch] = useState(urlQuery);
  const debounced = useDebounced(search.trim());

  const set: SetParam = (key, value) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: key !== 'page' },
    );

  // The URL is the source of truth, so a link or the back button restores the search.
  const [seenQuery, setSeenQuery] = useState(urlQuery);
  if (urlQuery !== seenQuery) {
    setSeenQuery(urlQuery);
    if (urlQuery !== search.trim()) setSearch(urlQuery);
  }
  useEffect(() => {
    if (debounced !== (new URLSearchParams(window.location.search).get('q') ?? '')) set('q', debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing should push to the URL
  }, [debounced]);

  const query = toQuery(Object.fromEntries(params));
  const doctors = useQuery({
    queryKey: ['public', 'doctors', query],
    queryFn: () => api.get<Paginated<DoctorCardDto>>(`/doctors${query}`),
    placeholderData: keepPreviousData,
  });
  const activeFilters = FILTER_KEYS.filter((key) => params.get(key)).length;

  // A page number past the end (an old link, say) shows the last page instead of nothing.
  const { page: shownPage, pages = 0 } = doctors.data ?? {};
  useEffect(() => {
    if (pages && shownPage! > pages) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set('page', String(pages));
          return next;
        },
        { replace: true },
      );
    }
  }, [shownPage, pages, setParams]);

  const clear = () => {
    setSearch('');
    setParams({}, { replace: true });
  };

  return (
    <div className="container-page py-8">
      <Seo
        title="Find doctors"
        description="Search doctors by specialty, city, fee, experience and rating, and see their next open time."
      />
      <h1 className="text-3xl font-extrabold">Find a doctor</h1>

      <div className="mt-5 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <Input
            type="search"
            className="pl-9"
            aria-label="Search by doctor, specialty or clinic"
            placeholder="Doctor, specialty or clinic"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button variant="outline" className="lg:hidden" onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal /> Filters{activeFilters ? ` (${activeFilters})` : ''}
        </Button>
        <Select
          className="w-full sm:w-52"
          aria-label="Sort by"
          value={params.get('sort') ?? 'rating'}
          onChange={(e) => set('sort', e.target.value === 'rating' ? '' : e.target.value)}
        >
          <option value="rating">Highest rated</option>
          <option value="fee_low">Fee: low to high</option>
          <option value="fee_high">Fee: high to low</option>
          <option value="experience">Most experienced</option>
        </Select>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="card hidden p-4 lg:sticky lg:top-20 lg:block" aria-label="Filters">
          <Filters params={params} set={set} />
          {(activeFilters > 0 || urlQuery) && (
            <Button variant="link" size="inline" className="mt-4" onClick={clear}>
              Clear all
            </Button>
          )}
        </aside>

        <section aria-label="Results" aria-busy={doctors.isFetching}>
          <h2 className="sr-only">Results</h2>
          {doctors.isPending ? (
            <DoctorGridSkeleton />
          ) : doctors.isError ? (
            <ErrorState error={doctors.error} onRetry={() => void doctors.refetch()} />
          ) : doctors.data.total === 0 ? (
            <EmptyState
              art="search"
              title="No doctors match that search"
              action={<Button onClick={clear}>Clear search</Button>}
            >
              Try a different specialty or city, or remove a filter.
            </EmptyState>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted" role="status">
                {plural(doctors.data.total, 'doctor')}
              </p>
              <ul
                className={cn(
                  'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3',
                  doctors.isPlaceholderData && 'opacity-60',
                )}
              >
                {doctors.data.items.map((doctor) => (
                  <li key={doctor.id} className="grid grid-cols-1">
                    <DoctorCard doctor={doctor} />
                  </li>
                ))}
              </ul>
              <Pagination
                page={doctors.data.page}
                pages={doctors.data.pages}
                onChange={(page) => {
                  set('page', String(page));
                  window.scrollTo({ top: 0 });
                }}
              />
            </>
          )}
        </section>
      </div>

      <Modal open={sheetOpen} onOpenChange={setSheetOpen} title="Filters">
        <Filters params={params} set={set} />
        <div className="mt-5 flex gap-2">
          <Button variant="outline" onClick={clear}>
            Clear all
          </Button>
          <Button className="flex-1" onClick={() => setSheetOpen(false)}>
            {doctors.data ? `Show ${plural(doctors.data.total, 'doctor')}` : 'Show results'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
