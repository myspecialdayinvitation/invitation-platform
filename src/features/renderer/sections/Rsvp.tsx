import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Lock, MessageCircle, Pencil } from 'lucide-react';
import type { AttendanceOption } from '@/features/invitations/model';
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_SHORT,
  DEFAULT_PRIVACY_NOTICE,
  emptyValues,
  isRsvpClosed,
  maxAttendees,
  RsvpError,
  validateRsvp,
  valuesFromResponse,
  type GuestInfo,
  type RsvpFormValues,
} from '@/features/rsvp/model';
import { normalizeMessengerUrl } from '@/lib/links';
import { formatDateTime } from '@/lib/utils';
import { useRenderer } from '../context';
import { str } from '../helpers';
import { CalendarButtons } from './Event';
import { Prose, SectionShell, type SectionProps } from './shared';

type Phase =
  | { kind: 'loading' }
  | { kind: 'blocked'; title: string; body: string }
  | { kind: 'form' }
  | { kind: 'done'; updated: boolean; existing?: boolean };

const SERVER_FIELD: Record<string, string> = {
  name: 'name',
  email: 'email',
  phone: 'phone',
  attendance: 'attendance',
  attendee_count: 'attendee_count',
  meal: 'meal',
};

/**
 * Guest RSVP form. Live on the public page (via the submit-rsvp Edge
 * Function), a working *test* form in the wizard's Publish step, and a
 * read-only preview elsewhere in the builder.
 */
export function RsvpSection({ section, content }: SectionProps) {
  const { model, mode, decorative, rsvp: client } = useRenderer();
  const s = model.rsvp;
  const intro = str(content.intro);
  const formId = useId();
  const [phase, setPhase] = useState<Phase>({ kind: client ? 'loading' : 'form' });
  const [guest, setGuest] = useState<GuestInfo | null>(null);
  const [values, setValues] = useState<RsvpFormValues>(() => emptyValues(s, null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hadResponse, setHadResponse] = useState(false);
  const startedAt = useRef(0);
  const honeypot = useRef<HTMLInputElement>(null);
  const live = !!client;
  const closed = isRsvpClosed(s) && client?.mode !== 'test';
  const max = maxAttendees(s, guest);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (!client || closed) return;
    let active = true;
    client.lookup().then(
      (r) => {
        if (!active) return;
        setGuest(r.guest);
        if (r.response) {
          setValues(valuesFromResponse(r.response));
          setHadResponse(true);
          setPhase({ kind: 'done', updated: false, existing: true });
        } else {
          setValues(emptyValues(s, r.guest));
          setPhase({ kind: 'form' });
        }
        startedAt.current = Date.now();
      },
      (err: unknown) => {
        if (!active) return;
        const e = err instanceof RsvpError ? err : null;
        if (e?.code === 'INVALID_CODE') {
          setPhase({
            kind: 'blocked',
            title: 'Personal link not recognised',
            body: 'This personal invitation link is not valid. Please check the link or contact the hosts.',
          });
        } else {
          // lookup is a convenience; the form still works
          setPhase({ kind: 'form' });
        }
      },
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, closed]);

  const messengerUrl =
    content.messengerEnabled ? normalizeMessengerUrl(str(content.messengerHandle)) : null;
  const messengerNote = str(content.messengerNote);

  const messengerBlock = messengerUrl ? (
    <MessengerRsvpOption
      url={messengerUrl}
      note={messengerNote}
      eventTitle={model.invitation.title || model.event.celebrant_name || 'the celebration'}
      values={values}
    />
  ) : null;

  if (!s.enabled && !messengerBlock) {
    if (mode !== 'preview') return null;
    return (
      <SectionShell section={section}>
        <p className="inv-empty" role="note">
          <strong>RSVP:</strong> RSVPs are turned off in step 5 - this section is hidden on the public page.
        </p>
      </SectionShell>
    );
  }
  if (!s.enabled && messengerBlock) {
    return (
      <SectionShell section={section} className="inv-rsvp">
        {intro && <Prose text={intro} className="inv-muted inv-center" />}
        {messengerBlock}
      </SectionShell>
    );
  }

  const needsCode = (s.require_guest_code || model.invitation.visibility === 'private') && !client?.code;
  const set = <K extends keyof RsvpFormValues>(k: K, v: RsvpFormValues[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const n = { ...e };
      delete n[k as string];
      return n;
    });
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!client) return;
    setFormError(null);
    const errs = validateRsvp(values, s, max);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please check the highlighted answers.');
      const first = document.getElementById(`${formId}-${Object.keys(errs)[0]!.replace('.', '-')}`);
      first?.focus();
      return;
    }
    if (honeypot.current?.value) return; // bots: silently ignore
    setBusy(true);
    try {
      const r = await client.submit(values, startedAt.current);
      setHadResponse(true);
      setPhase({ kind: 'done', updated: r.updated });
    } catch (err) {
      const e =
        err instanceof RsvpError
          ? err
          : new RsvpError('SERVER_ERROR', 'Something went wrong. Please try again.');
      if (e.code === 'TOO_MANY' && e.max)
        setErrors({ attendee_count: `Up to ${e.max} guests for this invitation.` });
      if (e.code === 'INVALID' && e.field) {
        const f = SERVER_FIELD[e.field] ?? e.field;
        setErrors({ [f]: 'Please check this answer.' });
      }
      if (e.code === 'CLOSED') setPhase({ kind: 'blocked', title: 'RSVP is closed', body: e.message });
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  };

  // ---------------------------------------------------------------- views
  const shell = (children: ReactNode) => (
    <SectionShell section={section} className="inv-rsvp">
      {intro && <Prose text={intro} className="inv-muted inv-center" />}
      {client?.mode === 'test' ? (
        <p className="inv-rsvp__test" role="note">
          Test mode - responses are saved as test data, never counted in reports.
        </p>
      ) : null}
      {children}
    </SectionShell>
  );

  if (decorative) {
    return shell(<p className="inv-muted inv-center">RSVP form</p>);
  }

  if (needsCode && live) {
    return shell(
      <div className="inv-rsvp__notice" role="status" data-testid="rsvp-code-required">
        <Lock aria-hidden="true" className="inv-inline-ico" />
        <p>
          <strong>Personal invitation</strong>
          <br />
          Please use the personal link you received from the hosts to RSVP.
        </p>
      </div>,
    );
  }

  if (closed && live) {
    return shell(
      <div className="inv-rsvp__notice" role="status" data-testid="rsvp-blocked">
        <p>
          <strong>RSVP is closed</strong>
          <br />
          The RSVP deadline has passed. Please contact the hosts directly.
        </p>
      </div>,
    );
  }

  if (phase.kind === 'loading') {
    return shell(
      <p className="inv-muted inv-center" aria-busy="true">
        Loading…
      </p>,
    );
  }

  if (phase.kind === 'blocked') {
    return shell(
      <div className="inv-rsvp__notice" role="status" data-testid="rsvp-blocked">
        <p>
          <strong>{phase.title}</strong>
          <br />
          {phase.body}
        </p>
      </div>,
    );
  }

  if (phase.kind === 'done') {
    const attending = values.attendance && values.attendance !== 'decline';
    return shell(
      <div className="inv-rsvp__done" role="status" aria-live="polite" data-testid="rsvp-confirmation">
        <CheckCircle2 aria-hidden="true" className="inv-rsvp__check" />
        <h3 className="inv-h3">
          {phase.updated
            ? 'Your RSVP was updated'
            : phase.existing
              ? 'You have already replied'
              : 'Thank you for your RSVP!'}
        </h3>
        {s.confirmation_message ? <Prose text={s.confirmation_message} className="inv-muted" /> : null}
        <dl className="inv-rsvp__summary">
          <dt>Name</dt>
          <dd>{values.name}</dd>
          <dt>Response</dt>
          <dd>{values.attendance ? ATTENDANCE_SHORT[values.attendance] : ''}</dd>
          {attending ? (
            <>
              <dt>Guests</dt>
              <dd>{values.attendee_count}</dd>
            </>
          ) : null}
          {attending && values.companions.filter(Boolean).length ? (
            <>
              <dt>With</dt>
              <dd>{values.companions.filter(Boolean).join(', ')}</dd>
            </>
          ) : null}
          {attending && values.meal ? (
            <>
              <dt>Meal</dt>
              <dd>{values.meal}</dd>
            </>
          ) : null}
        </dl>
        {attending ? <CalendarButtons model={model} /> : null}
        <div className="inv-btn-row">
          <button
            type="button"
            className="inv-btn inv-btn--alt"
            onClick={() => {
              setValues((v) => ({ ...v, consent: false }));
              setPhase({ kind: 'form' });
              startedAt.current = Date.now();
            }}
          >
            <Pencil aria-hidden="true" />
            <span>Edit my response</span>
          </button>
        </div>
        {s.deadline ? (
          <p className="inv-muted inv-small">
            You can change your answer until {formatDateTime(s.deadline, model.event.time_zone)}.
          </p>
        ) : null}
        {messengerBlock}
      </div>,
    );
  }

  // ---------------------------------------------------------------- form
  const field = (key: string) => `${formId}-${key.replace('.', '-')}`;
  const err = (key: string) =>
    errors[key] ? (
      <span className="inv-field__error" id={`${field(key)}-err`} role="alert">
        {errors[key]}
      </span>
    ) : null;
  const aria = (key: string) => ({
    id: field(key),
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${field(key)}-err` : undefined,
  });
  const attending = values.attendance !== '' && values.attendance !== 'decline';
  const companionSlots = attending ? Math.max(0, Math.min(values.attendee_count, max) - 1) : 0;

  return shell(
    <form className="inv-form" onSubmit={(e) => void submit(e)} noValidate data-testid="rsvp-form">
      {!live ? (
        <p className="inv-rsvp__test" role="note">
          Preview - submitting is disabled here. Use “Test RSVP” in the Publish step.
        </p>
      ) : null}
      {s.deadline ? (
        <p className="inv-muted inv-center inv-small">
          Please reply by {formatDateTime(s.deadline, model.event.time_zone)}
        </p>
      ) : null}
      {guest ? (
        <p className="inv-rsvp__guest" data-testid="rsvp-guest">
          Invitation for <strong>{guest.name}</strong>
          {max > 1 ? ` · up to ${max} guests` : ''}
        </p>
      ) : null}

      <div className="inv-field">
        <label htmlFor={field('name')}>Full name</label>
        <input
          {...aria('name')}
          className="inv-input"
          autoComplete="name"
          maxLength={200}
          value={values.name}
          readOnly={!!guest}
          onChange={(e) => set('name', e.target.value)}
          required
        />
        {err('name')}
      </div>

      <fieldset
        className="inv-field"
        aria-describedby={errors.attendance ? `${field('attendance')}-err` : undefined}
      >
        <legend>Will you attend?</legend>
        <div className="inv-choices" id={field('attendance')} tabIndex={-1}>
          {s.attendance_options.map((a: AttendanceOption) => (
            <label key={a} className="inv-choice" data-checked={values.attendance === a}>
              <input
                type="radio"
                name={`${formId}-attendance`}
                value={a}
                checked={values.attendance === a}
                onChange={() => set('attendance', a)}
              />
              <span>{ATTENDANCE_LABELS[a]}</span>
            </label>
          ))}
        </div>
        {err('attendance')}
      </fieldset>

      {attending && max > 1 ? (
        <div className="inv-field">
          <label htmlFor={field('attendee_count')}>Number of guests (including you)</label>
          <select
            {...aria('attendee_count')}
            className="inv-input"
            value={values.attendee_count}
            onChange={(e) => set('attendee_count', Number(e.target.value))}
          >
            {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          {err('attendee_count')}
        </div>
      ) : null}

      {companionSlots > 0 ? (
        <fieldset className="inv-field">
          <legend>Names of your companions (optional)</legend>
          {Array.from({ length: companionSlots }, (_, i) => (
            <input
              key={i}
              className="inv-input"
              aria-label={`Companion ${i + 1} name`}
              maxLength={120}
              value={values.companions[i] ?? ''}
              onChange={(e) => {
                const next = [...values.companions];
                next[i] = e.target.value;
                set('companions', next);
              }}
            />
          ))}
        </fieldset>
      ) : null}

      {s.collect_email ? (
        <div className="inv-field">
          <label htmlFor={field('email')}>Email (optional)</label>
          <input
            {...aria('email')}
            className="inv-input"
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={200}
            value={values.email}
            onChange={(e) => set('email', e.target.value)}
          />
          {err('email')}
        </div>
      ) : null}
      {s.collect_phone ? (
        <div className="inv-field">
          <label htmlFor={field('phone')}>Mobile number (optional)</label>
          <input
            {...aria('phone')}
            className="inv-input"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            maxLength={30}
            value={values.phone}
            onChange={(e) => set('phone', e.target.value)}
          />
          {err('phone')}
        </div>
      ) : null}

      {attending && s.collect_meal ? (
        <div className="inv-field">
          <label htmlFor={field('meal')}>Meal preference</label>
          {s.meal_options.length ? (
            <select
              {...aria('meal')}
              className="inv-input"
              value={values.meal}
              onChange={(e) => set('meal', e.target.value)}
            >
              <option value="">No preference</option>
              {s.meal_options.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <input
              {...aria('meal')}
              className="inv-input"
              maxLength={200}
              value={values.meal}
              onChange={(e) => set('meal', e.target.value)}
            />
          )}
          {err('meal')}
        </div>
      ) : null}
      {attending && s.collect_dietary ? (
        <div className="inv-field">
          <label htmlFor={field('dietary')}>Dietary restrictions or allergies</label>
          <input
            {...aria('dietary')}
            className="inv-input"
            maxLength={500}
            value={values.dietary}
            onChange={(e) => set('dietary', e.target.value)}
          />
        </div>
      ) : null}
      {s.collect_requests ? (
        <div className="inv-field">
          <label htmlFor={field('requests')}>Special requests</label>
          <textarea
            {...aria('requests')}
            className="inv-input"
            rows={2}
            maxLength={2000}
            value={values.requests}
            onChange={(e) => set('requests', e.target.value)}
          />
          {err('requests')}
        </div>
      ) : null}

      {s.custom_questions.map((q) => {
        const key = `answers.${q.id}`;
        const v = values.answers[q.id] ?? '';
        const setA = (a: string) => {
          setValues((prev) => ({ ...prev, answers: { ...prev.answers, [q.id]: a } }));
          setErrors((e) => {
            const n = { ...e };
            delete n[key];
            return n;
          });
        };
        if (q.type === 'text') {
          return (
            <div className="inv-field" key={q.id}>
              <label htmlFor={field(key)}>
                {q.label}
                {q.required ? ' *' : ''}
              </label>
              <input
                {...aria(key)}
                className="inv-input"
                maxLength={500}
                value={v}
                onChange={(e) => setA(e.target.value)}
              />
              {err(key)}
            </div>
          );
        }
        const opts = q.type === 'yes_no' ? ['yes', 'no'] : q.options;
        return (
          <fieldset className="inv-field" key={q.id}>
            <legend>
              {q.label}
              {q.required ? ' *' : ''}
            </legend>
            <div className="inv-choices" id={field(key)} tabIndex={-1}>
              {opts.map((o) => (
                <label key={o} className="inv-choice" data-checked={v === o}>
                  <input
                    type="radio"
                    name={`${formId}-${q.id}`}
                    value={o}
                    checked={v === o}
                    onChange={() => setA(o)}
                  />
                  <span>{q.type === 'yes_no' ? (o === 'yes' ? 'Yes' : 'No') : o}</span>
                </label>
              ))}
            </div>
            {err(key)}
          </fieldset>
        );
      })}

      {s.collect_message ? (
        <div className="inv-field">
          <label htmlFor={field('message')}>Message for the hosts (optional)</label>
          <textarea
            {...aria('message')}
            className="inv-input"
            rows={3}
            maxLength={2000}
            value={values.message}
            onChange={(e) => set('message', e.target.value)}
          />
          {err('message')}
        </div>
      ) : null}

      {/* Honeypot: hidden from people and assistive tech; bots fill it in. */}
      <div className="inv-hp" aria-hidden="true">
        <label>
          Website
          <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="inv-field inv-consent">
        <label className="inv-consent__label">
          <input
            {...aria('consent')}
            type="checkbox"
            checked={values.consent}
            onChange={(e) => set('consent', e.target.checked)}
          />
          <span>I agree to the privacy notice below.</span>
        </label>
        <p className="inv-consent__text">{s.privacy_notice || DEFAULT_PRIVACY_NOTICE}</p>
        {err('consent')}
      </div>

      {formError ? (
        <p className="inv-form__error" role="alert" data-testid="rsvp-error">
          {formError}
        </p>
      ) : null}
      <div className="inv-btn-row">
        <button type="submit" className="inv-btn" disabled={!live || busy} aria-busy={busy}>
          <span>{busy ? 'Sending…' : hadResponse ? 'Update my RSVP' : 'Send RSVP'}</span>
        </button>
      </div>
      {messengerBlock}
    </form>,
  );
}

function MessengerRsvpOption({
  url,
  note,
  eventTitle,
  values,
}: {
  url: string;
  note: string;
  eventTitle: string;
  values: RsvpFormValues;
}) {
  const [copied, setCopied] = useState(false);
  const buildMessage = () => {
    const lines = [`RSVP for ${eventTitle}`];
    if (values.name.trim()) lines.push(`Name: ${values.name.trim()}`);
    if (values.attendance) {
      lines.push(`Attending: ${ATTENDANCE_SHORT[values.attendance]}`);
      if (values.attendance !== 'decline') lines.push(`Guests: ${values.attendee_count}`);
    } else {
      lines.push('Attending: Yes / No (how many guests: __)');
    }
    if (values.message.trim()) lines.push(`Message: ${values.message.trim()}`);
    return lines.join('\n');
  };
  const copyMessage = () => {
    try {
      void navigator.clipboard?.writeText(buildMessage()).then(
        () => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 3500);
        },
        () => {
          /* clipboard blocked */
        },
      );
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <div className="inv-rsvp__alt" data-testid="rsvp-messenger">
      <p className="inv-rsvp__alt-label">Or confirm via Messenger</p>
      <p className="inv-rsvp__alt-note">
        {note || 'Not sure how to fill out the form? Tap below to confirm on Facebook Messenger.'}
      </p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inv-rsvp__messenger-btn"
        data-testid="rsvp-messenger-btn"
        onClick={copyMessage}
      >
        <MessageCircle size={18} aria-hidden="true" />
        <span>Confirm via Messenger</span>
      </a>
      {copied ? (
        <p className="inv-rsvp__copied" role="status">
          RSVP message copied — paste and send in Messenger.
        </p>
      ) : null}
    </div>
  );
}
