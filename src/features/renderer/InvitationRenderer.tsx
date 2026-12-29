import { cn } from '@/lib/utils';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import type { RenderModel, SectionInstance } from '@/features/invitations/model';
import { getSectionDef, readSectionContent } from '@/features/sections/registry';
import { isScriptFamily, resolveFonts, type ThemeSettings } from '@/features/theme/model';
import {
  RendererContext,
  usePrefersReducedMotion,
  type Motion,
  type MusicApi,
  type RenderCtx,
  type RenderMode,
  type WishesClient,
} from './context';
import { alpha, ensureContrast, isDark, isHttpUrl, mix, onColor, str } from './helpers';
import { backgroundCss } from './textures';
import { MusicPlayer } from './music';
import { OpeningScreen } from './Opening';
import { MusicButton, Particles } from './Overlays';
import { SECTION_COMPONENTS } from './sections';
import { PlaceholderSection } from './sections/Placeholder';
import { FallbackCard } from './Fallback';
import { hasContentSections } from '@/features/invitations/model';
import type { RsvpClient } from '@/features/rsvp/model';
import './renderer.css';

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
// Fonts
// ---------------------------------------------------------------------------
function useFontStylesheets(urls: string[]) {
  const key = urls.join('|');
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const existing = new Set(
      [...document.head.querySelectorAll<HTMLLinkElement>('link[data-inv-font]')].map((l) =>
        l.getAttribute('href'),
      ),
    );
    if (!document.head.querySelector('link[data-inv-preconnect]')) {
      for (const href of ['https://fonts.googleapis.com', 'https://fonts.gstatic.com']) {
        const pc = document.createElement('link');
        pc.rel = 'preconnect';
        pc.href = href;
        if (href.includes('gstatic')) pc.crossOrigin = 'anonymous';
        pc.setAttribute('data-inv-preconnect', '');
        document.head.appendChild(pc);
      }
    }
    for (const href of key.split('|').filter(Boolean)) {
      if (existing.has(href)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.setAttribute('data-inv-font', '');
      document.head.appendChild(link);
    }
  }, [key]);
}

// ---------------------------------------------------------------------------
// Theme -> CSS custom properties
// ---------------------------------------------------------------------------
function themeVars(theme: ThemeSettings): { style: CSSProperties; script: boolean; dark: boolean } {
  const p = theme.palette;
  const fonts = resolveFonts(theme);
  const adv = theme.advanced_typography ?? {};
  const headingFamily = adv.headingFamily ?? fonts.preset.heading.family;
  const script = isScriptFamily(headingFamily);
  const dark = isDark(p.background);
  const onPrimary = onColor(p.primary);
  const btnBg = ensureContrast(p.primary, onPrimary, 4.5);
  const heading = ensureContrast(p.primary, p.surface, 3);
  const text = ensureContrast(p.text, p.surface, 7);
  const muted = ensureContrast(p.muted, p.surface, 4.5);
  const mutedOnBg = ensureContrast(p.muted, p.background, 4.5);
  const link = ensureContrast(p.primary, p.surface, 4.5);
  const vars: Record<string, string | number> = {
    '--inv-bg': p.background,
    '--inv-surface': p.surface,
    '--inv-primary': p.primary,
    '--inv-secondary': p.secondary,
    '--inv-accent': p.accent,
    '--inv-text': text,
    '--inv-muted': muted,
    '--inv-muted-bg': mutedOnBg,
    '--inv-heading': heading,
    '--inv-link': link,
    '--inv-on-primary': onPrimary,
    '--inv-btn-bg': btnBg,
    '--inv-btn-bg-2': mix(btnBg, onPrimary === '#FFFFFF' ? '#FFFFFF' : '#000000', 0.18),
    '--inv-primary-soft': mix(p.primary, p.surface, 0.9),
    '--inv-primary-tint': mix(p.primary, p.surface, 0.75),
    '--inv-accent-soft': mix(p.accent, p.surface, 0.5),
    '--inv-accent-faint': alpha(p.accent, 0.35),
    '--inv-line': alpha(text, dark ? 0.2 : 0.13),
    '--inv-glass': alpha(p.surface, dark ? 0.7 : 0.82),
    '--inv-shadow-c': dark ? 'rgba(0,0,0,.4)' : alpha(p.primary, 0.14),
    '--inv-font-h': fonts.heading,
    '--inv-font-b': fonts.body,
    '--inv-h-weight': script ? 400 : fonts.headingWeight,
    '--inv-h-scale': adv.headingScale ?? 1,
    '--inv-base': `${adv.baseSize ?? 16}px`,
    '--inv-radius': `${theme.options.radius}px`,
    '--inv-primary-light': mix(p.primary, '#FFFFFF', 0.3),
    '--inv-accent-deep': ensureContrast(p.accent, p.surface, 3),
    '--inv-env-flap': mix(p.primary, '#FFFFFF', 0.55),
    '--inv-env-back': mix(p.primary, '#FFFFFF', 0.62),
    '--inv-env-front': mix(p.primary, '#FFFFFF', 0.7),
    '--inv-env-bottom': mix(p.primary, '#FFFFFF', 0.78),
    '--inv-env-bg2': mix(p.primary, '#FFFFFF', 0.8),
    '--inv-env-bg3': mix(p.primary, '#FFFFFF', 0.72),
    '--inv-seal-1': mix(p.accent, '#FFFFFF', 0.45),
    '--inv-seal-ink': mix(p.accent, '#000000', 0.6),
    '--inv-curtain': dark ? p.surface : p.primary,
    '--inv-curtain-ink': dark ? p.text : onColor(p.primary, '#1A1A1A', '#FFF9F0'),
    '--inv-curtain-accent': dark ? p.accent : mix(p.accent, '#FFFFFF', 0.35),
  };
  if (adv.letterSpacing !== undefined && !script) vars['--inv-h-ls'] = `${adv.letterSpacing}em`;
  return {
    style: { ...(vars as CSSProperties), background: backgroundCss(theme), color: text },
    script,
    dark,
  };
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
  const playOnOpen = !!content && content.playOnOpen !== false;
  return useMemo(
    () => ({ available, playing, playOnOpen, toggle, start }),
    [available, playing, playOnOpen, toggle, start],
  );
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
  const fonts = useMemo(() => resolveFonts(theme), [theme]);
  useFontStylesheets(fonts.stylesheets);
  const reduced = usePrefersReducedMotion();
  const motion: Motion = decorative || reduced ? 'none' : theme.animation_level;
  const { style, script, dark } = useMemo(() => themeVars(theme), [theme]);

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
  const openingStyle = theme.options.opening;
  const wantsOpening = !!cover && openingStyle !== 'none' && !skipOpening && !decorative;
  // Remember which opening style was dismissed so changing the style in the
  // wizard replays it.
  const [openedStyle, setOpenedStyle] = useState<string | null>(null);
  const showOpening = wantsOpening && openedStyle !== openingStyle;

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

  const ctx: RenderCtx = useMemo(
    () => ({
      model,
      mode,
      fixedNow: now,
      motion,
      ornament: theme.options.ornament,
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
      theme.options.ornament,
      decorative,
      registerReveal,
      music,
      overlayEl,
      rsvp,
      wishes,
    ],
  );

  const showParticles = motion === 'lively' && theme.decorations.includes('particles');
  const Page = mode === 'public' ? 'main' : 'div';
  const pageFramed = theme.options.cardStyle === 'flat' && theme.options.frame !== 'none';

  return (
    <RendererContext.Provider value={ctx}>
      <div
        className={`inv-root${className ? ` ${className}` : ''}`}
        style={style}
        data-testid="invitation"
        data-mode={mode}
        data-anim={theme.animation_level}
        data-motion={motion}
        data-ornament={theme.options.ornament}
        data-frame={theme.options.frame}
        data-card={theme.options.cardStyle}
        data-texture={theme.background.type === 'texture' ? (theme.background.texture ?? 'none') : 'none'}
        data-button={theme.button_style}
        data-spacing={theme.options.sectionSpacing}
        data-script={script ? 'true' : 'false'}
        data-tone={dark ? 'dark' : 'light'}
        data-opening={showOpening ? 'shown' : 'done'}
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
          {!hasContentSections(model.sections, mode) ? <FallbackCard /> : null}
          {visible.map((s) => {
            const def = getSectionDef(s.type);
            const Comp =
              def?.availability === 'placeholder' ? PlaceholderSection : SECTION_COMPONENTS[s.type];
            if (!Comp) return null;
            return (
              <SectionBoundary key={s.id} type={s.type}>
                <Comp section={s} content={contents.get(s.id) ?? {}} />
              </SectionBoundary>
            );
          })}
        </Page>
        {!showOpening && <MusicButton />}
        <div className="inv-overlay" ref={setOverlayEl} />
      </div>
    </RendererContext.Provider>
  );
}

export default InvitationRenderer;
export type { RenderMode };
