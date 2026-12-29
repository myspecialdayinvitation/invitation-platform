import { requireSupabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';
import type { CategoryFormValues } from '@/lib/validation/category';

export type EventCategory = Tables<'event_categories'>;

export interface CategoryWithUsage extends EventCategory {
  invitation_count: number;
  template_count: number;
}

export async function fetchCategories(): Promise<CategoryWithUsage[]> {
  const { data, error } = await requireSupabase()
    .from('event_categories')
    .select('*, invitations(count), templates(count)')
    .order('group_key')
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return data.map(({ invitations, templates, ...row }) => ({
    ...row,
    invitation_count: invitations[0]?.count ?? 0,
    template_count: templates[0]?.count ?? 0,
  }));
}

export async function createCategory(values: CategoryFormValues, sortOrder: number): Promise<EventCategory> {
  const { data, error } = await requireSupabase()
    .from('event_categories')
    .insert({
      name: values.name,
      slug: values.slug,
      group_key: values.group_key,
      description: values.description,
      recommended_sections: values.recommended_sections,
      is_system: false,
      sort_order: sortOrder,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/** System categories only allow description / recommended sections to change (enforced in the DB too). */
export async function updateCategory(
  category: EventCategory,
  values: CategoryFormValues,
): Promise<EventCategory> {
  const patch = category.is_system
    ? { description: values.description, recommended_sections: values.recommended_sections }
    : {
        name: values.name,
        slug: values.slug,
        group_key: values.group_key,
        description: values.description,
        recommended_sections: values.recommended_sections,
      };
  const { data, error } = await requireSupabase()
    .from('event_categories')
    .update(patch)
    .eq('id', category.id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteCategory(id: string): Promise<void> {
  const { error, count } = await requireSupabase()
    .from('event_categories')
    .delete({ count: 'exact' })
    .eq('id', id);
  if (error) throw error;
  if (count === 0) throw new Error('The category was not found or you do not have permission to delete it.');
}
