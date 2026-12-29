import { requireSupabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';

export type NotificationRow = Tables<'notifications'>;

export async function fetchNotifications(
  opts: { unreadOnly?: boolean; limit?: number } = {},
): Promise<NotificationRow[]> {
  let q = requireSupabase()
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 100);
  if (opts.unreadOnly) q = q.is('read_at', null);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function unreadNotificationCount(): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationsRead(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await requireSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null);
  if (error) throw error;
}

export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await requireSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  if (error) throw error;
}

/** Live INSERT events (RLS applies: only admins receive rows). Returns unsubscribe. */
export function subscribeToNotifications(onInsert: (n: NotificationRow) => void): () => void {
  const sb = requireSupabase();
  const channel = sb
    .channel(`notifications-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) =>
      onInsert(payload.new as NotificationRow),
    )
    .subscribe();
  return () => {
    void sb.removeChannel(channel);
  };
}
