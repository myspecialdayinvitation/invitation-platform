import { requireSupabase } from '@/lib/supabase';
import type { Json, Tables } from '@/lib/database.types';
import { slugify } from '@/lib/utils';
import { themeToTemplateJson } from '@/features/theme/model';
import type { InvitationDraft, SectionInstance } from '@/features/invitations/model';

export type TemplateRow = Tables<'templates'> & {
  category: { id: string; name: string; slug: string; group_key: string } | null;
};

export async function fetchTemplates(): Promise<TemplateRow[]> {
  const { data, error } = await requireSupabase()
    .from('templates')
    .select('*, category:event_categories(id, name, slug, group_key)')
    .order('is_system', { ascending: false })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as TemplateRow[];
}

export async function fetchTemplate(id: string): Promise<TemplateRow | null> {
  const { data, error } = await requireSupabase()
    .from('templates')
    .select('*, category:event_categories(id, name, slug, group_key)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as TemplateRow) ?? null;
}

export function sectionsToTemplateJson(sections: SectionInstance[]): Record<string, unknown>[] {
  return sections.map((s, i) => ({
    type: s.type,
    order: i,
    visible: s.is_visible,
    title: s.title,
    content: s.content,
  }));
}

/**
 * "Save as template": copies the invitation's theme + sections into a NEW,
 * independent template row. Later edits to either side never affect the other.
 */
export async function saveDraftAsTemplate(
  draft: InvitationDraft,
  values: { name: string; description: string; categoryId: string | null },
): Promise<TemplateRow> {
  const base = slugify(values.name) || 'template';
  const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await requireSupabase()
    .from('templates')
    .insert({
      name: values.name.trim(),
      slug,
      description: values.description.trim() || null,
      category_id: values.categoryId,
      theme_json: themeToTemplateJson(draft.theme) as unknown as { [key: string]: Json },
      sections_json: sectionsToTemplateJson(draft.sections) as unknown as Json[],
      is_system: false,
      is_active: true,
      tags: ['custom'],
    })
    .select('*, category:event_categories(id, name, slug, group_key)')
    .single();
  if (error) throw error;
  return data as unknown as TemplateRow;
}

export async function updateCustomTemplate(
  id: string,
  values: { name: string; description: string; categoryId: string | null; isActive: boolean },
): Promise<void> {
  const { error, count } = await requireSupabase()
    .from('templates')
    .update(
      {
        name: values.name.trim(),
        description: values.description.trim() || null,
        category_id: values.categoryId,
        is_active: values.isActive,
      },
      { count: 'exact' },
    )
    .eq('id', id)
    .eq('is_system', false);
  if (error) throw error;
  if (count === 0) throw new Error('Built-in templates cannot be edited here.');
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  const { error, count } = await requireSupabase()
    .from('templates')
    .delete({ count: 'exact' })
    .eq('id', id)
    .eq('is_system', false);
  if (error) throw error;
  if (count === 0) throw new Error('Built-in templates cannot be deleted.');
}

// ---------------------------------------------------------------------------
// Reusable sections (section_snippets)
// ---------------------------------------------------------------------------
export type SectionSnippet = Tables<'section_snippets'>;

export async function fetchSnippets(): Promise<SectionSnippet[]> {
  const { data, error } = await requireSupabase()
    .from('section_snippets')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createSnippet(name: string, section: SectionInstance): Promise<SectionSnippet> {
  const { data, error } = await requireSupabase()
    .from('section_snippets')
    .insert({
      name: name.trim(),
      type: section.type,
      title: section.title,
      content: section.content as unknown as { [key: string]: Json },
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function renameSnippet(id: string, name: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('section_snippets')
    .update({ name: name.trim() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteSnippet(id: string): Promise<void> {
  const { error } = await requireSupabase().from('section_snippets').delete().eq('id', id);
  if (error) throw error;
}
