import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * Error boundary for routes. The most common real-world case is a stale tab
 * after a new deploy: the old code-split chunk no longer exists, so offer a reload.
 */
export function RouteError() {
  const err = useRouteError();
  const message = isRouteErrorResponse(err)
    ? `${err.status} ${err.statusText}`
    : err instanceof Error
      ? err.message
      : '';
  const isChunk = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(
    message,
  );
  return (
    <div
      role="alert"
      className="bg-canvas flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <h1 className="font-display text-ink text-xl font-medium">
        {isChunk ? 'A new version is available' : 'Something went wrong'}
      </h1>
      <p className="text-muted max-w-md text-sm">
        {isChunk
          ? 'This page was updated since you opened it. Reload to get the latest version.'
          : 'An unexpected error occurred while showing this page.'}
      </p>
      <Button icon={<RotateCw className="size-4" />} onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  );
}
