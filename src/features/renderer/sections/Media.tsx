import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { parseVideoUrl } from '@/lib/links';
import { isDirectVideo, readMeta, type MediaMeta } from '@/features/media/meta';
import { useRenderer } from '../context';
import { isHttpUrl, items, str } from '../helpers';
import { Lightbox, type LightboxImage } from '../Lightbox';
import { EmptySection, Img, SectionShell, type SectionProps } from './shared';

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------
interface GalleryVideo {
  url: string;
  title: string;
  caption: string;
  meta?: MediaMeta | undefined;
}

export function GallerySection({ section, content }: SectionProps) {
  const images: LightboxImage[] = items(content.images)
    .filter((i) => isHttpUrl(i.url))
    .map((i, n) => {
      const meta = readMeta(i.urlMeta);
      return {
        src: str(i.url),
        caption: str(i.caption),
        alt: str(i.alt) || meta?.alt || str(i.caption) || `Photo ${n + 1}`,
        ...(meta?.thumb ? { thumb: meta.thumb } : {}),
        ...(meta ? { meta } : {}),
      };
    });
  const videos: GalleryVideo[] = items(content.videos)
    .map((v) => ({
      url: str(v.url),
      title: str(v.title),
      caption: str(v.caption),
      meta: readMeta(v.urlMeta),
    }))
    .filter((v) => parseVideoUrl(v.url) || isDirectVideo(v.url, v.meta));
  const [open, setOpen] = useState<number | null>(null);
  if (!images.length && !videos.length)
    return <EmptySection section={section} hint="Add photos or videos in the Content step." />;
  const layout =
    content.layout === 'carousel' ||
    content.layout === 'slideshow' ||
    content.layout === 'grid' ||
    content.layout === 'collage'
      ? content.layout
      : 'collage';
  return (
    <SectionShell section={section}>
      {layout === 'collage' && <GalleryCollage images={images} videos={videos} onOpen={setOpen} />}
      {layout === 'grid' && images.length > 0 && <GalleryGrid images={images} onOpen={setOpen} />}
      {layout === 'carousel' && images.length > 0 && <GalleryCarousel images={images} onOpen={setOpen} />}
      {layout === 'slideshow' && images.length > 0 && (
        <GallerySlideshow images={images} onOpen={setOpen} paused={open !== null} />
      )}
      {layout !== 'collage' && videos.length > 0 ? <GalleryVideosStrip videos={videos} /> : null}
      {open !== null && (
        <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </SectionShell>
  );
}

function Thumb({ img, i, onOpen }: { img: LightboxImage; i: number; onOpen: (i: number) => void }) {
  return (
    <button
      type="button"
      className="inv-thumb"
      onClick={() => onOpen(i)}
      aria-label={`Open photo: ${img.alt}`}
    >
      <Img src={img.thumb ?? img.src} alt="" meta={img.meta} zoom />
    </button>
  );
}

function GalleryVideosStrip({ videos }: { videos: GalleryVideo[] }) {
  return (
    <div className="inv-gallery-videos" data-testid="gallery-videos">
      {videos.map((v, i) => (
        <figure key={`${v.url}-${i}`} className="inv-collage__frame inv-collage__frame--video">
          <VideoPlayer url={v.url} title={v.title || v.caption || `Video ${i + 1}`} meta={v.meta} />
          {v.title || v.caption ? (
            <figcaption className="inv-collage__cap">{v.title || v.caption}</figcaption>
          ) : null}
        </figure>
      ))}
    </div>
  );
}

/**
 * White-bordered asymmetrical framed collage inspired by classic wall frame layouts.
 * Mixes photos (click -> lightbox) and videos (click-to-play / native controls, no autoplay sound).
 */
function GalleryCollage({
  images,
  videos,
  onOpen,
}: {
  images: LightboxImage[];
  videos: GalleryVideo[];
  onOpen: (i: number) => void;
}) {
  return (
    <div className="inv-collage-mat" data-testid="gallery-collage">
      {images.length > 0 && (
        <ul className="inv-collage" data-count={Math.min(images.length, 7)}>
          {images.map((img, i) => {
            const slot = (i % 7) + 1;
            return (
              <li key={`p-${img.src}-${i}`} className={`inv-collage__tile inv-collage__tile--${slot}`}>
                <div className="inv-collage__frame">
                  <Thumb img={img} i={i} onOpen={onOpen} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {videos.length > 0 && <GalleryVideosStrip videos={videos} />}
    </div>
  );
}

function GalleryGrid({ images, onOpen }: { images: LightboxImage[]; onOpen: (i: number) => void }) {
  return (
    <ul className="inv-gallery" data-count={Math.min(images.length, 7)}>
      {images.map((img, i) => (
        <li key={`${img.src}-${i}`}>
          <Thumb img={img} i={i} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function GalleryCarousel({ images, onOpen }: { images: LightboxImage[]; onOpen: (i: number) => void }) {
  const track = useRef<HTMLUListElement | null>(null);
  const scroll = (dir: number) => {
    const el = track.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  return (
    <div className="inv-carousel">
      <ul className="inv-carousel__track" ref={track} tabIndex={0} aria-label="Photos (scroll sideways)">
        {images.map((img, i) => (
          <li key={`${img.src}-${i}`} className="inv-carousel__slide">
            <Thumb img={img} i={i} onOpen={onOpen} />
            {img.caption && <p className="inv-caption">{img.caption}</p>}
          </li>
        ))}
      </ul>
      {images.length > 1 && (
        <div className="inv-carousel__nav">
          <button
            type="button"
            className="inv-icon-btn"
            aria-label="Scroll photos left"
            onClick={() => scroll(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="inv-icon-btn"
            aria-label="Scroll photos right"
            onClick={() => scroll(1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

function GallerySlideshow({
  images,
  onOpen,
  paused: externallyPaused,
}: {
  images: LightboxImage[];
  onOpen: (i: number) => void;
  paused: boolean;
}) {
  const { motion, decorative } = useRenderer();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const canAuto = motion === 'lively' && !decorative && images.length > 1;
  const current = Math.min(index, images.length - 1);
  useEffect(() => {
    if (!canAuto || paused || externallyPaused) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % images.length), 4500);
    return () => window.clearInterval(id);
  }, [canAuto, paused, externallyPaused, images.length]);
  const go = (d: number) => setIndex((i) => (i + d + images.length) % images.length);
  const img = images[current];
  return (
    <div className="inv-slideshow" aria-roledescription="slideshow" aria-label="Photo slideshow">
      <div className="inv-slideshow__stage">
        {images.map((im, i) => (
          <button
            key={`${im.src}-${i}`}
            type="button"
            className={cn('inv-slide', i === current && 'is-active')}
            onClick={() => onOpen(i)}
            aria-label={`Open photo: ${im.alt}`}
            aria-hidden={i !== current}
            tabIndex={i === current ? 0 : -1}
          >
            <Img src={im.src} alt="" width={1200} height={900} meta={im.meta} zoom />
          </button>
        ))}
      </div>
      {img?.caption && <p className="inv-caption">{img.caption}</p>}
      {images.length > 1 && (
        <div className="inv-slideshow__controls">
          <button type="button" className="inv-icon-btn" aria-label="Previous photo" onClick={() => go(-1)}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <span className="inv-slideshow__count" aria-live="polite">
            {current + 1} / {images.length}
          </span>
          {canAuto && (
            <button
              type="button"
              className="inv-icon-btn"
              aria-pressed={paused}
              aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            </button>
          )}
          <button type="button" className="inv-icon-btn" aria-label="Next photo" onClick={() => go(1)}>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Video (never autoplays with sound before a click)
// ---------------------------------------------------------------------------
/** Uploaded / direct video file: native controls, never autoplays. */
function NativeVideo({ url, title, meta }: { url: string; title: string; meta?: MediaMeta | undefined }) {
  const { decorative, music } = useRenderer();
  if (decorative) {
    return meta?.poster ? (
      <div className="inv-video">
        <img src={meta.poster} alt="" loading="lazy" decoding="async" />
      </div>
    ) : (
      <div className="inv-video inv-video--ph" aria-hidden="true" />
    );
  }
  return (
    <div className="inv-video inv-video--native">
      <video
        src={url}
        poster={meta?.poster}
        controls
        preload="metadata"
        playsInline
        onPlay={() => music.stop()}
        aria-label={title || 'Video'}
        {...(meta?.w && meta?.h ? { width: meta.w, height: meta.h } : {})}
      />
    </div>
  );
}

export function VideoPlayer({
  url,
  title,
  meta,
}: {
  url: string;
  title: string;
  meta?: MediaMeta | undefined;
}) {
  const { decorative, music } = useRenderer();
  const [playing, setPlaying] = useState(false);
  const v = parseVideoUrl(url);
  if (!v) return isDirectVideo(url, meta) ? <NativeVideo url={url} title={title} meta={meta} /> : null;
  const label = title || 'Video';
  if (v.provider === 'youtube') {
    if (playing && !decorative) {
      return (
        <div className="inv-video">
          <iframe
            src={`${v.embedUrl}&autoplay=1`}
            title={label}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      );
    }
    return (
      <div className="inv-video">
        <button
          type="button"
          className="inv-video__facade"
          onClick={() => {
            music.stop();
            setPlaying(true);
          }}
          aria-label={`Play video: ${label}`}
        >
          <img src={v.thumbnailUrl} alt="" loading="lazy" decoding="async" width={480} height={360} />
          <span className="inv-video__play" aria-hidden="true">
            <Play />
          </span>
        </button>
      </div>
    );
  }
  if (decorative) return <div className="inv-video inv-video--ph" aria-hidden="true" />;
  return (
    <div className="inv-video" onPointerDown={() => music.stop()}>
      <iframe
        src={v.embedUrl}
        title={label}
        loading="lazy"
        allow="fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

export function VideoSection({ section, content }: SectionProps) {
  const videos = items(content.videos)
    .map((v) => ({ url: str(v.url), title: str(v.title), meta: readMeta(v.urlMeta) }))
    .filter((v) => parseVideoUrl(v.url) || isDirectVideo(v.url, v.meta));
  if (!videos.length)
    return <EmptySection section={section} hint="Add videos or YouTube / Vimeo links in the Content step." />;
  return (
    <SectionShell section={section}>
      <div className="inv-videos">
        {videos.map((v, i) => (
          <figure key={`${v.url}-${i}`} className="inv-video-fig">
            <VideoPlayer url={v.url} title={v.title} meta={v.meta} />
            {v.title && <figcaption className="inv-caption">{v.title}</figcaption>}
          </figure>
        ))}
      </div>
    </SectionShell>
  );
}

export function CustomVideoSection({ section, content }: SectionProps) {
  const url = str(content.url);
  const meta = readMeta(content.urlMeta);
  if (!parseVideoUrl(url) && !isDirectVideo(url, meta))
    return (
      <EmptySection section={section} hint="Add a video or a YouTube / Vimeo link in the Content step." />
    );
  const caption = str(content.caption);
  return (
    <SectionShell section={section}>
      <figure className="inv-video-fig">
        <VideoPlayer url={url} title={caption || section.title || 'Featured video'} meta={meta} />
        {caption && <figcaption className="inv-caption">{caption}</figcaption>}
      </figure>
    </SectionShell>
  );
}
