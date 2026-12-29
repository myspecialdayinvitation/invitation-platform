import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Loader2, MapPin } from 'lucide-react';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { Card } from '@/components/ui/Feedback';
import { MoreOptions } from '@/components/ui/MoreOptions';
import { isShortMapsLink, parseLatLngFromMapsUrl } from '@/lib/links';
import { listTimeZones, toZonedWallTime, zonedWallTimeToUtc } from '@/lib/time';
import { slugify } from '@/lib/utils';
import { isCoupleCategory, type EventInfo, type InvitationDraft } from '@/features/invitations/model';
import type { DraftValidation } from './validation';
import type { SlugState } from './useSlugAvailability';

const COMMON_ZONES = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Dubai',
  'Australia/Sydney',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'America/Toronto',
];

const s = (v: string | null | undefined) => v ?? '';
const n = (v: string): string | null => (v.trim() === '' ? null : v);

export function EventStep({
  draft,
  categoryGroup,
  validation,
  slugState,
  onChange,
}: {
  draft: InvitationDraft;
  categoryGroup: string | null;
  validation: DraftValidation;
  slugState: SlugState;
  onChange: (updater: (d: InvitationDraft) => InvitationDraft) => void;
}) {
  const ev = draft.event;
  const errs = validation.event;
  const couple = isCoupleCategory(categoryGroup);
  const [slugTouched, setSlugTouched] = useState(
    () => draft.invitation.status !== 'draft' || draft.invitation.slug !== slugify(draft.invitation.title),
  );
  const zones = useMemo(() => listTimeZones(), []);
  const otherZones = useMemo(() => zones.filter((z) => !COMMON_ZONES.includes(z)), [zones]);

  const setEvent = (patch: Partial<EventInfo>) =>
    onChange((d) => ({ ...d, event: { ...d.event, ...patch } }));

  const wall = (iso: string | null) => (iso ? toZonedWallTime(iso, ev.time_zone) : '');
  const setWall = (key: 'start_at' | 'end_at', value: string) => {
    if (!value) return setEvent({ [key]: null });
    try {
      setEvent({ [key]: zonedWallTimeToUtc(value, ev.time_zone).toISOString() });
    } catch {
      /* incomplete input */
    }
  };

  /** Changing the zone keeps the wall-clock times ("3 PM") and moves the instants. */
  const setZone = (tz: string) =>
    onChange((d) => {
      const conv = (iso: string | null) =>
        iso ? zonedWallTimeToUtc(toZonedWallTime(iso, d.event.time_zone), tz).toISOString() : null;
      return {
        ...d,
        event: { ...d.event, time_zone: tz, start_at: conv(d.event.start_at), end_at: conv(d.event.end_at) },
        rsvp: { ...d.rsvp, deadline: conv(d.rsvp.deadline) },
      };
    });

  const setMapsUrl = (value: string) => {
    const coords = parseLatLngFromMapsUrl(value);
    setEvent({
      maps_url: n(value),
      ...(coords ? { latitude: coords.lat, longitude: coords.lng } : {}),
    });
  };

  const slugHint =
    slugState === 'checking' ? (
      <span className="inline-flex items-center gap-1">
        <Loader2 className="size-3 animate-spin" /> Checking…
      </span>
    ) : slugState === 'available' ? (
      <span className="text-success inline-flex items-center gap-1">
        <Check className="size-3" /> Available · /invite/{draft.invitation.slug}
      </span>
    ) : (
      `/invite/${draft.invitation.slug || '…'}`
    );

  const moreErrors = (
    [
      'event_label',
      'host_names',
      'message',
      'latitude',
      'longitude',
      'dress_code',
      'motif',
      'instructions',
      'contact_name',
      'contact_phone',
      'contact_email',
    ] as const
  ).some((k) => !!errs[k]);

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-6">
        <h3 className="text-lg font-medium">The basics</h3>
        <TextField
          label="Invitation title"
          required
          value={draft.invitation.title}
          error={validation.title}
          hint="Shown in the browser tab and link previews."
          onChange={(e) => {
            const title = e.target.value;
            onChange((d) => ({
              ...d,
              invitation: {
                ...d.invitation,
                title,
                slug: slugTouched ? d.invitation.slug : slugify(title) || d.invitation.slug,
              },
            }));
          }}
        />
        {couple ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Partner 1"
              value={s(ev.couple_name_1)}
              error={errs.couple_name_1}
              onChange={(e) => setEvent({ couple_name_1: n(e.target.value) })}
            />
            <TextField
              label="Partner 2"
              value={s(ev.couple_name_2)}
              error={errs.couple_name_2}
              onChange={(e) => setEvent({ couple_name_2: n(e.target.value) })}
            />
          </div>
        ) : (
          <TextField
            label="Celebrant name"
            placeholder="e.g. Sofia"
            value={s(ev.celebrant_name)}
            error={errs.celebrant_name}
            onChange={(e) => setEvent({ celebrant_name: n(e.target.value) })}
          />
        )}
        <TextField
          label="Invitation link"
          required
          value={draft.invitation.slug}
          error={
            validation.slug ??
            (slugState === 'taken' ? 'This link is already used by another invitation.' : undefined)
          }
          hint={slugHint}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(e) => {
            setSlugTouched(true);
            const slug = e.target.value.toLowerCase().replace(/\s+/g, '-');
            onChange((d) => ({ ...d, invitation: { ...d.invitation, slug } }));
          }}
        />
        {draft.invitation.status === 'published' ? (
          <p className="bg-warning-soft text-warning flex items-start gap-2 rounded-xl px-3 py-2 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            This invitation is live. Changing the link breaks links you already shared.
          </p>
        ) : null}
      </Card>

      <Card className="space-y-5 p-6">
        <h3 className="text-lg font-medium">When &amp; where</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Starts"
            type="datetime-local"
            value={wall(ev.start_at)}
            error={errs.start_at}
            onChange={(e) => setWall('start_at', e.target.value)}
          />
          <TextField
            label="Ends (optional)"
            type="datetime-local"
            value={wall(ev.end_at)}
            min={wall(ev.start_at) || undefined}
            error={errs.end_at}
            onChange={(e) => setWall('end_at', e.target.value)}
          />
        </div>
        <SelectField
          label="Time zone"
          value={ev.time_zone}
          error={errs.time_zone}
          hint="Times are entered and shown to guests in this time zone."
          onChange={(e) => setZone(e.target.value)}
        >
          <optgroup label="Common">
            {COMMON_ZONES.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, ' ')}
              </option>
            ))}
          </optgroup>
          <optgroup label="All time zones">
            {otherZones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, ' ')}
              </option>
            ))}
          </optgroup>
        </SelectField>
        <TextField
          label="Venue name"
          value={s(ev.venue_name)}
          error={errs.venue_name}
          onChange={(e) => setEvent({ venue_name: n(e.target.value) })}
        />
        <TextAreaField
          label="Address"
          rows={2}
          value={s(ev.address)}
          error={errs.address}
          onChange={(e) => setEvent({ address: n(e.target.value) })}
        />
        <TextField
          label="Google Maps link"
          type="url"
          inputMode="url"
          placeholder="https://www.google.com/maps/place/…"
          value={s(ev.maps_url)}
          error={errs.maps_url}
          hint={
            ev.latitude !== null && ev.longitude !== null ? (
              <span className="text-success inline-flex items-center gap-1">
                <MapPin className="size-3" /> Pin: {ev.latitude}, {ev.longitude}
              </span>
            ) : isShortMapsLink(ev.maps_url) ? (
              'Short links cannot be read for exact coordinates - the map will use the venue address. Paste the full link from your browser for an exact pin.'
            ) : (
              'Optional. Exact coordinates are read from full Google Maps links.'
            )
          }
          onChange={(e) => setMapsUrl(e.target.value)}
        />
      </Card>

      <MoreOptions
        forceOpen={moreErrors}
        hint="Visibility, hosts and message, dress code, contact person and map pin"
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Event label"
              placeholder="e.g. 1st Birthday, Wedding, Graduation"
              value={s(ev.event_label)}
              error={errs.event_label}
              onChange={(e) => setEvent({ event_label: n(e.target.value) })}
            />
            <SelectField
              label="Visibility"
              value={draft.invitation.visibility}
              hint="Private: only guests with their personal link (?g=CODE from the guest list) can open it; link previews stay generic."
              onChange={(e) =>
                onChange((d) => ({
                  ...d,
                  invitation: { ...d.invitation, visibility: e.target.value as 'public' | 'private' },
                }))
              }
            >
              <option value="public">Public - anyone with the link</option>
              <option value="private">Private</option>
            </SelectField>
          </div>
          <TextField
            label="Hosted by"
            placeholder="e.g. Mommy Anna & Daddy Mark"
            value={s(ev.host_names)}
            error={errs.host_names}
            onChange={(e) => setEvent({ host_names: n(e.target.value) })}
          />
          <TextAreaField
            label="Invitation message"
            rows={4}
            value={s(ev.message)}
            error={errs.message}
            onChange={(e) => setEvent({ message: n(e.target.value) })}
          />
        </div>
        <div className="space-y-5">
          <h4 className="text-ink text-[0.9375rem] font-medium">Details for guests</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Dress code"
              placeholder="e.g. Pink, white or gold attire"
              value={s(ev.dress_code)}
              error={errs.dress_code}
              onChange={(e) => setEvent({ dress_code: n(e.target.value) })}
            />
            <TextField
              label="Theme / motif"
              placeholder="e.g. Royal garden"
              value={s(ev.motif)}
              error={errs.motif}
              onChange={(e) => setEvent({ motif: n(e.target.value) })}
            />
          </div>
          <TextAreaField
            label="Special instructions"
            rows={3}
            value={s(ev.instructions)}
            error={errs.instructions}
            onChange={(e) => setEvent({ instructions: n(e.target.value) })}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Contact person"
              value={s(ev.contact_name)}
              error={errs.contact_name}
              onChange={(e) => setEvent({ contact_name: n(e.target.value) })}
            />
            <TextField
              label="Contact phone"
              type="tel"
              inputMode="tel"
              value={s(ev.contact_phone)}
              error={errs.contact_phone}
              onChange={(e) => setEvent({ contact_phone: n(e.target.value) })}
            />
            <TextField
              label="Contact email"
              type="email"
              inputMode="email"
              value={s(ev.contact_email)}
              error={errs.contact_email}
              onChange={(e) => setEvent({ contact_email: n(e.target.value) })}
            />
          </div>
        </div>
        <details className="text-sm">
          <summary className="text-ink-soft min-h-11 cursor-pointer content-center select-none">
            Set the map pin manually
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <TextField
              label="Latitude"
              inputMode="decimal"
              value={ev.latitude ?? ''}
              error={errs.latitude}
              onChange={(e) => setEvent({ latitude: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <TextField
              label="Longitude"
              inputMode="decimal"
              value={ev.longitude ?? ''}
              error={errs.longitude}
              onChange={(e) => setEvent({ longitude: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
        </details>
      </MoreOptions>
    </div>
  );
}
