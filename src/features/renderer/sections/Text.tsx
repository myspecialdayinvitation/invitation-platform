import { Check, Copy } from 'lucide-react';
import { formatEventDate } from '@/lib/time';
import { useCopy, useRenderer } from '../context';
import { displayNames, isHttpUrl, items, str } from '../helpers';
import { Ornament } from '../ornaments';
import { EmptySection, Img, Prose, SectionShell, type SectionProps } from './shared';

export function HeroSection({ section, content }: SectionProps) {
  const { model, ornament } = useRenderer();
  const names = displayNames(model);
  const headline = str(content.headline);
  const eyebrow = str(content.eyebrow);
  const subline = str(content.subline);
  const image = isHttpUrl(content.image) ? str(content.image) : '';
  const shape = str(content.imageShape) || 'circle';
  const showDate = content.showDate !== false;
  const e = model.event;
  const date = showDate && e.start_at ? formatEventDate(e.start_at, e.end_at, e.time_zone).date : '';
  const alt = `Photo of ${names.text}`;

  const nameNode = headline ? (
    headline
  ) : names.kind === 'couple' ? (
    <>
      <span className="inv-name-part">{names.parts[0]}</span>
      <span className="inv-amp" aria-hidden="true">
        &amp;
      </span>
      <span className="inv-sr"> and </span>
      <span className="inv-name-part">{names.parts[1]}</span>
    </>
  ) : (
    names.text
  );

  return (
    <SectionShell
      section={section}
      className={`inv-hero inv-hero--${shape}${image ? 'has-image' : ''}`}
      heading={false}
    >
      {image && shape === 'cover' && (
        <div className="inv-hero__banner">
          <Img src={image} alt={alt} width={1200} height={750} />
        </div>
      )}
      {image && shape !== 'cover' && (
        <div className={`inv-hero__photo inv-hero__photo--${shape}`}>
          <Img src={image} alt={alt} width={800} height={shape === 'circle' ? 800 : 1000} />
        </div>
      )}
      {!image && <Ornament kind={ornament} variant="crest" className="inv-hero__crest" />}
      {eyebrow && <p className="inv-eyebrow">{eyebrow}</p>}
      <h1 className={`inv-names${names.kind === 'couple' && !headline ? 'inv-names--couple' : ''}`}>
        {nameNode}
      </h1>
      {subline && <p className="inv-subline">{subline}</p>}
      {image && <Ornament kind={ornament} variant="divider" className="inv-hero__divider" />}
      {date && <p className="inv-hero__date">{date}</p>}
    </SectionShell>
  );
}

export function WelcomeSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const body = str(content.body) || str(model.event.message);
  const signature = str(content.signature);
  if (!body)
    return <EmptySection section={section} hint="Write your invitation message here or in Event info." />;
  return (
    <SectionShell section={section} className="inv-center">
      <Prose text={body} className="inv-lead" />
      {signature && <p className="inv-signature">{signature}</p>}
    </SectionShell>
  );
}

export function CelebrantSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  let people = items(content.people)
    .map((p) => ({
      name: str(p.name),
      role: str(p.role),
      photo: isHttpUrl(p.photo) ? str(p.photo) : '',
      bio: str(p.bio),
    }))
    .filter((p) => p.name || p.photo || p.bio);
  if (!people.length) {
    const n = displayNames(model);
    if (n.kind !== 'title') people = n.parts.map((name) => ({ name, role: '', photo: '', bio: '' }));
  }
  if (!people.length)
    return <EmptySection section={section} hint="Add people here or names in Event info." />;
  return (
    <SectionShell section={section}>
      <ul className={`inv-people inv-people--${Math.min(people.length, 3)}`}>
        {people.map((p, i) => (
          <li key={i} className="inv-person">
            {p.photo ? (
              <Img
                className="inv-person__photo"
                src={p.photo}
                alt={p.name || 'Photo'}
                width={400}
                height={400}
              />
            ) : (
              <span className="inv-person__mono" aria-hidden="true">
                {(p.name.match(/\p{L}/u)?.[0] ?? '♥').toUpperCase()}
              </span>
            )}
            {p.role && <p className="inv-eyebrow">{p.role}</p>}
            {p.name && <h3 className="inv-h3 inv-person__name">{p.name}</h3>}
            {p.bio && <Prose text={p.bio} className="inv-muted" />}
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

/** Body + signature sections: parents, thank_you. */
export function MessageSection({ section, content }: SectionProps) {
  const body = str(content.body);
  const signature = str(content.signature);
  if (!body) return <EmptySection section={section} hint="Write the message in the Content step." />;
  return (
    <SectionShell section={section} className="inv-center">
      <Prose text={body} className="inv-lead" />
      {signature && <p className="inv-signature">{signature}</p>}
    </SectionShell>
  );
}

/** quote + scripture */
export function QuoteSection({ section, content }: SectionProps) {
  const text = str(content.text);
  const cite = str(content.author) || str(content.reference);
  if (!text) return <EmptySection section={section} hint="Add the text in the Content step." />;
  return (
    <SectionShell section={section} className="inv-center inv-quote-sec">
      <figure className="inv-quote">
        <blockquote>
          <Prose text={text} />
        </blockquote>
        {cite && <figcaption>— {cite}</figcaption>}
      </figure>
    </SectionShell>
  );
}

export function CustomTextSection({ section, content }: SectionProps) {
  const body = str(content.body);
  if (!body) return <EmptySection section={section} hint="Add your text in the Content step." />;
  return (
    <SectionShell section={section} className={content.align === 'left' ? 'inv-left' : 'inv-center'}>
      <Prose text={body} />
    </SectionShell>
  );
}

export function CustomImageSection({ section, content }: SectionProps) {
  const url = isHttpUrl(content.url) ? str(content.url) : '';
  if (!url) return <EmptySection section={section} hint="Add an image link in the Content step." />;
  const caption = str(content.caption);
  return (
    <SectionShell
      section={section}
      variant={content.width === 'full' ? 'plain' : 'card'}
      className={`inv-figure-sec inv-figure-sec--${str(content.width) || 'contained'}`}
    >
      <figure className="inv-figure">
        <Img src={url} alt={str(content.alt) || caption || 'Invitation image'} width={1200} height={800} />
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    </SectionShell>
  );
}

export function FooterSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const lead = str(content.text);
  const signature = str(content.signature) || str(model.event.host_names);
  const note = str(content.note);
  if (!signature && !note)
    return <EmptySection section={section} hint="Add a signature here or host names in Event info." />;
  return (
    <SectionShell section={section} variant="plain" className="inv-footer">
      {lead && signature && <p className="inv-footer__lead">{lead}</p>}
      {signature && <p className="inv-footer__sig">{signature}</p>}
      {note && <p className="inv-footer__note">{note}</p>}
    </SectionShell>
  );
}

export function HashtagSection({ section, content }: SectionProps) {
  const raw = str(content.hashtag);
  const [copied, copy] = useCopy();
  if (!raw) return <EmptySection section={section} hint="Add your event hashtag in the Content step." />;
  const tag = raw.startsWith('#') ? raw : `#${raw}`;
  const note = str(content.note);
  return (
    <SectionShell section={section} className="inv-center">
      <p className="inv-hashtag">{tag}</p>
      {note && <p className="inv-muted">{note}</p>}
      <div className="inv-btn-row">
        <button type="button" className="inv-btn inv-btn--alt" onClick={() => copy(tag)}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span>{copied ? 'Copied!' : 'Copy hashtag'}</span>
        </button>
      </div>
      <span className="inv-sr" aria-live="polite">
        {copied ? 'Hashtag copied' : ''}
      </span>
    </SectionShell>
  );
}
