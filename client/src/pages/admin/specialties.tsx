import { zodResolver } from '@hookform/resolvers/zod';
import {
  SPECIALTY_ICONS,
  specialtySchema,
  type SpecialtyDto,
  type SpecialtyInput,
} from '@healthbooker/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { SpecialtyIcon } from '@/components/brand';
import { Seo } from '@/components/common';
import { Button } from '@/components/ui/button';
import { ErrorState, ListSkeleton, PageHeader } from '@/components/ui/display';
import { Field, Fieldset, Input, Textarea } from '@/components/ui/form';
import { ConfirmDialog, Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { useSpecialties } from '@/lib/hooks';
import { cn } from '@/lib/utils';

function SpecialtyForm({ specialty, onDone }: { specialty: SpecialtyDto | null; onDone: () => void }) {
  const client = useQueryClient();
  const form = useForm<SpecialtyInput>({
    resolver: zodResolver(specialtySchema),
    defaultValues: specialty
      ? { name: specialty.name, icon: specialty.icon, description: specialty.description }
      : { name: '', icon: 'stethoscope', description: '' },
  });
  const save = useMutation({
    mutationFn: (values: SpecialtyInput) =>
      specialty
        ? api.patch(`/admin/specialties/${specialty.id}`, values)
        : api.post('/admin/specialties', values),
    onSuccess: () => {
      toast.success(specialty ? 'Specialty updated' : 'Specialty added');
      void client.invalidateQueries({ queryKey: ['public'] });
      onDone();
    },
  });
  const { errors } = form.formState;
  const icon = form.watch('icon');

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4">
      <Field label="Name" error={errors.name?.message}>
        <Input {...form.register('name')} />
      </Field>
      <Field
        label="Description"
        error={errors.description?.message}
        hint="One or two sentences patients will read."
      >
        <Textarea {...form.register('description')} />
      </Field>
      <Fieldset legend="Icon" error={errors.icon?.message}>
        <div className="flex flex-wrap gap-2">
          {SPECIALTY_ICONS.map((name) => (
            <label
              key={name}
              className={cn(
                'flex size-11 cursor-pointer items-center justify-center rounded-field border has-focus-visible:outline-2 has-focus-visible:outline-brand',
                icon === name ? 'border-brand bg-soft text-soft-ink' : 'border-field/50 hover:border-brand',
              )}
            >
              <input type="radio" value={name} className="sr-only" {...form.register('icon')} />
              <SpecialtyIcon name={name} className="size-5" />
              <span className="sr-only">{name}</span>
            </label>
          ))}
        </div>
      </Fieldset>
      <Button type="submit" className="w-full" loading={save.isPending}>
        {specialty ? 'Save changes' : 'Add specialty'}
      </Button>
    </form>
  );
}

export function AdminSpecialtiesPage() {
  const client = useQueryClient();
  const specialties = useSpecialties();
  const [editing, setEditing] = useState<SpecialtyDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SpecialtyDto | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/specialties/${id}`),
    onSuccess: () => toast.success('Specialty deleted'),
    onSettled: () => client.invalidateQueries({ queryKey: ['public'] }),
  });

  return (
    <>
      <Seo title="Specialties" />
      <PageHeader
        title="Specialties"
        description="Doctors pick from this list when they apply."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Add specialty
          </Button>
        }
      />
      {specialties.isPending ? (
        <ListSkeleton rows={6} />
      ) : specialties.isError ? (
        <ErrorState error={specialties.error} onRetry={() => void specialties.refetch()} />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {specialties.data.map((s) => (
            <li key={s.id} className="card flex items-start gap-3 p-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-card bg-soft text-soft-ink">
                <SpecialtyIcon name={s.icon} className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{s.name}</p>
                <p className="line-clamp-2 text-sm text-muted">{s.description}</p>
                <p className="mt-1 text-sm font-semibold">{plural(s.doctorCount, 'doctor')}</p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${s.name}`}
                  onClick={() => setEditing(s)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${s.name}`}
                  onClick={() => setDeleting(s)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <Modal
          open
          onOpenChange={() => setEditing(null)}
          title={editing === 'new' ? 'Add a specialty' : `Edit ${editing.name}`}
        >
          <SpecialtyForm specialty={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={() => setDeleting(null)}
          destructive
          title={`Delete ${deleting.name}?`}
          description={
            deleting.doctorCount
              ? `${plural(deleting.doctorCount, 'doctor')} are listed here, so the server will refuse. Move them first.`
              : 'This can’t be undone.'
          }
          confirmLabel="Delete specialty"
          onConfirm={() => remove.mutateAsync(deleting.id)}
        />
      )}
    </>
  );
}
