import { requireSupabase } from '@/lib/supabase';
import type { RenderModel } from '@/features/invitations/model';
import { RsvpError } from '@/features/rsvp/model';
import { fetchInvitationBySlug, renderModelFromRow } from './invitations';
import { callPublicFunction } from './rsvp';

export interface Wish {
  id: string;
  name: string;
  message: string;
  created_at: string;
}

export type PublicInvitationResult =
  | { status: 'ok'; model: RenderModel; wishes: Wish[] | null; guestName: string | null }
  | { status: 'not_found' }
  | { status: 'code_required' }
  | { status: 'invalid_code' };

/**
 * Public page loader.
 *  1. REST (anon RLS): published + PUBLIC invitations; a signed-in admin also
 *     gets drafts and private invitations (preview).
 *  2. Otherwise ask the Edge Function, which returns a PRIVATE invitation's
 *     content only for a valid guest code (rate limited server-side).
 */
export async function loadPublicInvitation(
  slug: string,
  code: string | null,
): Promise<PublicInvitationResult> {
  const model = await fetchInvitationBySlug(slug);
  if (model) return { status: 'ok', model, wishes: null, guestName: null };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { status: 'not_found' };
  try {
    const json = await callPublicFunction({ action: 'invitation', slug, code: code || null });
    const wishes = Array.isArray(json.wishes) ? (json.wishes as Wish[]) : [];
    const guest = json.guest as { name?: string } | null;
    return {
      status: 'ok',
      model: renderModelFromRow(json.invitation),
      wishes,
      guestName: guest?.name ?? null,
    };
  } catch (e) {
    if (e instanceof RsvpError) {
      if (e.code === 'CODE_REQUIRED') return { status: 'code_required' };
      if (e.code === 'INVALID_CODE') return { status: 'invalid_code' };
      if (e.code === 'NOT_FOUND' || e.code === 'BAD_REQUEST') return { status: 'not_found' };
      if (e.code === 'RATE_LIMITED') throw e;
    }
    // Function unreachable: we cannot tell a private invitation from a missing one.
    throw e;
  }
}

/** Approved wishes of a PUBLIC invitation (anon RLS + column grants). */
export async function fetchApprovedWishes(invitationId: string): Promise<Wish[]> {
  const { data, error } = await requireSupabase()
    .from('wishes')
    .select('id, name, message, created_at')
    .eq('invitation_id', invitationId)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

export async function submitWish(p: {
  slug: string;
  code: string | null;
  name: string;
  message: string;
  startedAt: number;
}): Promise<void> {
  await callPublicFunction({
    action: 'wish',
    slug: p.slug,
    code: p.code || null,
    name: p.name,
    message: p.message,
    started_at: p.startedAt,
    website: '',
  });
}

// ---------------------------------------------------------------------------
// Admin moderation
// ---------------------------------------------------------------------------
export type WishStatus = 'pending' | 'approved' | 'hidden';

export interface AdminWish extends Wish {
  status: WishStatus;
  invitation_id: string;
  guest_id: string | null;
  moderated_at: string | null;
  invitation: { title: string; slug: string } | null;
}

export async function fetchWishesForAdmin(p: {
  status: WishStatus | 'all';
  invitationId?: string;
}): Promise<AdminWish[]> {
  let q = requireSupabase()
    .from('wishes')
    .select(
      'id, name, message, created_at, status, invitation_id, guest_id, moderated_at, invitation:invitations(title, slug)',
    )
    .order('created_at', { ascending: false })
    .limit(500);
  if (p.status !== 'all') q = q.eq('status', p.status);
  if (p.invitationId) q = q.eq('invitation_id', p.invitationId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as AdminWish[];
}

export async function setWishStatus(id: string, status: WishStatus): Promise<void> {
  const { error, count } = await requireSupabase()
    .from('wishes')
    .update({ status }, { count: 'exact' })
    .eq('id', id);
  if (error) throw error;
  if (count === 0) throw new Error('The wish was not found.');
}

export async function deleteWish(id: string): Promise<void> {
  const { error } = await requireSupabase().from('wishes').delete().eq('id', id);
  if (error) throw error;
}
