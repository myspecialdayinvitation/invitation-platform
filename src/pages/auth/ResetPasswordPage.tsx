import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LinkIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/auth/AuthContext';
import { FullScreenLoader } from '@/auth/RequireAdmin';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { initialAuthRedirect } from '@/lib/supabase';
import { newPasswordSchema, type NewPasswordValues } from '@/lib/validation/auth';

/**
 * Landing page for password-reset AND invitation emails. Supabase signs the
 * user in from the link (token in the URL hash); here they choose a password.
 */
export function ResetPasswordPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const isInvite = initialAuthRedirect.type === 'invite';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirm: '' },
  });

  if (auth.status === 'loading') return <FullScreenLoader label="Verifying your link…" />;

  if (auth.status === 'signed_out') {
    return (
      <AuthLayout title="This link can't be used">
        <div className="text-center">
          <div className="bg-warning-soft text-warning mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl">
            <LinkIcon className="size-6" aria-hidden />
          </div>
          <p className="text-ink-soft text-sm" role="alert">
            {initialAuthRedirect.error
              ? `${initialAuthRedirect.error}.`
              : 'The password link is invalid, has expired or was already used.'}{' '}
            Request a new one below.
          </p>
          <Link
            to="/admin/forgot-password"
            className="bg-accent hover:bg-accent-hover mt-6 inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium text-white"
          >
            Send a new link
          </Link>
          <div className="mt-3">
            <Link to="/admin/login" className="text-accent hover:text-accent-hover text-sm font-medium">
              Back to sign in
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    const { error } = await auth.updatePassword(password);
    if (error) {
      setFormError(error.message);
      return;
    }
    toast.success('Password saved. You are signed in.');
    navigate('/admin', { replace: true });
  });

  return (
    <AuthLayout
      title={isInvite ? 'Create your password' : 'Set a new password'}
      subtitle={
        <>
          For <strong className="text-ink-soft">{auth.user?.email}</strong>. Use at least 10 characters with
          letters and numbers.
        </>
      }
    >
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
          label="New password"
          type="password"
          autoComplete="new-password"
          autoFocus
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm')}
        />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Save password
        </Button>
      </form>
    </AuthLayout>
  );
}
