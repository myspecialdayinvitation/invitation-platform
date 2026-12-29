import { SYSTEM_CATEGORIES } from './categories.ts';
import { SYSTEM_TEMPLATES } from './templates.ts';

/**
 * Builds supabase/seed.sql from the TypeScript catalog so the database and
 * the front end can never drift. Regenerate with `npm run seed:generate`;
 * a unit test fails if the committed seed.sql is stale.
 *
 * The seed contains ONLY reference data (categories, templates). It never
 * contains users, guests or RSVP data.
 */
const q = (s: string): string => `'${s.replace(/'/g, "''")}'`;
const arr = (xs: readonly string[]): string =>
  xs.length === 0 ? `'{}'::text[]` : `array[${xs.map(q).join(', ')}]::text[]`;
const json = (v: unknown): string => `${q(JSON.stringify(v))}::jsonb`;

export function buildSeedSql(): string {
  const lines: string[] = [];
  lines.push('-- =============================================================================');
  lines.push('-- GENERATED FILE - do not edit by hand.');
  lines.push('-- Source: src/lib/catalog/*.ts   Regenerate: npm run seed:generate');
  lines.push('-- Reference data only (categories + templates). Safe to re-run (idempotent).');
  lines.push('-- =============================================================================');
  lines.push('');
  lines.push('-- Event categories (system)');
  lines.push(
    'insert into public.event_categories (slug, name, group_key, icon, description, recommended_sections, is_system, sort_order) values',
  );
  lines.push(
    SYSTEM_CATEGORIES.map(
      (c, i) =>
        `  (${q(c.slug)}, ${q(c.name)}, ${q(c.group)}, ${q(c.icon)}, ${q(c.description)}, ${arr(c.sections)}, true, ${i})`,
    ).join(',\n'),
  );
  lines.push('on conflict (slug) do update set');
  lines.push('  icon = excluded.icon,');
  lines.push('  description = excluded.description,');
  lines.push('  recommended_sections = excluded.recommended_sections,');
  lines.push('  sort_order = excluded.sort_order');
  lines.push('where public.event_categories.is_system;');
  lines.push('');
  lines.push('-- Templates (system)');
  lines.push(
    'insert into public.templates (slug, name, category_id, description, tags, theme_json, sections_json, is_system, is_active, sort_order) values',
  );
  lines.push(
    SYSTEM_TEMPLATES.map((t, i) => {
      const sections = t.sections.map((type, order) => ({ type, order, visible: true }));
      return `  (${q(t.slug)}, ${q(t.name)}, (select id from public.event_categories where slug = ${q(t.categorySlug)}), ${q(t.description)}, ${arr(t.tags)}, ${json(t.theme)}, ${json(sections)}, true, true, ${i})`;
    }).join(',\n'),
  );
  lines.push('on conflict (slug) do update set');
  lines.push('  name = excluded.name,');
  lines.push('  category_id = excluded.category_id,');
  lines.push('  description = excluded.description,');
  lines.push('  tags = excluded.tags,');
  lines.push('  theme_json = excluded.theme_json,');
  lines.push('  sections_json = excluded.sections_json,');
  lines.push('  sort_order = excluded.sort_order');
  lines.push('where public.templates.is_system;');
  lines.push('');
  return lines.join('\n');
}
