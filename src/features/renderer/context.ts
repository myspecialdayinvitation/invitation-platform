import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { RenderModel } from '@/features/invitations/model';
import type { RsvpClient } from '@/features/rsvp/model';
import type { OrnamentKey } from '@/lib/catalog/theme';

export type RenderMode = 'public' | 'preview';
export type Motion = 'none' | 'subtle' | 'lively';

export interface MusicApi {
  available: boolean;
  playing: boolean;
  toggle: () => void;
  start: () => void;
  stop: () => void;
}

export interface RenderCtx {
  model: RenderModel;
  mode: RenderMode;
  /** Fixed clock (tests / thumbnails); undefined = live clock. */
  fixedNow: Date | undefined;
  /** Effective motion after prefers-reduced-motion. */
  motion: Motion;
  ornament: OrnamentKey;
  /** Non-interactive thumbnail render. */
  decorative: boolean;
  registerReveal: (el: HTMLElement) => () => void;
  music: MusicApi;
  /** Layer at the end of .inv-root for fixed overlays (lightbox). */
  overlayEl: HTMLElement | null;
  /** RSVP backend (public page = live, Publish step = test); undefined = read-only preview */
  rsvp: RsvpClient | undefined;
  /** Wishes wall backend (public page only) */
  wishes: WishesClient | undefined;
}

export interface WishItem {
  id: string;
  name: string;
  message: string;
  created_at: string;
}

/** Guestbook backend: live on the public page; absent in previews (read-only sample). */
export interface WishesClient {
  wishes: WishItem[];
  /** name of the guest from a private link (prefills the form) */
  guestName?: string | null;
  submit: (p: { name: string; message: string; startedAt: number }) => Promise<void>;
}

export const RendererContext = createContext<RenderCtx | null>(null);

export function useRenderer(): RenderCtx {
  const ctx = useContext(RendererContext);
  if (!ctx) throw new Error('useRenderer must be used inside <InvitationRenderer>');
  return ctx;
}

/** Current time, re-rendering every `intervalMs` unless a fixed time is given. */
export function useNow(fixed: Date | undefined, intervalMs = 1000): Date {
  const [now, setNow] = useState(() => fixed ?? new Date());
  useEffect(() => {
    if (fixed) return;
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [fixed, intervalMs]);
  return fixed ?? now;
}

export function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

/** Registers an element with the renderer's reveal-on-scroll observer. */
export function useReveal<T extends HTMLElement>() {
  const { registerReveal } = useRenderer();
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return registerReveal(el);
  }, [registerReveal]);
  return ref;
}

/** Copy text to the clipboard; returns a flag that is true for ~2s after success. */
export function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = (text: string) => {
    const done = () => {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text) && done());
    } else if (fallbackCopy(text)) done();
  };
  return [copied, copy];
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
