import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Drawer } from 'vaul';
import { IconButton } from './Button';

function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false,
  );

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpoint]);

  return isMobile;
}

interface SheetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  preventClose?: boolean;
  children: ReactNode;
}

export function SheetModal({
  open,
  onOpenChange,
  title,
  description,
  preventClose = false,
  children,
}: SheetModalProps) {
  const isMobile = useIsMobile();
  const handleOpenChange = (next: boolean) => {
    if (!next && preventClose) return;
    onOpenChange(next);
  };

  if (isMobile) {
    return (
      <Drawer.Root open={open} onOpenChange={handleOpenChange} dismissible={!preventClose}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[2px]" />
          <Drawer.Content className="glass-surface fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-[var(--radius-xl)] border-t border-[var(--border-glass)] bg-[var(--surface-elevated)] px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3 outline-none">
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[var(--border-strong)]" />
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <Drawer.Title className="text-[18px] font-semibold text-[var(--text-primary)]">
                  {title}
                </Drawer.Title>
                {description && (
                  <Drawer.Description className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                    {description}
                  </Drawer.Description>
                )}
              </div>
              <IconButton
                label="Kapat"
                disabled={preventClose}
                onClick={() => handleOpenChange(false)}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </IconButton>
            </div>
            <div className="overflow-y-auto">{children}</div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[2px]" />
        <Dialog.Content
          onEscapeKeyDown={(e) => {
            if (preventClose) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (preventClose) e.preventDefault();
          }}
          className="glass-surface dialog-content fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[92vw] max-w-[480px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-xl)] border border-[var(--border-glass)] bg-[var(--surface-elevated)] p-6 shadow-[var(--shadow-float)] outline-none"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-[18px] font-semibold text-[var(--text-primary)]">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-[13px] text-[var(--text-secondary)]">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <IconButton
              label="Kapat"
              disabled={preventClose}
              onClick={() => handleOpenChange(false)}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </IconButton>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
