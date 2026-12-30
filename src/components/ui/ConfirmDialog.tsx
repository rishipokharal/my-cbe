import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  variant = 'danger',
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="flex gap-3.5 items-start">
        <div
          className={
            variant === 'danger'
              ? 'shrink-0 w-9 h-9 rounded-xl bg-[var(--negative-soft)] text-[var(--negative)] flex items-center justify-center'
              : 'shrink-0 w-9 h-9 rounded-xl bg-[var(--amber-soft)] text-[var(--amber)] flex items-center justify-center'
          }
        >
          <AlertTriangle className="w-4.5 h-4.5" />
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed pt-1">
          {description}
        </p>
      </div>
      <div className="flex justify-end gap-2.5 mt-6">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={variant === 'danger' ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
