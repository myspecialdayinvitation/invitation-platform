import { useState } from 'react';
import { Blocks, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAsync } from '@/hooks/useAsync';
import { deleteSnippet, fetchSnippets, renameSnippet, type SectionSnippet } from '@/lib/api/templates';
import { toAppError } from '@/lib/errors';
import { relativeTime } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { DESIGN_TABS } from '@/layouts/areaTabs';
import { TextField } from '@/components/ui/Field';
import { getSectionDef } from '@/features/sections/registry';

function summarize(s: SectionSnippet): string {
  const c = (s.content ?? {}) as Record<string, unknown>;
  const lists = Object.values(c).filter(Array.isArray) as unknown[][];
  const text = Object.values(c).find((v) => typeof v === 'string' && v.trim().length > 0) as
    string | undefined;
  if (lists.length && lists[0]!.length) return `${lists[0]!.length} item${lists[0]!.length === 1 ? '' : 's'}`;
  return text ? text.slice(0, 90) : 'No content';
}

export function ReusableSectionsPage() {
  const list = useAsync(fetchSnippets, []);
  const [renaming, setRenaming] = useState<SectionSnippet | null>(null);
  const [name, setName] = useState('');
  const [toDelete, setToDelete] = useState<SectionSnippet | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      list.reload();
      setRenaming(null);
      setToDelete(null);
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Reusable sections"
        description="Sections you saved from the builder (Content step → “Save as reusable section”). Insert them into any invitation via “Add section”. Inserting makes a copy."
      />
      <SubTabs label="Designs" tabs={DESIGN_TABS} />
      <Card>
        {list.status === 'error' && !list.data ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : !list.data ? (
          <div className="space-y-3 p-5" aria-busy="true">
            <Skeleton className="h-4 w-60" />
            <Skeleton className="h-4 w-40" />
          </div>
        ) : list.data.length === 0 ? (
          <EmptyState
            icon={<Blocks className="size-5" />}
            title="No reusable sections yet"
            description="In the wizard’s Content step, open a section and choose “Save as reusable section” - for example your FAQ, gift guide or entourage."
          />
        ) : (
          <ul className="divide-line divide-y">
            {list.data.map((s) => (
              <li
                key={s.id}
                className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center"
                data-testid="snippet-row"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-ink font-medium">{s.name}</span>
                    <Badge>{getSectionDef(s.type)?.label ?? s.type}</Badge>
                  </div>
                  <p className="text-muted truncate text-sm">
                    {s.title ? `“${s.title}” · ` : ''}
                    {summarize(s)} · saved {relativeTime(s.created_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Pencil className="size-3.5" />}
                    onClick={() => {
                      setName(s.name);
                      setRenaming(s);
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="hover:text-danger"
                    icon={<Trash2 className="size-3.5" />}
                    onClick={() => setToDelete(s)}
                    aria-label={`Delete ${s.name}`}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title="Rename section"
        size="sm"
        dismissible={!busy}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenaming(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              loading={busy}
              disabled={!name.trim()}
              onClick={() => renaming && void act(() => renameSnippet(renaming.id, name), 'Renamed')}
            >
              Save
            </Button>
          </>
        }
      >
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Dialog>
      <ConfirmDialog
        open={!!toDelete}
        title="Delete reusable section?"
        description="Invitations that already use a copy of it are not affected."
        confirmLabel="Delete"
        loading={busy}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && void act(() => deleteSnippet(toDelete.id), `Deleted “${toDelete.name}”`)}
      />
    </>
  );
}
