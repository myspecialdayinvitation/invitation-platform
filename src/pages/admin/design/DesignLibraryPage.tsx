import { useState } from 'react';
import { Card, PageHeader } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { DESIGN_TABS } from '@/layouts/areaTabs';
import { FONT_PAIR_PRESETS, getFontPair, googleFontsUrl } from '@/lib/catalog/fontPairs';
import { SYSTEM_TEMPLATES } from '@/lib/catalog/templates';
import {
  FRAMES,
  OPENING_STYLES,
  ORNAMENTS,
  PALETTE_KEYS,
  PALETTE_LABELS,
  PALETTE_PRESETS,
  TEXTURES,
  type Palette,
} from '@/lib/catalog/theme';
import { useStylesheets } from '@/features/theme/fonts';
import { cn } from '@/lib/utils';

type Tab = 'themes' | 'palettes' | 'fonts' | 'decor';
const TABS: { key: Tab; label: string }[] = [
  { key: 'themes', label: 'Design themes' },
  { key: 'palettes', label: 'Color palettes' },
  { key: 'fonts', label: 'Font pairings' },
  { key: 'decor', label: 'Decorative styles' },
];

const label = (list: readonly { key: string; label: string }[], key: string) =>
  list.find((x) => x.key === key)?.label ?? key;

function PaletteStrip({ palette }: { palette: Palette }) {
  return (
    <div className="flex h-12 overflow-hidden rounded-xl border border-black/5">
      {PALETTE_KEYS.map((k) => (
        <div
          key={k}
          className="flex-1"
          style={{ background: palette[k] }}
          title={`${PALETTE_LABELS[k]} ${palette[k]}`}
        />
      ))}
    </div>
  );
}

export function DesignLibraryPage() {
  const [tab, setTab] = useState<Tab>('themes');
  useStylesheets(FONT_PAIR_PRESETS.map((p) => googleFontsUrl(p)));

  return (
    <>
      <PageHeader
        title="Design library"
        description="The building blocks used by templates and the theme editor (Design step of the wizard)."
      />
      <SubTabs label="Designs" tabs={DESIGN_TABS} />
      <div
        role="tablist"
        aria-label="Design library"
        className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap',
              tab === t.key ? 'bg-ink text-white' : 'text-ink-soft hover:bg-sunken',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'themes' ? (
        <ul className="grid gap-4 md:grid-cols-2" role="tabpanel">
          {SYSTEM_TEMPLATES.map((t) => {
            const fp = getFontPair(t.theme.fontPairPreset);
            return (
              <li key={t.slug}>
                <Card className="space-y-3 p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3
                      className="text-ink text-xl"
                      style={
                        fp ? { fontFamily: `'${fp.heading.family}', ${fp.heading.fallback}` } : undefined
                      }
                    >
                      {t.name}
                    </h3>
                    <a
                      className="text-accent text-sm font-medium"
                      href={`${import.meta.env.BASE_URL}preview/template/${t.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Preview
                    </a>
                  </div>
                  <PaletteStrip palette={t.theme.palette} />
                  <dl className="text-ink-soft grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <dt className="text-muted">Fonts</dt>
                    <dd>{fp?.label}</dd>
                    <dt className="text-muted">Ornament</dt>
                    <dd>{label(ORNAMENTS, t.theme.options.ornament)}</dd>
                    <dt className="text-muted">Background</dt>
                    <dd>
                      {t.theme.background.type === 'texture'
                        ? label(TEXTURES, t.theme.background.texture ?? 'none')
                        : t.theme.background.type}
                    </dd>
                    <dt className="text-muted">Frame</dt>
                    <dd>{label(FRAMES, t.theme.options.frame)}</dd>
                    <dt className="text-muted">Opening</dt>
                    <dd>{label(OPENING_STYLES, t.theme.options.opening)}</dd>
                    <dt className="text-muted">Buttons / motion</dt>
                    <dd>
                      {t.theme.buttonStyle} · {t.theme.animationLevel}
                    </dd>
                  </dl>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : null}

      {tab === 'palettes' ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="tabpanel">
          {[
            ...PALETTE_PRESETS,
            ...SYSTEM_TEMPLATES.map((t) => ({ key: t.slug, label: t.name, palette: t.theme.palette })),
          ].map((p) => (
            <li key={p.key}>
              <Card className="space-y-2 p-4">
                <h3 className="text-ink text-sm font-medium">{p.label}</h3>
                <PaletteStrip palette={p.palette} />
                <p className="text-muted font-mono text-[11px] leading-relaxed">
                  {PALETTE_KEYS.map((k) => p.palette[k]).join(' · ')}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}

      {tab === 'fonts' ? (
        <ul className="grid gap-4 md:grid-cols-2" role="tabpanel">
          {FONT_PAIR_PRESETS.map((p) => (
            <li key={p.key}>
              <Card className="space-y-2 p-5">
                <p
                  className="text-ink text-3xl leading-tight"
                  style={{ fontFamily: `'${p.heading.family}', ${p.heading.fallback}` }}
                >
                  Sofia &amp; Miguel
                </p>
                <p
                  className="text-ink-soft text-sm"
                  style={{ fontFamily: `'${p.body.family}', ${p.body.fallback}` }}
                >
                  Join us for an afternoon of love, laughter and cake. Saturday, 14 February, 3:00 PM.
                </p>
                <p className="text-muted text-xs">
                  <strong className="text-ink-soft">{p.label}</strong> - {p.mood}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}

      {tab === 'decor' ? (
        <div className="grid gap-4 md:grid-cols-2" role="tabpanel">
          {[
            { title: 'Ornament families', items: ORNAMENTS },
            { title: 'Background textures', items: TEXTURES },
            { title: 'Borders & frames', items: FRAMES },
            { title: 'Opening screens', items: OPENING_STYLES },
          ].map((g) => (
            <Card key={g.title} className="p-5">
              <h3 className="text-ink mb-2 text-sm font-semibold">{g.title}</h3>
              <ul className="text-ink-soft space-y-1 text-sm">
                {g.items.map((i) => {
                  const users = SYSTEM_TEMPLATES.filter(
                    (t) =>
                      t.theme.options.ornament === i.key ||
                      t.theme.background.texture === i.key ||
                      t.theme.options.frame === i.key ||
                      t.theme.options.opening === i.key,
                  );
                  return (
                    <li key={i.key} className="flex justify-between gap-3">
                      <span>{i.label}</span>
                      <span className="text-muted truncate text-xs">
                        {users.map((u) => u.name).join(', ')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      ) : null}
    </>
  );
}
