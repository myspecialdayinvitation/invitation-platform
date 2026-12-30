import { useEffect, useMemo, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Loader2,
  Maximize2,
  RotateCw,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAsync } from '@/hooks/useAsync';
import { fetchCategories, type CategoryWithUsage } from '@/lib/api/categories';
import {
  fetchInvitationDraft,
  fetchInvitations,
  restoreFromTrash,
  saveInvitationDraft,
  saveInvitationPayload,
  suggestFreeSlug,
  type InvitationListItem,
} from '@/lib/api/invitations';
import { fetchTemplates, type TemplateRow } from '@/lib/api/templates';
import { toAppError } from '@/lib/errors';
import { cn, relativeTime, slugify } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { Drawer } from '@/components/ui/Drawer';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import {
  makeSection,
  newDraft,
  sectionsFromTemplate,
  toRenderModel,
  toSavePayload,
  type InvitationDraft,
} from '@/features/invitations/model';
import { useAutosave, type AutosaveState } from '@/features/invitations/useAutosave';
import { themeFromTemplate } from '@/features/theme/model';
import { StatusBadge } from '../bits';
import { DuplicateDialog } from '../dialogs';
import { ContentStep } from './ContentStep';
import { DesignStep } from './DesignStep';
import { EventStep } from './EventStep';
import { useSlugAvailability } from './useSlugAvailability';
import { CategoryPicker, StartModeSwitch, TemplateGallery, type StartMode } from './OccasionStep';
import { DeviceToggle, PreviewFrame, type Device } from './PreviewFrame';
import { PublishStep } from './PublishStep';
import { RsvpStep } from './RsvpStep';
import { stepErrorCount, totalErrorCount, validateDraft, type StepKey } from './validation';

const STEPS: { key: StepKey; label: string }[] = [
  { key: 'occasion', label: 'Occasion' },
  { key: 'event', label: 'Event info' },
  { key: 'design', label: 'Design' },
  { key: 'content', label: 'Content' },
  { key: 'rsvp', label: 'RSVP' },
  { key: 'publish', label: 'Preview & publish' },
];

function Stepper({
  current,
  onSelect,
  errorCounts,
  disabled,
}: {
  current: StepKey;
  onSelect: (s: StepKey) => void;
  errorCounts: Partial<Record<StepKey, number>>;
  disabled?: boolean;
}) {
  const currentIdx = STEPS.findIndex((s) => s.key === current);
  return (
    <nav aria-label="Wizard steps" className="-mx-4 mb-8 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ol className="flex min-w-max items-center gap-2 sm:min-w-0">
        {STEPS.map((s, i) => {
          const active = s.key === current;
          const done = i < currentIdx;
          const errs = errorCounts[s.key] ?? 0;
          return (
            <li key={s.key} className={cn('flex items-center gap-2', i < STEPS.length - 1 && 'sm:flex-1')}>
              <button
                type="button"
                onClick={() => onSelect(s.key)}
                disabled={disabled && !active}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'group flex min-h-11 items-center gap-2.5 rounded-full pr-3 pl-1 text-sm whitespace-nowrap transition-colors disabled:cursor-default',
                  active ? 'text-ink font-medium' : 'text-ink-soft enabled:hover:text-ink',
                )}
              >
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium transition-colors',
                    errs
                      ? 'bg-danger text-white'
                      : active
                        ? 'bg-accent text-white'
                        : done
                          ? 'bg-accent-soft text-accent'
                          : 'border-line-strong text-muted bg-surface group-enabled:group-hover:border-ink/30 border',
                  )}
                  aria-hidden
                >
                  {errs ? errs : done ? <Check className="size-3.5" strokeWidth={2.5} /> : i + 1}
                </span>
                <span className="sr-only">{i + 1} </span>
                <span className={cn(!active && 'max-md:sr-only')}>{s.label}</span>
                {errs ? <span className="sr-only">{`, ${errs} errors`}</span> : null}
              </button>
              {i < STEPS.length - 1 ? (
                <span aria-hidden className="bg-line hidden h-px min-w-4 flex-1 sm:block" />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function AutosaveIndicator({ state }: { state: AutosaveState }) {
  const map = {
    saving: (
      <span className="text-ink-soft inline-flex items-center gap-1.5">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…
      </span>
    ),
    saved: (
      <span className="text-success inline-flex items-center gap-1.5">
        <CheckCircle2 className="size-3.5" aria-hidden /> Saved
        {state.savedAt ? (
          <span className="text-muted hidden sm:inline">· {relativeTime(state.savedAt)}</span>
        ) : null}
      </span>
    ),
    dirty: <span className="text-muted">Unsaved changes</span>,
    invalid: (
      <span className="text-warning inline-flex items-center gap-1.5">
        <AlertCircle className="size-3.5" aria-hidden /> Not saved - fix errors
      </span>
    ),
    error: (
      <span className="text-danger inline-flex items-center gap-1.5">
        <AlertCircle className="size-3.5" aria-hidden /> Error
        <button type="button" className="underline" onClick={() => void state.flush()}>
          Retry
        </button>
      </span>
    ),
  } as const;
  return (
    <span
      className="text-sm"
      role="status"
      aria-live="polite"
      data-testid="autosave-status"
      data-status={state.status}
    >
      {map[state.status]}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Create: step 1 before the invitation exists
// ---------------------------------------------------------------------------
function CreateFlow() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const categories = useAsync(fetchCategories, []);
  const templates = useAsync(fetchTemplates, []);
  const [mode, setMode] = useState<StartMode>('template');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(params.get('template'));
  const [creating, setCreating] = useState(false);
  const [dupSearch, setDupSearch] = useState('');
  const [dupSource, setDupSource] = useState<InvitationListItem | null>(null);
  const existing = useAsync(
    () =>
      mode === 'duplicate'
        ? fetchInvitations({
            tab: 'all',
            search: dupSearch,
            categoryId: '',
            from: '',
            to: '',
            sort: 'updated_desc',
            page: 1,
            pageSize: 12,
          })
        : Promise.resolve(null),
    [mode, dupSearch],
  );

  const allCategories = categories.data ?? [];
  const template = templates.data?.find((t) => t.id === templateId) ?? null;
  // A template chosen first (e.g. from the Templates page) preselects its category.
  const effectiveCategoryId = categoryId ?? template?.category_id ?? null;
  const category = allCategories.find((c) => c.id === effectiveCategoryId) ?? null;
  const ready = !!category && (mode === 'blank' || !!template);

  const create = async () => {
    if (!category) return;
    setCreating(true);
    try {
      const slug = await suggestFreeSlug(slugify(category.name) || 'invitation');
      const draft = newDraft({
        title: category.name,
        slug,
        categoryId: category.id,
        template: mode === 'blank' ? null : template,
        recommendedSections: category.recommended_sections,
      });
      await saveInvitationDraft(draft);
      toast.success('Draft created - autosave is on.');
      navigate(`/admin/invitations/${draft.invitation.id}/edit?step=event`, { replace: true });
    } catch (err) {
      toast.error(toAppError(err, 'Could not create the invitation.').message);
      setCreating(false);
    }
  };

  return (
    <>
      <PageHeader
        title="New invitation"
        description="Step 1 of 6 · choose the occasion and how to start."
        actions={
          <Link to="/admin/invitations" className={buttonClass('ghost', 'md')}>
            Cancel
          </Link>
        }
      />
      <Stepper current="occasion" onSelect={() => undefined} errorCounts={{}} disabled />
      <div className="mb-5">
        <StartModeSwitch value={mode} onChange={setMode} />
      </div>

      {mode === 'duplicate' ? (
        <Card className="space-y-4 p-6">
          <h3 className="text-lg font-medium">Duplicate an existing invitation</h3>
          <input
            type="search"
            value={dupSearch}
            onChange={(e) => setDupSearch(e.target.value)}
            placeholder="Search invitations"
            aria-label="Search invitations to duplicate"
            className="border-line-strong bg-surface h-10 w-full rounded-lg border px-3 text-sm"
          />
          {existing.data?.rows.length ? (
            <ul className="divide-line divide-y">
              {existing.data.rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-ink truncate font-medium">{r.title}</p>
                    <p className="text-muted truncate font-mono text-xs">/invite/{r.slug}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setDupSource(r)}>
                    Duplicate
                  </Button>
                </li>
              ))}
            </ul>
          ) : existing.data ? (
            <p className="text-muted text-sm">No invitations found.</p>
          ) : (
            <Skeleton className="h-10 w-full" />
          )}
          <DuplicateDialog
            source={dupSource}
            onClose={() => setDupSource(null)}
            onDone={(id) => navigate(`/admin/invitations/${id}/edit?step=event`, { replace: true })}
          />
        </Card>
      ) : (
        <div className="space-y-5">
          <Card className="p-6">
            <h3 className="mb-3 text-lg font-medium">1. What are you celebrating?</h3>
            {categories.status === 'error' && !categories.data ? (
              <ErrorState message={categories.error.message} onRetry={categories.reload} />
            ) : !categories.data ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <CategoryPicker
                categories={allCategories}
                value={effectiveCategoryId}
                onChange={setCategoryId}
                onCreated={(c) => {
                  categories.reload();
                  setCategoryId(c.id);
                }}
              />
            )}
          </Card>
          <Card className="p-6">
            <h3 className="mb-3 text-lg font-medium">2. Pick a design</h3>
            {templates.status === 'error' && !templates.data ? (
              <ErrorState message={templates.error.message} onRetry={templates.reload} />
            ) : !templates.data ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <TemplateGallery
                templates={templates.data}
                category={category}
                selectedId={mode === 'blank' ? null : templateId}
                onSelect={(t) => {
                  setMode('template');
                  setTemplateId(t.id);
                }}
                blankSelected={mode === 'blank'}
                onBlank={() => {
                  setMode('blank');
                  setTemplateId(null);
                }}
              />
            )}
          </Card>
          <div className="bg-canvas border-line sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex items-center justify-end gap-3 border-t px-4 py-3 sm:mx-0 sm:px-0 lg:bottom-0">
            {!category ? <span className="text-muted text-sm">Choose an occasion</span> : null}
            {category && !ready ? (
              <span className="text-muted text-sm">Choose a template or blank design</span>
            ) : null}
            <Button size="lg" disabled={!ready} loading={creating} onClick={() => void create()}>
              Continue <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Edit: steps 1-6 with autosave
// ---------------------------------------------------------------------------
function WizardEditor({ initial, initialGroup }: { initial: InvitationDraft; initialGroup: string | null }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const step = (STEPS.find((s) => s.key === params.get('step'))?.key ?? 'event') as StepKey;
  const [draft, setDraft] = useState(initial);
  const categories = useAsync(fetchCategories, []);
  const templates = useAsync(fetchTemplates, []);
  const [applyTemplate, setApplyTemplate] = useState<TemplateRow | null>(null);
  const [previewDevice, setPreviewDevice] = useState<Device>('mobile');
  const [previewReplay, setPreviewReplay] = useState(0);
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false);

  const category: CategoryWithUsage | null =
    categories.data?.find((c) => c.id === draft.invitation.category_id) ?? null;
  const categoryGroup = category?.group_key ?? initialGroup;

  const validation = useMemo(() => validateDraft(draft), [draft]);
  const slugState = useSlugAvailability(draft.invitation.slug, draft.invitation.id);
  const canSave = totalErrorCount(validation) === 0 && slugState !== 'taken';

  const payload = useMemo(() => toSavePayload(draft), [draft]);
  const autosave = useAutosave({
    value: payload,
    save: (p) => saveInvitationPayload(draft.invitation.id, p),
    canSave: () => canSave,
  });

  // Unsaved-changes protection: browser close/reload and in-app navigation.
  const unsafe = autosave.dirty || autosave.status === 'saving';
  useEffect(() => {
    if (!unsafe) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [unsafe]);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => unsafe && currentLocation.pathname !== nextLocation.pathname,
  );
  const [leaving, setLeaving] = useState(false);

  const update = (fn: (d: InvitationDraft) => InvitationDraft) => setDraft((d) => fn(d));
  const goto = (s: StepKey) => {
    const next = new URLSearchParams(params);
    next.set('step', s);
    setParams(next, { replace: false });
    window.scrollTo({ top: 0 });
  };
  const idx = STEPS.findIndex((s) => s.key === step);
  const next = () => {
    const errs = stepErrorCount(validation, step) + (step === 'event' && slugState === 'taken' ? 1 : 0);
    if (errs) {
      toast.error(
        `Please fix ${errs === 1 ? 'the highlighted error' : `${errs} errors`} on this step first.`,
      );
      return;
    }
    const n = STEPS[idx + 1];
    if (n) goto(n.key);
  };

  const errorCounts = Object.fromEntries(
    STEPS.map((s) => [s.key, stepErrorCount(validation, s.key)]),
  ) as Record<StepKey, number>;
  if (slugState === 'taken') errorCounts.event += 1;

  const model = useMemo(() => toRenderModel(draft, categoryGroup), [draft, categoryGroup]);
  const recommended = category?.recommended_sections ?? [];
  const showSidePreview = step !== 'publish';

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link
            to="/admin/invitations"
            className="text-ink-soft hover:text-ink mb-2 -ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-sm"
          >
            <ArrowLeft className="size-4" aria-hidden /> My events
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-ink truncate text-[1.75rem] leading-tight font-medium tracking-[-0.015em]">
              {draft.invitation.title || 'Untitled invitation'}
            </h1>
            <StatusBadge item={{ status: draft.invitation.status, deleted_at: null }} />
          </div>
          {draft.invitation.status === 'published' ? (
            <p className="text-muted mt-1 text-sm">
              This invitation is live. Saved changes appear to guests right away.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <AutosaveIndicator state={autosave} />
          {showSidePreview ? (
            <Button
              variant="secondary"
              className="lg:hidden"
              icon={<Eye className="size-4" aria-hidden />}
              onClick={() => setPreviewDrawerOpen(true)}
            >
              Preview
            </Button>
          ) : null}
          <Button
            variant="secondary"
            icon={<Save className="size-4" />}
            onClick={() =>
              void autosave
                .flush()
                .then((ok) =>
                  ok
                    ? toast.success('Draft saved')
                    : toast.error(
                        canSave ? 'Could not save. Try again.' : 'Fix the highlighted errors to save.',
                      ),
                )
            }
            loading={autosave.status === 'saving'}
          >
            Save draft
          </Button>
        </div>
      </div>

      <Stepper current={step} onSelect={goto} errorCounts={errorCounts} />

      <div
        className={cn(
          'grid gap-6',
          showSidePreview && 'lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_440px]',
        )}
      >
        <div className="min-w-0">
          {step === 'occasion' ? (
            <div className="space-y-5">
              <Card className="p-6">
                <h3 className="mb-3 text-lg font-medium">Occasion</h3>
                {categories.data ? (
                  <CategoryPicker
                    categories={categories.data}
                    value={draft.invitation.category_id}
                    onChange={(id) =>
                      update((d) => ({ ...d, invitation: { ...d.invitation, category_id: id } }))
                    }
                    onCreated={(c) => {
                      categories.reload();
                      update((d) => ({ ...d, invitation: { ...d.invitation, category_id: c.id } }));
                    }}
                  />
                ) : (
                  <Skeleton className="h-24 w-full" />
                )}
              </Card>
              <Card className="p-6">
                <h3 className="text-lg font-medium">Switch template</h3>
                <p className="text-muted mb-3 text-sm">
                  Applying a template copies its design (and optionally its sections) into this invitation.
                  Your event details stay as they are.
                </p>
                {templates.data ? (
                  <TemplateGallery
                    templates={templates.data}
                    category={category}
                    selectedId={draft.invitation.template_id}
                    onSelect={(t) => setApplyTemplate(t)}
                  />
                ) : (
                  <Skeleton className="h-48 w-full" />
                )}
              </Card>
            </div>
          ) : null}
          {step === 'event' ? (
            <EventStep
              draft={draft}
              categoryGroup={categoryGroup}
              validation={validation}
              slugState={slugState}
              onChange={update}
            />
          ) : null}
          {step === 'design' ? (
            <DesignStep
              theme={draft.theme}
              errors={validation.theme}
              onChange={(fn) => update((d) => ({ ...d, theme: fn(d.theme) }))}
              previewModel={model}
            />
          ) : null}
          {step === 'content' ? (
            <ContentStep draft={draft} recommended={recommended} validation={validation} onChange={update} />
          ) : null}
          {step === 'rsvp' ? (
            <RsvpStep
              rsvp={draft.rsvp}
              timeZone={draft.event.time_zone}
              hasRsvpSection={draft.sections.some((s) => s.type === 'rsvp')}
              errors={validation.rsvp}
              invitationId={draft.invitation.id}
              eventTitle={draft.invitation.title}
              rsvpContent={draft.sections.find((s) => s.type === 'rsvp')?.content ?? {}}
              onRsvpContentChange={(patch) =>
                update((d) => ({
                  ...d,
                  sections: d.sections.map((s) =>
                    s.type === 'rsvp' ? { ...s, content: { ...s.content, ...patch } } : s,
                  ),
                }))
              }
              onChange={(fn) => update((d) => ({ ...d, rsvp: fn(d.rsvp) }))}
              onAddRsvpSection={() =>
                update((d) => {
                  const footer = d.sections.findIndex((s) => s.type === 'footer');
                  const s = makeSection('rsvp');
                  const sections =
                    footer >= 0
                      ? [...d.sections.slice(0, footer), s, ...d.sections.slice(footer)]
                      : [...d.sections, s];
                  return { ...d, sections };
                })
              }
            />
          ) : null}
          {step === 'publish' ? (
            <PublishStep
              draft={draft}
              model={model}
              categories={categories.data ?? []}
              canSave={canSave}
              flush={autosave.flush}
              onStatusChange={(status, published_at) =>
                update((d) => ({ ...d, invitation: { ...d.invitation, status, published_at } }))
              }
            />
          ) : null}

          <div className="border-line mt-10 flex items-center justify-between gap-3 border-t pt-6">
            <Button
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              disabled={idx === 0}
              onClick={() => {
                const p = STEPS[idx - 1];
                if (p) goto(p.key);
              }}
            >
              Back
            </Button>
            {idx < STEPS.length - 1 ? (
              <Button onClick={next}>
                Next: {STEPS[idx + 1]?.label} <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => navigate('/admin/invitations')}>
                Done
              </Button>
            )}
          </div>
        </div>

        {showSidePreview ? (
          <>
            <aside className="hidden lg:block" aria-label="Live preview">
              <div className="border-line bg-surface shadow-card sticky top-20 overflow-hidden rounded-2xl border">
                <div className="border-line flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-ink text-sm font-medium">Preview</span>
                    <DeviceToggle
                      compact
                      value={previewDevice}
                      onChange={setPreviewDevice}
                      onReplay={() => setPreviewReplay((k) => k + 1)}
                    />
                  </div>
                  <button
                    type="button"
                    className="text-accent hover:text-accent-ink inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium"
                    onClick={() => goto('publish')}
                  >
                    <Maximize2 className="size-3.5" aria-hidden />
                    Full preview
                  </button>
                </div>
                <div className="bg-sunken/70 p-4">
                  <PreviewFrame
                    key={`${previewDevice}-${previewReplay}`}
                    model={model}
                    device={previewDevice}
                    skipOpening={previewReplay === 0}
                    maxHeight={620}
                  />
                </div>
              </div>
            </aside>

            <Drawer
              open={previewDrawerOpen}
              onClose={() => setPreviewDrawerOpen(false)}
              title="Live preview"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DeviceToggle
                    compact
                    value={previewDevice}
                    onChange={setPreviewDevice}
                    onReplay={() => setPreviewReplay((k) => k + 1)}
                  />
                  <button
                    type="button"
                    className="text-accent inline-flex items-center gap-1 text-sm font-medium"
                    onClick={() => {
                      setPreviewDrawerOpen(false);
                      goto('publish');
                    }}
                  >
                    Full preview
                  </button>
                </div>
                <div className="bg-sunken/70 rounded-xl p-3">
                  <PreviewFrame
                    key={`drawer-${previewDevice}-${previewReplay}`}
                    model={model}
                    device={previewDevice}
                    skipOpening={previewReplay === 0}
                    maxHeight={640}
                  />
                </div>
              </div>
            </Drawer>
          </>
        ) : null}
      </div>

      <Dialog
        open={!!applyTemplate}
        onClose={() => setApplyTemplate(null)}
        title={`Apply “${applyTemplate?.name ?? ''}”?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setApplyTemplate(null)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const t = applyTemplate!;
                update((d) => ({
                  ...d,
                  theme: themeFromTemplate(t.theme_json),
                  invitation: { ...d.invitation, template_id: t.id },
                }));
                setApplyTemplate(null);
                toast.success('Design applied');
              }}
            >
              Design only
            </Button>
            <Button
              onClick={() => {
                const t = applyTemplate!;
                update((d) => ({
                  ...d,
                  theme: themeFromTemplate(t.theme_json),
                  sections: sectionsFromTemplate(t.sections_json),
                  invitation: { ...d.invitation, template_id: t.id },
                }));
                setApplyTemplate(null);
                toast.success('Design and sections applied');
              }}
            >
              Design + sections
            </Button>
          </>
        }
      >
        <p className="text-ink-soft text-sm">
          “Design + sections” replaces your current sections and their text. Event info, program items and
          RSVP settings are kept.
        </p>
      </Dialog>

      <Dialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave with unsaved changes?"
        size="sm"
        dismissible={!leaving}
        footer={
          <>
            <Button variant="secondary" onClick={() => blocker.reset?.()} disabled={leaving}>
              Stay
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()} disabled={leaving}>
              Leave without saving
            </Button>
            {canSave ? (
              <Button
                loading={leaving}
                onClick={() => {
                  setLeaving(true);
                  void autosave.flush().then((ok) => {
                    setLeaving(false);
                    if (ok) blocker.proceed?.();
                    else toast.error('Could not save. Try again or leave without saving.');
                  });
                }}
              >
                Save and leave
              </Button>
            ) : null}
          </>
        }
      >
        <p className="text-ink-soft text-sm">
          {canSave
            ? 'Some changes are not saved yet.'
            : 'Some changes cannot be saved until the highlighted errors are fixed.'}
        </p>
      </Dialog>
    </>
  );
}

function EditLoader({ id }: { id: string }) {
  const loaded = useAsync(() => fetchInvitationDraft(id), [id]);
  const [restoring, setRestoring] = useState(false);
  if (loaded.status === 'error') {
    return (
      <ErrorState
        title="Could not load the invitation"
        message={loaded.error.message}
        onRetry={loaded.reload}
      />
    );
  }
  if (!loaded.data && loaded.status === 'loading') {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading invitation">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!loaded.data) {
    return (
      <EmptyState
        title="Invitation not found"
        description="It may have been deleted permanently."
        action={
          <Link to="/admin/invitations" className="text-accent text-sm font-medium">
            Back to invitations
          </Link>
        }
      />
    );
  }
  if (loaded.data.deletedAt) {
    return (
      <>
        <ConfirmDialog
          open={restoring}
          title="Restore from trash?"
          tone="primary"
          description="The invitation goes back to its previous status."
          confirmLabel="Restore"
          onClose={() => setRestoring(false)}
          onConfirm={() =>
            void restoreFromTrash(id).then(
              () => {
                setRestoring(false);
                loaded.reload();
              },
              (err: unknown) => toast.error(toAppError(err).message),
            )
          }
        />
        <EmptyState
          title="This invitation is in the trash"
          description="Restore it to keep editing."
          action={
            <Button icon={<RotateCw className="size-4" />} onClick={() => setRestoring(true)}>
              Restore
            </Button>
          }
        />
      </>
    );
  }
  return <WizardEditor key={id} initial={loaded.data.draft} initialGroup={loaded.data.categoryGroup} />;
}

export function InvitationWizardPage() {
  const { id } = useParams();
  return id ? <EditLoader id={id} /> : <CreateFlow />;
}
