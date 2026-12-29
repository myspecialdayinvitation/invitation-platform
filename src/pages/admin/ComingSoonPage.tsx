import { Link, useLocation } from 'react-router-dom';
import { Construction } from 'lucide-react';
import { Card, EmptyState, PageHeader } from '@/components/ui/Feedback';
import { findNavItem } from '@/layouts/nav';

/**
 * Honest placeholder for sections that are not built yet. Nothing here
 * pretends to work: it names the milestone in which the page ships.
 */
export function ComingSoonPage() {
  const { pathname } = useLocation();
  const item = findNavItem(pathname);
  const title = item?.label ?? 'Coming soon';
  return (
    <>
      <PageHeader title={title} description={item?.description} />
      <Card>
        <EmptyState
          icon={<Construction className="size-5" />}
          title={item ? `Coming in milestone ${item.milestone}` : 'Not available yet'}
          description={
            <>
              This section is planned but not built yet, so there is nothing to manage here today.
              {item
                ? ` It will let you: ${item.description.charAt(0).toLowerCase()}${item.description.slice(1)}`
                : ''}
            </>
          }
          action={
            <Link to="/admin" className="text-accent hover:text-accent-hover text-sm font-medium">
              Back to dashboard
            </Link>
          }
        />
      </Card>
    </>
  );
}

export function NotFoundPage() {
  return (
    <div className="bg-canvas flex min-h-dvh items-center justify-center p-4">
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={
          <Link to="/admin" className="text-accent hover:text-accent-hover text-sm font-medium">
            Go to the dashboard
          </Link>
        }
      />
    </div>
  );
}
