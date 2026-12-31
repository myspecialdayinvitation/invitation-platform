import { cn } from '@/lib/utils';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import type { RenderModel, SectionInstance } from '@/features/invitations/model';
import { getSectionDef, readSectionContent } from '@/features/sections/registry';
import { resolveFonts } from '@/features/theme/model';
import {
  RendererContext,
  usePrefersReducedMotion,
  type Motion,
  type MusicApi,
  type RenderCtx,
  type RenderMode,
  type WishesClient,
} from './context';
import { isHttpUrl, str } from './helpers';
import { themeVars, UI_FONT_STYLESHEET, useFontStylesheets } from './themeVars';
import { formatEventDate } from '@/lib/time';
import { StationeryStage } from './stationery/Stage';
import { DetailsBlock, RsvpHolder, StickyBar } from './stationery/Blocks';
import { PageMarginDecor } from './stationery/birthdayElements';
import { MusicPlayer } from './music';
import { OpeningScreen } from './Opening';
import { MusicButton, Particles } from './Overlays';
import { SECTION_COMPONENTS } from './sections';
import { PlaceholderSection } from './sections/Placeholder';
import { FallbackCard } from './Fallback';
import { hasContentSections } from '@/features/invitations/model';
import type { RsvpClient } from '@/features/rsvp/model';
import './renderer.css';
// after renderer.css: the stationery layout overrides base rules of equal specificity
import './stationery/stationery.css';

export interface InvitationRendererProps {
  model: RenderModel;
  mode: 'public' | 'preview';
  /** Skip the cover/opening screen (wizard thumbnails, template galleries). */
  skipOpening?: boolean;
  /** Fixed clock: freezes the countdown (tests, thumbnails). */
  now?: Date;
  className?: string;
  /** Non-interactive render (thumbnails): no motion, music, maps or iframes. */
  decorative?: boolean;
  /** Enables the RSVP form (live on the public page, test mode in the wizard). */
  rsvp?: RsvpClient;
  /** Enables the wishes wall form and list (public page). */
  wishes?: WishesClient;
}

// ---------------------------------------------------------------------------
// Per-section error boundary: one broken section never breaks the page.
// ---------------------------------------------------------------------------
class SectionBoundary extends Component<{ children: ReactNode; type: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Section "${this.props.type}" failed to render`, error, info.componentStack);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Music
// ---------------------------------------------------------------------------
function useMusic(
  section: SectionInstance | undefined,
  enabled: boolean,
): MusicApi & { playOnOpen: boolean } {
  const content = useMemo(() => (section ? readSectionContent('music', section.content) : null), [section]);
  const url = content && content.source === 'url' && isHttpUrl(content.url) ? str(content.url) : null;
  const available = !!content && enabled;
  const playerRef = useRef<MusicPlayer | null>(null);
  const [playing, setPlaying] = useState(false);

  const getPlayer = useCallback(() => {
    if (!playerRef.current) {
      playerRef.current = new MusicPlayer(url);
      playerRef.current.subscribe(setPlaying);
    }
    return playerRef.current;
  }, [url]);

  useEffect(() => {
    playerRef.current?.setUrl(url);
  }, [url]);

  useEffect(() => {
    if (!available) playerRef.current?.stop();
  }, [available]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) playerRef.current?.stop();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      playerRef.current?.stop();
    };
  }, []);

  const toggle = useCallback(() => getPlayer().toggle(), [getPlayer]);
  const start = useCallback(() => getPlayer().start(), [getPlayer]);
  const stop = useCallback(() => {
    playerRef.current?.stop();
  }, []);
  const playOnOpen = !!content && content.playOnOpen !== false;
  return useMemo(
    () => ({ available, playing, playOnOpen, toggle, start, stop }),
    [available, playing, playOnOpen, toggle, start, stop],
  );
}

export type OccasionGroup = 'birthdays' | 'weddings' | 'family' | 'corporate';

function resolveOccasion(model: RenderModel): OccasionGroup {
  const g = (model.invitation.categoryGroup ?? '').toLowerCase();
  if (g === 'birthdays' || g === 'birthday') return 'birthdays';
  if (g === 'weddings' || g === 'wedding') return 'weddings';
  if (g === 'corporate' || g === 'academic') return 'corporate';
  if (g === 'family' || g === 'religious' || g === 'other') return 'family';

  const label = `${model.event.event_label ?? ''} ${model.invitation.title ?? ''}`.toLowerCase();
  if (/birthday|turning|debut|18th|bday|first year|onederful/.test(label)) return 'birthdays';
  if (/wedding|nuptial|bridal|engagement|anniversary/.test(label)) return 'weddings';
  if (/corporate|summit|conference|seminar|company|award|recognition|graduation/.test(label)) {
    return 'corporate';
  }
  if (/baptism|christening|shower|gender|communion|reunion|thanksgiving|fiesta/.test(label)) {
    return 'family';
  }

  const orn = model.theme.options.ornament;
  if (orn === 'confetti' || orn === 'crown' || orn === 'stars') return 'birthdays';
  if (orn === 'floral' || orn === 'emerald' || orn === 'classic' || orn === 'hairline' || orn === 'leaf') {
    return 'weddings';
  }
  if (orn === 'grid' || orn === 'none') return 'corporate';
  return 'family';
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
export function InvitationRenderer({
  model,
  mode,
  skipOpening = false,
  now,
  className,
  decorative = false,
  rsvp,
  wishes,
}: InvitationRendererProps) {
  const theme = model.theme;
  const occasion = useMemo(() => resolveOccasion(model), [model]);
  const openingStyle = theme.options.opening;
  const stationery = openingStyle === 'stationery';
  const layout = stationery ? 'stationery' : 'classic';
  const fonts = useMemo(() => resolveFonts(theme), [theme]);
  const sheets = useMemo(
    () => (stationery ? [...fonts.stylesheets, UI_FONT_STYLESHEET] : fonts.stylesheets),
    [fonts.stylesheets, stationery],
  );
  useFontStylesheets(sheets);
  const reduced = usePrefersReducedMotion();
  const motion: Motion = decorative || reduced ? 'none' : theme.animation_level;
  const { style, script, dark } = useMemo(() => themeVars(theme, layout), [theme, layout]);

  const visible = useMemo(
    () => model.sections.filter((s) => s.is_visible && !!getSectionDef(s.type)),
    [model.sections],
  );
  const contents = useMemo(() => {
    const m = new Map<string, Record<string, unknown>>();
    for (const s of visible) m.set(s.id, readSectionContent(s.type, s.content));
    return m;
  }, [visible]);

  const cover = visible.find((s) => s.type === 'cover');
  const musicSection = visible.find((s) => s.type === 'music');
  const wantsOpening = !stationery && !!cover && openingStyle !== 'none' && !skipOpening && !decorative;
  // Remember which opening style was dismissed so changing the style in the
  // wizard replays it.
  const [openedStyle, setOpenedStyle] = useState<string | null>(null);
  const showOpening = wantsOpening && openedStyle !== openingStyle;

  // Stationery: sealed envelope first (public + replay), open in thumbnails/editing
  const startOpen = skipOpening || decorative;
  const [envelopeOpen, setEnvelopeOpen] = useState(startOpen);
  const sealed = stationery && !envelopeOpen;

  const music = useMusic(musicSection, !decorative);

  // Reveal-on-scroll
  const ioRef = useRef<IntersectionObserver | null>(null);
  const seenRef = useRef(new WeakSet<Element>());
  const registerReveal = useCallback(
    (el: HTMLElement) => {
      if (motion === 'none' || typeof IntersectionObserver === 'undefined') {
        el.classList.add('is-in');
        return () => undefined;
      }
      if (!ioRef.current) {
        ioRef.current = new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              seenRef.current.add(e.target);
              if (e.isIntersecting) {
                e.target.classList.add('is-in');
                ioRef.current?.unobserve(e.target);
              }
            }
          },
          { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
        );
      }
      ioRef.current.observe(el);
      // Safety net: if the observer never reports (odd embedding), show it anyway.
      const fallback = window.setTimeout(() => {
        if (!seenRef.current.has(el)) el.classList.add('is-in');
      }, 1500);
      return () => {
        window.clearTimeout(fallback);
        ioRef.current?.unobserve(el);
      };
    },
    [motion],
  );
  useEffect(() => () => ioRef.current?.disconnect(), []);

  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null);

  // Width of the invitation (container, not viewport: the wizard scales it)
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(true);
  const [viewH, setViewH] = useState<number | null>(null);
  useEffect(() => {
    if (!rootEl || !stationery || typeof ResizeObserver === 'undefined') return;
    const scroller = mode === 'preview' ? rootEl.parentElement : null;
    const measure = () => {
      setNarrow(rootEl.clientWidth < 760);
      setViewH(scroller ? scroller.clientHeight : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(rootEl);
    if (scroller) ro.observe(scroller);
    return () => ro.disconnect();
  }, [rootEl, stationery, mode]);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const closeRsvp = useCallback(() => setRsvpOpen(false), []);

  const ctx: RenderCtx = useMemo(
    () => ({
      model,
      mode,
      fixedNow: now,
      motion,
      // the event page under the card is clean UI; ornaments live on the card
      ornament: stationery ? 'none' : theme.options.ornament,
      decorative,
      registerReveal,
      music,
      overlayEl,
      rsvp,
      wishes,
    }),
    [
      model,
      mode,
      now,
      motion,
      stationery,
      theme.options.ornament,
      decorative,
      registerReveal,
      music,
      overlayEl,
      rsvp,
      wishes,
    ],
  );

  const showParticles = !stationery && motion === 'lively' && theme.decorations.includes('particles');
  const Page = mode === 'public' ? 'main' : 'div';
  const pageFramed = !stationery && theme.options.cardStyle === 'flat' && theme.options.frame !== 'none';

  const renderSection = (s: SectionInstance, Override?: typeof DetailsBlock) => {
    const def = getSectionDef(s.type);
    const Comp =
      Override ?? (def?.availability === 'placeholder' ? PlaceholderSection : SECTION_COMPONENTS[s.type]);
    if (!Comp) return null;
    return (
      <SectionBoundary key={s.id} type={s.type}>
        <Comp section={s} content={contents.get(s.id) ?? {}} />
      </SectionBoundary>
    );
  };

  const empty = !hasContentSections(model.sections, mode);

  let body: ReactNode;
  if (!stationery) {
    body = (
      <>
        {empty ? <FallbackCard /> : null}
        {visible.map((s) => renderSection(s))}
      </>
    );
  } else {
    const has = (t: string) => visible.some((s) => s.type === t);
    const details = has('event_details');
    const rsvpOn = has('rsvp') && model.rsvp.enabled;
    const deadline = model.rsvp.deadline
      ? formatEventDate(model.rsvp.deadline, null, model.event.time_zone).date
      : '';
    const blocks = visible.filter((s) => {
      if (s.type === 'cover' || s.type === 'hero' || s.type === 'add_to_calendar') return false;
      if (details && (s.type === 'venue' || s.type === 'map')) return false; // merged into Details
      return true;
    });
    const onRsvp = () => {
      if (narrow) setRsvpOpen(true);
      else
        rootEl?.querySelector('#rsvp')?.scrollIntoView({ behavior: motion === 'none' ? 'auto' : 'smooth' });
    };
    body = (
      <>
        <StationeryStage
          key={startOpen ? 'open' : 'sealed'}
          initial={startOpen ? 'open' : 'sealed'}
          cover={cover ? (contents.get(cover.id) ?? {}) : {}}
          onOpenStart={() => {
            if (music.available && music.playOnOpen) music.start();
          }}
          onOpened={() => setEnvelopeOpen(true)}
        />
        {!sealed ? (
          <div className="sc-page" data-occasion={occasion}>
            <PageMarginDecor
              kind={theme.options.pageDecor ?? 'auto'}
              fallbackOrnament={theme.options.ornament}
              fallbackAccents={theme.options.cardAccents ?? []}
              occasion={occasion}
            />
            <div className="sc-blocks">
              {empty ? <FallbackCard /> : null}
              {blocks.map((s) => {
                if (s.type === 'event_details') return renderSection(s, DetailsBlock);
                if (s.type === 'rsvp' && rsvpOn) {
                  return (
                    <RsvpHolder
                      key={s.id}
                      open={narrow && rsvpOpen}
                      onOpen={() => setRsvpOpen(true)}
                      onClose={closeRsvp}
                      deadline={deadline}
                    >
                      {renderSection(s)}
                    </RsvpHolder>
                  );
                }
                return renderSection(s);
              })}
            </div>
            <StickyBar showRsvp={rsvpOn} onRsvp={onRsvp} />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <RendererContext.Provider value={ctx}>
      <div
        ref={setRootEl}
        className={`inv-root${className ? ` ${className}` : ''}`}
        style={viewH ? { ...style, ['--sc-vh' as string]: `${viewH}px` } : style}
        data-testid="invitation"
        data-mode={mode}
        data-layout={layout}
        data-occasion={occasion}
        data-anim={theme.animation_level}
        data-motion={motion}
        data-ornament={stationery ? 'none' : theme.options.ornament}
        data-frame={stationery ? 'none' : theme.options.frame}
        data-card={stationery ? 'flat' : theme.options.cardStyle}
        data-texture={
          !stationery && theme.background.type === 'texture' ? (theme.background.texture ?? 'none') : 'none'
        }
        data-button={stationery ? 'ui' : theme.button_style}
        data-spacing={theme.options.sectionSpacing}
        data-script={script && !stationery ? 'true' : 'false'}
        data-tone={dark ? 'dark' : 'light'}
        data-opening={showOpening || sealed ? 'shown' : 'done'}
        data-narrow={narrow ? 'true' : 'false'}
      >
        {showParticles && <Particles ornament={theme.options.ornament} />}
        {showOpening && cover && (
          <OpeningScreen
            key={openingStyle}
            styleKey={openingStyle}
            content={contents.get(cover.id) ?? {}}
            onOpenStart={() => {
              if (music.available && music.playOnOpen) music.start();
            }}
            onDone={() => setOpenedStyle(openingStyle)}
          />
        )}
        <Page
          className={cn('inv-page', pageFramed && 'inv-page--framed')}
          inert={showOpening && mode === 'public' ? true : undefined}
        >
          {body}
        </Page>
        {!showOpening && !sealed && <MusicButton />}
        <div className="inv-overlay" ref={setOverlayEl} />
      </div>
    </RendererContext.Provider>
  );
}

export default InvitationRenderer;
export type { RenderMode };
