import { z } from 'zod';

const EnvSchema = z.object({
  VITE_SUPABASE_URL: z.url({ message: 'VITE_SUPABASE_URL must be a valid URL' }),
  VITE_SUPABASE_ANON_KEY: z.string().min(10, 'VITE_SUPABASE_ANON_KEY is missing'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export type EnvResult = { ok: true; env: AppEnv } | { ok: false; error: string };

export function parseEnv(raw: Record<string, unknown>): EnvResult {
  const result = EnvSchema.safeParse(raw);
  if (result.success) return { ok: true, env: result.data };
  return { ok: false, error: result.error.issues.map((i) => i.message).join('; ') };
}

export const envResult = parseEnv(import.meta.env as unknown as Record<string, unknown>);
