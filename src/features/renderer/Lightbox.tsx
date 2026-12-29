import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useRenderer } from './context';

export interface LightboxImage {
  src: string;
  alt: string;
  caption: string;
  /** small variant for grids (full `src` is used in the lightbox) */
  thumb?: string;
  meta?: import('@/features/media/meta').MediaMeta;
}

/**
 * Accessible photo viewer: role=dialog + aria-modal, focus trap, Esc to close,
 * arrow keys / swipe / buttons to navigate, "n / total" counter.
 * Rendered into the renderer's overlay layer so fixed positioning is never
 * trapped by a transformed or blurred card.
 */
export function Lightbox({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: LightboxImage[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const { overlayEl, mode } = useRenderer();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const touchX = useRef<number | null>(null);
  const count = images.length;
  const img = images[index];

  const step = (d: number) => onIndex((index + d + count) % count);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    let restoreOverflow: string | null = null;
    if (mode === 'public') {
      restoreOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (restoreOverflow !== null) document.body.style.overflow = restoreOverflow;
      prev?.focus?.();
    };
  }, [mode]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'Tab') {
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  if (!img) return null;
  const node = (
    <div
      ref={dialogRef}
      className="inv-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onKeyDown={onKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        const end = e.changedTouches[0]?.clientX;
        if (start === null || end === undefined) return;
        const dx = end - start;
        if (Math.abs(dx) > 50 && count > 1) step(dx < 0 ? 1 : -1);
      }}
    >
      <button
        ref={closeRef}
        type="button"
        className="inv-lb-btn inv-lb-close"
        aria-label="Close photo viewer"
        onClick={onClose}
      >
        <X aria-hidden="true" />
      </button>
      {count > 1 && (
        <button
          type="button"
          className="inv-lb-btn inv-lb-prev"
          aria-label="Previous photo"
          onClick={() => step(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
      )}
      <figure className="inv-lb-figure">
        <img src={img.src} alt={img.alt} decoding="async" />
        <figcaption>
          {img.caption && <span className="inv-lb-caption">{img.caption}</span>}
          <span className="inv-lb-count" aria-live="polite">
            {index + 1} / {count}
          </span>
        </figcaption>
      </figure>
      {count > 1 && (
        <button
          type="button"
          className="inv-lb-btn inv-lb-next"
          aria-label="Next photo"
          onClick={() => step(1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      )}
    </div>
  );
  return overlayEl ? createPortal(node, overlayEl) : node;
}
