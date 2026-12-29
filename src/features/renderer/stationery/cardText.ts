import type { CSSProperties } from 'react';
import type { RenderModel } from '@/features/invitations/model';
import { readSectionContent } from '@/features/sections/registry';
import { cropToStyle, readMeta } from '@/features/media/meta';
import { formatEventDate } from '@/lib/time';
import { displayNames, isHttpUrl, str } from '../helpers';

export interface CardText {
  eyebrow: string;
  names: ReturnType<typeof displayNames>;
  headline: string;
  subline: string;
  date: string;
  time: string;
  weekday: string;
  venue: string;
  place: string;
  hosts: string;
  photo: string;
  photoStyle: CSSProperties | undefined;
  photoShape: string;
  showDate: boolean;
}

/** What the card front says, from the hero/cover sections + event details. */
export function cardText(model: RenderModel): CardText {
  const find = (type: string) => model.sections.find((s) => s.type === type && s.is_visible);
  const hero = find('hero');
  const cover = find('cover');
  const h = hero ? readSectionContent('hero', hero.content) : {};
  const c = cover ? readSectionContent('cover', cover.content) : {};
  const e = model.event;
  const names = displayNames(model);
  const f = e.start_at ? formatEventDate(e.start_at, e.end_at, e.time_zone) : null;
  const photo = isHttpUrl(h.image) ? str(h.image) : '';
  // "City" = the last meaningful part of the address (keeps the card short)
  const addressParts = str(e.address)
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x && !/^\d{4}$/.test(x) && !/philippines/i.test(x));
  const place = addressParts.length > 1 ? (addressParts.slice(-2, -1)[0] ?? '') : (addressParts[0] ?? '');
  const headline = str(h.headline);
  return {
    eyebrow: str(h.eyebrow) || str(c.eyebrow) || str(e.event_label),
    names: headline ? { kind: 'title', parts: [headline], text: headline } : names,
    headline,
    subline: str(h.subline),
    date: f?.date ?? '',
    time: f?.time ?? '',
    weekday: f?.weekday ?? '',
    venue: str(e.venue_name),
    place: place && !str(e.venue_name).includes(place) ? place : '',
    hosts: str(e.host_names),
    photo,
    photoStyle: photo ? cropToStyle(readMeta(h.imageMeta)) : undefined,
    photoShape: str(h.imageShape) || 'circle',
    showDate: h.showDate !== false,
  };
}
