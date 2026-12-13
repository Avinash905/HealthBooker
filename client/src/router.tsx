import type { ComponentType } from 'react';
import {
  createBrowserRouter,
  isRouteErrorResponse,
  Outlet,
  ScrollRestoration,
  useNavigation,
  useRouteError,
  type RouteObject,
} from 'react-router';
import { Toaster } from 'sonner';
import { PageLoader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { AppShell } from '@/layouts/app-shell';
import { BrowseLayout } from '@/layouts/browse-layout';
import { GuestOnly, RequireAuth, RequireRole } from '@/layouts/guards';
import { PublicLayout } from '@/layouts/public-layout';
import { useFocusOnNavigate, useRescueFocus } from '@/lib/focus';
import { useRecoverSignIn } from '@/lib/hooks';
import { useTheme } from '@/lib/theme';
import { HomePage } from '@/pages/public/home';

/** Loads a page's code only when it is first visited. */
function page<K extends string>(
  path: string,
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
): RouteObject {
  return { path, lazy: async () => ({ Component: (await load())[name] }) };
}

function Root() {
  const { isDark } = useTheme();
  const navigation = useNavigation();
  useFocusOnNavigate();
  useRescueFocus();
  useRecoverSignIn();
  return (
    <>
      {navigation.state === 'loading' && (
        <div
          className="fixed inset-x-0 top-0 z-[100] h-0.5 animate-pulse bg-coral"
          role="status"
          aria-label="Loading page"
        />
      )}
      <Outlet />
      <Toaster theme={isDark ? 'dark' : 'light'} position="top-center" richColors closeButton />
      <ScrollRestoration getKey={(location) => location.pathname} />
    </>
  );
}

function RouteError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center" role="alert">
      <h1 className="text-2xl font-extrabold">
        {missing ? 'Page not found' : 'Something broke on this page'}
      </h1>
      <p className="mt-2 max-w-md text-muted">
        {missing ? "That address doesn't match anything here." : 'Reloading usually fixes it.'}
      </p>
      <div className="mt-6 flex gap-2">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Button variant="outline" onClick={() => window.location.assign('/')}>
          Go home
        </Button>
      </div>
    </div>
  );
}

const publicPages: RouteObject[] = [
  { path: '/', Component: HomePage },
  page('/specialties', () => import('@/pages/public/specialties'), 'SpecialtiesPage'),
  page('/specialties/:slug', () => import('@/pages/public/specialties'), 'SpecialtyPage'),
  page('/symptoms', () => import('@/pages/public/symptoms'), 'SymptomsPage'),
  page('/for-doctors', () => import('@/pages/public/info'), 'ForDoctorsPage'),
  page('/about', () => import('@/pages/public/info'), 'AboutPage'),
  page('/faq', () => import('@/pages/public/info'), 'FaqPage'),
  page('/privacy', () => import('@/pages/public/info'), 'PrivacyPage'),
  page('/terms', () => import('@/pages/public/info'), 'TermsPage'),
  page('/contact', () => import('@/pages/public/contact'), 'ContactPage'),
  page('/welcome', () => import('@/pages/public/welcome'), 'WelcomePage'),
  { Component: GuestOnly, children: [page('/login', () => import('@/pages/public/login'), 'LoginPage')] },
  page('*', () => import('@/pages/public/info'), 'NotFoundPage'),
];

const browsePages: RouteObject[] = [
  page('/doctors', () => import('@/pages/public/doctors'), 'DoctorsPage'),
  page('/doctors/:slug', () => import('@/pages/public/doctor'), 'DoctorPage'),
];

const shared = (area: '/app' | '/admin'): RouteObject[] => [
  page(`${area}/notifications`, () => import('@/pages/app/notifications'), 'NotificationsPage'),
  page(`${area}/settings`, () => import('@/pages/app/settings'), 'SettingsPage'),
];

const signedInPages: RouteObject = {
  Component: RequireAuth,
  children: [
    {
      Component: AppShell,
      children: [
        {
          Component: () => <RequireRole roles={['patient', 'doctor']} />,
          children: [
            page('/app', () => import('@/pages/app/dashboard'), 'DashboardPage'),
            page('/app/appointments', () => import('@/pages/app/appointments'), 'AppointmentsPage'),
            page('/app/appointments/:id', () => import('@/pages/app/appointment'), 'AppointmentPage'),
            page('/app/favorites', () => import('@/pages/app/favorites'), 'FavoritesPage'),
            page('/app/apply', () => import('@/pages/app/apply'), 'ApplyPage'),
            ...shared('/app'),
          ],
        },
        {
          Component: () => <RequireRole roles={['doctor']} />,
          children: [
            page('/app/calendar', () => import('@/pages/app/doctor-calendar'), 'CalendarPage'),
            page('/app/availability', () => import('@/pages/app/doctor-availability'), 'AvailabilityPage'),
            page('/app/patients', () => import('@/pages/app/doctor-patients'), 'PatientsPage'),
            page('/app/profile', () => import('@/pages/app/doctor-profile'), 'DoctorProfilePage'),
            page('/app/reviews', () => import('@/pages/app/doctor-reviews'), 'DoctorReviewsPage'),
          ],
        },
        {
          Component: () => <RequireRole roles={['admin']} />,
          children: [
            page('/admin', () => import('@/pages/admin/overview'), 'OverviewPage'),
            page('/admin/users', () => import('@/pages/admin/users'), 'UsersPage'),
            page('/admin/doctors', () => import('@/pages/admin/doctors'), 'AdminDoctorsPage'),
            page('/admin/applications', () => import('@/pages/admin/applications'), 'ApplicationsPage'),
            page('/admin/appointments', () => import('@/pages/admin/appointments'), 'AdminAppointmentsPage'),
            page('/admin/appointments/:id', () => import('@/pages/app/appointment'), 'AppointmentPage'),
            page('/admin/specialties', () => import('@/pages/admin/specialties'), 'AdminSpecialtiesPage'),
            page('/admin/reviews', () => import('@/pages/admin/reviews'), 'AdminReviewsPage'),
            page('/admin/messages', () => import('@/pages/admin/messages'), 'MessagesPage'),
            page('/admin/audit-log', () => import('@/pages/admin/audit-log'), 'AuditLogPage'),
            ...shared('/admin'),
          ],
        },
      ],
    },
  ],
};

// The UI kit page exists only in development builds.
const devPages: RouteObject[] = import.meta.env.DEV
  ? [page('/dev/ui', () => import('@/pages/dev-ui'), 'DevUiPage')]
  : [];

export const router = createBrowserRouter([
  {
    Component: Root,
    ErrorBoundary: RouteError,
    HydrateFallback: PageLoader,
    children: [
      { Component: PublicLayout, children: [...publicPages, ...devPages] },
      { Component: BrowseLayout, children: browsePages },
      signedInPages,
    ],
  },
]);
