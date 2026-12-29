import { useEffect, useState } from 'react';
import { isSlugAvailable } from '@/lib/api/invitations';
import { slugSchema } from '@/features/invitations/model';

export type SlugState = 'idle' | 'checking' | 'available' | 'taken' | 'error';

/** Debounced uniqueness check for the invitation link. */
export function useSlugAvailability(slug: string, invitationId: string): SlugState {
  const [state, setState] = useState<{ slug: string; value: SlugState }>({ slug: '', value: 'idle' });
  const valid = slugSchema.safeParse(slug).success;
  useEffect(() => {
    if (!valid) return;
    let active = true;
    const t = setTimeout(() => {
      isSlugAvailable(slug, invitationId).then(
        (free) => active && setState({ slug, value: free ? 'available' : 'taken' }),
        () => active && setState({ slug, value: 'error' }),
      );
    }, 400);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [slug, invitationId, valid]);
  if (!valid) return 'idle';
  return state.slug === slug ? state.value : 'checking';
}

