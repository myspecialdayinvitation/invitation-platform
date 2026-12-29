import { useEffect, useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { createPublicRsvpClient } from '@/lib/api/rsvp';
import { useAsync } from '@/hooks/useAsync';
import { fetchInvitationBySlug } from '@/lib/api/invitations';
import { InvitationRenderer } from '@/features/renderer';

/**
 * Public invitation page: /invite/:slug
 * Anonymous visitors can only read published, non-deleted invitations (RLS).
 * A signed-in admin can also open drafts here (shown with a preview banner).
 */
export function PublicInvitationPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  // ?g=CODE private guest link (codes are upper-case letters/digits)
  const rawCode = (params.get('g') ?? '').trim().toUpperCase();
  const code = /^[A-Z0-9]{4,16}$/.test(rawCode) ? rawCode : null;
  const result = useAsync(() => fetchInvitationBySlug(slug), [slug]);
  const model = result.data;
  const rsvpClient = useMemo(
    () =>
      model && model.invitation.status === 'published'
        ? createPublicRsvpClient(slug, code, model.rsvp)
        : undefined,
    [model, slug, code],
  );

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

  if (result.status === 'loading' && !model) {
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
          <button type="button" onClick={result.reload} className="font-medium text-[#8a3a4a] underline">
            Try again
          </button>
        }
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

  if (model.invitation.visibility === 'private' && !code && model.invitation.status === 'published') {
    return (
      <Message
        title="This is a private invitation"
        body="Please open the personal link you received from the hosts. It ends with “?g=” followed by your guest code."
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
      <InvitationRenderer model={model} mode="public" rsvp={rsvpClient} />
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
      <p className="max-w-sm text-sm text-[#6e655c]">{body}</p>
      {action}
    </main>
  );
}
