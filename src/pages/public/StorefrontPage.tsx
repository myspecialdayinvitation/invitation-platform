import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarHeart,
  Check,
  Gift,
  Images,
  KeyRound,
  MailOpen,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
  WandSparkles,
  X,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { buttonClass } from '@/components/ui/buttonStyles';
import { CardThumb } from '@/features/renderer/stationery/CardThumb';
import { sampleRenderModel } from '@/features/renderer/sample';
import { SYSTEM_TEMPLATES, type SystemTemplate } from '@/lib/catalog/templates';
import { cn } from '@/lib/utils';

type GalleryGroup = 'all' | 'birthdays' | 'weddings' | 'family' | 'corporate';
type SortMode = 'featured' | 'az';

function groupForTemplate(t: SystemTemplate): Exclude<GalleryGroup, 'all'> {
  if (['first-birthday', 'kids-birthday', 'milestone-birthday', 'debut'].includes(t.categorySlug)) {
    return 'birthdays';
  }
  if (t.categorySlug === 'wedding') return 'weddings';
  if (t.categorySlug === 'corporate-event') return 'corporate';
  return 'family';
}

function relLum(r: number, g: number, b: number): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
}

function contrastRatio(l1: number, l2: number): number {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseHex(hex: string): [number, number, number] | null {
  const h = hex.replace('#', '');
  if (h.length !== 6) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function contrastInk(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return '#ffffff';
  const l = relLum(rgb[0], rgb[1], rgb[2]);
  return contrastRatio(l, 0.015) >= contrastRatio(l, 1) ? '#1f2937' : '#ffffff';
}

function safePillColors(hex: string): { bg: string; fg: string } {
  const rgb = parseHex(hex);
  if (!rgb) return { bg: '#1f2937', fg: '#ffffff' };
  const l = relLum(rgb[0], rgb[1], rgb[2]);
  if (contrastRatio(l, 1) >= 4.6) return { bg: hex, fg: '#ffffff' };
  if (contrastRatio(l, 0.015) >= 4.6) return { bg: hex, fg: '#1f2937' };
  // Mid-tone palette (e.g. muted rose/sage): gently deepen so white text exceeds 4.6:1.
  const darken = (v: number) => Math.max(0, Math.round(v * 0.76));
  const bg = `rgb(${darken(rgb[0])}, ${darken(rgb[1])}, ${darken(rgb[2])})`;
  return { bg, fg: '#ffffff' };
}

const GROUP_LABELS: Record<GalleryGroup, string> = {
  all: 'All themes',
  birthdays: 'Birthdays',
  weddings: 'Weddings',
  family: 'Family & Heritage',
  corporate: 'Corporate',
};

const OCCASION_SUBTITLE: Record<Exclude<GalleryGroup, 'all'>, string> = {
  birthdays: 'Birthday & Debut',
  weddings: 'Wedding',
  family: 'Family & Heritage',
  corporate: 'Corporate',
};

const CUSTOM_CARD_META: Record<GalleryGroup, { title: string; subtitle: string; subject: string }> = {
  all: {
    title: 'Your Custom Theme',
    subtitle: 'Bespoke design',
    subject: 'My Special Day - Custom Theme Request',
  },
  birthdays: {
    title: 'Custom Birthday Theme',
    subtitle: 'Any age or motif',
    subject: 'My Special Day - Custom Birthday Theme',
  },
  weddings: {
    title: 'Custom Wedding Theme',
    subtitle: 'Tailored to your palette',
    subject: 'My Special Day - Custom Wedding Theme',
  },
  family: {
    title: 'Custom Family Theme',
    subtitle: 'Baptism, shower & more',
    subject: 'My Special Day - Custom Family Theme',
  },
  corporate: {
    title: 'Custom Corporate Theme',
    subtitle: 'On-brand event invite',
    subject: 'My Special Day - Custom Corporate Theme',
  },
};

function gridColsClass(totalCards: number): string {
  if (totalCards <= 2) return 'mx-auto max-w-md grid-cols-2';
  if (totalCards === 3) return 'mx-auto max-w-2xl grid-cols-2 sm:grid-cols-3';
  if (totalCards === 4) return 'mx-auto max-w-4xl grid-cols-2 sm:grid-cols-4';
  if (totalCards === 6) return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6';
  return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5';
}

const FEATURES = [
  {
    icon: MailOpen,
    title: 'Envelope & Music',
    body: 'Tactile card-and-envelope reveal with optional background music.',
    tone: 'bg-accent-soft text-accent-ink',
  },
  {
    icon: Images,
    title: 'Photo & Video Collage',
    body: 'Framed gallery collage with lightbox plus YouTube, Vimeo, or video uploads.',
    tone: 'bg-[#e8f0fe] text-[#174ea6]',
  },
  {
    icon: MapPin,
    title: 'Countdown & Maps',
    body: 'Live countdown plus Google Maps, Apple Maps, Waze, and one-tap Copy address.',
    tone: 'bg-gold-soft text-gold',
  },
  {
    icon: MessageCircle,
    title: 'Web + Messenger RSVP',
    body: 'Smart RSVP form paired with Confirm via Messenger that auto-copies the reply.',
    tone: 'bg-success-soft text-success',
  },
  {
    icon: KeyRound,
    title: 'Client RSVP Link + PIN',
    body: 'Hosts track headcount, log Messenger replies, and export Excel — no login needed.',
    tone: 'bg-accent-soft text-accent-ink',
  },
  {
    icon: Gift,
    title: 'Gift QR & Dress Code',
    body: 'Built-in GCash / bank QR cards and visual motif color swatches.',
    tone: 'bg-[#e8f0fe] text-[#174ea6]',
  },
];

const PACKAGES = [
  {
    name: 'Starter',
    tagline: 'Simple & joyful for intimate gatherings',
    badge: null as string | null,
    highlight: false,
    items: [
      '1 interactive envelope template',
      'Event details, date & countdown',
      'Google Maps, Waze & Copy address',
      'Confirm via Messenger button',
      'Mobile, tablet & desktop ready',
    ],
    ctaLabel: 'Browse designs',
    ctaHref: '#designs',
  },
  {
    name: 'Celebration',
    tagline: 'Everything hosts love for birthdays & weddings',
    badge: 'Most popular',
    highlight: true,
    items: [
      'Everything in Starter',
      'Framed photo & video collage',
      'Enriched celebrant / couple story',
      'Full web RSVP form with seat limits',
      'Private Client RSVP Link + PIN & Excel export',
    ],
    ctaLabel: 'Inquire now',
    ctaHref: 'mailto:myspecialday.invitation@gmail.com?subject=My%20Special%20Day%20-%20Celebration%20Package',
  },
  {
    name: 'Signature',
    tagline: 'Bespoke details for milestone celebrations',
    badge: null as string | null,
    highlight: false,
    items: [
      'Everything in Celebration',
      'Custom theme elements & background music',
      'Personalized guest list links & codes',
      'GCash / bank gift QR & dress code swatches',
      'Event-day guest check-in tracker',
    ],
    ctaLabel: 'Inquire now',
    ctaHref: 'mailto:myspecialday.invitation@gmail.com?subject=My%20Special%20Day%20-%20Signature%20Package',
  },
];

export function StorefrontPage() {
  const [group, setGroup] = useState<GalleryGroup>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('featured');

  useEffect(() => {
    document.title = 'My Special Day — Digital Invitations & Live RSVP Platform';
  }, []);

  const samples = useMemo(
    () =>
      SYSTEM_TEMPLATES.map((t) => ({
        template: t,
        group: groupForTemplate(t),
        model: sampleRenderModel(t.slug),
      })),
    [],
  );

  const counts = useMemo(() => {
    const c: Record<GalleryGroup, number> = {
      all: samples.length,
      birthdays: 0,
      weddings: 0,
      family: 0,
      corporate: 0,
    };
    for (const s of samples) c[s.group]++;
    return c;
  }, [samples]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = samples.filter((s) => {
      if (group !== 'all' && s.group !== group) return false;
      if (!q) return true;
      return (
        s.template.name.toLowerCase().includes(q) ||
        s.template.description.toLowerCase().includes(q) ||
        s.template.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        OCCASION_SUBTITLE[s.group].toLowerCase().includes(q)
      );
    });
    if (sort === 'az') {
      return [...list].sort((a, b) => a.template.name.localeCompare(b.template.name));
    }
    return list;
  }, [samples, group, query, sort]);

  const customMeta = CUSTOM_CARD_META[group];
  const totalCards = filtered.length > 0 ? filtered.length + 1 : 0;

  return (
    <div className="bg-canvas text-ink min-h-dvh">
      {/* Header */}
      <header className="border-line/70 sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
        <div aria-hidden className="grid h-[3px] w-full grid-cols-4">
          <span className="bg-brand-berry" />
          <span className="bg-brand-gold" />
          <span className="bg-brand-green" />
          <span className="bg-brand-blue" />
        </div>
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center rounded-lg" aria-label="My Special Day home">
            <Logo size={30} />
          </a>
          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            <a href="#designs" className="text-ink-soft hover:text-ink text-sm font-medium transition-colors">
              Designs
            </a>
            <a href="#features" className="text-ink-soft hover:text-ink text-sm font-medium transition-colors">
              Features
            </a>
            <a href="#packages" className="text-ink-soft hover:text-ink text-sm font-medium transition-colors">
              Packages
            </a>
          </nav>
          <a href="#designs" className={buttonClass('primary', 'sm')}>
            Explore designs
          </a>
        </div>
      </header>

      <main id="top">
        {/* Wavy Pastel Hero with Search & Occasion Filter Toolbar */}
        <section
          className="relative overflow-hidden bg-gradient-to-b from-[#fff5f9] via-[#fef9fc] to-[#f4f7fe]"
          data-testid="storefront-hero"
        >
          {/* Subtle playful confetti dots */}
          <span
            aria-hidden
            className="bg-brand-blue/75 pointer-events-none absolute top-8 left-[6%] size-2.5 rounded-full"
          />
          <span
            aria-hidden
            className="bg-brand-gold/85 pointer-events-none absolute top-14 right-[8%] size-3 rounded-full"
          />
          <span
            aria-hidden
            className="bg-brand-green/70 pointer-events-none absolute bottom-16 left-[12%] size-2 rounded-full"
          />
          <span
            aria-hidden
            className="bg-brand-berry/70 pointer-events-none absolute right-[14%] bottom-20 size-2.5 rounded-full"
          />

          <div className="relative mx-auto max-w-5xl px-4 pt-10 pb-12 text-center sm:px-6 sm:pt-12 sm:pb-14 lg:px-8">
            <div className="border-line/80 text-ink-soft mx-auto mb-3 inline-flex items-center gap-2 rounded-full border bg-white/90 px-3.5 py-1 text-xs font-medium shadow-xs">
              <Sparkles className="text-brand-gold size-3.5 shrink-0" aria-hidden />
              Digital invitations &amp; live RSVP platform
            </div>
            <h1 className="text-ink text-3xl font-medium tracking-tight sm:text-4xl lg:text-5xl">
              Find a theme for <span className="text-accent">your special day.</span>
            </h1>
            <p className="text-muted mx-auto mt-3 max-w-2xl text-sm leading-relaxed sm:text-base">
              Tap any live phone preview to open the envelope, explore the sections, and see your invitation
              come alive on iPhone, Android, and desktop.
            </p>

            {/* Filter + Search Toolbar */}
            <div className="mt-7 flex flex-col items-center justify-center gap-3">
              <div className="relative w-full max-w-md">
                <label htmlFor="storefront-search" className="sr-only">
                  Search invitation themes
                </label>
                <Search
                  className="text-muted pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
                  aria-hidden
                />
                <input
                  id="storefront-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search themes (e.g. princess, floral, debut)…"
                  data-testid="storefront-search"
                  className="border-line-strong text-ink placeholder:text-muted focus:border-accent focus:ring-accent/20 h-11 w-full rounded-full border bg-white pr-10 pl-11 text-sm shadow-xs transition outline-none focus:ring-3"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="text-muted hover:text-ink absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                ) : null}
              </div>

              <div
                className="flex flex-wrap items-center justify-center gap-2"
                role="group"
                aria-label="Filter designs by occasion"
              >
                {(['all', 'birthdays', 'weddings', 'family', 'corporate'] as GalleryGroup[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setGroup(key)}
                    aria-pressed={group === key}
                    data-testid={`storefront-filter-${key}`}
                    className={cn(
                      'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                      group === key
                        ? 'border-accent bg-accent text-white shadow-xs'
                        : 'border-line-strong text-ink-soft hover:bg-sunken bg-white/95',
                    )}
                  >
                    {GROUP_LABELS[key]} ({counts[key]})
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Wavy / Cloud Bottom Edge */}
          <svg
            viewBox="0 0 1440 54"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="text-canvas -mb-px block h-8 w-full fill-current sm:h-11"
          >
            <path d="M0,32 C80,6 160,4 240,26 C320,46 400,12 480,10 C560,8 640,42 720,30 C800,18 880,6 960,24 C1040,42 1120,10 1200,12 C1280,14 1360,38 1440,22 L1440,54 L0,54 Z" />
          </svg>
        </section>

        {/* Dense, Zero-Empty-Space Portrait Phone-Mockup Gallery */}
        <section
          id="designs"
          className="mx-auto max-w-7xl scroll-mt-16 px-4 pt-5 pb-12 sm:px-6 lg:px-8"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-ink text-lg font-medium tracking-tight sm:text-xl">
              {group === 'all' ? 'All live themes' : GROUP_LABELS[group]}
              <span className="text-muted ml-2 text-sm font-normal">
                {filtered.length} {filtered.length === 1 ? 'design' : 'designs'}
              </span>
            </h2>
            <div
              className="border-line inline-flex items-center rounded-full border bg-white p-0.5 shadow-2xs"
              role="group"
              aria-label="Sort themes"
            >
              {(
                [
                  ['featured', 'Featured'],
                  ['az', 'A–Z'],
                ] as [SortMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSort(mode)}
                  aria-pressed={sort === mode}
                  data-testid={`storefront-sort-${mode}`}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                    sort === mode ? 'bg-accent text-white' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="border-line bg-surface mx-auto max-w-lg rounded-2xl border px-6 py-10 text-center">
              <p className="text-ink text-base font-medium">No themes matched “{query}”</p>
              <p className="text-muted mt-1 text-sm">
                Try another keyword, switch occasion, or request a custom design built just for your event.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setGroup('all');
                  }}
                  className={buttonClass('secondary', 'sm')}
                >
                  Clear search
                </button>
                <a
                  href={`mailto:myspecialday.invitation@gmail.com?subject=${encodeURIComponent(customMeta.subject)}`}
                  className={buttonClass('primary', 'sm')}
                >
                  Request custom design
                </a>
              </div>
            </div>
          ) : (
            <div
              className={cn('grid gap-x-4 gap-y-7 sm:gap-x-5 sm:gap-y-8', gridColsClass(totalCards))}
              data-testid="storefront-gallery"
            >
              {filtered.map(({ template, group: itemGroup, model }) => {
                const pal = template.theme.palette;
                const mailHref = `mailto:myspecialday.invitation@gmail.com?subject=${encodeURIComponent(
                  `My Special Day - ${template.name} (${OCCASION_SUBTITLE[itemGroup]})`,
                )}`;
                return (
                  <article
                    key={template.slug}
                    data-testid="storefront-template-card"
                    className="flex flex-col items-center text-center"
                  >
                    <h3 className="text-ink line-clamp-1 text-sm font-medium sm:text-[15px]">
                      {template.name}
                    </h3>
                    <p className="text-muted mt-0.5 mb-2.5 text-[11px] font-medium">
                      {OCCASION_SUBTITLE[itemGroup]}
                    </p>

                    {/* Portrait phone bezel preview */}
                    <Link
                      to={`/preview/template/${template.slug}`}
                      aria-hidden="true"
                      tabIndex={-1}
                      className="group relative w-full max-w-[196px] overflow-hidden rounded-[26px] border-[5px] border-[#1f2937] bg-[#1f2937] shadow-md transition-transform duration-200 hover:-translate-y-1 hover:shadow-lg"
                    >
                      <div
                        className="relative flex aspect-[9/16] w-full flex-col items-center justify-between overflow-hidden rounded-[21px] px-2 pt-4 pb-3"
                        style={{
                          background: `linear-gradient(180deg, ${pal.background} 0%, ${pal.secondary} 100%)`,
                        }}
                      >
                        {/* Dynamic Island notch */}
                        <span
                          aria-hidden
                          className="absolute top-1.5 left-1/2 h-3 w-12 -translate-x-1/2 rounded-full bg-[#1f2937]"
                        />

                        <span
                          className="mt-2.5 max-w-full truncate rounded-full px-2.5 py-0.5 text-[9px] font-semibold tracking-wider uppercase shadow-2xs"
                          style={{
                            color: contrastInk(pal.surface),
                            backgroundColor: pal.surface,
                          }}
                        >
                          Tap to open
                        </span>

                        <div className="my-auto flex w-full items-center justify-center py-1 transition-transform duration-200 group-hover:scale-[1.03]">
                          <CardThumb model={model} width={132} envelope />
                        </div>

                        <div className="flex w-full items-center justify-center gap-1.5 px-1">
                          <span
                            className="h-1.5 flex-1 rounded-full opacity-55"
                            style={{ backgroundColor: pal.primary }}
                          />
                          <span
                            className="h-4 rounded-full px-2.5 text-[8px] leading-4 font-semibold"
                            style={{
                              backgroundColor: safePillColors(pal.primary).bg,
                              color: safePillColors(pal.primary).fg,
                            }}
                          >
                            RSVP
                          </span>
                          <span
                            className="h-1.5 flex-1 rounded-full opacity-40"
                            style={{ backgroundColor: pal.accent }}
                          />
                        </div>
                      </div>
                    </Link>

                    {/* Side-by-side compact pill actions */}
                    <div className="mt-3 grid w-full max-w-[196px] grid-cols-2 gap-2">
                      <Link
                        to={`/preview/template/${template.slug}`}
                        className={buttonClass('secondary', 'sm', 'min-h-9 rounded-full px-2 text-xs')}
                      >
                        Preview
                      </Link>
                      <a
                        href={mailHref}
                        className={buttonClass('primary', 'sm', 'min-h-9 rounded-full px-2 text-xs')}
                      >
                        Inquire
                      </a>
                    </div>
                  </article>
                );
              })}

              {/* Occasion-adaptive Custom Theme card fills the trailing slot cleanly */}
              <article
                data-testid="storefront-custom-card"
                className={cn(
                  'flex flex-col items-center text-center',
                  totalCards % 2 === 1 && 'col-span-2 sm:col-span-1',
                )}
              >
                <h3 className="text-ink line-clamp-1 text-sm font-medium sm:text-[15px]">
                  {customMeta.title}
                </h3>
                <p className="text-muted mt-0.5 mb-2.5 text-[11px] font-medium">{customMeta.subtitle}</p>

                <a
                  href={`mailto:myspecialday.invitation@gmail.com?subject=${encodeURIComponent(customMeta.subject)}`}
                  aria-hidden="true"
                  tabIndex={-1}
                  className={cn(
                    'group relative w-full overflow-hidden rounded-[26px] border-[5px] border-[#1f2937] bg-[#1f2937] shadow-md transition-transform duration-200 hover:-translate-y-1 hover:shadow-lg',
                    totalCards % 2 === 1 ? 'max-w-full sm:max-w-[196px]' : 'max-w-[196px]',
                  )}
                >
                  <div
                    className={cn(
                      'relative flex w-full items-center justify-center overflow-hidden rounded-[21px] bg-gradient-to-b from-[#fff5f9] via-[#fef8ee] to-[#edf4ff] px-4 pt-5 pb-4 text-center',
                      totalCards % 2 === 1
                        ? 'flex-row gap-4 py-5 sm:aspect-[9/16] sm:flex-col sm:gap-0 sm:pt-5 sm:pb-4'
                        : 'aspect-[9/16] flex-col',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'absolute top-1.5 left-1/2 h-3 w-12 -translate-x-1/2 rounded-full bg-[#1f2937]',
                        totalCards % 2 === 1 && 'hidden sm:block',
                      )}
                    />
                    <div
                      className={cn(
                        'border-accent/40 text-accent inline-flex size-12 shrink-0 items-center justify-center rounded-2xl border bg-white/90 shadow-xs transition-transform duration-200 group-hover:scale-105',
                        totalCards % 2 === 1 ? 'sm:mb-3' : 'mb-3',
                      )}
                    >
                      <WandSparkles className="size-6" aria-hidden />
                    </div>
                    <div className={cn(totalCards % 2 === 1 && 'text-left sm:text-center')}>
                      <p className="text-ink text-xs leading-snug font-semibold">Have a motif in mind?</p>
                      <p className="text-muted mt-1 text-[10px] leading-relaxed">
                        We&apos;ll craft colors, artwork, music, and sections around your story.
                      </p>
                      <span className="bg-accent mt-2.5 inline-block rounded-full px-3 py-1 text-[9px] font-semibold tracking-wide text-white uppercase sm:mt-3">
                        Custom made
                      </span>
                    </div>
                  </div>
                </a>

                <div
                  className={cn(
                    'mt-3 w-full',
                    totalCards % 2 === 1 ? 'max-w-full sm:max-w-[196px]' : 'max-w-[196px]',
                  )}
                >
                  <a
                    href={`mailto:myspecialday.invitation@gmail.com?subject=${encodeURIComponent(customMeta.subject)}`}
                    className={buttonClass('primary', 'sm', 'min-h-9 w-full rounded-full px-3 text-xs')}
                  >
                    Request custom
                    <ArrowRight className="size-3.5" aria-hidden />
                  </a>
                </div>
              </article>
            </div>
          )}
        </section>

        {/* Compact "What's inside every invitation" */}
        <section id="features" className="border-line bg-surface scroll-mt-16 border-y">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="mb-7 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-accent text-xs font-medium tracking-wider uppercase">
                  What&apos;s inside every invitation
                </p>
                <h2 className="text-ink mt-1 text-2xl font-medium tracking-tight">
                  Built for joyful Filipino celebrations
                </h2>
              </div>
              <p className="text-muted max-w-md text-xs sm:text-right sm:text-sm">
                Works smoothly inside Facebook Messenger, Viber, WhatsApp, and every mobile browser.
              </p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="border-line bg-canvas flex items-start gap-3.5 rounded-2xl border p-4"
                >
                  <div
                    className={cn(
                      'inline-flex size-9 shrink-0 items-center justify-center rounded-xl',
                      f.tone,
                    )}
                  >
                    <f.icon className="size-4" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-ink text-sm font-medium">{f.title}</h3>
                    <p className="text-muted mt-0.5 text-xs leading-relaxed">{f.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Compact Packages */}
        <section id="packages" className="mx-auto max-w-7xl scroll-mt-16 px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-7 max-w-2xl space-y-1">
            <p className="text-accent text-xs font-medium tracking-wider uppercase">Packages</p>
            <h2 className="text-ink text-2xl font-medium tracking-tight">
              Simple options for every occasion
            </h2>
            <p className="text-muted text-sm">
              Pick the package that fits your celebration — message us for custom quotes and turnaround times.
            </p>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {PACKAGES.map((pkg) => (
              <div
                key={pkg.name}
                className={cn(
                  'bg-surface flex flex-col rounded-2xl border p-5',
                  pkg.highlight ? 'border-accent shadow-card ring-accent/15 ring-2' : 'border-line',
                )}
              >
                <div className="mb-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-ink text-lg font-medium">{pkg.name}</h3>
                    {pkg.badge ? (
                      <span className="bg-accent-soft text-accent-ink rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                        {pkg.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-muted text-xs">{pkg.tagline}</p>
                </div>
                <ul className="mb-5 flex-1 space-y-2 text-sm">
                  {pkg.items.map((item) => (
                    <li key={item} className="text-ink-soft flex items-start gap-2">
                      <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {pkg.ctaHref.startsWith('#') ? (
                  <a href={pkg.ctaHref} className={buttonClass('secondary', 'md', 'w-full')}>
                    {pkg.ctaLabel}
                  </a>
                ) : (
                  <a
                    href={pkg.ctaHref}
                    className={buttonClass(pkg.highlight ? 'primary' : 'secondary', 'md', 'w-full')}
                  >
                    <CalendarHeart className="size-4" aria-hidden />
                    {pkg.ctaLabel}
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-line bg-surface border-t">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-7 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-1 sm:items-start">
            <Logo size={26} />
            <p className="text-muted text-xs">Your special day, beautifully shared.</p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <Link to="/privacy" className="text-muted hover:text-ink transition-colors">
              Privacy notice
            </Link>
            <Link
              to="/admin"
              data-testid="storefront-admin-link"
              className="text-muted hover:text-ink transition-colors"
            >
              Admin sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
