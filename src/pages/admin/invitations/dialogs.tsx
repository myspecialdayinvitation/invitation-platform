import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { duplicateInvitation, isSlugAvailable, suggestFreeSlug } from '@/lib/api/invitations';
import { toAppError } from '@/lib/errors';
import { slugSchema } from '@/features/invitations/model';

interface DuplicateDialogProps {
  source: { id: string; slug: string; title: string } | null;
  onClose: () => void;
  onDone: (newId: string) => void;
}

/** Re-mounted per source so its state starts fresh each time it opens. */
export function DuplicateDialog(props: DuplicateDialogProps) {
  return <DuplicateDialogInner key={props.source?.id ?? 'none'} {...props} />;
}

function DuplicateDialogInner({ source, onClose, onDone }: DuplicateDialogProps) {
  const initialSlug = source ? `${source.slug}-copy`.slice(0, 80) : '';
  const [slug, setSlug] = useState(initialSlug);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!source) return;
    let active = true;
    suggestFreeSlug(`${source.slug}-copy`).then(
      (s) => active && !touched && setSlug(s),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [source, touched]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!source) return;
    const parsed = slugSchema.safeParse(slug);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setBusy(true);
    try {
      if (!(await isSlugAvailable(parsed.data))) {
        setError('That link is already used by another invitation.');
        return;
      }
      const id = await duplicateInvitation(source.id, parsed.data);
      toast.success(`Duplicated “${source.title}”`, {
        description: 'Guests and RSVPs were not copied.',
      });
      onDone(id);
    } catch (err) {
      setError(toAppError(err, 'Could not duplicate the invitation.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!source}
      onClose={onClose}
      title="Duplicate invitation"
      description="Copies event details, design, sections, program and RSVP settings. Guests and RSVP responses are never copied."
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="duplicate-form" loading={busy}>
            Duplicate
          </Button>
        </>
      }
    >
      <form id="duplicate-form" onSubmit={(e) => void submit(e)} noValidate>
        <TextField
          label="Link for the copy"
          value={slug}
          onChange={(e) => {
            setTouched(true);
            setSlug(e.target.value.toLowerCase());
            setError(undefined);
          }}
          error={error}
          hint={`/invite/${slug || '…'}`}
          autoFocus
          required
        />
      </form>
    </Dialog>
  );
}

interface TypedDeleteDialogProps {
  target: { slug: string; title: string } | null;
  loading: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Permanent delete requires typing the invitation's slug. */
export function TypedDeleteDialog(props: TypedDeleteDialogProps) {
  return <TypedDeleteDialogInner key={props.target?.slug ?? 'none'} {...props} />;
}

function TypedDeleteDialogInner({ target, loading, onConfirm, onClose }: TypedDeleteDialogProps) {
  const [typed, setTyped] = useState('');
  const ok = !!target && typed.trim() === target.slug;
  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title="Delete permanently?"
      size="sm"
      dismissible={!loading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={!ok} loading={loading}>
            Delete forever
          </Button>
        </>
      }
    >
      <div className="text-ink-soft space-y-4 text-sm">
        <p>
          <strong>{target?.title}</strong> and everything in it (sections, program, guests and RSVPs) will be
          deleted. This cannot be undone.
        </p>
        <TextField
          label={`Type ${target?.slug ?? ''} to confirm`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
    </Dialog>
  );
}
