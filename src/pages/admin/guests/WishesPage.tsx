import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, EyeOff, Heart, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { GUEST_TABS } from '@/layouts/areaTabs';
import { Segmented } from '@/components/ui/Toggle';
import { useAsync } from '@/hooks/useAsync';
import {
  deleteWish,
  fetchWishesForAdmin,
  setWishStatus,
  type AdminWish,
  type WishStatus,
} from '@/lib/api/publicInvitation';
import { toAppError } from '@/lib/errors';
import { formatDateTime, relativeTime } from '@/lib/utils';

const TONE: Record<WishStatus, 'warning' | 'success' | 'neutral'> = {
  pending: 'warning',
  approved: 'success',
  hidden: 'neutral',
};

/** Moderation queue for the wishes wall: nothing is public until approved. */
export function WishesPage() {
  const [filter, setFilter] = useState<WishStatus | 'all'>('pending');
  const [nonce, setNonce] = useState(0);
  const list = useAsync(() => fetchWishesForAdmin({ status: filter }), [filter, nonce]);
  const [busy, setBusy] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AdminWish | null>(null);

  const act = async (w: AdminWish, status: WishStatus) => {
    setBusy(w.id);
    try {
      await setWishStatus(w.id, status);
      toast.success(
        status === 'approved' ? 'Wish approved - it is now visible on the invitation' : 'Wish hidden',
      );
      setNonce((n) => n + 1);
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Wishes"
        description="Guests can leave wishes on invitations that include a Wishes wall section. A wish appears publicly only after you approve it; hidden wishes stay private."
      />
      <SubTabs label="Guests" tabs={GUEST_TABS} />
      <div className="mb-4 max-w-md">
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'pending', label: 'Waiting' },
            { value: 'approved', label: 'Approved' },
            { value: 'hidden', label: 'Hidden' },
            { value: 'all', label: 'All' },
          ]}
        />
      </div>
      {list.status === 'error' && !list.data ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : !list.data ? (
        <Skeleton className="h-40" />
      ) : list.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Heart className="size-5" />}
            title={filter === 'pending' ? 'No wishes waiting for approval' : 'No wishes here'}
            description="Add the “Wishes wall” section to an invitation (step 4) to let guests leave wishes."
          />
        </Card>
      ) : (
        <Card className="divide-line divide-y" data-testid="wish-admin-list">
          {list.data.map((w) => (
            <div
              key={w.id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start"
              data-testid="wish-item"
            >
              <div className="min-w-0 flex-1">
                <p className="text-ink text-sm font-semibold">
                  {w.name}{' '}
                  <Badge tone={TONE[w.status]}>{w.status === 'pending' ? 'waiting' : w.status}</Badge>
                </p>
                <p className="text-ink-soft mt-1 text-sm break-words whitespace-pre-line">{w.message}</p>
                <p className="text-muted mt-1 text-xs">
                  <span title={formatDateTime(w.created_at)}>{relativeTime(w.created_at)}</span>
                  {w.invitation ? (
                    <>
                      {' · '}
                      <Link className="hover:underline" to={`/admin/invitations/${w.invitation_id}/edit`}>
                        {w.invitation.title}
                      </Link>
                    </>
                  ) : null}
                  {w.guest_id ? ' · from a personal guest link' : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {w.status !== 'approved' ? (
                  <Button
                    size="sm"
                    icon={<Check className="size-4" />}
                    loading={busy === w.id}
                    onClick={() => void act(w, 'approved')}
                    aria-label={`Approve wish from ${w.name}`}
                  >
                    Approve
                  </Button>
                ) : null}
                {w.status !== 'hidden' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<EyeOff className="size-4" />}
                    disabled={busy === w.id}
                    onClick={() => void act(w, 'hidden')}
                    aria-label={`Hide wish from ${w.name}`}
                  >
                    Hide
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 className="size-4" />}
                  onClick={() => setToDelete(w)}
                  aria-label={`Delete wish from ${w.name}`}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
      <ConfirmDialog
        open={!!toDelete}
        title="Delete this wish permanently?"
        description="This cannot be undone. Use Hide if you only want to remove it from the invitation."
        confirmLabel="Delete wish"
        tone="danger"
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (!toDelete) return;
          deleteWish(toDelete.id).then(
            () => {
              toast.success('Wish deleted');
              setToDelete(null);
              setNonce((n) => n + 1);
            },
            (err: unknown) => toast.error(toAppError(err).message),
          );
        }}
      />
    </>
  );
}
