import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { Segmented } from '@/components/ui/Toggle';
import { useAsync } from '@/hooks/useAsync';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationsRead,
  type NotificationRow,
} from '@/lib/api/notifications';
import { toAppError } from '@/lib/errors';
import { cn, formatDateTime, relativeTime } from '@/lib/utils';
import { useNotifications } from '@/features/notifications/context';

function target(n: NotificationRow): string | null {
  if (n.type.startsWith('wish.')) return '/admin/wishes';
  if (n.type.startsWith('rsvp.') && n.invitation_id) return `/admin/guests/${n.invitation_id}?tab=responses`;
  if (n.invitation_id) return `/admin/invitations/${n.invitation_id}/edit`;
  return null;
}

export function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [nonce, setNonce] = useState(0);
  const list = useAsync(() => fetchNotifications({ unreadOnly: filter === 'unread' }), [filter, nonce]);
  const { refresh, unread } = useNotifications();
  const [busy, setBusy] = useState(false);

  const markOne = async (n: NotificationRow) => {
    if (n.read_at) return;
    try {
      await markNotificationsRead([n.id]);
      setNonce((x) => x + 1);
      refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    }
  };
  const markAll = async () => {
    setBusy(true);
    try {
      await markAllNotificationsRead();
      setNonce((x) => x + 1);
      refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="New and updated RSVPs and new wishes from your guests. Test RSVPs never create notifications."
        actions={
          <Button
            variant="secondary"
            icon={<CheckCheck className="size-4" />}
            loading={busy}
            disabled={!unread}
            onClick={() => void markAll()}
          >
            Mark all as read
          </Button>
        }
      />
      <div className="mb-4 max-w-xs">
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: `Unread${unread ? ` (${unread})` : ''}` },
          ]}
        />
      </div>
      {list.status === 'error' && !list.data ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : !list.data ? (
        <Skeleton className="h-40" />
      ) : list.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Bell className="size-5" />}
            title={filter === 'unread' ? 'All caught up' : 'No notifications yet'}
          />
        </Card>
      ) : (
        <Card className="divide-line divide-y" data-testid="notification-list">
          {list.data.map((n) => {
            const to = target(n);
            return (
              <div
                key={n.id}
                className={cn('flex items-start gap-3 px-4 py-3', !n.read_at && 'bg-accent-soft/40')}
                data-testid="notification-item"
              >
                <span
                  className={cn(
                    'mt-2 size-2 shrink-0 rounded-full',
                    n.read_at ? 'bg-transparent' : 'bg-accent',
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className={cn('text-sm', n.read_at ? 'text-ink-soft' : 'text-ink font-semibold')}>
                    {n.title}
                  </p>
                  {n.body ? <p className="text-muted text-sm">{n.body}</p> : null}
                  <p className="text-muted text-xs" title={formatDateTime(n.created_at)}>
                    {relativeTime(n.created_at)}
                    {!n.read_at ? <span className="sr-only"> (unread)</span> : null}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {to ? (
                    <Link
                      to={to}
                      onClick={() => void markOne(n)}
                      className="text-accent text-sm font-medium hover:underline"
                    >
                      Open
                    </Link>
                  ) : null}
                  {!n.read_at ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void markOne(n)}
                      aria-label={`Mark “${n.title}” as read`}
                    >
                      Mark read
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}
