import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { CalendarHeart, Home, LogOut, MoreHorizontal, Plus, Users, X } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { Logo } from '@/components/brand/Logo';
import { NotificationBell, NotificationsProvider } from '@/features/notifications/NotificationBell';
import { cn } from '@/lib/utils';
import {
  ACCOUNT_LINKS,
  MORE_GROUPS,
  PRIMARY_TABS,
  findNavItem,
  sectionForPath,
  type NavSection,
} from './nav';

function useAdminIdentity() {
  const { profile, user, signOut } = useAuth();
  const email = profile?.email ?? user?.email ?? '';
  const name = profile?.display_name || email.split('@')[0] || 'Admin';
  const initials =
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || 'A';
  return { name, email, initials, signOut };
}

function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'bg-blush-soft text-accent-ink ring-line flex size-9 items-center justify-center rounded-full text-sm font-medium ring-1',
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** Avatar button + account menu (desktop). Arrow keys move, Esc / outside click close. */
function AccountMenu() {
  const { name, email, initials, signOut } = useAdminIdentity();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const { key } = useLocation();

  // Close on every navigation (including hash-only changes such as #privacy).
  const [lastKey, setLastKey] = useState(key);
  if (lastKey !== key) {
    setLastKey(key);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const els = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const idx = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      els[(idx + 1) % els.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      els[(idx - 1 + els.length) % els.length]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const itemClass =
    'text-ink hover:bg-sunken focus-visible:bg-sunken flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm outline-none';

  return (
    <div className="relative">
      <button
        ref={btn}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className="hover:bg-sunken flex size-11 items-center justify-center rounded-full"
        data-testid="account-menu-button"
      >
        <span className="sr-only">Account menu</span>
        <Avatar initials={initials} />
      </button>
      {open ? (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label="Account"
          onKeyDown={onKeyDown}
          className="border-line bg-surface shadow-pop absolute top-full right-0 z-40 mt-2 w-72 rounded-xl border p-2"
        >
          <div className="border-line mb-2 flex items-center gap-3 border-b px-2 pt-1 pb-3">
            <Avatar initials={initials} className="size-10" />
            <div className="min-w-0">
              <p className="text-ink truncate text-sm font-medium">{name}</p>
              <p className="text-muted truncate text-xs" title={email}>
                {email}
              </p>
            </div>
          </div>
          {ACCOUNT_LINKS.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              role="menuitem"
              className={itemClass}
              onClick={() => setOpen(false)}
            >
              <item.icon className="text-muted size-4" aria-hidden />
              {item.label}
            </Link>
          ))}
          <div className="border-line mt-2 border-t pt-2">
            <button type="button" role="menuitem" className={itemClass} onClick={() => void signOut()}>
              <LogOut className="text-muted size-4" aria-hidden />
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CreateButton({ className }: { className?: string }) {
  return (
    <Link
      to="/admin/invitations/new"
      className={cn(
        'bg-accent hover:bg-accent-hover inline-flex h-11 items-center gap-2 rounded-full pr-5 pl-4 text-sm font-medium text-white transition-colors',
        className,
      )}
    >
      <Plus className="size-4" aria-hidden />
      Create invitation
    </Link>
  );
}

function BrandStripe() {
  return (
    <div aria-hidden className="grid h-[3px] w-full grid-cols-4">
      <span className="bg-brand-berry" />
      <span className="bg-brand-gold" />
      <span className="bg-brand-green" />
      <span className="bg-brand-blue" />
    </div>
  );
}

function DesktopHeader({ section }: { section: NavSection }) {
  return (
    <header className="border-line bg-canvas sticky top-0 z-30 hidden border-b lg:block">
      <BrandStripe />
      <div className="mx-auto flex h-18 max-w-[1200px] items-center gap-8 px-8">
        <Link to="/admin" aria-label="My Special Day - Home" className="flex rounded-lg">
          <Logo size={34} />
        </Link>
        <nav aria-label="Admin" className="flex h-full flex-1 justify-center">
          <ul className="flex h-full items-stretch gap-2">
            {PRIMARY_TABS.map((t) => {
              const active = t.section === section;
              return (
                <li key={t.to} className="flex">
                  <Link
                    to={t.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex items-center px-4 text-[0.9375rem] transition-colors',
                      active ? 'text-ink font-medium' : 'text-ink-soft hover:text-ink',
                    )}
                  >
                    {t.label}
                    <span
                      aria-hidden
                      className={cn(
                        'absolute inset-x-4 -bottom-px h-0.5 rounded-full',
                        active ? 'bg-accent' : 'bg-transparent',
                      )}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <NotificationBell className="size-11 rounded-full" />
          <AccountMenu />
          <CreateButton className="ml-2" />
        </div>
      </div>
    </header>
  );
}

function MobileHeader() {
  return (
    <header className="border-line bg-canvas sticky top-0 z-30 border-b lg:hidden">
      <BrandStripe />
      <div className="flex h-14 items-center justify-between pr-2 pl-4">
        <Link to="/admin" aria-label="My Special Day - Home" className="flex rounded-lg">
          <Logo size={28} />
        </Link>
        <NotificationBell className="size-11 rounded-full" />
      </div>
    </header>
  );
}

/** Bottom sheet with every page that is not on the bottom bar (native <dialog>: focus trap + Esc). */
function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { name, email, initials, signOut } = useAdminIdentity();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!open && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="bg-surface text-ink shadow-pop m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl border-0 p-0 lg:hidden"
      data-testid="more-sheet"
    >
      {open ? (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between px-5 pt-3 pb-2">
            <h2 id={titleId} className="text-lg font-medium">
              More
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="text-ink-soft hover:bg-sunken flex size-11 items-center justify-center rounded-full"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="border-line mx-2 mb-2 flex items-center gap-3 border-b pb-4">
              <Avatar initials={initials} className="size-10" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{name}</p>
                <p className="text-muted truncate text-xs">{email}</p>
              </div>
            </div>
            {MORE_GROUPS.map((g) => (
              <section key={g.label} className="py-2">
                <h3 className="text-muted px-3 pb-1 text-xs font-medium">{g.label}</h3>
                <ul>
                  {g.items.map((item) => (
                    <li key={item.label}>
                      <Link
                        to={item.to}
                        onClick={onClose}
                        className="hover:bg-sunken flex min-h-12 items-center gap-3 rounded-xl px-3 text-[0.9375rem]"
                      >
                        <item.icon className="text-muted size-5" aria-hidden />
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <div className="border-line mx-2 mt-1 border-t pt-2">
              <button
                type="button"
                onClick={() => void signOut()}
                className="hover:bg-sunken -mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem]"
              >
                <LogOut className="text-muted size-5" aria-hidden />
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

function BottomTabBar({
  section,
  moreOpen,
  onMore,
}: {
  section: NavSection;
  moreOpen: boolean;
  onMore: () => void;
}) {
  const { pathname } = useLocation();
  const creating = pathname === '/admin/invitations/new';
  const tab = (active: boolean) =>
    cn(
      'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[0.75rem] transition-colors',
      active ? 'text-accent font-medium' : 'text-ink-soft',
    );
  const items: { label: string; to: string; icon: typeof Home; active: boolean }[] = [
    { label: 'Home', to: '/admin', icon: Home, active: section === 'home' },
    {
      label: 'Events',
      to: '/admin/invitations',
      icon: CalendarHeart,
      active: section === 'events' && !creating,
    },
  ];
  const right = [{ label: 'Guests', to: '/admin/guests', icon: Users, active: section === 'guests' }];
  return (
    <nav
      aria-label="Primary"
      className="border-line bg-surface fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
      data-testid="bottom-tab-bar"
    >
      <ul className="mx-auto flex max-w-lg items-stretch px-2">
        {items.map((i) => (
          <li key={i.to} className="flex flex-1">
            <Link to={i.to} aria-current={i.active ? 'page' : undefined} className={tab(i.active)}>
              <i.icon className="size-5.5" aria-hidden />
              {i.label}
            </Link>
          </li>
        ))}
        <li className="flex flex-1">
          <Link
            to="/admin/invitations/new"
            aria-current={creating ? 'page' : undefined}
            className={tab(creating)}
          >
            <span className="bg-accent flex size-9 items-center justify-center rounded-full text-white">
              <Plus className="size-5" aria-hidden />
            </span>
            Create
          </Link>
        </li>
        {right.map((i) => (
          <li key={i.to} className="flex flex-1">
            <Link to={i.to} aria-current={i.active ? 'page' : undefined} className={tab(i.active)}>
              <i.icon className="size-5.5" aria-hidden />
              {i.label}
            </Link>
          </li>
        ))}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onMore}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={tab(moreOpen || section === 'designs' || section === 'account')}
          >
            <MoreHorizontal className="size-5.5" aria-hidden />
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

export function AdminLayout() {
  const location = useLocation();
  const section = sectionForPath(location.pathname);
  const current = findNavItem(location.pathname);
  const [moreOpen, setMoreOpen] = useState(false);

  // Close the More sheet when the route changes.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMoreOpen(false);
  }

  useEffect(() => {
    document.title = current ? `${current.label} · My Special Day` : 'My Special Day';
  }, [current]);

  // In-page anchors such as /admin/settings#privacy
  useEffect(() => {
    if (!location.hash) return;
    const t = window.setTimeout(() => {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
    }, 150);
    return () => window.clearTimeout(t);
  }, [location.hash, location.pathname]);

  return (
    <NotificationsProvider>
      <div className="bg-canvas min-h-dvh">
        <a
          href="#main"
          className="bg-surface shadow-pop sr-only z-50 rounded-lg px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <DesktopHeader section={section} />
        <MobileHeader />
        <main
          id="main"
          tabIndex={-1}
          className="pb-[calc(5rem+env(safe-area-inset-bottom))] focus:outline-none lg:pb-0"
        >
          <div
            className={cn(
              'mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10',
              /^\/admin\/invitations\/(new|[^/]+\/edit)\/?$/.test(location.pathname)
                ? 'max-w-[1400px]'
                : 'max-w-[1200px] lg:py-12',
            )}
          >
            <Outlet />
          </div>
        </main>
        <BottomTabBar section={section} moreOpen={moreOpen} onMore={() => setMoreOpen(true)} />
        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      </div>
    </NotificationsProvider>
  );
}
