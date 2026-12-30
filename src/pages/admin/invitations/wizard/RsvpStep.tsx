import { useState } from 'react';
import { ArrowDown, ArrowUp, Info, KeyRound, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Feedback';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { DEFAULT_PRIVACY_NOTICE } from '@/features/rsvp/model';
import { ClientShareDialog } from '@/features/guests/ClientShareDialog';
import { MoreOptions } from '@/components/ui/MoreOptions';
import { Toggle } from '@/components/ui/Toggle';
import { normalizeMessengerUrl } from '@/lib/links';
import { toZonedWallTime, zonedWallTimeToUtc } from '@/lib/time';
import {
  newId,
  type AttendanceOption,
  type CustomQuestion,
  type RsvpSettings,
} from '@/features/invitations/model';
import type { FieldErrors } from './validation';

const ATTENDANCE: { key: AttendanceOption; label: string }[] = [
  { key: 'accept', label: 'Accept' },
  { key: 'decline', label: 'Decline' },
  { key: 'maybe', label: 'Maybe' },
];

export function RsvpStep({
  rsvp,
  timeZone,
  hasRsvpSection,
  errors,
  onChange,
  onAddRsvpSection,
  rsvpContent,
  onRsvpContentChange,
  invitationId,
  eventTitle,
}: {
  rsvp: RsvpSettings;
  timeZone: string;
  hasRsvpSection: boolean;
  errors: FieldErrors;
  onChange: (updater: (r: RsvpSettings) => RsvpSettings) => void;
  onAddRsvpSection: () => void;
  rsvpContent?: Record<string, unknown>;
  onRsvpContentChange?: (patch: Record<string, unknown>) => void;
  invitationId?: string;
  eventTitle?: string;
}) {
  const [clientShareOpen, setClientShareOpen] = useState(false);
  const set = (patch: Partial<RsvpSettings>) => onChange((r) => ({ ...r, ...patch }));
  const messengerEnabled = !!rsvpContent?.messengerEnabled;
  const messengerHandle = typeof rsvpContent?.messengerHandle === 'string' ? rsvpContent.messengerHandle : '';
  const messengerNote = typeof rsvpContent?.messengerNote === 'string' ? rsvpContent.messengerNote : '';
  const messengerPreviewUrl = normalizeMessengerUrl(messengerHandle);
  const setQ = (id: string, patch: Partial<CustomQuestion>) =>
    set({ custom_questions: rsvp.custom_questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  const moveQ = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= rsvp.custom_questions.length) return;
    const next = [...rsvp.custom_questions];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set({ custom_questions: next });
  };

  const moreErrors =
    !!errors.attendance_options ||
    !!errors.privacy_notice ||
    !!errors.confirmation_message ||
    Object.keys(errors).some((k) => k.startsWith('custom_questions.'));

  return (
    <div className="space-y-6">
      <p className="text-ink-soft flex items-start gap-2 text-sm">
        <Info className="text-muted mt-0.5 size-4 shrink-0" aria-hidden />
        Guests reply with the RSVP form on your invitation. Add guests and their personal links under Guests,
        and try the form with “Test RSVP” in the last step.
      </p>

      <Card className="space-y-2 p-6">
        <Toggle
          label="Collect RSVPs for this invitation"
          checked={rsvp.enabled}
          onChange={(enabled) => set({ enabled })}
        />
        {rsvp.enabled && !hasRsvpSection ? (
          <div className="bg-sunken flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm">
            <span className="text-ink-soft">There is no RSVP section in Content yet.</span>
            <Button size="sm" variant="secondary" onClick={onAddRsvpSection}>
              Add RSVP section
            </Button>
          </div>
        ) : null}
      </Card>

      {rsvp.enabled ? (
        <>
          <Card className="space-y-4 p-6">
            <h3 className="text-lg font-medium">Replies</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="RSVP deadline (optional)"
                type="datetime-local"
                hint={`In the event time zone (${timeZone}).`}
                value={rsvp.deadline ? toZonedWallTime(rsvp.deadline, timeZone) : ''}
                error={errors.deadline}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return set({ deadline: null });
                  try {
                    set({ deadline: zonedWallTimeToUtc(v, timeZone).toISOString() });
                  } catch {
                    /* incomplete */
                  }
                }}
              />
              <TextField
                label="Maximum guests per RSVP"
                type="number"
                min={1}
                max={50}
                value={rsvp.max_per_guest}
                error={errors.max_per_guest}
                onChange={(e) => set({ max_per_guest: Math.round(Number(e.target.value) || 0) })}
              />
            </div>
            <Toggle
              label="Allow a plus-one (one extra seat on top of the maximum)"
              checked={rsvp.allow_plus_one}
              onChange={(allow_plus_one) => set({ allow_plus_one })}
            />
            <Toggle
              label="Only invited guests can reply (personal link with guest code required)"
              checked={rsvp.require_guest_code}
              onChange={(require_guest_code) => set({ require_guest_code })}
            />
            <p className="text-muted -mt-1 text-xs">
              Guests on your list always get their own seat limit (allowed seats, plus-one) from the guest
              list. Private invitations always require a guest code.
            </p>
          </Card>

          <MoreOptions
            forceOpen={moreErrors}
            hint="Answer choices, what to ask guests, privacy notice and custom questions"
          >
            <fieldset>
              <legend className="text-ink mb-1 text-[0.9375rem] font-medium">Answer choices</legend>
              {ATTENDANCE.map((a) => (
                <Toggle
                  key={a.key}
                  label={a.label}
                  checked={rsvp.attendance_options.includes(a.key)}
                  onChange={(on) =>
                    set({
                      attendance_options: on
                        ? ATTENDANCE.map((x) => x.key).filter(
                            (k) => k === a.key || rsvp.attendance_options.includes(k),
                          )
                        : rsvp.attendance_options.filter((k) => k !== a.key),
                    })
                  }
                />
              ))}
              {errors.attendance_options ? (
                <p role="alert" className="text-danger text-sm">
                  {errors.attendance_options}
                </p>
              ) : null}
            </fieldset>

            <div className="space-y-1">
              <h4 className="text-ink mb-2 text-[0.9375rem] font-medium">Information to collect</h4>
              <Toggle
                label="Email address"
                checked={rsvp.collect_email}
                onChange={(v) => set({ collect_email: v })}
              />
              <Toggle
                label="Phone number"
                checked={rsvp.collect_phone}
                onChange={(v) => set({ collect_phone: v })}
              />
              <Toggle
                label="Meal choice"
                checked={rsvp.collect_meal}
                onChange={(v) => set({ collect_meal: v })}
              />
              {rsvp.collect_meal ? (
                <MealOptions value={rsvp.meal_options} onChange={(meal_options) => set({ meal_options })} />
              ) : null}
              <Toggle
                label="Dietary restrictions"
                checked={rsvp.collect_dietary}
                onChange={(v) => set({ collect_dietary: v })}
              />
              <Toggle
                label="Special requests"
                checked={rsvp.collect_requests}
                onChange={(v) => set({ collect_requests: v })}
              />
              <Toggle
                label="Message to the hosts"
                checked={rsvp.collect_message}
                onChange={(v) => set({ collect_message: v })}
              />
            </div>

            <div className="space-y-4">
              <h4 className="text-ink text-[0.9375rem] font-medium">Privacy &amp; confirmation</h4>
              <TextAreaField
                label="Privacy notice (shown next to the consent checkbox)"
                rows={4}
                maxLength={2000}
                value={rsvp.privacy_notice ?? DEFAULT_PRIVACY_NOTICE}
                error={errors.privacy_notice}
                hint="Guests must tick “I agree” before sending. Default text references the Philippine Data Privacy Act (RA 10173)."
                onChange={(e) =>
                  set({ privacy_notice: e.target.value === DEFAULT_PRIVACY_NOTICE ? null : e.target.value })
                }
              />
              <TextAreaField
                label="Message after a guest replies (optional)"
                rows={2}
                maxLength={1000}
                value={rsvp.confirmation_message ?? ''}
                error={errors.confirmation_message}
                onChange={(e) => set({ confirmation_message: e.target.value || null })}
              />
              <Toggle
                label="Email guests a confirmation (when they give an email)"
                checked={rsvp.email_guest_confirmation}
                onChange={(email_guest_confirmation) => set({ email_guest_confirmation })}
              />
              <p className="text-muted -mt-1 text-xs">
                Only sent when email is configured (Settings → Email notifications). Until then nothing is
                sent.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-ink text-[0.9375rem] font-medium">Custom questions</h4>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Plus className="size-3.5" />}
                  disabled={rsvp.custom_questions.length >= 20}
                  onClick={() =>
                    set({
                      custom_questions: [
                        ...rsvp.custom_questions,
                        { id: newId(), label: '', type: 'text', required: false, options: [] },
                      ],
                    })
                  }
                >
                  Add question
                </Button>
              </div>
              {rsvp.custom_questions.length === 0 ? (
                <p className="text-muted text-sm">
                  No custom questions. Add text, multiple-choice or yes/no questions.
                </p>
              ) : null}
              <ol className="space-y-3">
                {rsvp.custom_questions.map((q, i) => (
                  <li key={q.id} className="border-line rounded-xl border p-3" data-testid="custom-question">
                    <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                      <TextField
                        label={`Question ${i + 1}`}
                        value={q.label}
                        error={errors[`custom_questions.${i}.label`]}
                        onChange={(e) => setQ(q.id, { label: e.target.value })}
                      />
                      <SelectField
                        label="Answer type"
                        value={q.type}
                        onChange={(e) => {
                          const type = e.target.value as CustomQuestion['type'];
                          setQ(q.id, {
                            type,
                            options: type === 'choice' ? (q.options.length ? q.options : ['', '']) : [],
                          });
                        }}
                      >
                        <option value="text">Text</option>
                        <option value="choice">Multiple choice</option>
                        <option value="yes_no">Yes / No</option>
                      </SelectField>
                    </div>
                    {q.type === 'choice' ? (
                      <div className="mt-3 space-y-2">
                        {q.options.map((o, oi) => (
                          <div key={oi} className="flex items-center gap-2">
                            <input
                              aria-label={`Choice ${oi + 1} for question ${i + 1}`}
                              value={o}
                              onChange={(e) =>
                                setQ(q.id, {
                                  options: q.options.map((x, xi) => (xi === oi ? e.target.value : x)),
                                })
                              }
                              className="border-line-strong bg-surface h-10 flex-1 rounded-lg border px-3"
                            />
                            <button
                              type="button"
                              aria-label={`Remove choice ${oi + 1}`}
                              onClick={() => setQ(q.id, { options: q.options.filter((_, xi) => xi !== oi) })}
                              className="text-muted hover:text-danger rounded-lg p-2"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        ))}
                        {errors[`custom_questions.${i}.options`] ? (
                          <p role="alert" className="text-danger text-sm">
                            {errors[`custom_questions.${i}.options`]}
                          </p>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Plus className="size-3.5" />}
                          disabled={q.options.length >= 20}
                          onClick={() => setQ(q.id, { options: [...q.options, ''] })}
                        >
                          Add choice
                        </Button>
                      </div>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Toggle
                        label="Required"
                        checked={q.required}
                        onChange={(required) => setQ(q.id, { required })}
                        className="mr-auto py-0"
                      />
                      <button
                        type="button"
                        className="text-muted hover:bg-sunken rounded-lg p-2 disabled:opacity-40"
                        disabled={i === 0}
                        onClick={() => moveQ(i, -1)}
                        aria-label={`Move question ${i + 1} up`}
                      >
                        <ArrowUp className="size-4" />
                      </button>
                      <button
                        type="button"
                        className="text-muted hover:bg-sunken rounded-lg p-2 disabled:opacity-40"
                        disabled={i === rsvp.custom_questions.length - 1}
                        onClick={() => moveQ(i, 1)}
                        aria-label={`Move question ${i + 1} down`}
                      >
                        <ArrowDown className="size-4" />
                      </button>
                      <button
                        type="button"
                        className="text-muted hover:bg-danger-soft hover:text-danger rounded-lg p-2"
                        onClick={() =>
                          set({ custom_questions: rsvp.custom_questions.filter((x) => x.id !== q.id) })
                        }
                        aria-label={`Remove question ${i + 1}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </MoreOptions>
        </>
      ) : null}

      {hasRsvpSection && onRsvpContentChange ? (
        <Card className="space-y-4 p-6" data-testid="rsvp-messenger-card">
          <div className="flex items-start gap-3">
            <MessageCircle className="text-accent mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <h3 className="text-lg font-medium">Confirm via Messenger</h3>
              <p className="text-muted text-sm">
                Great for guests who prefer Facebook Messenger over filling out a form. Their reply message is
                copied automatically so they only have to paste and send.
              </p>
            </div>
          </div>
          <Toggle
            label="Show “Confirm via Messenger” option on the invitation"
            checked={messengerEnabled}
            onChange={(on) => onRsvpContentChange({ messengerEnabled: on })}
          />
          {messengerEnabled ? (
            <div className="space-y-4">
              <TextField
                label="Messenger username or link"
                placeholder="e.g. anna.santos or https://m.me/anna.santos"
                value={messengerHandle}
                error={
                  messengerHandle && !messengerPreviewUrl
                    ? 'Enter a valid Facebook username or m.me link.'
                    : undefined
                }
                hint={
                  messengerPreviewUrl
                    ? `Opens: ${messengerPreviewUrl}`
                    : 'Find yours in Messenger under your profile → Username.'
                }
                onChange={(e) => onRsvpContentChange({ messengerHandle: e.target.value })}
              />
              <TextField
                label="Helper note (optional)"
                placeholder="Prefer Facebook Messenger? Tap below to send us your reply."
                value={messengerNote}
                onChange={(e) => onRsvpContentChange({ messengerNote: e.target.value })}
              />
            </div>
          ) : null}
        </Card>
      ) : null}

      {invitationId ? (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-6" data-testid="rsvp-client-share-card">
          <div className="flex min-w-0 items-start gap-3">
            <KeyRound className="text-accent mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <h3 className="text-lg font-medium">Share live RSVPs with your client</h3>
              <p className="text-muted text-sm">
                Create a private, PIN-protected link so your client can track confirmations, export to Excel,
                add Messenger replies, and check guests in — without a login account.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            icon={<KeyRound className="size-4" />}
            onClick={() => setClientShareOpen(true)}
          >
            Manage client link
          </Button>
          <ClientShareDialog
            open={clientShareOpen}
            onClose={() => setClientShareOpen(false)}
            invitationId={invitationId}
            eventTitle={eventTitle ?? ''}
          />
        </Card>
      ) : null}
    </div>
  );
}

function MealOptions({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="bg-canvas mb-2 space-y-2 rounded-xl p-3">
      <span className="text-ink-soft text-xs font-medium">Meal options</span>
      {value.map((m, i) => (
        <div key={i} className="flex gap-2">
          <input
            aria-label={`Meal option ${i + 1}`}
            value={m}
            onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))}
            className="border-line-strong bg-surface h-10 flex-1 rounded-lg border px-3"
          />
          <button
            type="button"
            aria-label={`Remove meal option ${i + 1}`}
            className="text-muted hover:text-danger rounded-lg p-2"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <Button
        size="sm"
        variant="ghost"
        icon={<Plus className="size-3.5" />}
        disabled={value.length >= 20}
        onClick={() => onChange([...value, ''])}
      >
        Add meal option
      </Button>
    </div>
  );
}
