import { useState } from 'react';
import { Crop, Film, ImageIcon, Link2, Replace, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { selectionFromItem } from '@/lib/api/media';
import { parseVideoUrl } from '@/lib/links';
import { ROLE_DEFAULT_ASPECT, type MediaRole } from './constants';
import { CropDialog } from './CropDialog';
import { cropToStyle, type MediaMeta } from './meta';
import { MediaPickerDialog, type PickResult } from './MediaPickerDialog';

/**
 * Image / video input for the builder: pick from the library (or upload
 * inline), crop, remove - with an external link as fallback.
 */
export function MediaField({
  id,
  label,
  hint,
  kind,
  role,
  aspect,
  value,
  meta,
  onChange,
}: {
  id?: string;
  label: string;
  hint?: string;
  kind: 'image' | 'video';
  role: MediaRole;
  aspect?: string;
  value: string;
  meta: MediaMeta | undefined;
  onChange: (url: string, meta: MediaMeta | undefined) => void;
}) {
  const [picker, setPicker] = useState(false);
  const [crop, setCrop] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const bad = value !== '' && !/^https?:\/\/\S+$/i.test(value);
  const fromLibrary = !!meta?.mediaId;
  const embed = kind === 'video' ? parseVideoUrl(value) : null;
  const preview =
    kind === 'image' ? meta?.thumb || value : meta?.poster || embed?.thumbnailUrl || meta?.thumb || '';
  const defaultAspect = aspect ?? ROLE_DEFAULT_ASPECT[role];

  const pick = (r: PickResult) => {
    if (r.kind === 'link') return onChange(r.url, undefined);
    const item = r.items[0];
    if (!item) return;
    const sel = selectionFromItem(item, role);
    onChange(sel.url, sel.meta);
  };

  return (
    <div className="space-y-1.5" data-testid="media-field">
      <span className="text-ink-soft block text-sm font-medium" id={id ? `${id}-label` : undefined}>
        {label}
      </span>
      <div className="border-line bg-canvas/40 flex flex-wrap items-center gap-3 rounded-xl border p-2.5">
        <div className="bg-sunken text-muted relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg">
          {preview && !bad ? (
            <img
              src={preview}
              alt=""
              className="size-full object-cover"
              style={kind === 'image' ? cropToStyle(meta) : undefined}
              loading="lazy"
            />
          ) : kind === 'image' ? (
            <ImageIcon className="size-5" aria-hidden />
          ) : (
            <Film className="size-5" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1 text-sm">
          {value ? (
            <p className="text-ink truncate" title={value}>
              {fromLibrary
                ? 'From media library'
                : embed
                  ? `${embed.provider === 'youtube' ? 'YouTube' : 'Vimeo'} link`
                  : 'External link'}
              {meta?.crop ? ' · cropped' : ''}
            </p>
          ) : (
            <p className="text-muted">Nothing selected</p>
          )}
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              icon={value ? <Replace className="size-3.5" /> : undefined}
              onClick={() => setPicker(true)}
              aria-label={`${value ? 'Change' : 'Choose'} ${label}`}
            >
              {value ? 'Change' : kind === 'image' ? 'Choose photo' : 'Choose video'}
            </Button>
            {kind === 'image' && value && !bad ? (
              <Button
                size="sm"
                variant="ghost"
                icon={<Crop className="size-3.5" />}
                onClick={() => setCrop(true)}
                aria-label={`Crop ${label}`}
              >
                Crop
              </Button>
            ) : null}
            {value ? (
              <Button
                size="sm"
                variant="ghost"
                icon={<X className="size-3.5" />}
                onClick={() => onChange('', undefined)}
                aria-label={`Remove ${label}`}
              >
                Remove
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              icon={<Link2 className="size-3.5" />}
              aria-expanded={showLink}
              onClick={() => setShowLink((v) => !v)}
            >
              Link
            </Button>
          </div>
        </div>
      </div>
      {showLink || bad ? (
        <TextField
          id={id}
          type="url"
          inputMode="url"
          label={`${label} - link`}
          placeholder={kind === 'image' ? 'https://…/photo.jpg' : 'https://youtube.com/watch?v=…'}
          value={value}
          error={bad ? 'Enter a full link starting with https://' : undefined}
          onChange={(e) => onChange(e.target.value.trim(), undefined)}
        />
      ) : null}
      {hint ? <p className="text-muted text-xs">{hint}</p> : null}
      <MediaPickerDialog open={picker} onClose={() => setPicker(false)} accept={kind} onPick={pick} />
      {crop ? (
        <CropDialog
          open
          src={value}
          meta={meta}
          defaultAspect={defaultAspect}
          onClose={() => setCrop(false)}
          onSave={(patch) => {
            setCrop(false);
            const base: MediaMeta = { ...(meta ?? { role }) };
            delete base.crop;
            delete base.focal;
            delete base.aspect;
            onChange(value, patch ? { ...base, ...patch } : base);
          }}
        />
      ) : null}
    </div>
  );
}
