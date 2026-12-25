import { ConfirmationDialog, NumericStepper, ProgressRing } from '@/components/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

describe('UI primitives', () => {
  it('renders ProgressRing with accessible progressbar attributes', () => {
    render(<ProgressRing percent={75} label="Günlük ilerleme" />);
    const ring = screen.getByRole('progressbar', { name: 'Günlük ilerleme' });
    expect(ring).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('%75')).toBeInTheDocument();
  });

  it('handles ConfirmationDialog confirm and cancel callbacks', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Alışkanlığı sil?"
        description="Bu işlem geri alınamaz."
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
        destructive
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText('Alışkanlığı sil?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sil' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('increments NumericStepper by custom step', () => {
    const onChange = vi.fn();
    render(<NumericStepper label="Su" value={500} step={250} unit="ml" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Su artır' }));
    expect(onChange).toHaveBeenCalledWith(750);
  });
});
