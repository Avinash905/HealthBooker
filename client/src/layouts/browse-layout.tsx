import { useState } from 'react';
import { useLocation } from 'react-router';
import { PageLoader } from '@/components/common';
import { AppShell } from '@/layouts/app-shell';
import { PublicLayout } from '@/layouts/public-layout';
import { useAuth } from '@/lib/hooks';

/** Finding and booking a doctor: signed-in people keep their sidebar, visitors get the public header. */
export function BrowseLayout() {
  const { user, isLoading, failed } = useAuth();
  const { pathname } = useLocation();
  // A page that opened without an answer keeps the public layout when the answer arrives, because
  // swapping layouts would rebuild it under the visitor's hands. The sidebar comes with the next page.
  const [openedBlind, setOpenedBlind] = useState<string | null>(null);
  const blind = failed || openedBlind === pathname ? pathname : null;
  if (blind !== openedBlind) setOpenedBlind(blind);
  if (isLoading) return <PageLoader />;
  return user?.onboarded && !blind ? <AppShell /> : <PublicLayout />;
}
