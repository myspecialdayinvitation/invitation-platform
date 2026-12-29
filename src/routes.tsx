import { Navigate, createBrowserRouter, type RouteObject } from 'react-router-dom';
import { RequireAdmin } from '@/auth/RequireAdmin';
import { AdminLayout } from '@/layouts/AdminLayout';
import { NAV_ITEMS } from '@/layouts/nav';
import { LoginPage } from '@/pages/auth/LoginPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { DashboardPage } from '@/pages/admin/DashboardPage';
import { CategoriesPage } from '@/pages/admin/categories/CategoriesPage';
import { ActivityLogPage } from '@/pages/admin/ActivityLogPage';
import { ComingSoonPage, NotFoundPage } from '@/pages/admin/ComingSoonPage';

const comingSoon: RouteObject[] = NAV_ITEMS.filter((i) => !i.ready).map((i) => ({
  path: `${i.to.replace(/^\/admin\/?/, '')}/*`,
  element: <ComingSoonPage />,
}));

export const routes: RouteObject[] = [
  { path: '/', element: <Navigate to="/admin" replace /> },
  { path: '/admin/login', element: <LoginPage /> },
  { path: '/admin/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/admin/reset-password', element: <ResetPasswordPage /> },
  {
    path: '/admin',
    element: (
      <RequireAdmin>
        <AdminLayout />
      </RequireAdmin>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'categories', element: <CategoriesPage /> },
      { path: 'activity', element: <ActivityLogPage /> },
      ...comingSoon,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

/** Basename matches Vite's `base` so routes work under /invitation-platform/ on GitHub Pages. */
export function createAppRouter() {
  return createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
}
