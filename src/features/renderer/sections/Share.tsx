import { useEffect, useId, useState, type FormEvent } from 'react';
import { CheckCircle2, Heart } from 'lucide-react';
import { publicInvitationUrl } from '@/lib/links';
import { useRenderer } from '../context';
import { bool, str } from '../helpers';
import { Prose, SectionShell, type SectionProps } from './shared';

// ---------------------------------------------------------------------------
// QR code (generated in the browser; no third-party service)
// ---------------------------------------------------------------------------
export function QrCodeSection({ section, content }: SectionProps) {
  const { model, decorative } = useRenderer();
  const url = publicInvitationUrl(model.invitation.slug);
  const [src, setSrc] = useState<string | null>(null);
  const note = str(content.note);
  useEffect(() => {
    if (decorative) return;
    let alive = true;
    void import('@/features/sharing/qr').then(({ qrPngDataUrl }) =>
      qrPngDataUrl(url, { size: 480, dark: '#111111', light: '#FFFFFF' }).then((d) => {
        if (alive) setSrc(d);
      }),
    );
    return () => {
      alive = false;
    };
  }, [url, decorative]);
  return (
    <SectionShell section={section} className="inv-center">
      {note ? <Prose text={note} className="inv-muted inv-center" /> : null}
      <figure className="inv-qr">
        {src ? (
          <img
            src={src}
            alt={`QR code that opens this invitation (${url})`}
            width={240}
            height={240}
            className="inv-qr__img"
            data-testid="section-qr"
          />
        ) : (
          <span className="inv-qr__img inv-qr__img--loading" aria-hidden="true" />
        )}
        <figcaption className="inv-small inv-muted">
          Scan with your phone camera to open the invitation.
        </figcaption>
      </figure>
    </SectionShell>
  );
}

// ---------------------------------------------------------------------------
// Wishes wall (moderated)
// ---------------------------------------------------------------------------
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function WishesSection({ section, content }: SectionProps) {
  const { mode, wishes, decorative, model } = useRenderer();
  const intro = str(content.intro);
  const allow = bool(content.allowSubmissions, true);
  const list = wishes?.wishes ?? [];
  const id = useId();
  const [name, setName] = useState(wishes?.guestName ?? '');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [startedAt] = useState(() => Date.now());
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const live = mode === 'public' && !!wishes && model.invitation.status === 'published';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!wishes || state === 'sending') return;
    if (website) {
      setState('sent');
      return;
    }
    if (!name.trim()) return setError('Please enter your name.');
    if (!message.trim()) return setError('Please write a short wish.');
    setError(null);
    setState('sending');
    try {
      await wishes.submit({ name: name.trim(), message: message.trim(), startedAt });
      setState('sent');
      setMessage('');
    } catch (err) {
      setState('idle');
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }

  return (
    <SectionShell section={section} className="inv-wishes">
      {intro ? <Prose text={intro} className="inv-muted inv-center" /> : null}
      {mode === 'preview' && !decorative ? (
        <p className="inv-rsvp__test" role="note">
          Preview: wishes appear here after you approve them in Guests → Wishes.
        </p>
      ) : null}
      {list.length ? (
        <ul className="inv-wishes__list" data-testid="wishes-list">
          {list.map((w) => (
            <li key={w.id} className="inv-wish">
              <p className="inv-wish__msg">{w.message}</p>
              <p className="inv-wish__by">
                <Heart aria-hidden="true" className="inv-inline-ico" /> {w.name}
                <span className="inv-muted"> · {dateFmt.format(new Date(w.created_at))}</span>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="inv-muted inv-center inv-small">Be the first to leave a wish.</p>
      )}
      {allow && live ? (
        state === 'sent' ? (
          <div className="inv-rsvp__done" role="status" aria-live="polite" data-testid="wish-sent">
            <CheckCircle2 aria-hidden="true" className="inv-rsvp__check" />
            <p>Thank you! Your wish will appear here once the hosts approve it.</p>
          </div>
        ) : (
          <form className="inv-form" onSubmit={(e) => void submit(e)} noValidate data-testid="wish-form">
            <div className="inv-field">
              <label htmlFor={`${id}-name`}>Your name</label>
              <input
                id={`${id}-name`}
                className="inv-input"
                autoComplete="name"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="inv-field">
              <label htmlFor={`${id}-msg`}>Your wish</label>
              <textarea
                id={`${id}-msg`}
                className="inv-input"
                rows={3}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
              <span className="inv-small inv-muted">
                {message.length}/500 · shown publicly after approval
              </span>
            </div>
            <div className="inv-hp" aria-hidden="true">
              <label>
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </label>
            </div>
            {error ? (
              <p className="inv-field__error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="inv-btn-row">
              <button type="submit" className="inv-btn" disabled={state === 'sending'}>
                <span>{state === 'sending' ? 'Sending…' : 'Send wish'}</span>
              </button>
            </div>
          </form>
        )
      ) : null}
    </SectionShell>
  );
}
