import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import { RequireAdmin } from '@/auth/RequireAdmin';
import { AdminLayout } from '@/layouts/AdminLayout';
import { NAV_ITEMS } from '@/layouts/nav';
import { ComingSoonPage, NotFoundPage } from '@/pages/admin/ComingSoonPage';
import { RouteError } from '@/components/RouteError';
import { BootFallback } from '@/components/BootFallback';

const comingSoon: RouteObject[] = NAV_ITEMS.filter((i) => !i.ready).map((i) => ({
  path: `${i.to.replace(/^\/admin\/?/, '')}/*`,
  element: <ComingSoonPage />,
}));

/**
 * Heavy pages are code-split (route-level `lazy`): the public invitation page
 * never downloads admin code, and the wizard/renderer load on demand.
 */
const lazyPage =
  <M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) =>
  async () => {
    const m = await load();
    return { Component: m[name] as React.ComponentType };
  };

const invitationsList = lazyPage(
  () => import('@/pages/admin/invitations/InvitationsListPage'),
  'InvitationsListPage',
);

const pageRoutes: RouteObject[] = [
  {
    path: '/',
    lazy: lazyPage(() => import('@/pages/public/StorefrontPage'), 'StorefrontPage'),
    errorElement: <RouteError />,
  },
  {
    path: '/invite/:slug',
    lazy: lazyPage(() => import('@/pages/public/PublicInvitationPage'), 'PublicInvitationPage'),
    errorElement: <RouteError />,
  },
  {
    path: '/privacy',
    lazy: lazyPage(() => import('@/pages/public/PrivacyPage'), 'PrivacyPage'),
    errorElement: <RouteError />,
  },
  {
    path: '/preview/template/:slug',
    lazy: lazyPage(() => import('@/pages/public/TemplateSamplePage'), 'default'),
    errorElement: <RouteError />,
  },
  {
    path: '/client/:token',
    lazy: lazyPage(() => import('@/pages/public/ClientRsvpPage'), 'ClientRsvpPage'),
    errorElement: <RouteError />,
  },
  { path: '/admin/login', lazy: lazyPage(() => import('@/pages/auth/LoginPage'), 'LoginPage') },
  {
    path: '/admin/forgot-password',
    lazy: lazyPage(() => import('@/pages/auth/ForgotPasswordPage'), 'ForgotPasswordPage'),
  },
  {
    path: '/admin/reset-password',
    lazy: lazyPage(() => import('@/pages/auth/ResetPasswordPage'), 'ResetPasswordPage'),
  },
  {
    path: '/admin',
    element: (
      <RequireAdmin>
        <AdminLayout />
      </RequireAdmin>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: lazyPage(() => import('@/pages/admin/DashboardPage'), 'DashboardPage') },
      {
        path: 'categories',
        lazy: lazyPage(() => import('@/pages/admin/categories/CategoriesPage'), 'CategoriesPage'),
      },
      { path: 'activity', lazy: lazyPage(() => import('@/pages/admin/ActivityLogPage'), 'ActivityLogPage') },
      { path: 'invitations', lazy: invitationsList },
      { path: 'invitations/drafts', lazy: invitationsList },
      { path: 'invitations/published', lazy: invitationsList },
      { path: 'invitations/archived', lazy: invitationsList },
      { path: 'trash', lazy: invitationsList },
      {
        path: 'invitations/new',
        lazy: lazyPage(
          () => import('@/pages/admin/invitations/wizard/InvitationWizardPage'),
          'InvitationWizardPage',
        ),
      },
      {
        path: 'invitations/:id/edit',
        lazy: lazyPage(
          () => import('@/pages/admin/invitations/wizard/InvitationWizardPage'),
          'InvitationWizardPage',
        ),
      },
      {
        path: 'upcoming',
        lazy: lazyPage(() => import('@/pages/admin/invitations/UpcomingEventsPage'), 'UpcomingEventsPage'),
      },
      {
        path: 'designs',
        lazy: lazyPage(() => import('@/pages/admin/design/DesignsHubPage'), 'DesignsHubPage'),
      },
      {
        path: 'templates',
        lazy: lazyPage(() => import('@/pages/admin/templates/TemplatesPage'), 'TemplatesPage'),
      },
      {
        path: 'design',
        lazy: lazyPage(() => import('@/pages/admin/design/DesignLibraryPage'), 'DesignLibraryPage'),
      },
      {
        path: 'sections',
        lazy: lazyPage(() => import('@/pages/admin/design/ReusableSectionsPage'), 'ReusableSectionsPage'),
      },
      {
        path: 'media',
        lazy: lazyPage(() => import('@/pages/admin/media/MediaLibraryPage'), 'MediaLibraryPage'),
      },
      {
        path: 'media/:tab',
        lazy: lazyPage(() => import('@/pages/admin/media/MediaLibraryPage'), 'MediaLibraryPage'),
      },
      { path: 'guests', lazy: lazyPage(() => import('@/pages/admin/guests/GuestsHubPage'), 'GuestsHubPage') },
      {
        path: 'guests/:invitationId',
        lazy: lazyPage(() => import('@/pages/admin/guests/GuestListPage'), 'GuestListPage'),
      },
      {
        path: 'guests/:invitationId/check-in',
        lazy: lazyPage(() => import('@/pages/admin/guests/CheckInPage'), 'CheckInPage'),
      },
      {
        path: 'notifications',
        lazy: lazyPage(() => import('@/pages/admin/NotificationsPage'), 'NotificationsPage'),
      },
      { path: 'wishes', lazy: lazyPage(() => import('@/pages/admin/guests/WishesPage'), 'WishesPage') },
      { path: 'settings', lazy: lazyPage(() => import('@/pages/admin/SettingsPage'), 'SettingsPage') },
      {
        path: 'backup',
        lazy: lazyPage(() => import('@/pages/admin/BackupRecoveryPage'), 'BackupRecoveryPage'),
      },
      ...comingSoon,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

/**
 * Pathless root: provides the HydrateFallback for the initial lazy route
 * (React Router warns and renders nothing without one).
 */
export const routes: RouteObject[] = [
  {
    id: 'root',
    hydrateFallbackElement: <BootFallback />,
    errorElement: <RouteError />,
    children: pageRoutes,
  },
];

/** Basename matches Vite's `base` so routes work under /invitation-platform/ on GitHub Pages. */
export function createAppRouter() {
  return createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
}
