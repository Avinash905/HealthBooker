import type { DoctorCardDto, Paginated, Role, SessionUser } from '@healthbooker/shared';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldCheck, Stethoscope, UserRound, type LucideIcon } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { SlotChip } from '@/components/doctor-card';
import { Button } from '@/components/ui/button';
import { Photo } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useConfig, useSetUser } from '@/lib/hooks';
import { useTheme } from '@/lib/theme';

const DEMOS: { role: Role; label: string; text: string; icon: LucideIcon }[] = [
  { role: 'patient', label: 'Patient', text: 'Book and manage visits', icon: UserRound },
  { role: 'doctor', label: 'Doctor', text: 'Run a schedule', icon: Stethoscope },
  { role: 'admin', label: 'Admin', text: 'Oversee the platform', icon: ShieldCheck },
];

function Showcase() {
  const doctors = useQuery({
    queryKey: ['public', 'doctors', 'featured'],
    queryFn: async () => (await api.get<Paginated<DoctorCardDto>>('/doctors?featured=true&limit=9')).items,
  });
  return (
    <div className="hidden flex-col justify-center gap-8 rounded-3xl bg-band p-10 text-white lg:flex">
      <p className="max-w-sm font-display text-3xl leading-tight font-extrabold">
        Your next appointment is a minute away
      </p>
      <ul className="space-y-3">
        {doctors.data?.slice(0, 3).map((doctor, i) => (
          <li
            key={doctor.id}
            className="flex w-fit max-w-full items-center gap-3 rounded-2xl bg-surface p-3 pr-5 text-ink shadow-pop"
            style={{ marginLeft: `${i * 1.75}rem` }}
          >
            <Photo src={doctor.avatarUrl} name={doctor.name} className="size-14" />
            <div className="min-w-0">
              <p className="truncate font-bold">{doctor.name}</p>
              <p className="mb-1 truncate text-sm text-muted">{doctor.specialty.name}</p>
              <SlotChip start={doctor.nextSlot} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LoginPage() {
  const config = useConfig();
  const setUser = useSetUser();
  const { isDark } = useTheme();
  const [params] = useSearchParams();
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  // Needs a client id in the browser and on the server.
  const googleReady = Boolean(clientId && config.data?.googleEnabled);

  // Once the user is set, the guest-only route moves them on to where they were going.
  const google = useMutation({
    mutationFn: (credential: string) => api.post<{ user: SessionUser }>('/auth/google', { credential }),
    onSuccess: ({ user }) => setUser(user),
  });
  const demo = useMutation({
    mutationFn: (role: Role) => api.post<{ user: SessionUser }>('/auth/demo', { role }),
    onSuccess: ({ user }) => setUser(user),
  });

  return (
    <div className="container-page grid grid-cols-1 gap-8 py-8 lg:min-h-[36rem] lg:grid-cols-2 lg:py-12">
      <Seo
        title="Log in"
        noindex
        description="Log in with Google, or try a demo account without signing up."
      />
      <div className="mx-auto flex w-full max-w-md flex-col justify-center">
        <h1 className="text-3xl font-extrabold">Log in to HealthBooker</h1>
        <p className="mt-2 text-muted">
          {params.get('next')
            ? 'Sign in to continue where you left off.'
            : 'New here? Signing in creates your account.'}
        </p>

        {googleReady && (
          // Google's frame is light-only: on a dark page the browser paints it white unless this box is light too.
          // It also loads below Google's placeholder button, so lay it on top or two buttons flash.
          <div className="mt-6 min-h-11 scheme-light [&_iframe]:absolute!" data-testid="google-sign-in">
            <GoogleOAuthProvider clientId={clientId!}>
              <GoogleLogin
                text="continue_with"
                size="large"
                shape="pill"
                width="320"
                theme={isDark ? 'filled_black' : 'outline'}
                onSuccess={({ credential }) => credential && google.mutate(credential)}
                onError={() => toast.error('Google sign-in failed. Please try again.')}
              />
            </GoogleOAuthProvider>
          </div>
        )}

        <section className={googleReady ? 'mt-7 border-t pt-6' : 'mt-6'} aria-labelledby="demo-title">
          <h2 id="demo-title" className="text-lg font-bold">
            Try a demo
          </h2>
          <p className="mt-1 text-sm text-muted">One click, no sign-up. The data is made up.</p>
          <div className="mt-4 grid gap-2.5">
            {DEMOS.map(({ role, label, text, icon: Icon }) => (
              <Button
                key={role}
                variant="outline"
                className="h-auto justify-start gap-4 py-3 text-left whitespace-normal"
                loading={demo.isPending && demo.variables === role}
                disabled={demo.isPending}
                onClick={() => demo.mutate(role)}
              >
                <Icon className="size-6! text-brand" aria-hidden />
                <span>
                  <span className="block text-base">Continue as {label.toLowerCase()}</span>
                  <span className="block font-normal text-muted">{text}</span>
                </span>
              </Button>
            ))}
          </div>
        </section>

        {config.data && !googleReady && (
          <p className="mt-5 text-sm text-muted">
            Google sign-in isn’t set up on this server, so use a demo account.
          </p>
        )}
      </div>
      <Showcase />
    </div>
  );
}
