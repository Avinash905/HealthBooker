import { zodResolver } from '@hookform/resolvers/zod';
import { CITIES, onboardingSchema, type SessionUser } from '@healthbooker/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { PageLoader, Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { SignInCheckFailed } from '@/layouts/guards';
import { api } from '@/lib/api';
import { homeFor, useAuth, useSetUser } from '@/lib/hooks';
import { safeNext } from '@/lib/utils';

/** Asked once, after the first Google sign-in. */
export function WelcomePage() {
  const { user, isLoading, failed } = useAuth();
  const setUser = useSetUser();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const form = useForm<z.input<typeof onboardingSchema>, unknown, z.output<typeof onboardingSchema>>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { phone: '' },
  });
  const save = useMutation({
    mutationFn: (values: z.output<typeof onboardingSchema>) =>
      api.post<{ user: SessionUser }>('/auth/onboarding', values),
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      void navigate(safeNext(params.get('next')) ?? homeFor(updated.role), { replace: true });
    },
  });

  if (isLoading) return <PageLoader />;
  if (failed) return <SignInCheckFailed />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.onboarded && !save.isSuccess) return <Navigate to={homeFor(user.role)} replace />;
  const { errors } = form.formState;

  return (
    <div className="container-page max-w-md py-12">
      <Seo title="Finish setting up" noindex />
      <h1 className="text-2xl font-extrabold">Welcome, {user.firstName}</h1>
      <p className="mt-2 text-muted">
        Two quick details, both needed, so doctors can reach you about your visit.
      </p>
      <form
        className="card mt-6 space-y-4 p-5"
        noValidate
        onSubmit={form.handleSubmit((v) => save.mutate(v))}
      >
        <Field
          label="Mobile number"
          error={errors.phone?.message}
          hint="10 digits. Doctors you book and HealthBooker’s admins can see it."
        >
          <Input type="tel" inputMode="numeric" autoComplete="tel" required {...form.register('phone')} />
        </Field>
        <Field label="City" error={errors.city?.message}>
          <Select {...form.register('city')} defaultValue="" required>
            <option value="" disabled>
              Choose your city
            </option>
            {CITIES.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </Select>
        </Field>
        <Button type="submit" className="w-full" loading={save.isPending}>
          Continue
        </Button>
      </form>
    </div>
  );
}
