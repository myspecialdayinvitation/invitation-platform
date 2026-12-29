import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { createPublicRsvpClient } from '@/lib/api/rsvp';
import { useAsync } from '@/hooks/useAsync';
import { fetchApprovedWishes, loadPublicInvitation, submitWish, type Wish } from '@/lib/api/publicInvitation';
import { InvitationRenderer } from '@/features/renderer';
import type { WishesClient } from '@/features/renderer/context';

/**
 * Public invitation page: /invite/:slug
 *  - PUBLIC invitations: read through anon REST (RLS: published + public).
 *  - PRIVATE invitations: content is returned by the Edge Function only for a
 *    valid personal guest code (?g=CODE); anonymous REST cannot read them.
 *  - A signed-in admin can also open drafts here (shown with a preview banner).
 */
export function PublicInvitationPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  // ?g=CODE private guest link (codes are upper-case letters/digits)
  const rawCode = (params.get('g') ?? '').trim().toUpperCase();
  const code = /^[A-Z0-9]{4,16}$/.test(rawCode) ? rawCode : null;
  const result = useAsync(() => loadPublicInvitation(slug, code), [slug, code]);
  const loaded = result.data?.status === 'ok' ? result.data : null;
  const model = loaded?.model ?? null;
  const hasWishes = !!model?.sections.some((s) => s.type === 'wishes' && s.is_visible);

  const [publicWishes, setPublicWishes] = useState<Wish[] | null>(null);
  useEffect(() => {
    if (!model || !hasWishes || loaded?.wishes || model.invitation.status !== 'published') return;
    let alive = true;
    fetchApprovedWishes(model.invitation.id).then(
      (w) => alive && setPublicWishes(w),
      () => alive && setPublicWishes([]),
    );
    return () => {
      alive = false;
    };
  }, [model, hasWishes, loaded?.wishes]);

  const rsvpClient = useMemo(
    () =>
      model && model.invitation.status === 'published'
        ? createPublicRsvpClient(slug, code, model.rsvp)
        : undefined,
    [model, slug, code],
  );

  const wishesClient: WishesClient | undefined = useMemo(() => {
    if (!model || !hasWishes || model.invitation.status !== 'published') return undefined;
    return {
      wishes: loaded?.wishes ?? publicWishes ?? [],
      guestName: loaded?.guestName ?? null,
      submit: ({ name, message, startedAt }) => submitWish({ slug, code, name, message, startedAt }),
    };
  }, [model, hasWishes, loaded?.wishes, loaded?.guestName, publicWishes, slug, code]);

  useEffect(() => {
    if (!model) return;
    const prev = document.title;
    const names =
      model.event.couple_name_1 && model.event.couple_name_2
        ? `${model.event.couple_name_1} & ${model.event.couple_name_2}`
        : model.event.celebrant_name;
    document.title =
      names && !model.invitation.title.includes(names)
        ? `${model.invitation.title} · ${names}`
        : model.invitation.title;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const prevColor = meta?.content;
    if (meta) meta.content = model.theme.palette.background;
    return () => {
      document.title = prev;
      if (meta && prevColor) meta.content = prevColor;
    };
  }, [model]);

  if (result.status === 'loading' && !result.data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#faf8f5]" aria-busy="true">
        <span className="sr-only">Loading invitation…</span>
        <span
          className="size-8 animate-spin rounded-full border-2 border-[#d8cfc2] border-t-[#8a3a4a]"
          aria-hidden
        />
      </div>
    );
  }

  if (result.status === 'error') {
    return (
      <Message
        title="We couldn’t load this invitation"
        body="Please check your connection and try again."
        action={
          <button type="button" onClick={result.reload} className="font-medium text-[#7a2f3e] underline">
            Try again
          </button>
        }
      />
    );
  }

  const status = result.data?.status;
  if (status === 'code_required') {
    return (
      <Message
        title="This is a private invitation"
        body="Please open the personal link you received from the hosts. It ends with “?g=” followed by your guest code."
      />
    );
  }
  if (status === 'invalid_code') {
    return (
      <Message
        title="This personal link isn’t valid"
        body="Please check that you opened the whole link exactly as you received it, or ask the hosts to send it again."
      />
    );
  }

  if (!model) {
    return (
      <Message
        title="This invitation isn’t available"
        body="The link may be mistyped, or the invitation has not been published yet. Please check with the host."
      />
    );
  }

  const isPreview = model.invitation.status !== 'published';
  return (
    <>
      {isPreview ? (
        <div
          role="status"
          className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#1f1a16] px-4 py-2 text-center text-sm text-white"
        >
          <span>
            Admin preview - this invitation is <strong>{model.invitation.status}</strong>. Guests can’t see it
            yet.
          </span>
          <Link to={`/admin/invitations/${model.invitation.id}/edit?step=publish`} className="underline">
            Open in editor
          </Link>
        </div>
      ) : null}
      <InvitationRenderer model={model} mode="public" rsvp={rsvpClient} wishes={wishesClient} />
    </>
  );
}

function Message({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#faf8f5] px-6 text-center text-[#2b2622]">
      <div aria-hidden className="mb-2 text-4xl">
        ✉️
      </div>
      <h1 className="font-display text-2xl font-medium">{title}</h1>
      <p className="max-w-sm text-sm text-[#5f574f]">{body}</p>
      {action}
      <Link to="/privacy" className="mt-6 text-xs text-[#5f574f] underline">
        Privacy notice
      </Link>
    </main>
  );
}
