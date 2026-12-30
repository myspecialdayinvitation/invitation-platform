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
  Sparkles,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { buttonClass } from '@/components/ui/buttonStyles';
import { CardThumb } from '@/features/renderer/stationery/CardThumb';
import { sampleRenderModel } from '@/features/renderer/sample';
import { SYSTEM_TEMPLATES, type SystemTemplate } from '@/lib/catalog/templates';
import { cn } from '@/lib/utils';

type GalleryGroup = 'all' | 'birthdays' | 'weddings' | 'family' | 'corporate';

function groupForTemplate(t: SystemTemplate): Exclude<GalleryGroup, 'all'> {
  if (['first-birthday', 'kids-birthday', 'milestone-birthday', 'debut'].includes(t.categorySlug)) {
    return 'birthdays';
  }
  if (t.categorySlug === 'wedding') return 'weddings';
  if (t.categorySlug === 'corporate-event') return 'corporate';
  return 'family';
}

const GROUP_LABELS: Record<GalleryGroup, string> = {
  all: 'All',
  birthdays: 'Birthdays',
  weddings: 'Weddings',
  family: 'Family & Heritage',
  corporate: 'Corporate',
};

const FEATURES = [
  {
    icon: MailOpen,
    title: 'Opening Envelope & Music',
    body: 'A tactile card-and-envelope reveal tailored to every celebration, with optional gentle background music.',
    tone: 'bg-accent-soft text-accent-ink',
  },
  {
    icon: Images,
    title: 'Framed Photo & Video Collage',
    body: 'Asymmetrical white-bordered gallery frames with lightbox zoom plus YouTube, Vimeo, or uploaded videos.',
    tone: 'bg-[#e8f0fe] text-[#174ea6]',
  },
  {
    icon: MapPin,
    title: 'Countdown, Maps & Address',
    body: 'Real-time event countdown plus Google Maps, Apple Maps, Waze, and one-tap Copy address for Grab & Angkas.',
    tone: 'bg-gold-soft text-gold',
  },
  {
    icon: MessageCircle,
    title: 'Web RSVP + Messenger Option',
    body: 'Smart RSVP form with seat limits, paired with a direct Confirm via Messenger link that auto-copies the reply.',
    tone: 'bg-success-soft text-success',
  },
  {
    icon: KeyRound,
    title: 'Private Client RSVP Link + PIN',
    body: 'Hosts track live headcount, log Messenger replies, export to Excel, and check guests in — no login needed.',
    tone: 'bg-accent-soft text-accent-ink',
  },
  {
    icon: Gift,
    title: 'Gift QR & Dress Code Swatches',
    body: 'Built-in Filipino celebration essentials including GCash / bank QR cards and visual motif color swatches.',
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

const HERO_SLUGS = ['little-princess', 'floral-romance', 'modern-luxury'] as const;

export function StorefrontPage() {
  const [group, setGroup] = useState<GalleryGroup>('all');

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

  const heroModels = useMemo(
    () => HERO_SLUGS.map((slug) => samples.find((s) => s.template.slug === slug)).filter(Boolean),
    [samples],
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

  const filtered = useMemo(
    () => (group === 'all' ? samples : samples.filter((s) => s.group === group)),
    [samples, group],
  );

  return (
    <div className="bg-canvas text-ink min-h-dvh">
      {/* Header */}
      <header className="border-line bg-canvas/95 sticky top-0 z-30 border-b backdrop-blur">
        <div aria-hidden className="grid h-[3px] w-full grid-cols-4">
          <span className="bg-brand-berry" />
          <span className="bg-brand-gold" />
          <span className="bg-brand-green" />
          <span className="bg-brand-blue" />
        </div>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center rounded-lg" aria-label="My Special Day home">
            <Logo size={32} />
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
        {/* Hero */}
        <section
          className="border-line relative overflow-hidden border-b bg-surface"
          data-testid="storefront-hero"
        >
          {/* Subtle playful confetti dots */}
          <span
            aria-hidden
            className="bg-brand-blue/80 pointer-events-none absolute top-10 left-[8%] size-3 rounded-full"
          />
          <span
            aria-hidden
            className="bg-brand-gold/90 pointer-events-none absolute top-24 right-[10%] size-3.5 rounded-full"
          />
          <span
            aria-hidden
            className="bg-brand-green/80 pointer-events-none absolute bottom-12 left-[14%] size-2.5 rounded-full"
          />
          <span
            aria-hidden
            className="bg-brand-berry/75 pointer-events-none absolute right-[18%] bottom-10 size-3 rounded-full"
          />

          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:px-8">
            <div className="space-y-6 lg:col-span-6">
              <div className="border-line bg-canvas text-ink-soft inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium">
                <Sparkles className="text-brand-gold size-3.5 shrink-0" aria-hidden />
                Digital invitations &amp; live RSVP platform
              </div>
              <h1 className="text-ink text-4xl font-medium tracking-tight sm:text-5xl sm:leading-[1.1]">
                Your special day, beautifully shared.
              </h1>
              <p className="text-muted max-w-xl text-base leading-relaxed sm:text-lg">
                Interactive opening envelopes, framed photo &amp; video collages, live countdowns, Google Maps
                &amp; Waze directions, and effortless RSVPs — ready for iPhone, Android, and desktop.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a href="#designs" className={buttonClass('primary', 'lg')}>
                  Browse {samples.length} live designs
                  <ArrowRight className="size-4" aria-hidden />
                </a>
                <a href="#packages" className={buttonClass('secondary', 'lg')}>
                  See packages
                </a>
              </div>
            </div>

            {/* Live card showcase */}
            <div className="flex items-center justify-center lg:col-span-6" aria-hidden="true">
              <div className="relative flex items-end justify-center gap-2 py-4 sm:gap-4">
                {heroModels.map((item, idx) => {
                  if (!item) return null;
                  const center = idx === 1;
                  return (
                    <div
                      key={item.template.slug}
                      className={cn(
                        'transition-transform duration-300',
                        idx === 0 && '-rotate-6 translate-y-4',
                        center && 'z-10 -translate-y-2',
                        idx === 2 && 'rotate-6 translate-y-4',
                      )}
                    >
                      <CardThumb model={item.model} width={center ? 168 : 132} envelope />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Live Interactive Sample Gallery */}
        <section id="designs" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <p className="text-accent text-xs font-medium tracking-wider uppercase">Live templates</p>
              <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">Try an interactive sample</h2>
              <p className="text-muted max-w-xl text-sm sm:text-base">
                Tap any design to open the real envelope, explore the sections, and see how your guests will
                experience it.
              </p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter designs by occasion">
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
                      ? 'border-accent bg-accent text-white'
                      : 'border-line-strong bg-surface text-ink-soft hover:bg-sunken',
                  )}
                >
                  {GROUP_LABELS[key]} ({counts[key]})
                </button>
              ))}
            </div>
          </div>

          <div
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            data-testid="storefront-gallery"
          >
            {filtered.map(({ template, model }) => (
              <article
                key={template.slug}
                data-testid="storefront-template-card"
                className="border-line bg-surface shadow-card flex flex-col overflow-hidden rounded-2xl border transition-shadow hover:shadow-md"
              >
                <Link
                  to={`/preview/template/${template.slug}`}
                  className="bg-sunken/70 flex items-center justify-center px-6 pt-7 pb-5"
                  aria-hidden="true"
                  tabIndex={-1}
                >
                  <CardThumb model={model} width={168} envelope />
                </Link>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <div className="space-y-1">
                    <h3 className="text-ink text-lg font-medium">{template.name}</h3>
                    <p className="text-muted text-sm leading-relaxed">{template.description}</p>
                  </div>
                  <div className="mt-auto pt-1">
                    <Link
                      to={`/preview/template/${template.slug}`}
                      className={buttonClass('secondary', 'sm', 'w-full')}
                    >
                      Open live sample
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-line bg-surface scroll-mt-20 border-y">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl space-y-1.5">
              <p className="text-accent text-xs font-medium tracking-wider uppercase">What’s included</p>
              <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">
                Built for joyful Filipino celebrations
              </h2>
              <p className="text-muted text-sm sm:text-base">
                More than a static image — every invitation works beautifully in Messenger, Viber, WhatsApp,
                and mobile browsers.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="border-line bg-canvas space-y-3 rounded-2xl border p-6">
                  <div className={cn('inline-flex size-10 items-center justify-center rounded-xl', f.tone)}>
                    <f.icon className="size-5" aria-hidden />
                  </div>
                  <h3 className="text-ink text-base font-medium">{f.title}</h3>
                  <p className="text-muted text-sm leading-relaxed">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Packages */}
        <section id="packages" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-1.5">
            <p className="text-accent text-xs font-medium tracking-wider uppercase">Packages</p>
            <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">
              Simple options for every occasion
            </h2>
            <p className="text-muted text-sm sm:text-base">
              Pick the package that fits your celebration — message us for custom quotes and turnaround times.
            </p>
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            {PACKAGES.map((pkg) => (
              <div
                key={pkg.name}
                className={cn(
                  'bg-surface flex flex-col rounded-2xl border p-6',
                  pkg.highlight ? 'border-accent shadow-card ring-accent/15 ring-2' : 'border-line',
                )}
              >
                <div className="mb-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-ink text-xl font-medium">{pkg.name}</h3>
                    {pkg.badge ? (
                      <span className="bg-accent-soft text-accent-ink rounded-full px-3 py-1 text-xs font-medium">
                        {pkg.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-muted text-sm">{pkg.tagline}</p>
                </div>
                <ul className="mb-6 flex-1 space-y-2.5 text-sm">
                  {pkg.items.map((item) => (
                    <li key={item} className="text-ink-soft flex items-start gap-2.5">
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
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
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
