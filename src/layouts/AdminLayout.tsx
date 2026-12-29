import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { BrandMark } from './AuthLayout';
import { NAV_GROUPS, findNavItem } from './nav';
import { NotificationBell, NotificationsProvider } from '@/features/notifications/NotificationBell';

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="text-muted mb-1.5 px-3 text-[0.6875rem] font-semibold tracking-[0.12em] uppercase">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/admin'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-accent-soft text-accent-ink'
                        : 'text-ink-soft hover:bg-sunken hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        className={cn(
                          'size-4.5 shrink-0',
                          isActive ? 'text-accent' : 'text-muted group-hover:text-ink-soft',
                        )}
                        aria-hidden
                      />
                      <span className="flex-1 truncate">{item.label}</span>
                      {!item.ready ? (
                        <span
                          className="bg-sunken text-muted rounded-md px-1.5 py-0.5 text-[0.625rem] font-semibold"
                          title={`Coming in milestone ${item.milestone}`}
                        >
                          {item.milestone}
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserBox() {
  const { profile, user, signOut } = useAuth();
  const email = profile?.email ?? user?.email ?? '';
  const name = profile?.display_name || email.split('@')[0] || 'Admin';
  return (
    <div className="border-line border-t p-3">
      <div className="flex items-center gap-3 rounded-xl px-2 py-2">
        <span
          className="bg-gold-soft font-display flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-medium text-[#6f5530] uppercase"
          aria-hidden
        >
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ink truncate text-sm font-medium">{name}</p>
          <p className="text-muted truncate text-xs" title={email}>
            {email}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const current = findNavItem(location.pathname);

  // Close the mobile drawer when the route changes.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setDrawerOpen(false);
  }

  useEffect(() => {
    document.title = current ? `${current.label} · My Special Day` : 'My Special Day';
  }, [current]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  return (
    <NotificationsProvider>
      <div className="bg-canvas min-h-dvh">
        <a
          href="#main"
          className="bg-surface shadow-pop sr-only z-50 rounded-lg px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>

        {/* Desktop sidebar */}
        <aside className="border-line bg-surface fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r lg:flex">
          <div className="flex h-16 items-center justify-between pr-3 pl-5">
            <BrandMark />
            <NotificationBell />
          </div>
          <SidebarNav />
          <UserBox />
        </aside>

        {/* Mobile top bar */}
        <header className="border-line bg-surface/90 sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-3 backdrop-blur lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <span className="font-display flex-1 truncate text-base font-medium">
            {current?.label ?? 'My Special Day'}
          </span>
          <NotificationBell />
        </header>

        {/* Mobile drawer */}
        {drawerOpen ? (
          <div
            className="fixed inset-0 z-40 lg:hidden"
            id="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
          >
            <div
              className="bg-ink/40 absolute inset-0 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
              aria-hidden
            />
            <div className="bg-surface shadow-pop absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col">
              <div className="flex h-14 items-center justify-between pr-2 pl-4">
                <BrandMark />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close navigation"
                  onClick={() => setDrawerOpen(false)}
                  autoFocus
                >
                  <X className="size-5" />
                </Button>
              </div>
              <SidebarNav onNavigate={() => setDrawerOpen(false)} />
              <UserBox />
            </div>
          </div>
        ) : null}

        <main id="main" tabIndex={-1} className="focus:outline-none lg:pl-64">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
            <Outlet />
          </div>
        </main>
      </div>
    </NotificationsProvider>
  );
}
