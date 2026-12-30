import { describe, expect, it } from 'vitest';
import {
  appleMapsUrl,
  clientRsvpUrl,
  googleDirectionsUrl,
  isShortMapsLink,
  localClientRsvpPath,
  parseLatLngFromMapsUrl,
  parseVideoUrl,
  wazeUrl,
} from './links';

describe('parseLatLngFromMapsUrl', () => {
  it.each([
    [
      'https://www.google.com/maps/place/Garden/@14.5547,121.0244,17z/data=!3m1',
      { lat: 14.5547, lng: 121.0244 },
    ],
    [
      'https://www.google.com/maps/place/X/data=!4m6!3d14.55471!4d121.02441',
      { lat: 14.55471, lng: 121.02441 },
    ],
    ['https://maps.google.com/?q=14.6,121.03', { lat: 14.6, lng: 121.03 }],
    ['https://www.google.com/maps/search/?api=1&query=40.7128%2C-74.0060', { lat: 40.7128, lng: -74.006 }],
    ['14.5547, 121.0244', { lat: 14.5547, lng: 121.0244 }],
  ])('parses %s', (url, expected) => {
    expect(parseLatLngFromMapsUrl(url)).toEqual(expected);
  });

  it('returns null when coordinates cannot be read', () => {
    expect(parseLatLngFromMapsUrl('https://maps.app.goo.gl/AbCdEf')).toBeNull();
    expect(parseLatLngFromMapsUrl('https://www.google.com/maps/place/Some+Venue')).toBeNull();
    expect(parseLatLngFromMapsUrl('https://maps.google.com/?q=99,200')).toBeNull();
    expect(parseLatLngFromMapsUrl('')).toBeNull();
    expect(isShortMapsLink('https://maps.app.goo.gl/AbCdEf')).toBe(true);
  });
});

describe('directions links', () => {
  it('prefers coordinates and falls back to the address', () => {
    const withPin = { latLng: { lat: 14.5, lng: 121 }, query: 'Venue' };
    expect(googleDirectionsUrl(withPin)).toContain('destination=14.5%2C121');
    expect(wazeUrl(withPin)).toContain('ll=14.5%2C121');
    expect(appleMapsUrl({ query: 'Garden Pavilion, Makati' })).toBe(
      'https://maps.apple.com/?daddr=Garden%20Pavilion%2C%20Makati',
    );
    expect(wazeUrl({ query: 'Garden' })).toContain('q=Garden');
  });
});

describe('parseVideoUrl', () => {
  it('handles YouTube variants without autoplay', () => {
    for (const u of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=10',
    ]) {
      const v = parseVideoUrl(u);
      expect(v?.provider).toBe('youtube');
      expect(v?.id).toBe('dQw4w9WgXcQ');
      expect(v?.embedUrl).not.toContain('autoplay');
    }
  });
  it('handles Vimeo (incl. unlisted hash) and rejects others', () => {
    expect(parseVideoUrl('https://vimeo.com/123456789')?.embedUrl).toBe(
      'https://player.vimeo.com/video/123456789?dnt=1',
    );
    expect(parseVideoUrl('https://vimeo.com/123456789/abcdef12')?.embedUrl).toContain('h=abcdef12');
    expect(parseVideoUrl('https://example.com/video.mp4')).toBeNull();
    expect(parseVideoUrl('not a url')).toBeNull();
  });
});

describe('clientRsvpUrl', () => {
  it('builds encoded client RSVP paths and public URLs', () => {
    expect(localClientRsvpPath('abc123def456')).toBe('/client/abc123def456');
    expect(clientRsvpUrl('abc123def456')).toBe('https://myspecialdayinvitation.github.io/client/abc123def456');
  });
});
