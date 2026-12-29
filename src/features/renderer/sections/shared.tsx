import { useId, type CSSProperties, type ReactNode } from 'react';
import { cropToStyle, type MediaMeta } from '@/features/media/meta';
import type { SectionInstance } from '@/features/invitations/model';
import { getSectionDef } from '@/features/sections/registry';
import { useRenderer, useReveal } from '../context';
import { Ornament } from '../ornaments';

export interface SectionProps {
  section: SectionInstance;
  content: Record<string, unknown>;
}

/**
 * Wrapper for every section: optional divider ornament before it, the card /
 * plain block, corner flourishes and the heading (section.title).
 */
export function SectionShell({
  section,
  variant = 'card',
  className,
  children,
  heading,
}: {
  section: SectionInstance;
  variant?: 'card' | 'plain';
  className?: string;
  children: ReactNode;
  /** Override the default <h2> (e.g. hero renders its own). */
  heading?: ReactNode | false;
}) {
  const { model, ornament } = useRenderer();
  const ref = useReveal<HTMLDivElement>();
  const id = useId();
  const title = (section.title ?? '').trim();
  const decorations = model.theme.decorations;
  const showCorners = decorations.includes('corners') && variant === 'card';
  const headingNode =
    heading === false ? null : heading !== undefined ? (
      heading
    ) : title ? (
      <h2 className="inv-h2" id={id}>
        {title}
      </h2>
    ) : null;
  return (
    <div className="inv-block" ref={ref} data-section={section.type}>
      {decorations.includes('dividers') && <Ornament kind={ornament} variant="divider" className="inv-sep" />}
      <section
        className={`inv-sec inv-sec--${section.type} ${variant === 'card' ? 'inv-card' : 'inv-plain'}${className ? ` ${className}` : ''}`}
        aria-labelledby={title && heading === undefined ? id : undefined}
        aria-label={!title && heading === undefined ? getSectionDef(section.type)?.label : undefined}
      >
        {showCorners && (
          <>
            <Ornament kind={ornament} variant="corner" className="inv-corner inv-corner--tl" />
            <Ornament kind={ornament} variant="corner" className="inv-corner inv-corner--br" />
          </>
        )}
        {headingNode}
        {children}
      </section>
    </div>
  );
}

/** Empty section: dashed hint in preview, nothing on the public page. */
export function EmptySection({ section, hint }: { section: SectionInstance; hint: string }) {
  const { mode } = useRenderer();
  if (mode !== 'preview') return null;
  const label = getSectionDef(section.type)?.label ?? section.type;
  return (
    <SectionShell section={section}>
      <p className="inv-empty" role="note">
        <strong>{label}:</strong> {hint}
      </p>
    </SectionShell>
  );
}

export function Btn({
  href,
  onClick,
  children,
  alt = false,
  icon,
  download,
  external = true,
  label,
}: {
  href?: string;
  onClick?: () => void;
  children: ReactNode;
  alt?: boolean;
  icon?: ReactNode;
  download?: string;
  external?: boolean;
  label?: string;
}) {
  const cls = `inv-btn${alt ? ' inv-btn--alt' : ''}`;
  if (href) {
    const ext = external && /^https?:/i.test(href);
    return (
      <a
        className={cls}
        href={href}
        {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        {...(download ? { download } : {})}
        {...(label ? { 'aria-label': label } : {})}
      >
        {icon}
        <span>{children}</span>
      </a>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} {...(label ? { 'aria-label': label } : {})}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

/** Multi-line text with paragraphs. */
export function Prose({ text, className }: { text: string; className?: string }) {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <div className={`inv-prose${className ? ` ${className}` : ''}`}>
      {paras.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}

/**
 * Lazy image. `meta` applies the non-destructive crop / focal point from the
 * media library. `zoom` = the parent clips its content (overflow hidden), so
 * the crop may also scale; otherwise only the position is applied.
 */
export function Img({
  src,
  alt,
  className,
  width = 800,
  height = 800,
  meta,
  zoom = false,
  style,
}: {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  meta?: MediaMeta | undefined;
  zoom?: boolean;
  style?: CSSProperties;
}) {
  const crop = cropToStyle(meta);
  if (!zoom) {
    delete crop.transform;
    delete crop.transformOrigin;
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      width={meta?.w ?? width}
      height={meta?.h ?? height}
      style={{ ...crop, ...style }}
    />
  );
}
