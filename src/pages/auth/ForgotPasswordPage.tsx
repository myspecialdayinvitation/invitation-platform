import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/lib/validation/auth';

export function ForgotPasswordPage() {
  const { sendPasswordReset } = useAuth();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    const { error } = await sendPasswordReset(email);
    // Rate-limit/network errors are shown; otherwise always show the same
    // confirmation so the form never reveals which emails have accounts.
    if (error && (error.code === 'network' || error.code?.startsWith('over_'))) {
      setFormError(error.message);
      return;
    }
    setSentTo(email);
  });

  if (sentTo) {
    return (
      <AuthLayout title="Check your email">
        <div className="text-center">
          <div className="bg-success-soft text-success mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl">
            <MailCheck className="size-6" aria-hidden />
          </div>
          <p className="text-ink-soft text-sm" role="status">
            If <strong>{sentTo}</strong> belongs to an admin account, a link to set a new password is on its
            way. The link expires after one hour.
          </p>
          <Link
            to="/admin/login"
            className="text-accent hover:text-accent-hover mt-6 inline-flex items-center gap-1.5 text-sm font-medium"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your admin email and we'll send you a reset link."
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
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Send reset link
        </Button>
        <Link
          to="/admin/login"
          className="text-accent hover:text-accent-hover flex items-center justify-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to sign in
        </Link>
      </form>
    </AuthLayout>
  );
}
