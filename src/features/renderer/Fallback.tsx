import { formatEventDate } from '@/lib/time';
import { useRenderer } from './context';
import { displayNames, locationText, str } from './helpers';
import { Ornament } from './ornaments';

/**
 * Shown when an invitation has no visible sections, so the page is never
 * blank: a simple card built from the event details (title, names, date,
 * venue). In admin previews it also explains how to add sections.
 */
export function FallbackCard() {
  const { model, mode, ornament } = useRenderer();
  const e = model.event;
  const names = displayNames(model);
  const title = str(model.invitation.title);
  const label = str(e.event_label);
  const when = e.start_at ? formatEventDate(e.start_at, e.end_at, e.time_zone) : null;
  const where = locationText(e);
  const hosts = str(e.host_names);
  const showTitle = title && title !== names.text;

  return (
    <div className="inv-block is-in" data-section="fallback">
      <section
        className="inv-sec inv-card inv-fallback"
        aria-label="Invitation"
        data-testid="invitation-fallback"
      >
        <Ornament
          kind={ornament === 'none' ? 'hairline' : ornament}
          variant="crest"
          className="inv-fallback__crest"
        />
        <p className="inv-eyebrow">{label || "You're invited"}</p>
        <h1 className="inv-h1 inv-fallback__names">{names.text}</h1>
        {showTitle ? <p className="inv-fallback__title">{title}</p> : null}
        {when ? (
          <p className="inv-fallback__when">
            <span>{when.date}</span>
            {when.time ? <span>{when.time}</span> : null}
          </p>
        ) : null}
        {where ? <p className="inv-fallback__where">{where}</p> : null}
        {hosts ? <p className="inv-fallback__hosts">Hosted by {hosts}</p> : null}
        {mode === 'preview' ? (
          <p className="inv-fallback__hint" role="note" data-testid="fallback-hint">
            This invitation has no visible sections yet, so guests see this simple card. Add sections in step
            4 (Content) to build the full page.
          </p>
        ) : null}
      </section>
    </div>
  );
}
