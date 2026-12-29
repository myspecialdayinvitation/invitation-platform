import { useState, type ChangeEvent } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { CATEGORY_GROUPS, categoryGroupLabel } from '@/lib/catalog/categories';
import { createCategory, updateCategory, type EventCategory } from '@/lib/api/categories';
import { toAppError } from '@/lib/errors';
import { slugify } from '@/lib/utils';
import {
  categoryFormSchema,
  type CategoryFormInput,
  type CategoryFormValues,
} from '@/lib/validation/category';
import { SectionPicker } from './SectionPicker';

const DEFAULT_SECTIONS = [
  'cover',
  'hero',
  'event_details',
  'countdown',
  'venue',
  'map',
  'rsvp',
  'add_to_calendar',
  'footer',
];

interface CategoryFormDialogProps {
  open: boolean;
  /** null = create */
  category: EventCategory | null;
  nextSortOrder: (groupKey: string) => number;
  onClose: () => void;
  onSaved: (saved: EventCategory) => void;
}

export function CategoryFormDialog(props: CategoryFormDialogProps) {
  // Re-mount the form for each opened category so defaults reset cleanly.
  return props.open ? <CategoryForm key={props.category?.id ?? 'new'} {...props} /> : null;
}

function CategoryForm({ category, nextSortOrder, onClose, onSaved }: CategoryFormDialogProps) {
  const isEdit = !!category;
  const isSystem = !!category?.is_system;
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<CategoryFormInput, unknown, CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: category?.name ?? '',
      slug: category?.slug ?? '',
      group_key: category?.group_key ?? '',
      description: category?.description ?? '',
      recommended_sections: category?.recommended_sections ?? DEFAULT_SECTIONS,
    },
  });

  const close = () => {
    if (isSubmitting) return;
    if (isDirty && !window.confirm('Discard your unsaved changes?')) return;
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = category
        ? await updateCategory(category, values)
        : await createCategory(values, nextSortOrder(values.group_key));
      toast.success(isEdit ? `Saved “${saved.name}”` : `Created “${saved.name}”`);
      onSaved(saved);
    } catch (err) {
      setFormError(toAppError(err, 'Could not save the category.').message);
    }
  });

  const nameField = register('name', {
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched)
        setValue('slug', slugify(e.target.value), { shouldValidate: false, shouldDirty: true });
    },
  });
  const slugField = register('slug', { onChange: () => setSlugTouched(true) });

  return (
    <Dialog
      open
      onClose={close}
      dismissible={!isSubmitting}
      size="lg"
      title={isEdit ? `Edit category` : 'New category'}
      description={isEdit ? category.name : 'Add a custom event type to organise your invitations.'}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" loading={isSubmitting}>
            {isEdit ? 'Save changes' : 'Create category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {formError ? (
          <div
            role="alert"
            className="border-danger/20 bg-danger-soft text-danger rounded-xl border px-3.5 py-2.5 text-sm"
          >
            {formError}
          </div>
        ) : null}
        {isSystem ? (
          <div className="bg-gold-soft flex gap-2.5 rounded-xl px-3.5 py-3 text-sm text-[#5c4626]">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              This is a built-in category. Its name, slug and group are locked; you can still edit the
              description and recommended sections.
            </p>
          </div>
        ) : null}
        {/* Locked fields use readOnly (not disabled) so react-hook-form keeps their values. */}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Name"
            required
            readOnly={isSystem}
            error={errors.name?.message}
            autoFocus={!isSystem}
            {...nameField}
          />
          {isSystem ? (
            <TextField label="Group" readOnly value={categoryGroupLabel(category.group_key)} />
          ) : (
            <SelectField label="Group" required error={errors.group_key?.message} {...register('group_key')}>
              <option value="" disabled>
                Choose a group…
              </option>
              {CATEGORY_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </SelectField>
          )}
        </div>
        <TextField
          label="Slug"
          required
          readOnly={isSystem}
          error={errors.slug?.message}
          hint="Used in links and filters. Lowercase letters, numbers and dashes."
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...slugField}
        />
        <TextAreaField
          label="Description"
          rows={2}
          error={errors.description?.message}
          hint="Optional, up to 500 characters."
          {...register('description')}
        />
        <Controller
          control={control}
          name="recommended_sections"
          render={({ field, fieldState }) => (
            <SectionPicker value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
          )}
        />
      </form>
    </Dialog>
  );
}
