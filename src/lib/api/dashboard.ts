import { z } from 'zod';
import { requireSupabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';

const count = z.coerce.number().int().nonnegative();

export const DashboardStatsSchema = z.object({
  invitations_total: count,
  invitations_published: count,
  invitations_draft: count,
  invitations_archived: count,
  invitations_trashed: count,
  upcoming_events: count,
  guests_total: count,
  guests_checked_in: count,
  guests_pending: count,
  rsvp_total: count,
  rsvp_accepted: count,
  rsvp_declined: count,
  rsvp_maybe: count,
  attendees_confirmed: count,
  media_files: count,
  media_bytes: count,
  notifications_unread: count,
  categories_total: count,
  templates_total: count,
  generated_at: z.string(),
});

export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const { data, error } = await requireSupabase().rpc('dashboard_stats');
  if (error) throw error;
  const parsed = DashboardStatsSchema.safeParse(data);
  if (!parsed.success)
    throw new Error('The dashboard statistics returned by the server are in an unexpected format.');
  return parsed.data;
}

export type AuditLog = Pick<
  Tables<'audit_logs'>,
  'id' | 'action' | 'actor_email' | 'entity' | 'entity_id' | 'invitation_id' | 'summary' | 'created_at'
>;

const AUDIT_COLUMNS = 'id, action, actor_email, entity, entity_id, invitation_id, summary, created_at';

export async function fetchRecentActivity(limit = 8): Promise<AuditLog[]> {
  const { data, error } = await requireSupabase()
    .from('audit_logs')
    .select(AUDIT_COLUMNS)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

export interface ActivityPage {
  rows: AuditLog[];
  total: number;
}

export async function fetchActivityPage(opts: {
  page: number;
  pageSize: number;
  entity?: string;
}): Promise<ActivityPage> {
  const from = opts.page * opts.pageSize;
  let q = requireSupabase()
    .from('audit_logs')
    .select(AUDIT_COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + opts.pageSize - 1);
  if (opts.entity) q = q.eq('entity', opts.entity);
  const { data, error, count: total } = await q;
  if (error) throw error;
  return { rows: data, total: total ?? data.length };
}
