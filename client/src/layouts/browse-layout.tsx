import { PageLoader } from '@/components/common';
import { AppShell } from '@/layouts/app-shell';
import { PublicLayout } from '@/layouts/public-layout';
import { useAuth } from '@/lib/hooks';

/** Finding and booking a doctor: signed-in people keep their sidebar, visitors get the public header. */
export function BrowseLayout() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <PageLoader />;
  return user?.onboarded ? <AppShell /> : <PublicLayout />;
}
