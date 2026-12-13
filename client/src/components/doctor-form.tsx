/** The professional details a doctor fills in when applying, and edits later. */
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CITIES,
  doctorApplicationSchema,
  doctorProfileSchema,
  LANGUAGES,
  MODE_LABELS,
  VISIT_MODES,
  type DoctorApplicationInput,
} from '@healthbooker/shared';
import { useState, type ComponentProps } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ChoiceChip, Field, Fieldset, Input, Select, Textarea } from '@/components/ui/form';
import { useSpecialties } from '@/lib/hooks';

type ListInputProps = Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string[];
  onChange: (value: string[]) => void;
};

/** A comma-separated text box that works with a list of strings. */
function ListInput({ value, onChange, ...props }: ListInputProps) {
  const [text, setText] = useState(value.join(', '));
  return (
    <Input
      {...props}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(
          e.target.value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        );
      }}
    />
  );
}

export const EMPTY_DOCTOR: DoctorApplicationInput = {
  specialtyId: '',
  registrationNo: '',
  qualifications: [],
  experienceYears: Number.NaN,
  fee: Number.NaN,
  languages: ['English'],
  bio: '',
  clinic: { name: '', address: '', city: '' as DoctorApplicationInput['clinic']['city'] },
  modes: ['clinic'],
};

interface Props {
  defaultValues: DoctorApplicationInput;
  /** The registration number is asked once, when applying. */
  withRegistration?: boolean;
  submitLabel: string;
  pending: boolean;
  onSubmit: (values: DoctorApplicationInput) => void;
}

export function DoctorForm({ defaultValues, withRegistration, submitLabel, pending, onSubmit }: Props) {
  const specialties = useSpecialties();
  const schema = withRegistration ? doctorApplicationSchema : doctorProfileSchema;
  const form = useForm<DoctorApplicationInput>({
    resolver: zodResolver(schema) as unknown as Resolver<DoctorApplicationInput>,
    defaultValues,
  });
  const { errors } = form.formState;

  // The select can only show its saved value once its options exist.
  if (!specialties.data) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Specialty" error={errors.specialtyId?.message}>
        <Select {...form.register('specialtyId')}>
          <option value="" disabled>
            Choose a specialty
          </option>
          {specialties.data.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      {withRegistration && (
        <Field label="Medical registration number" error={errors.registrationNo?.message}>
          <Input {...form.register('registrationNo')} />
        </Field>
      )}
      {/* Field wraps the input itself, not the Controller, so the label and errors reach it. */}
      <Controller
        control={form.control}
        name="qualifications"
        render={({ field }) => (
          <Field
            label="Qualifications"
            hint="Separate with commas."
            error={
              errors.qualifications?.message ??
              (errors.qualifications?.[0] ? 'Check each qualification' : undefined)
            }
          >
            <ListInput
              ref={field.ref}
              name={field.name}
              onBlur={field.onBlur}
              placeholder="MBBS, MD"
              value={field.value}
              onChange={field.onChange}
            />
          </Field>
        )}
      />
      <Field label="Years of experience" error={errors.experienceYears?.message}>
        <Input
          type="number"
          min={0}
          max={60}
          {...form.register('experienceYears', { valueAsNumber: true })}
        />
      </Field>
      <Field label="Consultation fee (₹)" error={errors.fee?.message}>
        <Input
          type="number"
          min={100}
          max={10000}
          step={50}
          {...form.register('fee', { valueAsNumber: true })}
        />
      </Field>

      <Fieldset legend="Visit types" error={errors.modes?.message} className="sm:col-span-2">
        <div className="flex flex-wrap gap-2">
          {VISIT_MODES.map((mode) => (
            <ChoiceChip key={mode} value={mode} {...form.register('modes')}>
              {MODE_LABELS[mode]}
            </ChoiceChip>
          ))}
        </div>
      </Fieldset>
      <Fieldset legend="Languages" error={errors.languages?.message} className="sm:col-span-2">
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((language) => (
            <ChoiceChip key={language} value={language} {...form.register('languages')}>
              {language}
            </ChoiceChip>
          ))}
        </div>
      </Fieldset>

      <Field label="Clinic name" error={errors.clinic?.name?.message}>
        <Input {...form.register('clinic.name')} />
      </Field>
      <Field label="City" error={errors.clinic?.city?.message}>
        <Select {...form.register('clinic.city')}>
          <option value="" disabled>
            Choose a city
          </option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </Field>
      <Field label="Clinic address" error={errors.clinic?.address?.message} className="sm:col-span-2">
        <Input autoComplete="street-address" {...form.register('clinic.address')} />
      </Field>
      <Field
        label="About you"
        hint="At least 40 characters. Patients read this before booking."
        error={errors.bio?.message}
        className="sm:col-span-2"
      >
        <Textarea className="min-h-32" {...form.register('bio')} />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
