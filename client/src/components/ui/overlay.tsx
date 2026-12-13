/** Dialogs and menus. Radix handles focus trapping, Escape and returning focus. */
import { X } from 'lucide-react';
import { AlertDialog, Dialog, DropdownMenu } from 'radix-ui';
import { useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { focusPage } from '@/lib/focus';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Field, Textarea } from './form';

const backdrop = 'fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] data-[state=open]:animate-fade-in';
/** A bottom sheet on phones, a centred dialog on larger screens. */
const panel =
  'fixed z-50 flex max-h-[92dvh] w-full flex-col bg-surface shadow-pop outline-none ' +
  'inset-x-0 bottom-0 rounded-t-2xl data-[state=open]:animate-sheet-up ' +
  'sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:data-[state=open]:animate-fade-in';

/**
 * These dialogs are opened from state rather than a Radix trigger, so Radix has nothing to
 * return focus to. Remember what had it, and give it back on close.
 */
function useReturnFocus(first?: RefObject<HTMLElement | null>) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: (event: Event) => {
      opener.current = document.activeElement as HTMLElement | null;
      if (first?.current) {
        event.preventDefault();
        first.current.focus();
      }
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      // The button is gone if the action used it up (a cancelled visit has no Cancel button).
      if (opener.current?.isConnected) opener.current.focus();
      else focusPage();
    },
  };
}

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  /** What to focus on opening, instead of the close button. */
  initialFocus?: RefObject<HTMLElement | null>;
}

export function Modal(props: ModalProps) {
  const { open, onOpenChange, title, description, children, className, initialFocus } = props;
  const returnFocus = useReturnFocus(initialFocus);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={backdrop} />
        <Dialog.Content
          className={cn(panel, 'sm:max-w-lg', className)}
          {...returnFocus}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div>
              <Dialog.Title className="font-display text-lg font-bold">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-0.5 text-sm text-muted">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" className="-mt-1 -mr-2 rounded-full" aria-label="Close">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Ask for a short written reason, which is passed to `onConfirm`. */
  reason?: { label: string; placeholder: string };
  onConfirm: (reason: string) => Promise<unknown>;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, onOpenChange, title, description, confirmLabel, destructive, reason, onConfirm } = props;
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const returnFocus = useReturnFocus();

  const change = (next: boolean) => {
    if (!next) {
      setText('');
      setError('');
    }
    onOpenChange(next);
  };

  const confirm = async () => {
    if (reason && text.trim().length < 3) {
      setError('Please write a few words.');
      return;
    }
    setBusy(true);
    try {
      await onConfirm(text.trim());
      change(false);
    } catch {
      // The failed request has already shown its own message.
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog.Root open={open} onOpenChange={change}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={backdrop} />
        <AlertDialog.Content
          className={cn(panel, 'p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-md')}
          {...returnFocus}
        >
          <AlertDialog.Title className="font-display text-lg font-bold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-muted">
            {description}
          </AlertDialog.Description>
          {reason && (
            <Field label={reason.label} error={error || undefined} className="mt-4">
              <Textarea
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setError('');
                }}
                placeholder={reason.placeholder}
                maxLength={300}
              />
            </Field>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="outline">Go back</Button>
            </AlertDialog.Cancel>
            <Button variant={destructive ? 'danger' : 'primary'} loading={busy} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({ className, ...props }: ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="end"
        sideOffset={8}
        collisionPadding={8}
        className={cn(
          'z-50 min-w-52 rounded-card border bg-surface p-1.5 shadow-pop data-[state=open]:animate-rise',
          className,
        )}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

export function MenuItem({ className, ...props }: ComponentProps<typeof DropdownMenu.Item>) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-sunken [&_svg]:size-4 [&_svg]:text-muted',
        className,
      )}
      {...props}
    />
  );
}

export const MenuSeparator = () => <DropdownMenu.Separator className="my-1.5 h-px bg-line" />;
