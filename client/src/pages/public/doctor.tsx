import { MODE_LABELS, type DoctorDetailDto, type Paginated, type ReviewDto } from '@healthbooker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Building2, GraduationCap, Languages, MapPin, Video } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Seo } from '@/components/common';
import { BookingPanel } from '@/components/booking-panel';
import { FavoriteButton, SlotChip } from '@/components/doctor-card';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Pagination, Photo, Rating, Skeleton, Stars } from '@/components/ui/display';
import { Modal } from '@/components/ui/overlay';
import { api, ApiError } from '@/lib/api';
import { formatClock, formatDate, formatFee } from '@/lib/format';
import { useMediaQuery } from '@/lib/hooks';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-6">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Reviews({ doctor }: { doctor: DoctorDetailDto }) {
  const [page, setPage] = useState(1);
  const reviews = useQuery({
    queryKey: ['public', 'reviews', doctor.slug, page],
    queryFn: () => api.get<Paginated<ReviewDto>>(`/doctors/${doctor.slug}/reviews?page=${page}`),
    placeholderData: keepPreviousData,
  });
  if (reviews.isPending) return <Skeleton className="h-24" />;
  if (reviews.isError) return <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />;
  if (!reviews.data.total)
    return <p className="text-muted">No reviews yet. Patients can leave one after a visit.</p>;
  return (
    <>
      <ul className="space-y-4">
        {reviews.data.items.map((review) => (
          <li key={review.id}>
            <div className="flex flex-wrap items-center gap-x-3">
              <Stars value={review.rating} />
              <span className="text-sm font-semibold">{review.patientName}</span>
              <span className="text-sm text-muted">{formatDate(review.createdAt)}</span>
            </div>
            <p className="mt-1">{review.comment}</p>
          </li>
        ))}
      </ul>
      <Pagination page={reviews.data.page} pages={reviews.data.pages} onChange={setPage} />
    </>
  );
}

function Hours({ doctor }: { doctor: DoctorDetailDto }) {
  return (
    <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-8 gap-y-1.5 text-sm">
      {WEEKDAYS.map((name, i) => {
        // Availability uses 0 for Sunday.
        const day = (i + 1) % 7;
        const ranges = doctor.availability
          .filter((a) => a.day === day)
          .sort((a, b) => a.start.localeCompare(b.start));
        return (
          <div key={name} className="contents">
            <dt className="font-medium">{name}</dt>
            <dd className={ranges.length ? undefined : 'text-muted'}>
              {ranges.length
                ? ranges.map((r) => `${formatClock(r.start)} to ${formatClock(r.end)}`).join(', ')
                : 'Closed'}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Profile({ doctor }: { doctor: DoctorDetailDto }) {
  const [params] = useSearchParams();
  const desktop = useMediaQuery('(min-width: 1024px)');
  // Coming back from sign-in with a time chosen should reopen the booking sheet.
  const [sheetOpen, setSheetOpen] = useState(() => params.has('time'));
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${doctor.clinic.name}, ${doctor.clinic.address}, ${doctor.clinic.city}`,
  )}`;

  return (
    <div className="container-page grid grid-cols-1 items-start gap-8 py-6 pb-28 lg:grid-cols-[minmax(0,1fr)_24rem] lg:pt-6 lg:pb-10">
      <Seo
        title={`${doctor.name}, ${doctor.specialty.name} in ${doctor.clinic.city}`}
        description={`Book ${doctor.name}, ${doctor.specialty.name.toLowerCase()} with ${doctor.experienceYears} years of experience in ${doctor.clinic.city}.`}
      />
      <div className="@container min-w-0 space-y-6">
        {/* Beside the sidebar and the booking box this column gets narrow, so the photo goes on top. */}
        <header className="flex flex-col gap-4 @md:flex-row @md:gap-6">
          <Photo src={doctor.avatarUrl} name={doctor.name} className="size-28 rounded-2xl sm:size-40" eager />
          <div className="min-w-0">
            <div className="flex items-start gap-2">
              <h1 className="min-w-0 text-2xl font-extrabold wrap-break-word sm:text-3xl">{doctor.name}</h1>
              <FavoriteButton doctorId={doctor.id} name={doctor.name} />
            </div>
            <p className="font-semibold text-brand">
              <Link to={`/specialties/${doctor.specialty.slug}`} className="hover:underline">
                {doctor.specialty.name}
              </Link>
            </p>
            <Rating value={doctor.ratingAvg} count={doctor.ratingCount} className="mt-1" />
            <ul className="mt-3 space-y-1.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted">
              <li className="flex gap-2">
                <GraduationCap aria-hidden />
                <span>
                  {doctor.qualifications.join(', ')}, {doctor.experienceYears} years’ experience
                </span>
              </li>
              <li className="flex gap-2">
                <Languages aria-hidden />
                <span>Speaks {doctor.languages.join(', ')}</span>
              </li>
              {doctor.modes.map((mode) => (
                <li key={mode} className="flex gap-2">
                  {mode === 'video' ? <Video aria-hidden /> : <Building2 aria-hidden />}
                  <span>
                    {MODE_LABELS[mode]} for {formatFee(doctor.fee)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </header>

        <Section title="About">
          <p className="max-w-prose leading-relaxed whitespace-pre-line">{doctor.bio}</p>
        </Section>

        <Section title="Clinic">
          <p className="font-semibold">{doctor.clinic.name}</p>
          <p className="text-muted">
            {doctor.clinic.address}, {doctor.clinic.city}
          </p>
          <a
            href={mapUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
          >
            <MapPin className="size-4" aria-hidden /> Open in Google Maps
          </a>
        </Section>

        <Section title="Weekly hours">
          <Hours doctor={doctor} />
        </Section>

        <Section title="Patient reviews">
          <Reviews doctor={doctor} />
        </Section>
      </div>

      {desktop ? (
        <aside
          className="card sticky top-[4.5rem] max-h-[calc(100dvh-6rem)] overflow-y-auto px-5 py-4 [--panel-pad:1rem]"
          aria-label="Book an appointment"
        >
          <h2 className="mb-2 text-lg font-bold">Book an appointment</h2>
          <BookingPanel key={doctor.id} doctor={doctor} />
        </aside>
      ) : (
        <>
          <div className="fixed inset-x-0 bottom-[var(--bottom-bar,0px)] z-30 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <SlotChip start={doctor.nextSlot} className="order-first max-w-full" />
            <p className="font-display text-lg font-bold">{formatFee(doctor.fee)}</p>
            <Button
              variant="accent"
              size="lg"
              className="flex-1 sm:flex-none"
              onClick={() => setSheetOpen(true)}
            >
              Book appointment
            </Button>
          </div>
          <Modal
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title="Book an appointment"
            description={doctor.name}
          >
            <BookingPanel key={doctor.id} doctor={doctor} />
          </Modal>
        </>
      )}
    </div>
  );
}

export function DoctorPage() {
  const { slug = '' } = useParams();
  const doctor = useQuery({
    queryKey: ['public', 'doctor', slug],
    queryFn: async () => (await api.get<{ doctor: DoctorDetailDto }>(`/doctors/${slug}`)).doctor,
  });

  if (doctor.isPending) {
    return (
      <div
        className="container-page grid grid-cols-1 gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_24rem]"
        role="status"
        aria-label="Loading doctor"
      >
        <div className="space-y-5">
          <div className="flex gap-6">
            <Skeleton className="size-28 sm:size-40" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-40" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (doctor.isError) {
    const missing = doctor.error instanceof ApiError && doctor.error.status === 404;
    return (
      <div className="container-page py-12">
        <Seo title="Doctor not found" />
        {missing ? (
          <EmptyState
            art="search"
            title="This doctor isn’t listed"
            action={
              <Button asChild>
                <Link to="/doctors">Find another doctor</Link>
              </Button>
            }
          >
            They may have left HealthBooker or changed their profile address.
          </EmptyState>
        ) : (
          <ErrorState error={doctor.error} onRetry={() => void doctor.refetch()} />
        )}
      </div>
    );
  }
  return <Profile key={doctor.data.id} doctor={doctor.data} />;
}
