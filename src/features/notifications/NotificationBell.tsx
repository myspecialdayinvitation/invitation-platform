import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { subscribeToNotifications, unreadNotificationCount } from '@/lib/api/notifications';
import { cn } from '@/lib/utils';

import { NotificationsContext, useNotifications } from './context';

const POLL_MS = 60_000;

/**
 * Unread count for the bell: realtime INSERT events when available, plus a
 * 60 s poll and a refresh when the tab regains focus (so it is never stale
 * even if websockets are blocked).
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState(0);
  const refresh = useCallback(() => {
    unreadNotificationCount().then(setUnread, () => undefined);
  }, []);
  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    let unsub = () => {};
    try {
      unsub = subscribeToNotifications((n) => {
        refresh();
        toast(n.title, { description: n.body ?? undefined });
      });
    } catch {
      /* realtime unavailable: polling covers it */
    }
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      unsub();
    };
  }, [refresh]);
  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function NotificationBell({ className }: { className?: string }) {
  const { unread } = useNotifications();
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications';
  return (
    <Link
      to="/admin/notifications"
      aria-label={label}
      title={label}
      className={cn(
        'text-ink-soft hover:bg-sunken hover:text-ink relative inline-flex size-10 items-center justify-center rounded-xl',
        className,
      )}
      data-testid="notification-bell"
    >
      <Bell className="size-5" aria-hidden />
      {unread ? (
        <span
          className="bg-danger absolute top-1 right-1 flex min-w-[1.15rem] items-center justify-center rounded-full px-1 text-[0.65rem] leading-[1.15rem] font-semibold text-white"
          data-testid="notification-count"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}
