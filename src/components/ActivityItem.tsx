import {
  FolderTree,
  MailOpen,
  MessageSquareReply,
  PencilLine,
  Plus,
  Trash2,
  Undo2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AuditLog } from '@/lib/api/dashboard';
import { formatDateTime, relativeTime } from '@/lib/utils';

const ENTITY_ICON: Record<string, LucideIcon> = {
  invitations: MailOpen,
  guests: Users,
  rsvp_responses: MessageSquareReply,
  event_categories: FolderTree,
};

const ACTION_ICON: Record<string, LucideIcon> = {
  create: Plus,
  delete: Trash2,
  soft_delete: Trash2,
  restore: Undo2,
};

export function ActivityItem({ log, now }: { log: AuditLog; now?: Date }) {
  const Icon = ENTITY_ICON[log.entity] ?? ACTION_ICON[log.action] ?? PencilLine;
  const destructive = log.action === 'delete' || log.action === 'soft_delete';
  return (
    <li className="flex gap-3 py-3">
      <span
        className={
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ' +
          (destructive ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-accent')
        }
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-ink text-sm">{log.summary ?? `${log.action} ${log.entity}`}</p>
        <p className="text-muted mt-0.5 text-xs">
          <time dateTime={log.created_at} title={formatDateTime(log.created_at)}>
            {relativeTime(log.created_at, now)}
          </time>
          {log.actor_email ? (
            <> · {log.actor_email}</>
          ) : log.action === 'create' && log.entity === 'rsvp_responses' ? (
            ' · guest'
          ) : null}
        </p>
      </div>
    </li>
  );
}
