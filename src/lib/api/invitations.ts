import { requireSupabase } from '@/lib/supabase';
import type { Json, TablesUpdate } from '@/lib/database.types';
import {
  eventFromRow,
  rsvpFromRow,
  sectionFromRow,
  themeFromRow,
  toSavePayload,
  type InvitationDraft,
  type InvitationStatus,
  type ProgramItemDraft,
  type RenderModel,
  type Visibility,
} from '@/features/invitations/model';

export type InvitationTab = 'all' | 'drafts' | 'published' | 'archived' | 'trash';
export type InvitationSort = 'updated_desc' | 'created_desc' | 'title_asc' | 'event_asc' | 'event_desc';

export interface InvitationListParams {
  tab: InvitationTab;
  search: string;
  categoryId: string;
  /** Event date range (YYYY-MM-DD, inclusive, compared in UTC) */
  from: string;
  to: string;
  sort: InvitationSort;
  page: number; // 1-based
  pageSize: number;
}

export interface InvitationListItem {
  id: string;
  slug: string;
  title: string;
  status: InvitationStatus;
  visibility: Visibility;
  published_at: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  updated_at: string;
  created_at: string;
  category: { id: string; name: string; group_key: string } | null;
  event: { start_at: string | null; time_zone: string; venue_name: string | null } | null;
}

const LIST_SELECT =
  'id, slug, title, status, visibility, published_at, archived_at, deleted_at, updated_at, created_at, ' +
  'category:event_categories(id, name, group_key), event:event_details(start_at, time_zone, venue_name)';

function escapeLike(s: string): string {
  return s.replace(/[\\%_,()]/g, (m) => `\\${m}`);
}

export async function fetchInvitations(
  p: InvitationListParams,
): Promise<{ rows: InvitationListItem[]; total: number }> {
  const needsEventJoin = !!(p.from || p.to);
  const select = needsEventJoin
    ? LIST_SELECT.replace('event:event_details(', 'event:event_details!inner(')
    : LIST_SELECT;
  let q = requireSupabase().from('invitations').select(select, { count: 'exact' });

  if (p.tab === 'trash') q = q.not('deleted_at', 'is', null);
  else {
    q = q.is('deleted_at', null);
    if (p.tab === 'drafts') q = q.eq('status', 'draft');
    if (p.tab === 'published') q = q.eq('status', 'published');
    if (p.tab === 'archived') q = q.eq('status', 'archived');
  }
  const s = p.search.trim();
  if (s) q = q.or(`title.ilike.%${escapeLike(s)}%,slug.ilike.%${escapeLike(s.toLowerCase())}%`);
  if (p.categoryId) q = q.eq('category_id', p.categoryId);
  if (p.from) q = q.gte('event.start_at', `${p.from}T00:00:00Z`);
  if (p.to) q = q.lte('event.start_at', `${p.to}T23:59:59Z`);

  switch (p.sort) {
    case 'created_desc':
      q = q.order('created_at', { ascending: false });
      break;
    case 'title_asc':
      q = q.order('title', { ascending: true });
      break;
    case 'event_asc':
      q = q.order('event(start_at)', { ascending: true, nullsFirst: false });
      break;
    case 'event_desc':
      q = q.order('event(start_at)', { ascending: false, nullsFirst: false });
      break;
    default:
      q = q.order('updated_at', { ascending: false });
  }
  q = q.order('id', { ascending: true });
  const fromIdx = (p.page - 1) * p.pageSize;
  q = q.range(fromIdx, fromIdx + p.pageSize - 1);

  const { data, error, count } = await q;
  if (error) throw error;
  return { rows: (data ?? []) as unknown as InvitationListItem[], total: count ?? 0 };
}

export async function fetchUpcomingEvents(limit = 50): Promise<InvitationListItem[]> {
  const { data, error } = await requireSupabase()
    .from('invitations')
    .select(LIST_SELECT.replace('event:event_details(', 'event:event_details!inner('))
    .is('deleted_at', null)
    .eq('status', 'published')
    .gte('event.start_at', new Date().toISOString())
    .order('event(start_at)', { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as InvitationListItem[];
}

const FULL_SELECT =
  'id, slug, title, category_id, template_id, status, visibility, published_at, deleted_at, ' +
  'category:event_categories(group_key), event_details(*), theme_settings(*), rsvp_settings(*), ' +
  'invitation_sections(id, type, title, sort_order, is_visible, content), ' +
  'program_items(id, time_label, title, description, location, image_url, image_media_id, sort_order)';

interface FullRow {
  id: string;
  slug: string;
  title: string;
  category_id: string | null;
  template_id: string | null;
  status: InvitationStatus;
  visibility: Visibility;
  published_at: string | null;
  deleted_at: string | null;
  category: { group_key: string } | null;
  event_details: Record<string, unknown> | null;
  theme_settings: Record<string, unknown> | null;
  rsvp_settings: Record<string, unknown> | null;
  invitation_sections: {
    id: string;
    type: string;
    title: string | null;
    sort_order: number;
    is_visible: boolean;
    content: unknown;
  }[];
  program_items: (ProgramItemDraft & { sort_order: number })[];
}

function rowToDraft(r: FullRow): InvitationDraft {
  return {
    invitation: {
      id: r.id,
      slug: r.slug,
      title: r.title,
      category_id: r.category_id,
      template_id: r.template_id,
      status: r.status,
      visibility: r.visibility,
      published_at: r.published_at,
    },
    event: eventFromRow(r.event_details),
    theme: themeFromRow(r.theme_settings),
    rsvp: rsvpFromRow(r.rsvp_settings),
    sections: [...r.invitation_sections].sort((a, b) => a.sort_order - b.sort_order).map(sectionFromRow),
    program: [...r.program_items]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ sort_order: _s, ...p }) => p),
  };
}

export interface LoadedInvitation {
  draft: InvitationDraft;
  categoryGroup: string | null;
  deletedAt: string | null;
}

export async function fetchInvitationDraft(id: string): Promise<LoadedInvitation | null> {
  const { data, error } = await requireSupabase()
    .from('invitations')
    .select(FULL_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const r = data as unknown as FullRow;
  return { draft: rowToDraft(r), categoryGroup: r.category?.group_key ?? null, deletedAt: r.deleted_at };
}

/**
 * Public page loader. Anonymous visitors only get published, non-deleted
 * invitations (RLS). A signed-in admin also gets drafts (preview).
 */
export async function fetchInvitationBySlug(slug: string): Promise<RenderModel | null> {
  const { data, error } = await requireSupabase()
    .from('invitations')
    .select(FULL_SELECT.replace('category:event_categories(group_key), ', ''))
    .eq('slug', slug)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return renderModelFromRow(data);
}

/** Renderer model from the public select shape (REST row or the private-invitation payload). */
export function renderModelFromRow(data: unknown): RenderModel {
  const row = data as FullRow;
  const d = rowToDraft({
    ...row,
    category: null,
    invitation_sections: row.invitation_sections ?? [],
    program_items: row.program_items ?? [],
  });
  return {
    invitation: {
      id: d.invitation.id,
      slug: d.invitation.slug,
      title: d.invitation.title,
      status: d.invitation.status,
      visibility: d.invitation.visibility,
    },
    event: d.event,
    theme: d.theme,
    sections: d.sections,
    program: d.program,
    rsvp: d.rsvp,
  };
}

export async function saveInvitationDraft(d: InvitationDraft): Promise<string> {
  return saveInvitationPayload(d.invitation.id, toSavePayload(d));
}

export async function saveInvitationPayload(id: string, payload: Record<string, unknown>): Promise<string> {
  const { data, error } = await requireSupabase().rpc('save_invitation', {
    p_id: id,
    p_data: payload as unknown as Json,
  });
  if (error) throw error;
  return data;
}

/** True when no OTHER invitation (including trashed ones) uses the slug. */
export async function isSlugAvailable(slug: string, exceptId?: string): Promise<boolean> {
  let q = requireSupabase().from('invitations').select('id', { count: 'exact', head: true }).eq('slug', slug);
  if (exceptId) q = q.neq('id', exceptId);
  const { count, error } = await q;
  if (error) throw error;
  return (count ?? 0) === 0;
}

/** Suggests base, base-2, base-3 ... until one is free. */
export async function suggestFreeSlug(base: string, exceptId?: string): Promise<string> {
  const clean = base.slice(0, 74).replace(/-+$/, '') || 'invitation';
  for (let i = 1; i < 50; i++) {
    const candidate = i === 1 ? clean : `${clean}-${i}`;
    if (candidate.length >= 3 && (await isSlugAvailable(candidate, exceptId))) return candidate;
  }
  return `${clean}-${Math.random().toString(36).slice(2, 7)}`;
}

async function updateInvitation(id: string, patch: TablesUpdate<'invitations'>): Promise<void> {
  const { error, count } = await requireSupabase()
    .from('invitations')
    .update(patch, { count: 'exact' })
    .eq('id', id);
  if (error) throw error;
  if (count === 0)
    throw new Error('The invitation was not found or you do not have permission to change it.');
}

export const publishInvitation = (id: string) =>
  updateInvitation(id, { status: 'published', published_at: new Date().toISOString() });
export const unpublishInvitation = (id: string) =>
  updateInvitation(id, { status: 'draft', published_at: null });
export const archiveInvitation = (id: string) => updateInvitation(id, { status: 'archived' });
/** Archived -> draft (never straight back to published, so nothing goes live by surprise). */
export const unarchiveInvitation = (id: string) =>
  updateInvitation(id, { status: 'draft', published_at: null });
export const trashInvitation = (id: string) => updateInvitation(id, { deleted_at: new Date().toISOString() });
export const restoreFromTrash = (id: string) => updateInvitation(id, { deleted_at: null });

/** Permanent delete: only drafts or items already in the trash. */
export async function deleteInvitationPermanently(item: {
  id: string;
  status: InvitationStatus;
  deleted_at: string | null;
}): Promise<void> {
  if (item.status !== 'draft' && !item.deleted_at) {
    throw new Error('Only drafts or invitations in the trash can be permanently deleted.');
  }
  let q = requireSupabase().from('invitations').delete({ count: 'exact' }).eq('id', item.id);
  q = item.deleted_at ? q.not('deleted_at', 'is', null) : q.eq('status', 'draft');
  const { error, count } = await q;
  if (error) throw error;
  if (count === 0) throw new Error('The invitation was not found or can no longer be deleted.');
}

export async function duplicateInvitation(sourceId: string, newSlug: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('duplicate_invitation', {
    src: sourceId,
    new_slug: newSlug,
  });
  if (error) throw error;
  return data;
}
