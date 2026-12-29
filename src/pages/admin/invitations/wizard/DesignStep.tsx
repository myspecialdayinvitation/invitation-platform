import { useState, type CSSProperties } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Check, ChevronDown, RotateCcw } from 'lucide-react';
import { Card } from '@/components/ui/Feedback';
import { Segmented, Toggle } from '@/components/ui/Toggle';
import { FONT_PAIR_PRESETS, googleFontsUrl } from '@/lib/catalog/fontPairs';
import { SYSTEM_TEMPLATES } from '@/lib/catalog/templates';
import {
  CARD_ACCENTS,
  CARD_STYLES,
  DECORATION_TOGGLES,
  FRAMES,
  MILESTONE_BADGES,
  OPENING_STYLES,
  ORNAMENTS,
  PAGE_DECORS,
  PALETTE_KEYS,
  PALETTE_LABELS,
  PALETTE_PRESETS,
  SECTION_SPACINGS,
  TEXTURES,
  BACKDROPS,
  CARD_SHAPES,
  LINER_PATTERNS,
  SEAL_STYLES,
  STAMP_MOTIFS,
  TEXT_ALIGNS,
  type CardAccent,
  type MilestoneBadge,
  type PageDecor,
  type Stationery,
  type DecorationToggle,
  type Palette,
  type TextureKey,
  type ThemeOptions,
} from '@/lib/catalog/theme';
import { HEX_COLOR } from '@/features/sections/fields';
import { useStylesheets } from '@/features/theme/fonts';
import {
  AVAILABLE_FONT_FAMILIES,
  themeStationery,
  type AdvancedTypography,
  type ThemeSettings,
} from '@/features/theme/model';
import { cn } from '@/lib/utils';
import type { RenderModel } from '@/features/invitations/model';
import { CardAccentLayer, MilestoneBadgeArt } from '@/features/renderer/stationery/birthdayElements';
import { CardThumb } from '@/features/renderer/stationery/CardThumb';
import type { FieldErrors } from './validation';

const ALL_FONT_URLS = FONT_PAIR_PRESETS.map((p) => googleFontsUrl(p));

const PALETTE_CHOICES: { key: string; label: string; palette: Palette }[] = [
  ...PALETTE_PRESETS,
  ...SYSTEM_TEMPLATES.map((t) => ({ key: `tpl-${t.slug}`, label: t.name, palette: t.theme.palette })),
];

function samePalette(a: Palette, b: Palette): boolean {
  return PALETTE_KEYS.every((k) => a[k].toLowerCase() === b[k].toLowerCase());
}

function ColorInput({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | undefined;
}) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <div className="flex items-center gap-3">
      <input
        type="color"
        aria-label={`${label} color picker`}
        value={HEX_COLOR.test(value) ? value : '#000000'}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="border-line-strong size-10 shrink-0 cursor-pointer rounded-lg border bg-transparent p-0.5"
      />
      <label className="min-w-0 flex-1">
        <span className="text-ink-soft block text-xs font-medium">{label}</span>
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (HEX_COLOR.test(e.target.value)) onChange(e.target.value.toUpperCase());
          }}
          aria-invalid={!!error || !HEX_COLOR.test(text) || undefined}
          className={cn(
            'bg-surface h-9 w-full rounded-lg border px-2 font-mono text-sm uppercase',
            HEX_COLOR.test(text) ? 'border-line-strong' : 'border-danger',
          )}
          spellCheck={false}
        />
      </label>
    </div>
  );
}

const GRADIENT_RE = /^linear-gradient\((\d{1,3})deg,\s*(#[0-9a-fA-F]{6})\s+0%,\s*(#[0-9a-fA-F]{6})\s+100%\)$/;

function Swatches({ palette }: { palette: Palette }) {
  return (
    <span className="flex h-6 overflow-hidden rounded-md border border-black/5" aria-hidden>
      {(['background', 'secondary', 'primary', 'accent', 'text'] as const).map((k) => (
        <span key={k} className="h-full w-5" style={{ background: palette[k] }} />
      ))}
    </span>
  );
}

function SectionCard({
  title,
  children,
  description,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h3 className="font-display text-lg font-medium">{title}</h3>
        {description ? <p className="text-muted text-sm">{description}</p> : null}
      </div>
      {children}
    </Card>
  );
}

export function DesignStep({
  theme,
  errors,
  onChange,
  previewModel,
}: {
  theme: ThemeSettings;
  errors: FieldErrors;
  onChange: (updater: (t: ThemeSettings) => ThemeSettings) => void;
  /** current invitation, for the card & envelope preview */
  previewModel?: RenderModel;
}) {
  useStylesheets(ALL_FONT_URLS);
  const set = (patch: Partial<ThemeSettings>) => onChange((t) => ({ ...t, ...patch }));
  const setOpt = (patch: Partial<ThemeOptions>) =>
    onChange((t) => ({ ...t, options: { ...t.options, ...patch } }));
  const setAdv = (patch: Partial<AdvancedTypography>) =>
    onChange((t) => ({ ...t, advanced_typography: { ...(t.advanced_typography ?? {}), ...patch } }));
  const [advOpen, setAdvOpen] = useState(!!theme.advanced_typography);
  const adv = theme.advanced_typography ?? {};
  const grad = GRADIENT_RE.exec(theme.background.type === 'gradient' ? theme.background.value : '');

  const setGradient = (angle: number, c1: string, c2: string) =>
    set({ background: { type: 'gradient', value: `linear-gradient(${angle}deg,${c1} 0%,${c2} 100%)` } });

  return (
    <div className="space-y-5">
      <StationeryPanel theme={theme} onChange={onChange} previewModel={previewModel} />
      <BirthdayElementsPanel theme={theme} onChange={onChange} />
      <SectionCard title="Colors" description="Start from a palette, then fine-tune any color.">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3" role="radiogroup" aria-label="Palettes">
          {PALETTE_CHOICES.map((p) => {
            const active = samePalette(p.palette, theme.palette);
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  onChange((t) => ({
                    ...t,
                    palette: { ...p.palette },
                    background:
                      t.background.type === 'solid'
                        ? { type: 'solid', value: p.palette.background }
                        : t.background,
                  }))
                }
                className={cn(
                  'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm',
                  active ? 'border-accent bg-accent-soft' : 'border-line hover:border-ink/25',
                )}
              >
                <span className="truncate">{p.label}</span>
                <Swatches palette={p.palette} />
              </button>
            );
          })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {PALETTE_KEYS.map((k) => (
            <ColorInput
              key={k}
              label={PALETTE_LABELS[k]}
              value={theme.palette[k]}
              error={errors[`palette.${k}`]}
              onChange={(v) => onChange((t) => ({ ...t, palette: { ...t.palette, [k]: v } }))}
            />
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Typography" description="Font pairings are designed to work together.">
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Font pairing">
          {FONT_PAIR_PRESETS.map((p) => {
            const active = theme.font_pair_preset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set({ font_pair_preset: p.key })}
                className={cn(
                  'rounded-xl border px-4 py-3 text-left',
                  active ? 'border-accent bg-accent-soft' : 'border-line hover:border-ink/25',
                )}
              >
                <span
                  className="text-ink block truncate text-2xl leading-tight"
                  style={{ fontFamily: `'${p.heading.family}', ${p.heading.fallback}` }}
                >
                  Celebrate with us
                </span>
                <span
                  className="text-ink-soft block text-sm"
                  style={{ fontFamily: `'${p.body.family}', ${p.body.fallback}` }}
                >
                  {p.label}
                </span>
                <span className="text-muted mt-0.5 block text-xs">{p.mood}</span>
              </button>
            );
          })}
        </div>

        <div className="border-line space-y-4 border-t pt-4" data-testid="typography-controls">
          <div>
            <p className="text-ink-soft mb-2 text-sm font-medium" id="text-align-label">
              Text alignment
            </p>
            <div
              role="radiogroup"
              aria-labelledby="text-align-label"
              className="bg-sunken inline-flex rounded-xl p-1"
            >
              {TEXT_ALIGNS.map((a) => {
                const current = theme.options.textAlign ?? 'center';
                const active = current === a.key;
                const Icon =
                  a.key === 'left' ? AlignLeft : a.key === 'right' ? AlignRight : AlignCenter;
                return (
                  <button
                    key={a.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setOpt({ textAlign: a.key })}
                    className={cn(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
                      active ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <RangeField
                label="Heading size"
                min={0.75}
                max={1.5}
                step={0.05}
                value={adv.headingScale ?? 1}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => setAdv({ headingScale: v })}
              />
              <div className="flex gap-1.5" role="group" aria-label="Heading size presets">
                {[
                  { label: 'S', value: 0.85 },
                  { label: 'M', value: 1 },
                  { label: 'L', value: 1.2 },
                ].map((preset) => {
                  const active = Math.abs((adv.headingScale ?? 1) - preset.value) < 0.01;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setAdv({ headingScale: preset.value })}
                      className={cn(
                        'min-h-8 rounded-lg border px-3 text-xs font-medium',
                        active
                          ? 'border-accent bg-accent-soft text-accent-ink'
                          : 'border-line text-ink-soft hover:text-ink',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <RangeField
                label="Body text size"
                min={14}
                max={22}
                step={1}
                value={adv.baseSize ?? 16}
                format={(v) => `${v}px`}
                onChange={(v) => setAdv({ baseSize: v })}
              />
              <div className="flex gap-1.5" role="group" aria-label="Body text size presets">
                {[
                  { label: 'S', value: 14 },
                  { label: 'M', value: 16 },
                  { label: 'L', value: 18 },
                ].map((preset) => {
                  const active = (adv.baseSize ?? 16) === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setAdv({ baseSize: preset.value })}
                      className={cn(
                        'min-h-8 rounded-lg border px-3 text-xs font-medium',
                        active
                          ? 'border-accent bg-accent-soft text-accent-ink'
                          : 'border-line text-ink-soft hover:text-ink',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="border-line rounded-xl border">
          <button
            type="button"
            aria-expanded={advOpen}
            aria-controls="advanced-typography"
            onClick={() => setAdvOpen((o) => !o)}
            className="text-ink-soft hover:text-ink flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
          >
            Advanced typography
            <ChevronDown className={cn('size-4 transition-transform', advOpen && 'rotate-180')} aria-hidden />
          </button>
          {advOpen ? (
            <div id="advanced-typography" className="border-line space-y-4 border-t px-4 py-4">
              <p className="text-muted text-xs">Optional overrides on top of the pairing above.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {(['headingFamily', 'bodyFamily'] as const).map((k) => (
                  <label key={k} className="space-y-1.5 text-sm">
                    <span className="text-ink-soft block font-medium">
                      {k === 'headingFamily' ? 'Heading font' : 'Body font'}
                    </span>
                    <select
                      value={adv[k] ?? ''}
                      onChange={(e) => setAdv({ [k]: e.target.value || undefined })}
                      className="border-line-strong bg-surface h-10 w-full rounded-xl border px-3"
                    >
                      <option value="">From pairing</option>
                      {AVAILABLE_FONT_FAMILIES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <RangeField
                label="Heading letter-spacing"
                min={-0.02}
                max={0.3}
                step={0.01}
                value={adv.letterSpacing ?? 0}
                format={(v) => `${v.toFixed(2)}em`}
                onChange={(v) => setAdv({ letterSpacing: v })}
              />
              <RangeField
                label="Heading weight"
                min={300}
                max={800}
                step={100}
                value={adv.headingWeight ?? 400}
                format={(v) => String(v)}
                onChange={(v) => setAdv({ headingWeight: v })}
              />
              <button
                type="button"
                onClick={() => {
                  set({ advanced_typography: null });
                  setOpt({ textAlign: 'center' });
                }}
                className="text-ink-soft hover:text-ink inline-flex items-center gap-1.5 text-sm"
              >
                <RotateCcw className="size-3.5" /> Reset to pairing defaults
              </button>
            </div>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="Background">
        <Segmented
          label="Background type"
          value={theme.background.type}
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'gradient', label: 'Gradient' },
            { value: 'texture', label: 'Texture' },
          ]}
          onChange={(type) =>
            set({
              background:
                type === 'solid'
                  ? { type, value: theme.palette.background }
                  : type === 'gradient'
                    ? {
                        type,
                        value: `linear-gradient(180deg,${theme.palette.background} 0%,${theme.palette.secondary} 100%)`,
                      }
                    : { type, value: '', texture: theme.background.texture ?? 'paper' },
            })
          }
        />
        {theme.background.type === 'solid' ? (
          <ColorInput
            label="Background color"
            value={HEX_COLOR.test(theme.background.value) ? theme.background.value : theme.palette.background}
            onChange={(v) => set({ background: { type: 'solid', value: v } })}
          />
        ) : null}
        {theme.background.type === 'gradient' ? (
          grad ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <ColorInput
                label="From"
                value={grad[2]!}
                onChange={(v) => setGradient(Number(grad[1]), v, grad[3]!)}
              />
              <ColorInput
                label="To"
                value={grad[3]!}
                onChange={(v) => setGradient(Number(grad[1]), grad[2]!, v)}
              />
              <RangeField
                label="Angle"
                min={0}
                max={360}
                step={15}
                value={Number(grad[1])}
                format={(v) => `${v}°`}
                onChange={(v) => setGradient(v, grad[2]!, grad[3]!)}
              />
            </div>
          ) : (
            <div className="text-muted flex flex-wrap items-center gap-3 text-sm">
              <span className="h-8 w-24 rounded-lg border" style={{ background: theme.background.value }} />
              Template gradient.
              <button
                type="button"
                className="text-accent font-medium"
                onClick={() => setGradient(180, theme.palette.background, theme.palette.secondary)}
              >
                Customize
              </button>
            </div>
          )
        ) : null}
        {theme.background.type === 'texture' ? (
          <label className="block space-y-1.5 text-sm">
            <span className="text-ink-soft block font-medium">Texture</span>
            <select
              value={theme.background.texture ?? 'paper'}
              onChange={(e) =>
                set({ background: { type: 'texture', value: '', texture: e.target.value as TextureKey } })
              }
              className="border-line-strong bg-surface h-10 w-full rounded-xl border px-3"
            >
              {TEXTURES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </SectionCard>

      <SectionCard title="Decoration & layout">
        <div className="grid gap-4 sm:grid-cols-2">
          <OptionSelect
            label="Decorative elements"
            value={theme.options.ornament}
            options={ORNAMENTS}
            onChange={(v) => setOpt({ ornament: v })}
          />
          <OptionSelect
            label="Borders / frames"
            value={theme.options.frame}
            options={FRAMES}
            onChange={(v) => setOpt({ frame: v })}
          />
          <OptionSelect
            label="Section cards"
            value={theme.options.cardStyle}
            options={CARD_STYLES}
            onChange={(v) => setOpt({ cardStyle: v })}
          />
          <OptionSelect
            label="Opening screen"
            value={theme.options.opening}
            options={OPENING_STYLES}
            onChange={(v) => setOpt({ opening: v })}
          />
        </div>
        <div>
          {DECORATION_TOGGLES.map((d) => (
            <Toggle
              key={d.key}
              label={d.label}
              checked={theme.decorations.includes(d.key)}
              onChange={(on) =>
                set({
                  decorations: on
                    ? [...theme.decorations, d.key as DecorationToggle]
                    : theme.decorations.filter((x) => x !== d.key),
                })
              }
            />
          ))}
        </div>
        <Segmented
          label="Button style"
          value={theme.button_style}
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'pill', label: 'Pill' },
            { value: 'outline', label: 'Outline' },
            { value: 'soft', label: 'Soft' },
            { value: 'ghost', label: 'Ghost' },
          ]}
          onChange={(v) => set({ button_style: v })}
        />
        <Segmented
          label="Section spacing"
          value={theme.options.sectionSpacing}
          options={SECTION_SPACINGS.map((s) => ({ value: s.key, label: s.label }))}
          onChange={(v) => setOpt({ sectionSpacing: v })}
        />
        <Segmented
          label="Animation"
          value={theme.animation_level}
          options={[
            { value: 'none', label: 'None' },
            { value: 'subtle', label: 'Subtle' },
            { value: 'lively', label: 'Lively' },
          ]}
          onChange={(v) => set({ animation_level: v })}
        />
        <RangeField
          label="Corner roundness"
          min={0}
          max={40}
          step={1}
          value={theme.options.radius}
          format={(v) => `${v}px`}
          onChange={(v) => setOpt({ radius: v })}
        />
        <p className="text-muted text-xs">
          Guests who turn on “reduce motion” on their device never see animations, whatever you choose here.
        </p>
      </SectionCard>
    </div>
  );
}

function OptionSelect<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K;
  options: readonly { key: K; label: string }[];
  onChange: (v: K) => void;
}) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="text-ink-soft block font-medium">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as K)}
        className="border-line-strong bg-surface h-10 w-full rounded-xl border px-3"
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="text-ink-soft flex justify-between font-medium">
        {label} <span className="text-muted font-mono text-xs">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-accent w-full"
      />
    </label>
  );
}

// ---------------------------------------------------------------------------
// Card & envelope (stationery)
// ---------------------------------------------------------------------------
const STATIONERY_PRESETS: { key: string; label: string; st: Stationery }[] = SYSTEM_TEMPLATES.flatMap((t) =>
  t.theme.options.stationery ? [{ key: t.slug, label: t.name, st: t.theme.options.stationery }] : [],
);

function sameStationery(a: Stationery, b: Stationery): boolean {
  return (Object.keys(a) as (keyof Stationery)[]).every(
    (k) => String(a[k]).toLowerCase() === String(b[k]).toLowerCase(),
  );
}

function EnvelopeSwatch({ st }: { st: Stationery }) {
  return (
    <span className="relative block h-9 w-12 shrink-0" aria-hidden>
      <span
        className="absolute inset-x-0 bottom-0 h-7 rounded-[3px]"
        style={{ background: st.envelopeColor }}
      />
      <span
        className="absolute inset-x-1 top-0 h-5"
        style={{ background: st.linerColor, clipPath: 'polygon(0 100%, 100% 100%, 50% 0)' }}
      />
      <span
        className="absolute inset-x-0 bottom-0 h-7"
        style={{ background: st.envelopeColor, clipPath: 'polygon(0 0, 50% 55%, 100% 0, 100% 100%, 0 100%)' }}
      />
      <span
        className="absolute right-1 bottom-1 h-5 w-4 rounded-[1px] shadow-sm"
        style={{ background: st.cardColor }}
      />
      {st.seal !== 'none' ? (
        <span
          className="absolute top-[18px] left-1/2 size-2.5 -translate-x-1/2 rounded-full"
          style={{ background: st.sealColor }}
        />
      ) : null}
    </span>
  );
}

function StationeryPanel({
  theme,
  onChange,
  previewModel,
}: {
  theme: ThemeSettings;
  onChange: (updater: (t: ThemeSettings) => ThemeSettings) => void;
  previewModel?: RenderModel;
}) {
  const st = themeStationery(theme);
  const [more, setMore] = useState(false);
  const enabled = theme.options.opening === 'stationery';
  const setSt = (patch: Partial<Stationery>) =>
    onChange((t) => ({
      ...t,
      options: { ...t.options, stationery: { ...themeStationery(t), ...patch } },
    }));
  return (
    <SectionCard
      title="Card & envelope"
      description="Guests first see a sealed envelope; it opens and the card slides out on top of your event page."
    >
      <div className="grid gap-5 md:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <Toggle
            label="Open with the card & envelope"
            checked={enabled}
            onChange={(on) =>
              onChange((t) => ({ ...t, options: { ...t.options, opening: on ? 'stationery' : 'fade' } }))
            }
          />
          <div>
            <p className="text-ink-soft mb-2 text-sm font-medium" id="st-presets">
              Envelope style
            </p>
            <div
              className="grid grid-cols-2 gap-2 lg:grid-cols-3"
              role="radiogroup"
              aria-labelledby="st-presets"
            >
              {STATIONERY_PRESETS.map((p) => {
                const active = sameStationery(p.st, st);
                return (
                  <button
                    key={p.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSt({ ...p.st })}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-sm',
                      active ? 'border-accent bg-accent-soft' : 'border-line hover:border-ink/25',
                    )}
                  >
                    <EnvelopeSwatch st={p.st} />
                    <span className="min-w-0 truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <OptionSelect
              label="Liner pattern"
              value={st.liner}
              options={LINER_PATTERNS}
              onChange={(v) => setSt({ liner: v })}
            />
            <OptionSelect
              label="Card shape"
              value={st.cardShape}
              options={CARD_SHAPES}
              onChange={(v) => setSt({ cardShape: v })}
            />
          </div>
          <button
            type="button"
            className="text-ink-soft hover:text-ink inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
          >
            <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} aria-hidden />
            More options
          </button>
          {more ? (
            <div className="space-y-4" data-testid="stationery-more">
              <div className="grid gap-4 sm:grid-cols-2">
                <ColorInput
                  label="Envelope"
                  value={st.envelopeColor}
                  onChange={(v) => setSt({ envelopeColor: v })}
                />
                <ColorInput
                  label="Card paper"
                  value={st.cardColor}
                  onChange={(v) => setSt({ cardColor: v })}
                />
                <ColorInput
                  label="Liner background"
                  value={st.linerColor}
                  onChange={(v) => setSt({ linerColor: v })}
                />
                <ColorInput
                  label="Liner pattern"
                  value={st.linerInk}
                  onChange={(v) => setSt({ linerInk: v })}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <OptionSelect
                  label="Seal"
                  value={st.seal}
                  options={SEAL_STYLES}
                  onChange={(v) => setSt({ seal: v })}
                />
                {st.seal !== 'none' ? (
                  <ColorInput
                    label="Seal color"
                    value={st.sealColor}
                    onChange={(v) => setSt({ sealColor: v })}
                  />
                ) : (
                  <span />
                )}
                <OptionSelect
                  label="Backdrop"
                  value={st.backdrop}
                  options={BACKDROPS}
                  onChange={(v) => setSt({ backdrop: v })}
                />
                <ColorInput
                  label="Backdrop color"
                  value={st.backdropColor}
                  onChange={(v) => setSt({ backdropColor: v })}
                />
              </div>
              <Toggle label="Postage stamp" checked={st.stamp} onChange={(on) => setSt({ stamp: on })} />
              {st.stamp ? (
                <OptionSelect
                  label="Stamp picture"
                  value={st.stampMotif}
                  options={STAMP_MOTIFS}
                  onChange={(v) => setSt({ stampMotif: v })}
                />
              ) : null}
            </div>
          ) : null}
        </div>
        {previewModel ? (
          <div
            className="bg-sunken flex items-center justify-center self-start rounded-xl p-4"
            data-testid="stationery-preview"
          >
            <CardThumb model={{ ...previewModel, theme }} width={190} />
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// 1st birthday & celebration elements
// ---------------------------------------------------------------------------
function BirthdayElementsPanel({
  theme,
  onChange,
}: {
  theme: ThemeSettings;
  onChange: (updater: (t: ThemeSettings) => ThemeSettings) => void;
}) {
  const badge: MilestoneBadge = theme.options.milestoneBadge ?? 'none';
  const accents: CardAccent[] = theme.options.cardAccents ?? [];
  const p = theme.palette;
  const swatchVars = {
    '--inv-primary': p.primary,
    '--inv-secondary': p.secondary,
    '--inv-accent': p.accent,
    '--st-card': themeStationery(theme).cardColor,
    '--inv-font-ui': "'Google Sans', system-ui, sans-serif",
  } as CSSProperties;

  const setBadge = (next: MilestoneBadge) =>
    onChange((t) => ({ ...t, options: { ...t.options, milestoneBadge: next } }));

  const toggleAccent = (key: CardAccent) =>
    onChange((t) => {
      const cur = t.options.cardAccents ?? [];
      const next = cur.includes(key)
        ? cur.filter((x) => x !== key)
        : cur.length < 3
          ? [...cur, key]
          : cur;
      return { ...t, options: { ...t.options, cardAccents: next } };
    });

  return (
    <SectionCard
      title="1st birthday & celebration elements"
      description="Add a milestone topper and festive illustrations tailored to your colors."
    >
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-ink-soft text-sm font-medium" id="milestone-badge-label">
            Milestone topper
          </p>
          <span className="text-muted text-xs">Shown on the front of the card</span>
        </div>
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          role="radiogroup"
          aria-labelledby="milestone-badge-label"
          style={swatchVars}
        >
          {MILESTONE_BADGES.map((item) => {
            const active = badge === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setBadge(item.key)}
                className={cn(
                  'group flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors',
                  active ? 'border-accent bg-accent-soft' : 'border-line hover:border-ink/25 bg-surface',
                )}
              >
                <span
                  className="flex h-14 w-full items-center justify-center rounded-lg border border-black/5"
                  style={{ background: themeStationery(theme).cardColor }}
                  aria-hidden
                >
                  {item.key === 'none' ? (
                    <span className="text-muted text-xs">No topper</span>
                  ) : (
                    <MilestoneBadgeArt kind={item.key} className="!h-12 !w-auto" />
                  )}
                </span>
                <span className="text-ink text-xs font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-line space-y-2.5 border-t pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-ink-soft text-sm font-medium" id="card-accents-label">
            Card decorations
          </p>
          <span className="text-muted text-xs">{accents.length}/3 selected</span>
        </div>
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          role="group"
          aria-labelledby="card-accents-label"
          style={swatchVars}
        >
          {CARD_ACCENTS.map((item) => {
            const active = accents.includes(item.key);
            const atMax = !active && accents.length >= 3;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                disabled={atMax}
                onClick={() => toggleAccent(item.key)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors',
                  active
                    ? 'border-accent bg-accent-soft'
                    : 'border-line hover:border-ink/25 bg-surface disabled:cursor-not-allowed disabled:opacity-45',
                )}
              >
                {active ? (
                  <span
                    className="bg-accent absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full text-white"
                    aria-hidden
                  >
                    <Check className="size-2.5" strokeWidth={3} />
                  </span>
                ) : null}
                <span
                  className="relative block h-14 w-10 overflow-hidden rounded border border-black/8"
                  style={{ background: themeStationery(theme).cardColor }}
                  aria-hidden
                >
                  <CardAccentLayer accents={[item.key]} />
                </span>
                <span className="text-ink text-xs font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
        {accents.length ? (
          <button
            type="button"
            onClick={() => onChange((t) => ({ ...t, options: { ...t.options, cardAccents: [] } }))}
            className="text-ink-soft hover:text-ink inline-flex items-center gap-1.5 text-xs font-medium"
          >
            <RotateCcw className="size-3" aria-hidden /> Clear decorations
          </button>
        ) : null}
      </div>

      <div className="border-line space-y-2.5 border-t pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-ink-soft text-sm font-medium" id="page-decor-label">
            Page 2 side elements
          </p>
          <span className="text-muted text-xs">Scattered lightly in the left &amp; right margins</span>
        </div>
        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-labelledby="page-decor-label"
        >
          {PAGE_DECORS.map((item) => {
            const current: PageDecor = theme.options.pageDecor ?? 'auto';
            const active = current === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange((t) => ({ ...t, options: { ...t.options, pageDecor: item.key } }))}
                className={cn(
                  'min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-accent bg-accent-soft text-accent-ink'
                    : 'border-line text-ink-soft hover:text-ink hover:border-ink/25 bg-surface',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </SectionCard>
  );
}
