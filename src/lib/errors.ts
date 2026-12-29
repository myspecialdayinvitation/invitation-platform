/**
 * Maps Supabase / PostgREST / Auth errors to messages an admin can act on.
 * Never leaks raw SQL; keeps the original for logging.
 */
export interface AppError {
  message: string;
  code?: string;
  cause?: unknown;
}

interface MaybePgError {
  code?: string;
  message?: string;
  hint?: string;
  details?: string;
  status?: number;
  name?: string;
}

export function toAppError(err: unknown, fallback = 'Something went wrong. Please try again.'): AppError {
  if (!err) return { message: fallback };
  const e = err as MaybePgError;
  const code = e.code;

  if (e.hint === 'SYSTEM_CATEGORY_PROTECTED') {
    return { code, cause: err, message: e.message ?? 'System categories are protected.' };
  }
  if (e.hint === 'MEDIA_IN_USE') {
    return { code, cause: err, message: e.message ?? 'This file is used by an active invitation.' };
  }

  switch (code) {
    case '23505':
      return { code, cause: err, message: duplicateMessage(e) };
    case '23503':
      return {
        code,
        cause: err,
        message:
          'This item is still in use by other records (for example invitations or templates) and cannot be removed.',
      };
    case '23514':
      return { code, cause: err, message: 'Some values are not allowed. Please review the form.' };
    case '42501':
      return { code, cause: err, message: 'You do not have permission to do that.' };
    case 'PGRST301':
    case 'PGRST303':
      return { code, cause: err, message: 'Your session has expired. Please sign in again.' };
    case 'invalid_credentials':
      return { code, cause: err, message: 'Incorrect email or password.' };
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return { code, cause: err, message: 'Too many attempts. Please wait a minute and try again.' };
  }

  if (e.name === 'AuthApiError' && e.message?.toLowerCase().includes('invalid login credentials')) {
    return { code: 'invalid_credentials', cause: err, message: 'Incorrect email or password.' };
  }
  if (e.message?.toLowerCase().includes('failed to fetch')) {
    return {
      code: 'network',
      cause: err,
      message: 'Cannot reach the server. Check your connection and try again.',
    };
  }
  return { code, cause: err, message: e.message && e.message.length < 200 ? e.message : fallback };
}

function duplicateMessage(e: MaybePgError): string {
  const text = `${e.message ?? ''} ${e.details ?? ''}`;
  if (text.includes('slug')) return 'That slug is already taken. Please choose another one.';
  if (text.includes('name')) return 'An item with that name already exists.';
  return 'That value already exists.';
}
