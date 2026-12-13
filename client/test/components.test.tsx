import { APPOINTMENT_STATUSES, STATUS_LABELS } from '@healthbooker/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Photo, StatusPill } from '@/components/ui/display';
import { ConfirmDialog } from '@/components/ui/overlay';
import { Field, Input } from '@/components/ui/form';

describe('StatusPill', () => {
  it('shows a readable label for every status', () => {
    render(
      <>
        {APPOINTMENT_STATUSES.map((status) => (
          <StatusPill key={status} status={status} />
        ))}
      </>,
    );
    for (const status of APPOINTMENT_STATUSES)
      expect(screen.getByText(STATUS_LABELS[status])).toBeInTheDocument();
  });
});

describe('Photo', () => {
  it('falls back to initials when the image fails to load', () => {
    render(<Photo src="https://example.com/missing.jpg" name="Dr. Ananya Rao" />);
    fireEvent.error(screen.getByRole('img', { name: 'Dr. Ananya Rao' }));
    expect(screen.getByText('AR')).toBeInTheDocument();
  });

  it('uses initials straight away when there is no photo', () => {
    render(<Photo src="" name="Aarav Sharma" />);
    expect(screen.getByRole('img', { name: 'Aarav Sharma' })).toHaveTextContent('AS');
  });
});

describe('Field', () => {
  it('ties the label, hint and error to the input', () => {
    render(
      <Field label="Email" error="Enter a valid email">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email');
  });
});

describe('ConfirmDialog', () => {
  it('asks for a reason before it confirms', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Cancel this appointment?"
        description="They will be told."
        confirmLabel="Cancel appointment"
        reason={{ label: 'Reason', placeholder: 'Why?' }}
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Please write a few words.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Reason'), 'Work came up');
    await user.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('Work came up'));
  });
});
