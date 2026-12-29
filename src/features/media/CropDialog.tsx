import { useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ASPECT_PRESETS, aspectValue } from './constants';
import type { CropArea, MediaMeta } from './meta';

/**
 * Non-destructive crop & position: the original file is untouched; the
 * chosen area + focal point are stored with the usage and applied by the
 * renderer.
 */
export function CropDialog({
  open,
  src,
  meta,
  defaultAspect,
  onClose,
  onSave,
}: {
  open: boolean;
  src: string;
  meta: MediaMeta | undefined;
  defaultAspect: string;
  onClose: () => void;
  onSave: (patch: Pick<MediaMeta, 'crop' | 'focal' | 'aspect' | 'w' | 'h'> | null) => void;
}) {
  const [aspectKey, setAspectKey] = useState(meta?.aspect ?? defaultAspect);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<CropArea | null>(meta?.crop ?? null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(
    meta?.w && meta?.h ? { w: meta.w, h: meta.h } : null,
  );
  const natural = dims ? dims.w / dims.h : null;
  const aspect = aspectValue(aspectKey) ?? natural ?? 4 / 3;

  const save = () => {
    if (!area) return onSave(null);
    const r = (n: number) => Math.round(n * 100) / 100;
    const c = { x: r(area.x), y: r(area.y), width: r(area.width), height: r(area.height) };
    onSave({
      crop: c,
      focal: { x: r(c.x + c.width / 2), y: r(c.y + c.height / 2) },
      aspect: aspectKey,
      ...(dims ? { w: dims.w, h: dims.h } : {}),
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Crop & position"
      description="Drag to position, pinch or use the slider to zoom. The original photo is kept."
      size="lg"
      footer={
        <>
          <Button variant="ghost" className="sm:mr-auto" onClick={() => onSave(null)}>
            Reset
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Apply crop</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative h-[min(55dvh,420px)] overflow-hidden rounded-xl bg-black">
          {open ? (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(pct: Area) => setArea(pct)}
              onMediaLoaded={(m) =>
                setDims({ w: Math.round(m.naturalWidth), h: Math.round(m.naturalHeight) })
              }
              {...(meta?.crop && aspectKey === meta.aspect
                ? { initialCroppedAreaPercentages: meta.crop }
                : {})}
              objectFit="contain"
            />
          ) : null}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <span className="text-ink-soft w-12">Zoom</span>
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="accent-accent flex-1"
            aria-label="Zoom"
          />
        </label>
        <div role="radiogroup" aria-label="Aspect ratio" className="flex flex-wrap gap-2">
          {ASPECT_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={aspectKey === p.key}
              onClick={() => {
                setAspectKey(p.key);
                setZoom(1);
              }}
              className={
                aspectKey === p.key
                  ? 'bg-accent rounded-full px-3 py-1.5 text-sm text-white'
                  : 'border-line-strong text-ink-soft hover:bg-sunken rounded-full border px-3 py-1.5 text-sm'
              }
            >
              {p.key === 'free' ? 'Original' : p.label}
            </button>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
