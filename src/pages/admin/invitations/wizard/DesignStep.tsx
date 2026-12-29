import { useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { Card } from '@/components/ui/Feedback';
import { Segmented, Toggle } from '@/components/ui/Toggle';
import { FONT_PAIR_PRESETS, googleFontsUrl } from '@/lib/catalog/fontPairs';
import { SYSTEM_TEMPLATES } from '@/lib/catalog/templates';
import {
  CARD_STYLES,
  DECORATION_TOGGLES,
  FRAMES,
  OPENING_STYLES,
  ORNAMENTS,
  PALETTE_KEYS,
  PALETTE_LABELS,
  PALETTE_PRESETS,
  SECTION_SPACINGS,
  TEXTURES,
  type DecorationToggle,
  type Palette,
  type TextureKey,
  type ThemeOptions,
} from '@/lib/catalog/theme';
import { HEX_COLOR } from '@/features/sections/fields';
import { useStylesheets } from '@/features/theme/fonts';
import { AVAILABLE_FONT_FAMILIES, type AdvancedTypography, type ThemeSettings } from '@/features/theme/model';
import { cn } from '@/lib/utils';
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
}: {
  theme: ThemeSettings;
  errors: FieldErrors;
  onChange: (updater: (t: ThemeSettings) => ThemeSettings) => void;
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
                label="Body text size"
                min={14}
                max={20}
                step={1}
                value={adv.baseSize ?? 16}
                format={(v) => `${v}px`}
                onChange={(v) => setAdv({ baseSize: v })}
              />
              <RangeField
                label="Heading size"
                min={0.8}
                max={1.4}
                step={0.05}
                value={adv.headingScale ?? 1}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => setAdv({ headingScale: v })}
              />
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
                onClick={() => set({ advanced_typography: null })}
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
