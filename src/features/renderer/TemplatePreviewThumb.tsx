import { useEffect, useMemo, useRef, useState } from 'react';
import { InvitationRenderer } from './InvitationRenderer';
import { sampleRenderModelFrom } from './sample';

const BASE_WIDTH = 390;
const THUMB_SECTIONS = ['hero', 'welcome', 'countdown'];
/** Frozen clock so thumbnails never tick. */
const THUMB_NOW = new Date();

/**
 * Small, non-interactive render of a template with sample content (hero,
 * welcome, countdown). Fills its parent box unless width/height are given.
 */
export function TemplatePreviewThumb({
  templateSlug,
  themeJson,
  sectionsJson,
  width,
  height,
  className,
}: {
  templateSlug: string;
  themeJson?: unknown;
  sectionsJson?: unknown;
  width?: number;
  height?: number;
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [measured, setMeasured] = useState<number | null>(null);

  useEffect(() => {
    if (width) return;
    const el = boxRef.current;
    if (!el) return;
    const update = () => setMeasured(el.clientWidth || null);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const model = useMemo(
    () =>
      sampleRenderModelFrom({
        templateSlug,
        ...(themeJson !== undefined ? { themeJson } : {}),
        ...(sectionsJson !== undefined ? { sectionsJson } : {}),
        sections: THUMB_SECTIONS,
      }),
    [templateSlug, themeJson, sectionsJson],
  );

  const w = width ?? measured ?? 240;
  const scale = w / BASE_WIDTH;

  return (
    <div
      ref={boxRef}
      className={className}
      aria-hidden="true"
      inert
      style={{
        position: 'relative',
        overflow: 'hidden',
        pointerEvents: 'none',
        userSelect: 'none',
        width: width ? `${width}px` : '100%',
        height: height ? `${height}px` : '100%',
        contain: 'strict',
      }}
    >
      {(width || measured) && (
        <div
          style={{
            width: BASE_WIDTH,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        >
          <InvitationRenderer model={model} mode="public" skipOpening decorative now={THUMB_NOW} />
        </div>
      )}
    </div>
  );
}

export default TemplatePreviewThumb;
