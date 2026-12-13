import { ChevronDown } from 'lucide-react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cloneElement, useId, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const control =
  'w-full rounded-field border border-field/70 bg-surface px-3 text-base text-ink placeholder:text-muted/80 sm:text-sm ' +
  'transition-colors hover:border-field focus-visible:border-brand disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted ' +
  'aria-invalid:border-bad';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-11', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea className={cn(control, 'min-h-24 resize-y py-2.5 leading-relaxed', className)} {...props} />
  );
}

export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative block', className)}>
      <select className={cn(control, 'h-11 appearance-none truncate pr-9')} {...props}>
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
    </span>
  );
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  hideLabel?: boolean;
  /** A single form control. It receives the id and ARIA attributes that tie it to the label. */
  children: ReactElement<Record<string, unknown>>;
}

export function Field({ label, error, hint, className, hideLabel, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className={cn('block text-sm font-medium', hideLabel && 'sr-only')}>
        {label}
      </label>
      {cloneElement(children, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          className={cn('text-sm', error ? 'font-medium text-bad' : 'text-muted')}
          role={error ? 'alert' : undefined}
        >
          {message}
        </p>
      )}
    </div>
  );
}

/** A labelled group of checkboxes or radio buttons. */
export function Fieldset({
  legend,
  error,
  className,
  children,
}: {
  legend: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className={cn('min-w-0 space-y-1.5', className)}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {children}
      {error && (
        <p className="text-sm font-medium text-bad" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** A pill that is really a checkbox or radio button, so it works with the keyboard. */
export function ChoiceChip({ className, children, ...props }: ComponentProps<'input'>) {
  return (
    <label
      className={cn(
        'inline-flex min-h-10 items-center gap-2 rounded-full border border-field/60 bg-surface px-4 py-1.5 text-sm font-medium select-none',
        'transition-colors hover:border-brand has-checked:border-brand has-checked:bg-soft has-checked:text-soft-ink',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand [&_svg]:size-4',
        className,
      )}
    >
      <input type="checkbox" className="sr-only" {...props} />
      {children}
    </label>
  );
}

export function Switch({
  label,
  className,
  ...props
}: ComponentProps<typeof SwitchPrimitive.Root> & { label: string }) {
  return (
    <SwitchPrimitive.Root
      aria-label={label}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full bg-field transition-colors data-[state=checked]:bg-brand disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5.5" />
    </SwitchPrimitive.Root>
  );
}
