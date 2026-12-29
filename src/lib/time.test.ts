import { describe, expect, it } from 'vitest';
import {
  buildIcs,
  computeCountdown,
  formatEventDate,
  googleCalendarUrl,
  isValidTimeZone,
  timeZoneOffsetMinutes,
  toZonedWallTime,
  zonedWallTimeToUtc,
} from './time';

describe('zonedWallTimeToUtc / toZonedWallTime', () => {
  it('converts Asia/Manila (UTC+8, no DST)', () => {
    expect(zonedWallTimeToUtc('2027-02-14T15:00', 'Asia/Manila').toISOString()).toBe(
      '2027-02-14T07:00:00.000Z',
    );
    expect(toZonedWallTime('2027-02-14T07:00:00Z', 'Asia/Manila')).toBe('2027-02-14T15:00');
  });

  it('converts America/New_York in winter (EST) and summer (EDT)', () => {
    expect(zonedWallTimeToUtc('2027-01-10T18:30', 'America/New_York').toISOString()).toBe(
      '2027-01-10T23:30:00.000Z',
    );
    expect(zonedWallTimeToUtc('2027-07-04T18:30', 'America/New_York').toISOString()).toBe(
      '2027-07-04T22:30:00.000Z',
    );
  });

  it('round-trips every hour across the 2027 New York DST transitions', () => {
    for (const day of ['2027-03-14', '2027-11-07']) {
      for (let h = 0; h < 24; h++) {
        const wall = `${day}T${String(h).padStart(2, '0')}:15`;
        const utc = zonedWallTimeToUtc(wall, 'America/New_York');
        if (day === '2027-03-14' && h === 2) continue; // does not exist (spring forward)
        expect(toZonedWallTime(utc, 'America/New_York')).toBe(wall);
      }
    }
  });

  it('shifts a non-existent spring-forward time forward by the gap', () => {
    // 02:30 does not exist on 2027-03-14 in New York -> 03:30 EDT
    const utc = zonedWallTimeToUtc('2027-03-14T02:30', 'America/New_York');
    expect(utc.toISOString()).toBe('2027-03-14T07:30:00.000Z');
    expect(toZonedWallTime(utc, 'America/New_York')).toBe('2027-03-14T03:30');
  });

  it('picks the earlier instant for an ambiguous fall-back time', () => {
    // 01:30 happens twice on 2027-11-07 in New York; first is EDT (UTC-4)
    expect(zonedWallTimeToUtc('2027-11-07T01:30', 'America/New_York').toISOString()).toBe(
      '2027-11-07T05:30:00.000Z',
    );
  });

  it('reports offsets', () => {
    expect(timeZoneOffsetMinutes(new Date('2027-01-01T00:00:00Z'), 'Asia/Manila')).toBe(480);
    expect(timeZoneOffsetMinutes(new Date('2027-01-01T12:00:00Z'), 'America/New_York')).toBe(-300);
    expect(timeZoneOffsetMinutes(new Date('2027-07-01T12:00:00Z'), 'America/New_York')).toBe(-240);
  });

  it('rejects malformed input and validates zones', () => {
    expect(() => zonedWallTimeToUtc('14/02/2027', 'Asia/Manila')).toThrow();
    expect(isValidTimeZone('Asia/Manila')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});

describe('computeCountdown', () => {
  const start = '2027-02-14T07:00:00.000Z'; // 3 PM Manila

  it('counts down days/hours/minutes/seconds', () => {
    const now = new Date('2027-02-12T05:58:30.000Z');
    const c = computeCountdown(start, null, now);
    expect(c).toMatchObject({ phase: 'upcoming', days: 2, hours: 1, minutes: 1, seconds: 30 });
  });

  it('is live between start and end, ended after', () => {
    const end = '2027-02-14T11:00:00.000Z';
    expect(computeCountdown(start, end, new Date('2027-02-14T08:00:00Z')).phase).toBe('live');
    expect(computeCountdown(start, end, new Date('2027-02-14T11:00:01Z')).phase).toBe('ended');
  });

  it('uses a default 4h duration without an end time', () => {
    expect(computeCountdown(start, null, new Date('2027-02-14T10:59:00Z')).phase).toBe('live');
    expect(computeCountdown(start, null, new Date('2027-02-14T11:00:00Z')).phase).toBe('ended');
  });

  it('is DST-safe: counts real elapsed time across the New York spring-forward night', () => {
    // Event at 10:00 New York on 2027-03-14 (EDT). "Now" is 22:00 the evening before (EST).
    const ev = zonedWallTimeToUtc('2027-03-14T10:00', 'America/New_York').toISOString();
    const now = zonedWallTimeToUtc('2027-03-13T22:00', 'America/New_York');
    const c = computeCountdown(ev, null, now);
    // Wall clocks differ by 12h but only 11 real hours pass (clocks skip 2->3 AM).
    expect(c).toMatchObject({ phase: 'upcoming', days: 0, hours: 11, minutes: 0 });
  });

  it('handles missing dates', () => {
    expect(computeCountdown(null, null).phase).toBe('unscheduled');
    expect(computeCountdown('not-a-date', null).phase).toBe('unscheduled');
  });
});

describe('formatEventDate', () => {
  it('formats in the event time zone regardless of the viewer', () => {
    const f = formatEventDate('2027-02-14T07:00:00Z', '2027-02-14T11:00:00Z', 'Asia/Manila');
    expect(f.date).toBe('Sunday, February 14, 2027');
    expect(f.time).toBe('3:00 PM – 7:00 PM');
    const ny = formatEventDate('2027-07-04T22:30:00Z', null, 'America/New_York');
    expect(ny.date).toBe('Sunday, July 4, 2027');
    expect(ny.time).toBe('6:30 PM');
    expect(ny.tzLabel).toBe('EDT');
  });
});

describe('calendar export', () => {
  const ev = {
    title: "Sofia's 1st Birthday; party, fun",
    startIso: '2027-02-14T07:00:00Z',
    endIso: '2027-02-14T11:00:00Z',
    timeZone: 'Asia/Manila',
    location: 'Garden Pavilion, Makati',
    description: 'Line one\nLine two',
  };
  it('builds a Google Calendar link with UTC dates and ctz', () => {
    const url = new URL(googleCalendarUrl(ev));
    expect(url.searchParams.get('dates')).toBe('20270214T070000Z/20270214T110000Z');
    expect(url.searchParams.get('ctz')).toBe('Asia/Manila');
    expect(url.searchParams.get('text')).toBe(ev.title);
  });
  it('builds a valid, escaped .ics', () => {
    const ics = buildIcs(ev, 'abc@test', new Date('2027-01-01T00:00:00Z'));
    expect(ics).toContain('DTSTART:20270214T070000Z');
    expect(ics).toContain('DTEND:20270214T110000Z');
    expect(ics).toContain("SUMMARY:Sofia's 1st Birthday\\; party\\, fun");
    expect(ics).toContain('DESCRIPTION:Line one\\nLine two');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
  });
});
