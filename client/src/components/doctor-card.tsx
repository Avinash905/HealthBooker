import type { DoctorCardDto, SessionUser } from '@healthbooker/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart, MapPin, Video } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Photo, Rating, Skeleton } from '@/components/ui/display';
import { api } from '@/lib/api';
import { formatDay, formatFee, formatTime } from '@/lib/format';
import { useAuth } from '@/lib/hooks';
import { cn } from '@/lib/utils';

/** The next open time, shown the same way everywhere a doctor appears. */
export function SlotChip({ start, className }: { start: string | null; className?: string }) {
  if (!start) {
    return <Badge className={cn('px-3 py-1', className)}>No open times this week</Badge>;
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-brand/30 bg-soft px-3 py-1 text-xs font-semibold whitespace-nowrap text-soft-ink',
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-brand" aria-hidden />
      <span>
        <span className="sr-only">Next open time: </span>
        {formatDay(start)}, {formatTime(start)}
      </span>
    </span>
  );
}

export function FavoriteButton({
  doctorId,
  name,
  className,
}: {
  doctorId: string;
  name: string;
  className?: string;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const saved = user?.favorites.includes(doctorId) ?? false;

  const toggle = useMutation({
    mutationFn: (next: boolean) =>
      next ? api.put(`/me/favorites/${doctorId}`) : api.delete(`/me/favorites/${doctorId}`),
    onMutate: (next) => {
      const previous = client.getQueryData<SessionUser | null>(['me']);
      if (previous) {
        const favorites = next
          ? [...previous.favorites, doctorId]
          : previous.favorites.filter((id) => id !== doctorId);
        client.setQueryData(['me'], { ...previous, favorites });
      }
      return previous;
    },
    onError: (_error, _next, previous) => client.setQueryData(['me'], previous),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['favorites'] });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (user?.role === 'admin') return null;
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn('rounded-full', className)}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from favorites` : `Save ${name} to favorites`}
      onClick={() => {
        if (!user) void navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
        else toggle.mutate(!saved);
      }}
    >
      <Heart className={cn('size-5!', saved ? 'fill-coral text-coral' : 'text-muted')} />
    </Button>
  );
}

export function DoctorCard({ doctor }: { doctor: DoctorCardDto }) {
  return (
    <article className="card group @container relative flex min-w-0 flex-col p-4 transition-colors hover:border-brand/50">
      {/* Sized by the card, not the screen: in a narrow column the photo sits above the text. */}
      <div className="flex flex-col gap-3 @min-[17rem]:flex-row @min-[17rem]:gap-4">
        <Photo src={doctor.avatarUrl} name={doctor.name} className="size-20" />
        <div className="min-w-0 wrap-break-word @min-[17rem]:flex-1">
          <h3 className="text-base leading-snug font-bold @min-[17rem]:pr-9">
            {/* The link stretches over the whole card. */}
            <Link to={`/doctors/${doctor.slug}`} className="after:absolute after:inset-0 after:rounded-card">
              {doctor.name}
            </Link>
          </h3>
          <p className="text-sm font-semibold text-brand">{doctor.specialty.name}</p>
          <p className="text-sm text-muted">{doctor.qualifications.join(', ')}</p>
          <Rating value={doctor.ratingAvg} count={doctor.ratingCount} className="mt-1" />
        </div>
      </div>
      <FavoriteButton doctorId={doctor.id} name={doctor.name} className="absolute top-2.5 right-2.5 z-10" />
      <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
        <dt className="sr-only">Clinic</dt>
        <dd className="flex min-w-0 items-start gap-1.5 text-muted">
          <MapPin className="mt-1 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 wrap-break-word">
            {doctor.clinic.name}, {doctor.clinic.city}
          </span>
        </dd>
        <dt className="sr-only">Fee</dt>
        <dd className="text-right font-bold">{formatFee(doctor.fee)}</dd>
        <dt className="sr-only">Experience</dt>
        <dd className="text-muted">{doctor.experienceYears} years’ experience</dd>
        {doctor.modes.includes('video') && (
          <>
            <dt className="sr-only">Video visits</dt>
            <dd className="flex items-center justify-end gap-1 text-muted">
              <Video className="size-3.5" aria-hidden /> Video
            </dd>
          </>
        )}
      </dl>
      <div className="mt-auto pt-3">
        <SlotChip start={doctor.nextSlot} />
      </div>
    </article>
  );
}

export function DoctorGridSkeleton({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div
      className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3', className)}
      role="status"
      aria-label="Loading doctors"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card p-4">
          <div className="flex gap-4">
            <Skeleton className="size-20" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
          <Skeleton className="mt-4 h-10 w-full" />
        </div>
      ))}
    </div>
  );
}
