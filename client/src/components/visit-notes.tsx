import { zodResolver } from '@hookform/resolvers/zod';
import { notesSchema, type AppointmentDto, type NotesInput } from '@healthbooker/shared';
import { useMutation } from '@tanstack/react-query';
import { Download, Pencil, Pill, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/display';
import { Field, Input, Textarea } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useRefreshAppointments } from '@/lib/appointments';
import { fitsPdfFonts } from '@/lib/pdf-text';

const EMPTY_ITEM = { medicine: '', dosage: '', frequency: '', duration: '', instructions: '' };

function NotesForm({ appointment, onDone }: { appointment: AppointmentDto; onDone: () => void }) {
  const refresh = useRefreshAppointments();
  const form = useForm<NotesInput>({
    resolver: zodResolver(notesSchema),
    defaultValues: { notes: appointment.notes, prescription: appointment.prescription },
  });
  const items = useFieldArray({ control: form.control, name: 'prescription' });
  const save = useMutation({
    mutationFn: (values: NotesInput) => api.put(`/appointments/${appointment.id}/notes`, values),
    onSuccess: () => {
      toast.success('Notes saved. Your patient can see them now.');
      refresh();
      onDone();
    },
  });
  const { errors } = form.formState;

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))} className="mt-4 space-y-5">
      <Field label="Visit notes" error={errors.notes?.message}>
        <Textarea
          className="min-h-32"
          placeholder="What you found and what the patient should do next"
          {...form.register('notes')}
        />
      </Field>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">Prescription</legend>
        {items.fields.map((field, i) => (
          <div key={field.id} className="grid grid-cols-1 gap-3 rounded-card bg-sunken p-3 sm:grid-cols-2">
            <Field label="Medicine" error={errors.prescription?.[i]?.medicine?.message}>
              <Input {...form.register(`prescription.${i}.medicine`)} />
            </Field>
            <Field label="Dosage" error={errors.prescription?.[i]?.dosage?.message}>
              <Input placeholder="500 mg" {...form.register(`prescription.${i}.dosage`)} />
            </Field>
            <Field label="How often" error={errors.prescription?.[i]?.frequency?.message}>
              <Input placeholder="Twice a day" {...form.register(`prescription.${i}.frequency`)} />
            </Field>
            <Field label="For how long" error={errors.prescription?.[i]?.duration?.message}>
              <Input placeholder="5 days" {...form.register(`prescription.${i}.duration`)} />
            </Field>
            <Field
              label="Instructions (optional)"
              error={errors.prescription?.[i]?.instructions?.message}
              className="sm:col-span-2"
            >
              <Input placeholder="After food" {...form.register(`prescription.${i}.instructions`)} />
            </Field>
            <Button
              variant="link"
              size="inline"
              className="justify-self-start text-bad"
              onClick={() => items.remove(i)}
            >
              <Trash2 /> Remove medicine {i + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() => items.append(EMPTY_ITEM)}
          disabled={items.fields.length >= 20}
        >
          <Plus /> Add medicine
        </Button>
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending}>
          Save notes
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Discard changes
        </Button>
      </div>
    </form>
  );
}

/** What the doctor wrote after the visit. Editable by the doctor, readable by the patient. */
export function VisitNotes({ appointment }: { appointment: AppointmentDto }) {
  const [editing, setEditing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { notes, prescription } = appointment;
  const canEdit = appointment.actions.canEditNotes;
  const empty = !notes && prescription.length === 0;
  // Admins never receive notes, and a patient sees nothing until there is something to read.
  if (appointment.viewer === 'admin' || (empty && !canEdit)) return null;

  const download = async () => {
    // Other scripts go through the browser, which has the fonts for them.
    if (!fitsPdfFonts(appointment)) {
      toast.info('Choose “Save as PDF” in the print window.');
      window.print();
      return;
    }
    setDownloading(true);
    try {
      // The PDF library is large, so it only loads when someone asks for a file.
      const { downloadPrescription } = await import('@/components/prescription-pdf');
      await downloadPrescription(appointment);
    } catch {
      toast.error("Couldn't create the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">Notes and prescription</h2>
        <div className="flex gap-2">
          {!empty && !editing && (
            <Button size="sm" variant="outline" loading={downloading} onClick={() => void download()}>
              <Download /> Download PDF
            </Button>
          )}
          {canEdit && !editing && (
            <Button size="sm" onClick={() => setEditing(true)}>
              <Pencil /> {empty ? 'Write notes' : 'Edit'}
            </Button>
          )}
        </div>
      </div>
      {editing ? (
        <NotesForm appointment={appointment} onDone={() => setEditing(false)} />
      ) : empty ? (
        <p className="mt-2 text-sm text-muted">Nothing written yet.</p>
      ) : (
        <>
          {notes && <p className="mt-3 max-w-prose leading-relaxed whitespace-pre-line">{notes}</p>}
          {prescription.length > 0 && (
            <ul className="mt-4 divide-y rounded-card border">
              {prescription.map((item, i) => (
                <li key={i} className="flex gap-3 p-3">
                  <Pill className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
                  <div>
                    <p className="font-semibold">
                      {item.medicine}, {item.dosage}
                    </p>
                    <p className="text-sm text-muted">
                      {item.frequency} for {item.duration}
                      {item.instructions && `. ${item.instructions}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
