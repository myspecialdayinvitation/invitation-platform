import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

/** Right-hand side panel built on native <dialog> (focus trap + Esc for free). */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!open && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="bg-surface text-ink shadow-pop m-0 ml-auto h-dvh max-h-dvh w-full max-w-md overflow-hidden border-0 p-0"
    >
      {open ? (
        <div className="flex h-full flex-col">
          <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
            <h2 id={titleId} className="truncate text-lg font-medium">
              {title}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-2 rounded-full"
              aria-label="Close panel"
              onClick={onClose}
            >
              <X className="size-4" />
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
          {footer ? (
            <div className="border-line bg-canvas flex flex-wrap justify-end gap-2 border-t px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
