import { zodResolver } from '@hookform/resolvers/zod';
import { contactSchema, type ContactInput } from '@healthbooker/shared';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/hooks';

export function ContactPage() {
  const { user } = useAuth();
  const form = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', subject: '', message: '' },
    values: user ? { name: user.name, email: user.email, subject: '', message: '' } : undefined,
    resetOptions: { keepDirtyValues: true },
  });
  const send = useMutation({ mutationFn: (values: ContactInput) => api.post('/contact', values) });
  const { errors } = form.formState;

  return (
    <div className="container-page grid grid-cols-1 gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Seo title="Contact" description="Send a message to the HealthBooker team." />
      <div>
        <h1 className="text-3xl font-extrabold">Get in touch</h1>
        <p className="mt-3 max-w-md text-muted">
          Questions, bugs or ideas are welcome. Messages go to the site admin’s inbox. Please don’t include
          medical details, and call 112 if it’s an emergency.
        </p>
      </div>
      {send.isSuccess ? (
        <div className="card p-8 text-center" role="status">
          <CircleCheck className="mx-auto size-12 text-brand" aria-hidden />
          <h2 className="mt-3 text-lg font-bold">Message sent</h2>
          <p className="mt-1 text-muted">Thanks for writing.</p>
          <Button
            variant="outline"
            className="mt-5"
            onClick={() => {
              send.reset();
              form.reset();
            }}
          >
            Send another
          </Button>
        </div>
      ) : (
        <form
          className="card grid grid-cols-1 gap-4 p-5 sm:grid-cols-2"
          noValidate
          onSubmit={form.handleSubmit((v) => send.mutate(v))}
        >
          <Field label="Your name" error={errors.name?.message}>
            <Input autoComplete="name" {...form.register('name')} />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...form.register('email')} />
          </Field>
          <Field label="Subject" error={errors.subject?.message} className="sm:col-span-2">
            <Input {...form.register('subject')} />
          </Field>
          <Field label="Message" error={errors.message?.message} className="sm:col-span-2">
            <Textarea className="min-h-36" {...form.register('message')} />
          </Field>
          {send.isError && (
            <p className="text-sm font-medium text-bad sm:col-span-2" role="alert">
              {send.error.message}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" loading={send.isPending}>
              Send message
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
