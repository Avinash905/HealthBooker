import type { DoctorCardDto } from '@healthbooker/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Seo } from '@/components/common';
import { DoctorCard, DoctorGridSkeleton } from '@/components/doctor-card';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/hooks';

export function FavoritesPage() {
  const { user } = useAuth();
  const favorites = useQuery({
    queryKey: ['favorites'],
    queryFn: async () => (await api.get<{ items: DoctorCardDto[] }>('/me/favorites')).items,
  });
  // Un-saving a doctor removes the card straight away.
  const items = favorites.data?.filter((d) => user?.favorites.includes(d.id)) ?? [];

  return (
    <>
      <Seo title="Favorites" />
      <PageHeader title="Favorite doctors" description="Doctors you’ve saved, so booking again is quick." />
      <h2 className="sr-only">Saved</h2>
      {favorites.isPending ? (
        <DoctorGridSkeleton count={3} />
      ) : favorites.isError ? (
        <ErrorState error={favorites.error} onRetry={() => void favorites.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          art="heart"
          title="No favorites yet"
          action={
            <Button asChild>
              <Link to="/doctors">Find doctors</Link>
            </Button>
          }
        >
          Tap the heart on any doctor to save them here.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Saved doctors">
          {items.map((doctor) => (
            <li key={doctor.id} className="grid grid-cols-1">
              <DoctorCard doctor={doctor} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
