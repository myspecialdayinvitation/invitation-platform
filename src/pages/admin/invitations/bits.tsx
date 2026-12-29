import { Badge } from '@/components/ui/Feedback';
import type { InvitationListItem } from '@/lib/api/invitations';
import { formatEventDate } from '@/lib/time';

/** Plain-language status chip: Live / Draft / Archived / In trash. */
export function StatusBadge({ item }: { item: Pick<InvitationListItem, 'status' | 'deleted_at'> }) {
  if (item.deleted_at) return <Badge tone="danger">In trash</Badge>;
  if (item.status === 'published')
    return (
      <Badge tone="success" className="pl-2">
        <span aria-hidden className="bg-success size-1.5 rounded-full" />
        Live
      </Badge>
    );
  if (item.status === 'archived') return <Badge>Archived</Badge>;
  return <Badge>Draft</Badge>;
}

export function EventWhen({ item }: { item: Pick<InvitationListItem, 'event'> }) {
  if (!item.event?.start_at) return <span className="text-muted">Date not set</span>;
  const f = formatEventDate(item.event.start_at, null, item.event.time_zone);
  return (
    <span>
      {f.date} · {f.time} <span className="text-muted">({f.tzLabel})</span>
    </span>
  );
}
