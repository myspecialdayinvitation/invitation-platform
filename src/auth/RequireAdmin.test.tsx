import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext, computeIsAdmin, type AuthContextValue, type Profile } from './AuthContext';
import { RequireAdmin } from './RequireAdmin';
import { findNavItem, NAV_ITEMS } from '@/layouts/nav';
import { ComingSoonPage } from '@/pages/admin/ComingSoonPage';

const adminProfile: Profile = {
  id: 'u1',
  email: 'owner@example.com',
  display_name: null,
  role: 'super_admin',
  status: 'active',
};

function makeAuth(overrides: Partial<AuthContextValue>): AuthContextValue {
  return {
    status: 'signed_in',
    session: null,
    user: { id: 'u1', email: 'owner@example.com' } as AuthContextValue['user'],
    profile: adminProfile,
    profileLoading: false,
    profileError: null,
    isAdmin: true,
    recoveryMode: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    sendPasswordReset: vi.fn(),
    updatePassword: vi.fn(),
    reloadProfile: vi.fn(),
    ...overrides,
  };
}

function renderGuard(auth: AuthContextValue) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/categories']}>
        <Routes>
          <Route path="/admin/login" element={<p>Login page</p>} />
          <Route
            path="/admin/*"
            element={
              <RequireAdmin>
                <p>Secret admin content</p>
              </RequireAdmin>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('RequireAdmin', () => {
  it('shows a loader while the session is restored', () => {
    renderGuard(makeAuth({ status: 'loading' }));
    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i);
    expect(screen.queryByText('Secret admin content')).not.toBeInTheDocument();
  });

  it('redirects signed-out visitors to the login page', () => {
    renderGuard(makeAuth({ status: 'signed_out', user: null, profile: null, isAdmin: false }));
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('blocks signed-in users without an admin role', () => {
    renderGuard(makeAuth({ profile: { ...adminProfile, role: 'viewer' }, isAdmin: false }));
    expect(screen.getByRole('heading', { name: /admin access required/i })).toBeInTheDocument();
    expect(screen.queryByText('Secret admin content')).not.toBeInTheDocument();
  });

  it('renders the page for admins', () => {
    renderGuard(makeAuth({}));
    expect(screen.getByText('Secret admin content')).toBeInTheDocument();
  });
});

describe('computeIsAdmin', () => {
  it('requires an active admin role', () => {
    expect(computeIsAdmin(adminProfile)).toBe(true);
    expect(computeIsAdmin({ ...adminProfile, role: 'admin' })).toBe(true);
    expect(computeIsAdmin({ ...adminProfile, role: 'editor' })).toBe(false);
    expect(computeIsAdmin({ ...adminProfile, status: 'disabled' })).toBe(false);
    expect(computeIsAdmin(null)).toBe(false);
  });
});

describe('navigation', () => {
  it('maps paths to nav items', () => {
    expect(findNavItem('/admin')?.label).toBe('Dashboard');
    expect(findNavItem('/admin/categories/')?.label).toBe('Event categories');
    expect(findNavItem('/admin/invitations/123/edit')?.label).toBe('Invitations');
  });

  it('every unbuilt page names its milestone honestly', () => {
    render(
      <MemoryRouter initialEntries={['/admin/media']}>
        <ComingSoonPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Media library' })).toBeInTheDocument();
    expect(screen.getByText('Coming in milestone M5')).toBeInTheDocument();
    for (const item of NAV_ITEMS) expect(item.milestone).toMatch(/^M\d$/);
  });
});
