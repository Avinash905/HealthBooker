import { zodResolver } from '@hookform/resolvers/zod';
import {
  CITIES,
  GENDERS,
  istDateKey,
  profileSchema,
  type ProfileInput,
  type SessionUser,
  type UploadSignature,
} from '@healthbooker/shared';
import { useMutation } from '@tanstack/react-query';
import { Camera } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, PageHeader, Photo } from '@/components/ui/display';
import { ChoiceChip, Field, Input, Select } from '@/components/ui/form';
import { ConfirmDialog } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { useAuth, useConfig, useSetUser } from '@/lib/hooks';
import { useTheme, type ThemeChoice } from '@/lib/theme';

const MAX_PHOTO_MB = 4;

/** Uploads straight to Cloudinary with a signature from our server, then saves the new address. */
async function uploadPhoto(file: File) {
  const signed = await api.post<UploadSignature>('/me/avatar-signature');
  const body = new FormData();
  body.set('file', file);
  body.set('api_key', signed.apiKey);
  body.set('timestamp', String(signed.timestamp));
  body.set('folder', signed.folder);
  body.set('public_id', signed.publicId);
  body.set('signature', signed.signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, {
    method: 'POST',
    body,
  });
  if (!response.ok)
    throw new Error('The photo upload failed, so your current photo stays. Please try again.');
  const { secure_url: url } = (await response.json()) as { secure_url: string };
  return api.put<{ user: SessionUser }>('/me/avatar', { url });
}

function PhotoSection({ user }: { user: SessionUser }) {
  const setUser = useSetUser();
  const config = useConfig();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState('');
  const upload = useMutation({
    mutationFn: uploadPhoto,
    onSuccess: ({ user: updated }) => {
      setUser(updated);
      toast.success('Photo updated');
    },
  });
  const unavailable = user.isDemo
    ? 'Demo accounts keep their photo.'
    : config.data && !config.data.uploadsEnabled
      ? 'Photo uploads aren’t set up on this server, so your current photo stays.'
      : '';

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Photo src={user.avatarUrl} name={user.name} className="size-20 rounded-full" />
      <div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a new photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
              setProblem(`Choose a photo smaller than ${MAX_PHOTO_MB} MB.`);
              return;
            }
            setProblem('');
            upload.mutate(file);
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={Boolean(unavailable) || !config.data}
          loading={upload.isPending}
          onClick={() => input.current?.click()}
        >
          <Camera /> Change photo
        </Button>
        <p className="mt-1 text-sm text-muted" role={problem ? 'alert' : undefined}>
          {problem || unavailable || `JPG, PNG or WebP, up to ${MAX_PHOTO_MB} MB.`}
        </p>
      </div>
    </div>
  );
}

function ProfileForm({ user }: { user: SessionUser }) {
  const setUser = useSetUser();
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      city: user.city as ProfileInput['city'],
      gender: user.gender,
      dateOfBirth: user.dateOfBirth,
    },
  });
  const save = useMutation({
    mutationFn: (values: ProfileInput) => api.patch<{ user: SessionUser }>('/me', values),
    onSuccess: ({ user: updated }, values) => {
      setUser(updated);
      form.reset(values);
      toast.success('Profile saved');
    },
  });
  const { errors, isDirty } = form.formState;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
    >
      <Field label="First name" error={errors.firstName?.message}>
        <Input autoComplete="given-name" {...form.register('firstName')} />
      </Field>
      <Field label="Last name" error={errors.lastName?.message}>
        <Input autoComplete="family-name" {...form.register('lastName')} />
      </Field>
      <Field label="Email" hint="Comes from your Google account." className="sm:col-span-2">
        <Input value={user.email} readOnly disabled />
      </Field>
      <Field label="Mobile number" error={errors.phone?.message}>
        <Input type="tel" inputMode="numeric" autoComplete="tel" {...form.register('phone')} />
      </Field>
      <Field label="City" error={errors.city?.message}>
        <Select {...form.register('city')}>
          <option value="">Not set</option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </Field>
      <Field label="Gender" error={errors.gender?.message}>
        <Select {...form.register('gender')}>
          <option value="">Prefer not to say</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {g[0]!.toUpperCase() + g.slice(1)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Date of birth" error={errors.dateOfBirth?.message}>
        <Input type="date" max={istDateKey()} {...form.register('dateOfBirth')} />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" loading={save.isPending} disabled={!isDirty}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

const THEMES: [ThemeChoice, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'Match my device'],
];

export function SettingsPage() {
  const { user } = useAuth();
  const { choice, setTheme } = useTheme();
  const [deleting, setDeleting] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.delete('/me'),
    onSuccess: () => window.location.assign('/'),
  });
  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-4">
      <Seo title="Settings" />
      <PageHeader title="Settings" />
      <Card className="space-y-6 p-5">
        <h2 className="text-lg font-bold">Your details</h2>
        <PhotoSection user={user} />
        <ProfileForm key={user.id} user={user} />
        {user.role === 'doctor' && (
          <p className="text-sm text-muted">
            To change what patients see about your practice, edit your{' '}
            <Link to="/app/profile" className="font-semibold text-brand underline underline-offset-4">
              public profile
            </Link>
            .
          </p>
        )}
      </Card>

      <Card className="p-5">
        <fieldset>
          <legend className="mb-3 text-lg font-bold">Appearance</legend>
          <div className="flex flex-wrap gap-2">
            {THEMES.map(([value, label]) => (
              <ChoiceChip
                key={value}
                type="radio"
                name="theme"
                checked={choice === value}
                onChange={() => setTheme(value)}
              >
                {label}
              </ChoiceChip>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card className="p-5">
        <h2 className="text-lg font-bold">Delete account</h2>
        <p className="mt-1 text-sm text-muted">
          {user.isDemo
            ? 'This is a shared demo account, so it can’t be deleted.'
            : 'Removes your profile, appointments, reviews and notifications for good.'}
        </p>
        <Button variant="danger" className="mt-3" disabled={user.isDemo} onClick={() => setDeleting(true)}>
          Delete my account
        </Button>
      </Card>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete your account?"
        description="Your profile, appointments, reviews and notifications are removed for good. This can't be undone."
        confirmLabel="Delete account"
        destructive
        onConfirm={() => remove.mutateAsync()}
      />
    </div>
  );
}
