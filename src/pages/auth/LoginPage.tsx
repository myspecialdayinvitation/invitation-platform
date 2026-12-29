import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { FullScreenLoader } from '@/auth/RequireAdmin';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { loginSchema, type LoginValues } from '@/lib/validation/auth';

function safeRedirect(from: unknown): string {
  // Only allow in-app admin paths (no protocol-relative or external URLs).
  if (typeof from === 'string' && from.startsWith('/admin') && !from.startsWith('//')) {
    if (from.startsWith('/admin/login')) return '/admin';
    return from;
  }
  return '/admin';
}

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const redirectTo = safeRedirect((location.state as { from?: unknown } | null)?.from);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (auth.status === 'loading') return <FullScreenLoader />;
  if (auth.status === 'signed_in') {
    return <Navigate to={auth.recoveryMode ? '/admin/reset-password' : redirectTo} replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await auth.signIn(values.email, values.password);
    if (error) {
      setFormError(error.message);
      return;
    }
    navigate(redirectTo, { replace: true });
  });

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back. Sign in to manage your invitations.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="border-danger/20 bg-danger-soft text-danger rounded-xl border px-3.5 py-2.5 text-sm"
          >
            {formError}
          </div>
        ) : null}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          error={errors.email?.message}
          {...register('email')}
        />
        <div className="relative">
          <TextField
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            className="pr-11"
            error={errors.password?.message}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="text-muted hover:text-ink absolute top-[1.875rem] right-1 flex size-9 items-center justify-center rounded-lg"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <div className="flex justify-end">
          <Link
            to="/admin/forgot-password"
            className="text-accent hover:text-accent-hover text-sm font-medium"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
