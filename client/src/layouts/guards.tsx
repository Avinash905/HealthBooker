import type { Role } from '@healthbooker/shared';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';
import { PageLoader, Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/display';
import { homeFor, useAuth } from '@/lib/hooks';
import { safeNext } from '@/lib/utils';
import { Link } from 'react-router';

/** Shown where we have to know who is signed in and couldn't find out. */
export function SignInCheckFailed() {
  const { error, isFetching, refetch } = useAuth();
  if (isFetching) return <PageLoader />;
  return (
    <div className="container-page py-10">
      <ErrorState
        error={error ?? new Error('We couldn’t check whether you’re signed in.')}
        onRetry={() => void refetch()}
      />
    </div>
  );
}

export function RequireAuth() {
  const { user, isLoading, failed } = useAuth();
  const location = useLocation();
  if (isLoading) return <PageLoader />;
  if (failed) return <SignInCheckFailed />;
  const next = encodeURIComponent(location.pathname + location.search);
  if (!user) return <Navigate to={`/login?next=${next}`} replace />;
  if (!user.onboarded) return <Navigate to={`/welcome?next=${next}`} replace />;
  return <Outlet />;
}

export function RequireRole({ roles }: { roles: Role[] }) {
  const { user } = useAuth();
  if (user && !roles.includes(user.role)) return <NoAccess home={homeFor(user.role)} />;
  return <Outlet />;
}

function NoAccess({ home }: { home: string }) {
  return (
    <div className="py-16 text-center">
      <Seo title="No access" />
      <h1 className="text-2xl font-extrabold">You don’t have access to this page</h1>
      <p className="mt-2 text-muted">It belongs to a different kind of account.</p>
      <Button asChild className="mt-6">
        <Link to={home}>Go to your dashboard</Link>
      </Button>
    </div>
  );
}

/** Pages like sign-in that make no sense once you are signed in. */
export function GuestOnly() {
  const { user, isLoading } = useAuth();
  const [params] = useSearchParams();
  if (isLoading) return <PageLoader />;
  if (user) {
    const next = safeNext(params.get('next'));
    if (!user.onboarded)
      return <Navigate to={next ? `/welcome?next=${encodeURIComponent(next)}` : '/welcome'} replace />;
    return <Navigate to={next ?? homeFor(user.role)} replace />;
  }
  return <Outlet />;
}
