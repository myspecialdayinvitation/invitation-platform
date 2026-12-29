/**
 * Share links for invitations. Pure functions (unit-tested): every value that
 * goes into a URL is encoded with encodeURIComponent.
 *
 * Notes on the targets:
 *  - Messenger: `fb-messenger://share?link=` opens the app on phones; desktop
 *    browsers have no Messenger web share without a Facebook App ID, so the
 *    desktop fallback is the Facebook share dialog (sharer.php), which lets
 *    the user post or send it in Messenger.
 *  - Viber: `viber://forward?text=` (app only, phones + Viber desktop).
 *  - SMS: iOS uses `sms:&body=`, Android `sms:?body=`.
 */
export interface ShareContext {
  url: string;
  title: string;
  /** One-line event summary, e.g. "Saturday, 14 March 2027 · Garden Pavilion" */
  summary?: string | undefined;
}

export interface GuestShareContext extends ShareContext {
  guestName: string;
  /** e.g. "2 seats reserved for you" */
  seatsNote?: string | undefined;
}

export type ShareTarget =
  'messenger' | 'facebook' | 'whatsapp' | 'viber' | 'sms' | 'email' | 'telegram' | 'x';

const enc = encodeURIComponent;

export function defaultMessage(ctx: ShareContext): string {
  const lines = [`You're invited: ${ctx.title}`];
  if (ctx.summary) lines.push(ctx.summary);
  lines.push(ctx.url);
  return lines.join('\n');
}

/** Personalised message for one guest (private link). */
export function guestMessage(ctx: GuestShareContext, template: GuestTemplateKey = 'warm'): string {
  const first = ctx.guestName.trim().split(/\s+/)[0] || ctx.guestName.trim();
  const t = GUEST_TEMPLATES[template] ?? GUEST_TEMPLATES.warm;
  return t
    .body({ ...ctx, first })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export type GuestTemplateKey = 'warm' | 'formal' | 'short' | 'reminder';

export const GUEST_TEMPLATES: Record<
  GuestTemplateKey,
  { label: string; body: (c: GuestShareContext & { first: string }) => string }
> = {
  warm: {
    label: 'Warm',
    body: (c) =>
      [
        `Hi ${c.first}!`,
        '',
        `We'd love for you to join us: ${c.title}.`,
        c.summary ?? '',
        c.seatsNote ?? '',
        '',
        `Here is your personal invitation (please RSVP there):`,
        c.url,
      ].join('\n'),
  },
  formal: {
    label: 'Formal',
    body: (c) =>
      [
        `Dear ${c.guestName.trim()},`,
        '',
        `You are cordially invited to ${c.title}.`,
        c.summary ?? '',
        c.seatsNote ?? '',
        '',
        `Kindly view your invitation and respond here:`,
        c.url,
      ].join('\n'),
  },
  short: {
    label: 'Short',
    body: (c) => `Hi ${c.first}, you're invited to ${c.title}! Your invitation: ${c.url}`,
  },
  reminder: {
    label: 'RSVP reminder',
    body: (c) =>
      [
        `Hi ${c.first}, a gentle reminder to RSVP for ${c.title}.`,
        c.summary ?? '',
        `It only takes a minute: ${c.url}`,
      ].join('\n'),
  },
};

export function isIOS(ua: string): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua));
}

export function isMobile(ua: string): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

export function smsUrl(body: string, ua: string, phone = ''): string {
  const to = phone.replace(/[^0-9+]/g, '');
  return isIOS(ua) ? `sms:${to}&body=${enc(body)}` : `sms:${to}?body=${enc(body)}`;
}

export function emailUrl(subject: string, body: string, to = ''): string {
  return `mailto:${enc(to).replace(/%40/g, '@')}?subject=${enc(subject)}&body=${enc(body)}`;
}

export function emailBody(ctx: ShareContext, message?: string): string {
  return (
    message ??
    [
      'Hello!',
      '',
      `You're invited to ${ctx.title}.`,
      ctx.summary ?? '',
      '',
      'Open the invitation for all the details and to RSVP:',
      ctx.url,
      '',
      'We hope to see you there!',
    ].join('\n')
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function shareUrl(
  target: ShareTarget,
  ctx: ShareContext,
  opts: { ua?: string; message?: string; phone?: string; email?: string } = {},
): string {
  const ua = opts.ua ?? '';
  const message = opts.message ?? defaultMessage(ctx);
  switch (target) {
    case 'messenger':
      return isMobile(ua)
        ? `fb-messenger://share?link=${enc(ctx.url)}`
        : `https://www.facebook.com/sharer/sharer.php?u=${enc(ctx.url)}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${enc(ctx.url)}`;
    case 'whatsapp':
      return `https://wa.me/${(opts.phone ?? '').replace(/[^0-9]/g, '')}?text=${enc(message)}`;
    case 'viber':
      return `viber://forward?text=${enc(message)}`;
    case 'telegram':
      return `https://t.me/share/url?url=${enc(ctx.url)}&text=${enc(message.replace(ctx.url, '').trim())}`;
    case 'x':
      return `https://twitter.com/intent/tweet?text=${enc(`You're invited: ${ctx.title}`)}&url=${enc(ctx.url)}`;
    case 'sms':
      return smsUrl(message, ua, opts.phone);
    case 'email':
      return emailUrl(`Invitation: ${ctx.title}`, emailBody(ctx, opts.message), opts.email);
  }
}

/** Personal link for a guest code (?g=CODE). */
export function guestLink(baseUrl: string, code: string): string {
  const u = new URL(baseUrl);
  u.searchParams.set('g', code);
  return u.toString();
}

export const SHARE_TARGETS: { key: ShareTarget; label: string; appOnly?: boolean }[] = [
  { key: 'messenger', label: 'Messenger' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'viber', label: 'Viber', appOnly: true },
  { key: 'sms', label: 'SMS' },
  { key: 'email', label: 'Email' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'x', label: 'X' },
];
