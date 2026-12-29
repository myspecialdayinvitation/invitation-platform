import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { InvitationRenderer } from '@/features/renderer/InvitationRenderer';
import { getSystemTemplate, sampleRenderModel } from '@/features/renderer/sample';

/** /preview/template/:slug - full-page sample render of a system template. */
export default function TemplateSamplePage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const template = getSystemTemplate(slug);
  const model = useMemo(() => (template ? sampleRenderModel(template.slug) : null), [template]);

  useEffect(() => {
    document.title = template ? `${template.name} - template preview` : 'Template not found';
  }, [template]);

  const back = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/admin');
  };

  if (!template || !model) {
    return (
      <main className="bg-canvas grid min-h-dvh place-items-center p-6">
        <div className="border-line bg-surface max-w-sm rounded-2xl border p-8 text-center shadow-sm">
          <h1 className="font-display text-ink text-2xl">Template not found</h1>
          <p className="text-muted mt-2">
            We couldn’t find a template called “{slug}”. It may have been renamed or removed.
          </p>
          <Link
            to="/admin"
            className="bg-accent hover:bg-accent-hover mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-medium text-white"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to admin
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-dvh">
      <div
        className="text-ink sticky top-0 z-[1000] flex min-h-11 items-center justify-between gap-3 border-b border-black/10 bg-white/90 px-3 py-1.5 text-sm backdrop-blur"
        style={{ paddingTop: 'max(6px, env(safe-area-inset-top))' }}
        role="region"
        aria-label="Template preview"
      >
        <button
          type="button"
          onClick={back}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-medium hover:bg-black/5"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </button>
        <p className="truncate text-center">
          <span className="font-semibold">{template.name}</span>
          <span className="text-muted"> · Template preview - sample content</span>
        </p>
        <span className="w-[72px]" aria-hidden="true" />
      </div>
      <InvitationRenderer model={model} mode="public" />
    </div>
  );
}
