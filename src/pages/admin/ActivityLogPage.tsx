import { useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { fetchActivityPage } from '@/lib/api/dashboard';
import { ActivityItem } from '@/components/ActivityItem';
import { ENTITY_LABELS } from '@/lib/activityLabels';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { formatNumber } from '@/lib/utils';

const PAGE_SIZE = 25;

export function ActivityLogPage() {
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(0);
  const result = useAsync(
    () => fetchActivityPage({ page, pageSize: PAGE_SIZE, entity: entity || undefined }),
    [page, entity],
  );
  const total = result.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Activity log"
        description="Every change to invitations, guests, RSVPs and categories is recorded automatically and cannot be edited."
      />
      <Card>
        <div className="border-line flex flex-col gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <label className="text-ink-soft flex items-center gap-2 text-sm">
            <span>Show</span>
            <select
              value={entity}
              onChange={(e) => {
                setEntity(e.target.value);
                setPage(0);
              }}
              className="border-line-strong bg-surface h-9 rounded-lg border px-2.5 text-sm"
            >
              <option value="">All changes</option>
              {Object.entries(ENTITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {result.data ? <p className="text-muted text-sm">{formatNumber(total)} entries</p> : null}
        </div>
        <div className="px-5">
          {result.status === 'error' ? (
            <ErrorState message={result.error.message} onRetry={result.reload} />
          ) : !result.data ? (
            <ul aria-busy="true" aria-label="Loading activity">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="flex gap-3 py-3">
                  <Skeleton className="size-8 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                </li>
              ))}
            </ul>
          ) : result.data.rows.length === 0 ? (
            <EmptyState
              icon={<History className="size-5" />}
              title="Nothing recorded yet"
              description="Changes will appear here as you work."
            />
          ) : (
            <ul className={`divide-line divide-y ${result.status === 'loading' ? 'opacity-60' : ''}`}>
              {result.data.rows.map((log) => (
                <ActivityItem key={log.id} log={log} />
              ))}
            </ul>
          )}
        </div>
        {pages > 1 ? (
          <div className="border-line flex items-center justify-between border-t px-5 py-3">
            <Button
              variant="secondary"
              size="sm"
              icon={<ChevronLeft className="size-4" />}
              disabled={page === 0 || result.status === 'loading'}
              onClick={() => setPage((p) => p - 1)}
            >
              Newer
            </Button>
            <span className="text-muted text-sm">
              Page {page + 1} of {pages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page + 1 >= pages || result.status === 'loading'}
              onClick={() => setPage((p) => p + 1)}
            >
              Older <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        ) : null}
      </Card>
    </>
  );
}
