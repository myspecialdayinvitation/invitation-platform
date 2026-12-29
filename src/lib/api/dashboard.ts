import { z } from 'zod';
import { requireSupabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';
import type { InvitationStatus, RenderModel, Visibility } from '@/features/invitations/model';
import { renderModelFromRow } from '@/lib/api/invitations';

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

// ---------------------------------------------------------------------------
// Home page: "Your events" cards (with a renderable card thumbnail) and
// per-invitation reply counts. Same definitions as rsvp_stats(): test RSVPs
// and deleted responses are excluded; "waiting" = listed guests without a reply.
// ---------------------------------------------------------------------------

export interface HomeEventReplies {
  guests: number;
  yes: number;
  no: number;
  maybe: number;
  waiting: number;
  replies: number;
}

export interface HomeEvent {
  id: string;
  slug: string;
  title: string;
  status: InvitationStatus;
  visibility: Visibility;
  updated_at: string;
  model: RenderModel;
  replies: HomeEventReplies;
}

const HOME_SELECT =
  'id, slug, title, status, visibility, published_at, deleted_at, updated_at, ' +
  'category:event_categories(group_key), event_details(*), theme_settings(*), rsvp_settings(*), ' +
  'invitation_sections(id, type, title, sort_order, is_visible, content)';

interface HomeRow {
  id: string;
  slug: string;
  title: string;
  status: InvitationStatus;
  visibility: Visibility;
  updated_at: string;
  category: { group_key: string } | null;
  event_details: { start_at?: string | null } | null;
}

/** Upcoming first (soonest), then undated (recently edited), then past (most recent). */
export function orderHomeEvents<T extends { start_at: string | null; updated_at: string }>(
  rows: T[],
  now: Date = new Date(),
): T[] {
  const t = now.getTime();
  const rank = (r: T) => (!r.start_at ? 1 : new Date(r.start_at).getTime() >= t ? 0 : 2);
  return [...rows].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0) return new Date(a.start_at!).getTime() - new Date(b.start_at!).getTime();
    if (ra === 2) return new Date(b.start_at!).getTime() - new Date(a.start_at!).getTime();
    return b.updated_at.localeCompare(a.updated_at);
  });
}

export async function fetchHomeEvents(limit = 4): Promise<HomeEvent[]> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('invitations')
    .select(HOME_SELECT)
    .is('deleted_at', null)
    .in('status', ['draft', 'published'])
    .in('invitation_sections.type', ['cover', 'hero'])
    .order('updated_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  const rows = (data ?? []) as unknown as HomeRow[];
  const ordered = orderHomeEvents(
    rows.map((r) => ({ row: r, start_at: r.event_details?.start_at ?? null, updated_at: r.updated_at })),
  )
    .slice(0, limit)
    .map((x) => x.row);
  if (!ordered.length) return [];

  const ids = ordered.map((r) => r.id);
  const [g, rs] = await Promise.all([
    sb.from('guests').select('id, invitation_id').in('invitation_id', ids).limit(20000),
    sb
      .from('rsvp_responses')
      .select('invitation_id, guest_id, attendance')
      .in('invitation_id', ids)
      .is('deleted_at', null)
      .eq('is_test', false)
      .limit(20000),
  ]);
  if (g.error) throw g.error;
  if (rs.error) throw rs.error;

  return ordered.map((r) => {
    const guests = (g.data ?? []).filter((x) => x.invitation_id === r.id);
    const responses = (rs.data ?? []).filter((x) => x.invitation_id === r.id);
    const answered = new Set(responses.map((x) => x.guest_id).filter(Boolean));
    const model = renderModelFromRow(r);
    model.invitation.categoryGroup = r.category?.group_key ?? null;
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      status: r.status,
      visibility: r.visibility,
      updated_at: r.updated_at,
      model,
      replies: {
        guests: guests.length,
        yes: responses.filter((x) => x.attendance === 'accept').length,
        no: responses.filter((x) => x.attendance === 'decline').length,
        maybe: responses.filter((x) => x.attendance === 'maybe').length,
        waiting: guests.filter((x) => !answered.has(x.id)).length,
        replies: responses.length,
      },
    };
  });
}
