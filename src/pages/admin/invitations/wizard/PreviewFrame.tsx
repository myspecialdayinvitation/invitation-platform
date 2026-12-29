import { useEffect, useRef, useState } from 'react';
import { Monitor, RotateCcw, Smartphone, Tablet } from 'lucide-react';
import { InvitationRenderer } from '@/features/renderer';
import type { RenderModel } from '@/features/invitations/model';
import type { RsvpClient } from '@/features/rsvp/model';
import { cn } from '@/lib/utils';

export type Device = 'mobile' | 'tablet' | 'desktop';

const SIZES: Record<Device, { w: number; h: number; label: string }> = {
  mobile: { w: 390, h: 780, label: 'Mobile' },
  tablet: { w: 820, h: 1080, label: 'Tablet' },
  desktop: { w: 1280, h: 800, label: 'Desktop' },
};

/**
 * Renders the SAME public renderer inside a fixed-size, CSS-scaled "device".
 * The renderer uses container queries, so it lays out exactly as on a real
 * device of that width; fixed overlays are confined by the transformed frame.
 */
export function PreviewFrame({
  model,
  device,
  skipOpening = true,
  maxHeight,
  className,
  rsvp,
}: {
  model: RenderModel;
  device: Device;
  skipOpening?: boolean;
  maxHeight?: number;
  className?: string;
  /** makes the RSVP form usable (wizard Test RSVP) */
  rsvp?: RsvpClient;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const size = SIZES[device];

  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const byWidth = width > 0 ? width / size.w : 0.3;
  const byHeight = maxHeight ? maxHeight / size.h : 1;
  const scale = Math.min(1, byWidth, byHeight);

  return (
    <div ref={outer} className={cn('w-full', className)}>
      <div
        className="border-line-strong bg-surface shadow-card relative mx-auto overflow-hidden rounded-[18px] border"
        style={{ width: size.w * scale, height: size.h * scale }}
        data-testid="preview-frame"
        data-device={device}
      >
        <div
          className="absolute top-0 left-0 overflow-hidden"
          style={{ width: size.w, height: size.h, transform: `scale(${scale})`, transformOrigin: 'top left' }}
        >
          <div className="h-full w-full overflow-x-hidden overflow-y-auto overscroll-contain">
            <InvitationRenderer model={model} mode="preview" skipOpening={skipOpening} rsvp={rsvp} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DeviceToggle({
  value,
  onChange,
  onReplay,
  compact = false,
}: {
  value: Device;
  onChange: (d: Device) => void;
  onReplay?: () => void;
  compact?: boolean;
}) {
  const items: { key: Device; icon: React.ReactNode }[] = [
    { key: 'mobile', icon: <Smartphone className="size-4" /> },
    { key: 'tablet', icon: <Tablet className="size-4" /> },
    { key: 'desktop', icon: <Monitor className="size-4" /> },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div
        role="radiogroup"
        aria-label="Preview device"
        className={cn('bg-sunken inline-flex rounded-xl', compact ? 'p-0.5' : 'p-1')}
      >
        {items.map((i) => (
          <button
            key={i.key}
            type="button"
            role="radio"
            aria-checked={value === i.key}
            aria-label={compact ? SIZES[i.key].label : undefined}
            title={compact ? SIZES[i.key].label : undefined}
            onClick={() => onChange(i.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg text-sm font-medium transition-colors',
              compact ? 'min-h-8 px-2 py-1' : 'px-3 py-1.5',
              value === i.key ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
            )}
          >
            {i.icon}
            {compact ? null : SIZES[i.key].label}
          </button>
        ))}
      </div>
      {onReplay ? (
        <button
          type="button"
          onClick={onReplay}
          aria-label="Replay opening"
          title="Replay opening"
          className={cn(
            'text-ink-soft hover:text-ink hover:bg-sunken inline-flex items-center gap-1.5 rounded-lg text-sm transition-colors',
            compact ? 'min-h-8 px-2 py-1' : 'px-2 py-1.5',
          )}
        >
          <RotateCcw className="size-3.5" aria-hidden />
          {compact ? null : 'Replay opening'}
        </button>
      ) : null}
    </div>
  );
}
