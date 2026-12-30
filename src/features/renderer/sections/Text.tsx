import { cn } from '@/lib/utils';
import { useEffect, useRef } from 'react';
import { Check, Copy } from 'lucide-react';
import { LogoMark } from '@/components/brand/Logo';
import { cropAspect, cropToStyle, isDirectVideo, readMeta } from '@/features/media/meta';
import { PUBLIC_SITE_ORIGIN } from '@/lib/links';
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
  const imageMeta = readMeta(content.imageMeta);
  const bg = isHttpUrl(content.background) ? str(content.background) : '';
  const bgMeta = readMeta(content.backgroundMeta);
  const bgVideoUrl = isHttpUrl(content.backgroundVideo) ? str(content.backgroundVideo) : '';
  const bgVideoMeta = readMeta(content.backgroundVideoMeta);
  const bgVideo = bgVideoUrl && isDirectVideo(bgVideoUrl, bgVideoMeta) ? bgVideoUrl : '';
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
      className={cn(
        'inv-hero',
        `inv-hero--${shape}`,
        image && 'has-image',
        (bg || bgVideo) && 'inv-hero--bg',
      )}
      heading={false}
    >
      {bg || bgVideo ? (
        <HeroBackground image={bg} imageMeta={bgMeta} video={bgVideo} poster={bgVideoMeta?.poster} />
      ) : null}
      {image && shape === 'cover' && (
        <div className="inv-hero__banner">
          <Img src={image} alt={alt} width={1200} height={750} meta={imageMeta} zoom />
        </div>
      )}
      {image && shape !== 'cover' && (
        <div className={`inv-hero__photo inv-hero__photo--${shape}`}>
          <Img src={image} alt={alt} width={800} height={shape === 'circle' ? 800 : 1000} meta={imageMeta} />
        </div>
      )}
      {!image && <Ornament kind={ornament} variant="crest" className="inv-hero__crest" />}
      {eyebrow && <p className="inv-eyebrow">{eyebrow}</p>}
      <h1 className={cn('inv-names', names.kind === 'couple' && !headline && 'inv-names--couple')}>
        {nameNode}
      </h1>
      {subline && <p className="inv-subline">{subline}</p>}
      {image && <Ornament kind={ornament} variant="divider" className="inv-hero__divider" />}
      {date && <p className="inv-hero__date">{date}</p>}
    </SectionShell>
  );
}

function saveData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!c?.saveData;
}

/**
 * Hero background: photo, or a muted looping video. The video never plays
 * with sound, and is replaced by its poster/photo for reduced motion, data
 * saver and thumbnails.
 */
function HeroBackground({
  image,
  imageMeta,
  video,
  poster,
}: {
  image: string;
  imageMeta: ReturnType<typeof readMeta>;
  video: string;
  poster: string | undefined;
}) {
  const { motion, decorative } = useRenderer();
  const ref = useRef<HTMLVideoElement | null>(null);
  const playVideo = !!video && motion !== 'none' && !decorative && !saveData();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = true;
    el.defaultMuted = true;
    void el.play()?.catch(() => {
      /* autoplay blocked: the poster stays visible */
    });
  }, [playVideo, video]);
  const still = image || poster || '';
  return (
    <div className="inv-hero__bg" aria-hidden="true">
      {playVideo ? (
        <video
          ref={ref}
          src={video}
          poster={still || undefined}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          disablePictureInPicture
          tabIndex={-1}
        />
      ) : still ? (
        <img
          src={still}
          alt=""
          loading="lazy"
          decoding="async"
          style={image ? cropToStyle(imageMeta) : undefined}
        />
      ) : null}
    </div>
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
      nickname: str(p.nickname),
      milestone: str(p.milestone),
      photo: isHttpUrl(p.photo) ? str(p.photo) : '',
      photoMeta: readMeta(p.photoMeta),
      bio: str(p.bio),
      favorites: str(p.favorites)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 8),
      funFact: str(p.funFact),
    }))
    .filter((p) => p.name || p.photo || p.bio || p.milestone || p.favorites.length || p.funFact);
  if (!people.length) {
    const n = displayNames(model);
    if (n.kind !== 'title')
      people = n.parts.map((name) => ({
        name,
        role: '',
        nickname: '',
        milestone: '',
        photo: '',
        photoMeta: undefined,
        bio: '',
        favorites: [],
        funFact: '',
      }));
  }
  if (!people.length)
    return <EmptySection section={section} hint="Add people here or names in Event info." />;
  return (
    <SectionShell section={section}>
      <ul className={`inv-people inv-people--${Math.min(people.length, 3)}`}>
        {people.map((p, i) => (
          <li key={i} className="inv-person inv-person--spotlight" data-testid="celebrant-card">
            <div className="inv-person__frame">
              {p.photo ? (
                <Img
                  className="inv-person__photo"
                  src={p.photo}
                  alt={p.name || p.photoMeta?.alt || 'Photo'}
                  width={400}
                  height={400}
                  meta={p.photoMeta}
                />
              ) : (
                <span className="inv-person__mono" aria-hidden="true">
                  {(p.name.match(/\p{L}/u)?.[0] ?? '♥').toUpperCase()}
                </span>
              )}
              {p.milestone ? <span className="inv-person__badge">{p.milestone}</span> : null}
            </div>
            {p.role && <p className="inv-eyebrow">{p.role}</p>}
            {p.name && <h3 className="inv-h3 inv-person__name">{p.name}</h3>}
            {p.nickname && <p className="inv-person__nick">“{p.nickname}”</p>}
            {p.bio && <Prose text={p.bio} className="inv-muted" />}
            {p.favorites.length > 0 ? (
              <div className="inv-person__favs" aria-label="Favorite things">
                <p className="inv-person__favs-label">Favorite things</p>
                <ul className="inv-person__chips">
                  {p.favorites.map((fav) => (
                    <li key={fav} className="inv-person__chip">
                      {fav}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {p.funFact ? (
              <blockquote className="inv-person__fact">
                <span className="inv-person__fact-label">Fun fact</span>
                <p>{p.funFact}</p>
              </blockquote>
            ) : null}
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
  const meta = readMeta(content.urlMeta);
  const ratio = cropAspect(meta);
  return (
    <SectionShell
      section={section}
      variant={content.width === 'full' ? 'plain' : 'card'}
      className={`inv-figure-sec inv-figure-sec--${str(content.width) || 'contained'}`}
    >
      <figure className="inv-figure">
        <div className="inv-figure__frame" style={ratio ? { aspectRatio: String(ratio) } : undefined}>
          <Img
            src={url}
            alt={str(content.alt) || meta?.alt || caption || 'Invitation image'}
            width={1200}
            height={800}
            meta={meta}
            zoom={!!ratio}
            style={ratio ? { height: '100%', objectFit: 'cover' } : undefined}
          />
        </div>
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
  const showBrandCredit = content.showBrandCredit !== false;
  const creditHref = isHttpUrl(content.brandUrl)
    ? str(content.brandUrl)
    : `${PUBLIC_SITE_ORIGIN}${import.meta.env.BASE_URL}`;
  if (!signature && !note)
    return <EmptySection section={section} hint="Add a signature here or host names in Event info." />;
  return (
    <SectionShell section={section} variant="plain" className="inv-footer">
      {isHttpUrl(content.logo) && (
        <img
          className="inv-logo inv-footer__logo"
          src={str(content.logo)}
          alt=""
          loading="lazy"
          decoding="async"
        />
      )}
      {lead && signature && <p className="inv-footer__lead">{lead}</p>}
      {signature && <p className="inv-footer__sig">{signature}</p>}
      {note && <p className="inv-footer__note">{note}</p>}
      {showBrandCredit && (
        <div className="inv-footer__credit">
          <a
            href={creditHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inv-brand-pill"
            data-testid="footer-brand-credit"
          >
            <LogoMark size={16} />
            <span>Made with My Special Day</span>
          </a>
        </div>
      )}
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
