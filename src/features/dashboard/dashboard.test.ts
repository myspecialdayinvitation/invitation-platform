import { describe, expect, it, beforeEach } from 'vitest';
import { greetingName, timeOfDayGreeting } from './greeting';
import { computeNextSteps } from './nextSteps';
import { orderHomeEvents, type HomeEvent } from '@/lib/api/dashboard';
import { getShareActivity, recordShareActivity } from '@/features/sharing/shareTracking';

function at(h: number) {
  const d = new Date(2027, 0, 1, h, 0, 0);
  return d;
}

describe('greeting', () => {
  it('uses the local time of day', () => {
    expect(timeOfDayGreeting(at(6))).toBe('Good morning');
    expect(timeOfDayGreeting(at(11))).toBe('Good morning');
    expect(timeOfDayGreeting(at(12))).toBe('Good afternoon');
    expect(timeOfDayGreeting(at(17))).toBe('Good afternoon');
    expect(timeOfDayGreeting(at(18))).toBe('Good evening');
    expect(timeOfDayGreeting(at(2))).toBe('Good evening');
  });
  it('greets by first name, falling back to the email', () => {
    expect(greetingName('Anna Reyes', 'x@y.z')).toBe('Anna');
    expect(greetingName('', 'maria.santos@example.com')).toBe('Maria');
    expect(greetingName(null, null)).toBe('');
  });
});

describe('orderHomeEvents', () => {
  it('puts upcoming first (soonest), then undated, then past', () => {
    const now = new Date('2027-01-10T00:00:00Z');
    const rows = [
      { id: 'past', start_at: '2027-01-01T00:00:00Z', updated_at: '2027-01-09' },
      { id: 'later', start_at: '2027-03-01T00:00:00Z', updated_at: '2027-01-01' },
      { id: 'undated', start_at: null, updated_at: '2027-01-05' },
      { id: 'soon', start_at: '2027-01-11T00:00:00Z', updated_at: '2027-01-01' },
    ];
    expect(orderHomeEvents(rows, now).map((r) => r.id)).toEqual(['soon', 'later', 'undated', 'past']);
  });
});

function event(over: Partial<HomeEvent> = {}, guests = 0): HomeEvent {
  return {
    id: 'inv-1',
    slug: 'maya',
    title: 'Maya’s First Birthday',
    status: 'published',
    visibility: 'public',
    updated_at: '2027-01-01',
    model: {} as HomeEvent['model'],
    replies: { guests, yes: 0, no: 0, maybe: 0, waiting: guests, replies: 0 },
    ...over,
  };
}

describe('computeNextSteps', () => {
  beforeEach(() => localStorage.clear());

  it('is empty without events', () => {
    expect(computeNextSteps([], getShareActivity).steps).toEqual([]);
  });

  it('asks for a guest list, then sharing and the QR code for a live event', () => {
    const { steps } = computeNextSteps([event()], getShareActivity);
    expect(steps.map((s) => [s.key, s.done])).toEqual([
      ['guests', false],
      ['share', false],
      ['qr', false],
    ]);
    expect(steps[0]!.title).toBe('Add your guest list');
    expect(steps[2]!.optional).toBe(true);
  });

  it('ticks steps from real state and recorded share actions', () => {
    recordShareActivity('maya', 'shared');
    const { steps } = computeNextSteps([event({}, 32)], getShareActivity);
    expect(steps.find((s) => s.key === 'guests')).toMatchObject({
      done: true,
      detail: '32 guests on Maya’s First Birthday',
    });
    expect(steps.find((s) => s.key === 'share')!.done).toBe(true);
    expect(steps.find((s) => s.key === 'qr')!.done).toBe(false);
    recordShareActivity('maya', 'qr');
    expect(computeNextSteps([event({}, 32)], getShareActivity).steps.find((s) => s.key === 'qr')!.done).toBe(
      true,
    );
  });

  it('asks to publish a draft instead of sharing it', () => {
    const { steps } = computeNextSteps([event({ status: 'draft' })], getShareActivity);
    expect(steps.map((s) => s.key)).toEqual(['guests', 'publish']);
    expect(steps[1]!.action).toEqual({ kind: 'link', to: '/admin/invitations/inv-1/edit?step=publish' });
  });
});
