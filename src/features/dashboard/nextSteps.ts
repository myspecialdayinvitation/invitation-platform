import type { HomeEvent } from '@/lib/api/dashboard';
import type { ShareActivity } from '@/features/sharing/shareTracking';

export type NextStepAction = { kind: 'link'; to: string } | { kind: 'share'; eventId: string };

export interface NextStep {
  key: 'publish' | 'guests' | 'share' | 'qr';
  title: string;
  detail: string;
  done: boolean;
  optional?: boolean;
  action: NextStepAction;
}

/**
 * Checklist for the event that needs attention first (the soonest one, as
 * ordered on Home). Everything is derived from real state:
 * - publish:  invitation status
 * - guests:   number of guests on its list
 * - share/qr: share and QR-download actions recorded on this device
 *             (see features/sharing/shareTracking.ts - there is no DB field)
 */
export function computeNextSteps(
  events: HomeEvent[],
  activity: (slug: string) => ShareActivity,
): { event: HomeEvent | null; steps: NextStep[] } {
  const event = events[0] ?? null;
  if (!event) return { event: null, steps: [] };
  const steps: NextStep[] = [];
  const live = event.status === 'published';
  const n = event.replies.guests;

  steps.push({
    key: 'guests',
    title: n ? 'Guest list added' : 'Add your guest list',
    detail: n ? `${n} ${n === 1 ? 'guest' : 'guests'} on ${event.title}` : event.title,
    done: n > 0,
    action: { kind: 'link', to: `/admin/guests/${event.id}` },
  });
  if (!live) {
    steps.push({
      key: 'publish',
      title: 'Publish your invitation',
      detail: `${event.title} is still a draft`,
      done: false,
      action: { kind: 'link', to: `/admin/invitations/${event.id}/edit?step=publish` },
    });
  } else {
    const a = activity(event.slug);
    steps.push({
      key: 'share',
      title: a.sharedAt ? 'Invitation shared' : 'Share your invitation',
      detail: event.title,
      done: !!a.sharedAt,
      action: { kind: 'share', eventId: event.id },
    });
    steps.push({
      key: 'qr',
      title: 'Download the QR code',
      detail: 'Optional · for printed signs on the day',
      done: !!a.qrAt,
      optional: true,
      action: { kind: 'share', eventId: event.id },
    });
  }
  return { event, steps };
}
