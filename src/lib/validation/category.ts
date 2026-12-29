import { z } from 'zod';
import { CATEGORY_GROUPS } from '@/lib/catalog/categories';
import { isSectionTypeKey } from '@/lib/catalog/sectionTypes';
import { SLUG_PATTERN } from '@/lib/utils';

const groupKeys = CATEGORY_GROUPS.map((g) => g.key) as [string, ...string[]];

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  slug: z
    .string()
    .trim()
    .min(2, 'Slug must be at least 2 characters')
    .max(80, 'Slug must be at most 80 characters')
    .regex(SLUG_PATTERN, 'Use lowercase letters, numbers and single dashes (e.g. "garden-party")'),
  group_key: z.enum(groupKeys, { message: 'Choose a group' }),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .transform((v) => (v === '' ? null : v))
    .nullable(),
  recommended_sections: z
    .array(z.string())
    .refine((xs) => xs.every(isSectionTypeKey), 'Unknown section type')
    .refine((xs) => new Set(xs).size === xs.length, 'Sections must be unique'),
});

export type CategoryFormInput = z.input<typeof categoryFormSchema>;
export type CategoryFormValues = z.output<typeof categoryFormSchema>;
