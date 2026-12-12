import {
  CITIES,
  type DoctorCardDto,
  type Paginated,
  type PublicStats,
  type ReviewDto,
} from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useRef, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { SpecialtyIcon } from '@/components/brand';
import { Seo } from '@/components/common';
import { DoctorCard, DoctorGridSkeleton, SlotChip } from '@/components/doctor-card';
import { FaqList } from '@/components/faq-list';
import { Button } from '@/components/ui/button';
import { ErrorState, Photo, Skeleton, Stars } from '@/components/ui/display';
import { Input, Select } from '@/components/ui/form';
import { api } from '@/lib/api';
import { FAQS } from '@/lib/faq';
import { formatCount } from '@/lib/format';
import { useSpecialties } from '@/lib/hooks';
import { toQuery } from '@/lib/utils';

function useFeatured() {
  return useQuery({
    queryKey: ['public', 'doctors', 'featured'],
    queryFn: async () => (await api.get<Paginated<DoctorCardDto>>('/doctors?featured=true&limit=9')).items,
  });
}

function HeroSearch() {
  const navigate = useNavigate();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void navigate(`/doctors${toQuery({ q: String(data.get('q')).trim(), city: String(data.get('city')) })}`);
  };
  return (
    <form
      role="search"
      onSubmit={submit}
      className="card grid grid-cols-1 gap-2 p-2 shadow-pop sm:grid-cols-[minmax(0,1fr)_10rem_auto]"
    >
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <Input
          name="q"
          aria-label="Specialty or doctor name"
          placeholder="Specialty or doctor name"
          className="h-12 pl-9"
        />
      </div>
      <Select name="city" aria-label="City" defaultValue="" className="[&_select]:h-12">
        <option value="">Any city</option>
        {CITIES.map((city) => (
          <option key={city}>{city}</option>
        ))}
      </Select>
      <Button type="submit" variant="accent" size="lg">
        Search
      </Button>
    </form>
  );
}

/** Real doctors with their real next open time. */
function HeroDoctors({ doctors }: { doctors: DoctorCardDto[] | undefined }) {
  // Doctors with something open make the best first impression.
  const picks = doctors && [...doctors].sort((a, b) => Number(!a.nextSlot) - Number(!b.nextSlot)).slice(0, 4);
  return (
    <MotionConfig reducedMotion="user">
      <ul className="grid grid-cols-2 gap-3 sm:gap-4" aria-label="Doctors with open times">
        {(picks ?? Array.from({ length: 4 }, () => null)).map((doctor, i) => (
          <li key={doctor?.id ?? i} className={i % 2 ? 'translate-y-5 sm:translate-y-8' : undefined}>
            {doctor ? (
              <Link
                to={`/doctors/${doctor.slug}`}
                className="group relative block overflow-hidden rounded-2xl"
              >
                <Photo
                  src={doctor.avatarUrl}
                  name={doctor.name}
                  eager
                  className="aspect-[4/5] size-full rounded-2xl text-ink transition-transform duration-300 group-hover:scale-[1.03] sm:aspect-square"
                />
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-3 pt-10 pb-3 text-white">
                  <span className="block truncate font-display text-sm font-bold sm:text-base">
                    {doctor.name}
                  </span>
                  <span className="block truncate text-xs text-white/85">{doctor.specialty.name}</span>
                </span>
                {doctor.nextSlot && (
                  <motion.span
                    className="absolute top-2 left-2 max-w-[calc(100%-1rem)]"
                    initial={{ opacity: 0, scale: 0.6, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ delay: 0.35 + i * 0.22, type: 'spring', stiffness: 320, damping: 20 }}
                  >
                    <SlotChip
                      start={doctor.nextSlot}
                      className="rounded-xl whitespace-normal shadow-pop sm:rounded-full sm:whitespace-nowrap"
                    />
                  </motion.span>
                )}
              </Link>
            ) : (
              <Skeleton className="aspect-[4/5] rounded-2xl sm:aspect-square" />
            )}
          </li>
        ))}
      </ul>
    </MotionConfig>
  );
}

function Stats() {
  const stats = useQuery({
    queryKey: ['public', 'stats'],
    queryFn: () => api.get<PublicStats>('/stats/public'),
  });
  const items = stats.data && [
    [formatCount(stats.data.doctors), 'doctors'],
    [formatCount(stats.data.specialties), 'specialties'],
    [formatCount(stats.data.appointments), 'appointments booked'],
    [stats.data.averageRating.toFixed(1), 'average rating'],
  ];
  if (stats.isError) return null;
  return (
    <section aria-label="HealthBooker in numbers" className="border-y bg-surface">
      <dl className="container-page grid grid-cols-2 gap-4 py-5 md:grid-cols-4">
        {items
          ? items.map(([value, label]) => (
              <div
                key={label}
                className="flex flex-col-reverse items-center sm:flex-row-reverse sm:justify-center sm:gap-2.5"
              >
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="font-display text-2xl font-extrabold text-brand tabular-nums">{value}</dd>
              </div>
            ))
          : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}
      </dl>
    </section>
  );
}

function SpecialtyGrid() {
  const specialties = useSpecialties();
  if (specialties.isError)
    return <ErrorState error={specialties.error} onRetry={() => void specialties.refetch()} />;
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-1 md:grid-cols-3 lg:grid-cols-4">
      {specialties.data
        ? specialties.data.map((s) => (
            <li key={s.id}>
              <Link
                to={`/specialties/${s.slug}`}
                className="group flex flex-col items-start gap-2 rounded-card px-1 py-2.5 hover:bg-sunken sm:flex-row sm:items-center sm:gap-3 sm:px-2"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-soft text-soft-ink transition-colors group-hover:bg-brand group-hover:text-brand-ink">
                  <SpecialtyIcon name={s.icon} className="size-6" />
                </span>
                <span className="min-w-0 max-w-full">
                  <span className="block text-sm leading-snug font-bold [overflow-wrap:anywhere] sm:text-base">
                    {s.name}
                  </span>
                  <span className="block text-sm text-muted">
                    {s.doctorCount} {s.doctorCount === 1 ? 'doctor' : 'doctors'}
                  </span>
                </span>
              </Link>
            </li>
          ))
        : Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-16" />)}
    </ul>
  );
}

const STEPS = [
  ['Find your doctor', 'Search by name or specialty, then compare experience, fees and reviews.'],
  ['Pick an open time', 'See the real calendar. Choose a clinic visit or a video call.'],
  ['Get confirmed', 'The doctor accepts your request. Add it to your calendar and you’re set.'],
];

function Carousel({ doctors }: { doctors: DoctorCardDto[] }) {
  const track = useRef<HTMLUListElement>(null);
  const scroll = (direction: number) =>
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.9, behavior: 'smooth' });
  return (
    <>
      <ul
        ref={track}
        className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-1"
      >
        {doctors.map((doctor) => (
          <li
            key={doctor.id}
            className="grid w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.667rem)]"
          >
            <DoctorCard doctor={doctor} />
          </li>
        ))}
      </ul>
      <div className="mt-4 hidden justify-end gap-2 sm:flex">
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          aria-label="Previous doctors"
          onClick={() => scroll(-1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          aria-label="More doctors"
          onClick={() => scroll(1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </>
  );
}

function Reviews() {
  const reviews = useQuery({
    queryKey: ['public', 'highlights'],
    queryFn: async () => (await api.get<{ items: ReviewDto[] }>('/reviews/highlights')).items,
  });
  if (!reviews.data?.length) return null;
  return (
    <section className="container-page py-14" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="text-2xl font-extrabold sm:text-3xl">
        What patients say
      </h2>
      <ul className="mt-6 grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-3">
        {reviews.data.slice(0, 6).map((review) => (
          <li key={review.id} className="border-l-2 border-coral pl-4">
            <Stars value={review.rating} />
            <blockquote className="mt-2 leading-relaxed">{review.comment}</blockquote>
            <p className="mt-2 text-sm text-muted">
              {review.patientName}, about{' '}
              <Link
                to={`/doctors/${review.doctor.slug}`}
                className="font-semibold text-brand hover:underline"
              >
                {review.doctor.name}
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomePage() {
  const featured = useFeatured();
  return (
    <>
      <Seo title="HealthBooker: book a doctor’s appointment online" />

      <section className="container-page grid grid-cols-1 items-center gap-10 pt-8 pb-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14 lg:py-16">
        <div>
          <h1 className="text-4xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]">
            See a doctor at a time that works for you
          </h1>
          <p className="mt-4 max-w-lg text-lg text-muted">
            Real open times, clear fees and patient reviews. Book a clinic or video visit in under a minute.
          </p>
          <div className="mt-7">
            <HeroSearch />
          </div>
          <p className="mt-4 text-sm text-muted">
            Not sure who to see?{' '}
            <Link to="/symptoms" className="font-semibold text-brand underline underline-offset-4">
              Start with your symptoms
            </Link>
          </p>
        </div>
        <div className="mx-auto w-full max-w-md pb-5 sm:pb-8 lg:max-w-none">
          <HeroDoctors doctors={featured.data} />
        </div>
      </section>

      <Stats />

      <section className="container-page py-14" aria-labelledby="specialties-title">
        <div className="mb-5 flex items-end justify-between gap-4">
          <h2 id="specialties-title" className="text-2xl font-extrabold sm:text-3xl">
            Browse by specialty
          </h2>
          <Link to="/specialties" className="shrink-0 text-sm font-semibold text-brand hover:underline">
            All specialties
          </Link>
        </div>
        <SpecialtyGrid />
      </section>

      <section className="bg-sunken py-14" aria-labelledby="how-title">
        <div className="container-page">
          <h2 id="how-title" className="text-2xl font-extrabold sm:text-3xl">
            Three steps to your visit
          </h2>
          <ol className="mt-7 grid grid-cols-1 gap-8 md:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand font-display font-extrabold text-brand-ink"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="mt-1 text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page py-14" aria-labelledby="featured-title">
        <div className="mb-5 flex items-end justify-between gap-4">
          <h2 id="featured-title" className="text-2xl font-extrabold sm:text-3xl">
            Top-rated doctors
          </h2>
          <Link to="/doctors" className="shrink-0 text-sm font-semibold text-brand hover:underline">
            See all doctors
          </Link>
        </div>
        {featured.isPending ? (
          <DoctorGridSkeleton count={3} />
        ) : featured.isError ? (
          <ErrorState error={featured.error} onRetry={() => void featured.refetch()} />
        ) : (
          <Carousel doctors={featured.data} />
        )}
      </section>

      <Reviews />

      <section className="container-page py-4">
        <div className="grid grid-cols-1 items-center gap-6 rounded-3xl bg-band px-6 py-10 text-white sm:px-10 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">Are you a doctor? Join HealthBooker</h2>
            <p className="mt-2 max-w-xl text-white/80">
              Set your own hours, confirm visits in one tap, and write notes and prescriptions in one place.
            </p>
          </div>
          <Button asChild variant="accent" size="lg">
            <Link to="/for-doctors">See how it works</Link>
          </Button>
        </div>
      </section>

      <section
        className="container-page grid grid-cols-1 gap-6 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-12"
        aria-labelledby="faq-title"
      >
        <div>
          <h2 id="faq-title" className="text-2xl font-extrabold sm:text-3xl">
            Common questions
          </h2>
          <p className="mt-2 text-muted">
            Something else?{' '}
            <Link to="/contact" className="font-semibold text-brand underline underline-offset-4">
              Send us a message
            </Link>
          </p>
        </div>
        <FaqList items={FAQS.slice(0, 5)} />
      </section>
    </>
  );
}
