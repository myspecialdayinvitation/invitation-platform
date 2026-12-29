import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import type { AttendanceOption } from '@/features/invitations/model';
import { ATTENDANCE_SHORT } from '@/features/rsvp/model';
import {
  createGuest,
  saveManualRsvp,
  updateGuest,
  type GuestInput,
  type GuestWithResponse,
  type ResponseRow,
} from '@/lib/api/guests';
import { toAppError } from '@/lib/errors';
import { isValidCode, normalizeCode } from './codes';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\-\s.]{5,30}$/;
const nul = (s: string) => (s.trim() === '' ? null : s.trim());

interface GuestDialogProps {
  open: boolean;
  invitationId: string;
  guest: GuestWithResponse | null;
  onClose: () => void;
  onSaved: () => void;
}

/** The Dialog only renders its body while open, so the form state starts fresh each time. */
export function GuestFormDialog(props: GuestDialogProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title={props.guest ? 'Edit guest' : 'Add guest'}>
      <GuestFormBody {...props} />
    </Dialog>
  );
}

function GuestFormBody({ invitationId, guest, onClose, onSaved }: GuestDialogProps) {
  const [f, setF] = useState(() => ({
    name: guest?.name ?? '',
    email: guest?.email ?? '',
    phone: guest?.phone ?? '',
    allowed_seats: guest?.allowed_seats ?? 1,
    plus_one_allowed: guest?.plus_one_allowed ?? false,
    table_name: guest?.table_name ?? '',
    seat_label: guest?.seat_label ?? '',
    group_name: guest?.group_name ?? '',
    notes: guest?.notes ?? '',
    code: guest?.code ?? '',
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Enter the guest name';
    if (f.email.trim() && !EMAIL.test(f.email.trim())) e.email = 'Enter a valid email';
    if (f.phone.trim() && !PHONE.test(f.phone.trim())) e.phone = 'Enter a valid phone number';
    if (!Number.isInteger(f.allowed_seats) || f.allowed_seats < 1 || f.allowed_seats > 50)
      e.allowed_seats = 'Between 1 and 50';
    const code = normalizeCode(f.code);
    if (guest && !isValidCode(code)) e.code = '4-16 letters or digits';
    if (!guest && f.code.trim() && !isValidCode(code)) e.code = '4-16 letters or digits';
    setErrors(e);
    if (Object.keys(e).length) return;
    const input: GuestInput = {
      name: f.name.trim().slice(0, 200),
      email: nul(f.email)?.toLowerCase() ?? null,
      phone: nul(f.phone),
      allowed_seats: f.allowed_seats,
      plus_one_allowed: f.plus_one_allowed,
      table_name: nul(f.table_name),
      seat_label: nul(f.seat_label),
      group_name: nul(f.group_name),
      notes: nul(f.notes),
      ...(code ? { code } : {}),
    };
    setBusy(true);
    try {
      if (guest) await updateGuest(guest.id, input);
      else await createGuest(invitationId, input);
      toast.success(guest ? 'Guest updated' : 'Guest added');
      onSaved();
      onClose();
    } catch (err) {
      const msg = toAppError(err, 'Could not save the guest.');
      if (msg.code === '23505') setErrors({ code: 'This guest code is already used. Choose another.' });
      else toast.error(msg.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Name"
          required
          value={f.name}
          error={errors.name}
          onChange={(e) => set({ name: e.target.value })}
          wrapperClassName="sm:col-span-2"
          autoFocus
        />
        <TextField
          label="Email"
          type="email"
          value={f.email}
          error={errors.email}
          onChange={(e) => set({ email: e.target.value })}
        />
        <TextField
          label="Mobile"
          type="tel"
          value={f.phone}
          error={errors.phone}
          onChange={(e) => set({ phone: e.target.value })}
        />
        <TextField
          label="Allowed seats"
          type="number"
          min={1}
          max={50}
          value={f.allowed_seats}
          error={errors.allowed_seats}
          hint="How many people this invitation is for (including the guest)."
          onChange={(e) => set({ allowed_seats: Math.round(Number(e.target.value) || 0) })}
        />
        <div className="flex items-end">
          <Toggle
            label="Plus-one allowed (+1 seat)"
            checked={f.plus_one_allowed}
            onChange={(v) => set({ plus_one_allowed: v })}
          />
        </div>
        <TextField
          label="Table"
          value={f.table_name}
          maxLength={80}
          onChange={(e) => set({ table_name: e.target.value })}
        />
        <TextField
          label="Seat"
          value={f.seat_label}
          maxLength={40}
          onChange={(e) => set({ seat_label: e.target.value })}
        />
        <TextField
          label="Group / family"
          value={f.group_name}
          maxLength={120}
          onChange={(e) => set({ group_name: e.target.value })}
        />
        <TextField
          label="Guest code"
          value={f.code}
          maxLength={16}
          error={errors.code}
          hint={guest ? 'Changing it breaks the personal link already sent.' : 'Leave empty to generate one.'}
          onChange={(e) => set({ code: e.target.value.toUpperCase() })}
        />
        <TextAreaField
          label="Notes (private)"
          rows={2}
          maxLength={2000}
          value={f.notes}
          onChange={(e) => set({ notes: e.target.value })}
          wrapperClassName="sm:col-span-2"
        />
      </div>
      <DialogButtons
        busy={busy}
        onCancel={onClose}
        onSave={() => void save()}
        label={guest ? 'Save guest' : 'Add guest'}
      />
    </>
  );
}

function DialogButtons({
  busy,
  onCancel,
  onSave,
  label,
}: {
  busy: boolean;
  onCancel: () => void;
  onSave: () => void;
  label: string;
}) {
  return (
    <div className="border-line mt-5 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onCancel} disabled={busy}>
        Cancel
      </Button>
      <Button onClick={onSave} loading={busy}>
        {label}
      </Button>
    </div>
  );
}

interface ManualRsvpProps {
  open: boolean;
  invitationId: string;
  guest: GuestWithResponse | null;
  response: ResponseRow | null;
  attendanceOptions: AttendanceOption[];
  mealOptions: string[];
  onClose: () => void;
  onSaved: () => void;
}

export function ManualRsvpDialog(props: ManualRsvpProps) {
  const existing = props.response ?? props.guest?.response ?? null;
  const max = props.guest ? props.guest.allowed_seats + (props.guest.plus_one_allowed ? 1 : 0) : 50;
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={existing ? 'Edit RSVP' : 'Record RSVP'}
      description={
        props.guest
          ? `For ${props.guest.name} - up to ${max} guest(s). Saved as a manual entry.`
          : 'Saved as a manual entry.'
      }
    >
      <ManualRsvpBody {...props} />
    </Dialog>
  );
}

function ManualRsvpBody({
  invitationId,
  guest,
  response,
  attendanceOptions,
  mealOptions,
  onClose,
  onSaved,
}: ManualRsvpProps) {
  const max = guest ? guest.allowed_seats + (guest.plus_one_allowed ? 1 : 0) : 50;
  const [f, setF] = useState(() => {
    const r = response ?? guest?.response ?? null;
    return {
      attendance: (r?.attendance ?? 'accept') as AttendanceOption,
      attendee_count: r ? Math.max(1, r.attendee_count) : 1,
      respondent_name: r?.respondent_name ?? guest?.name ?? '',
      respondent_email: r?.respondent_email ?? guest?.email ?? '',
      respondent_phone: r?.respondent_phone ?? guest?.phone ?? '',
      companions: Array.isArray(r?.companions) ? (r.companions as string[]).join('\n') : '',
      meal: r?.meal ?? '',
      dietary: r?.dietary ?? '',
      requests: r?.requests ?? '',
      message: r?.message ?? '',
    };
  });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const options: AttendanceOption[] = ['accept', 'decline', 'maybe'];
  const existing = response ?? guest?.response ?? null;

  const save = async () => {
    if (!f.respondent_name.trim()) return setError('Enter a name.');
    if (f.respondent_email.trim() && !EMAIL.test(f.respondent_email.trim()))
      return setError('Enter a valid email.');
    if (f.respondent_phone.trim() && !PHONE.test(f.respondent_phone.trim()))
      return setError('Enter a valid phone number.');
    if (f.attendance !== 'decline' && (f.attendee_count < 1 || f.attendee_count > max))
      return setError(`Number of guests must be between 1 and ${max}.`);
    setBusy(true);
    try {
      await saveManualRsvp(invitationId, guest?.id ?? existing?.guest_id ?? null, existing?.id ?? null, {
        attendance: f.attendance,
        attendee_count: f.attendee_count,
        respondent_name: f.respondent_name.trim(),
        respondent_email: nul(f.respondent_email)?.toLowerCase() ?? null,
        respondent_phone: nul(f.respondent_phone),
        companions: f.companions
          .split('\n')
          .map((c) => c.trim())
          .filter(Boolean)
          .slice(0, Math.max(0, f.attendee_count - 1)),
        meal: nul(f.meal),
        dietary: nul(f.dietary),
        requests: nul(f.requests),
        message: nul(f.message),
      });
      toast.success('RSVP saved');
      onSaved();
      onClose();
    } catch (err) {
      setError(toAppError(err, 'Could not save the RSVP.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Response"
          value={f.attendance}
          onChange={(e) => set({ attendance: e.target.value as AttendanceOption })}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {ATTENDANCE_SHORT[o]}
              {attendanceOptions.includes(o) ? '' : ' (not offered on the form)'}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Number of guests"
          type="number"
          min={1}
          max={max}
          disabled={f.attendance === 'decline'}
          value={f.attendance === 'decline' ? 0 : f.attendee_count}
          onChange={(e) => set({ attendee_count: Math.round(Number(e.target.value) || 0) })}
        />
        <TextField
          label="Name"
          value={f.respondent_name}
          onChange={(e) => set({ respondent_name: e.target.value })}
        />
        <TextField
          label="Email"
          value={f.respondent_email}
          onChange={(e) => set({ respondent_email: e.target.value })}
        />
        <TextField
          label="Mobile"
          value={f.respondent_phone}
          onChange={(e) => set({ respondent_phone: e.target.value })}
        />
        {mealOptions.length ? (
          <SelectField label="Meal" value={f.meal} onChange={(e) => set({ meal: e.target.value })}>
            <option value="">-</option>
            {mealOptions.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </SelectField>
        ) : (
          <TextField label="Meal" value={f.meal} onChange={(e) => set({ meal: e.target.value })} />
        )}
        <TextAreaField
          label="Companions (one per line)"
          rows={2}
          value={f.companions}
          onChange={(e) => set({ companions: e.target.value })}
        />
        <TextField label="Dietary" value={f.dietary} onChange={(e) => set({ dietary: e.target.value })} />
        <TextAreaField
          label="Special requests"
          rows={2}
          value={f.requests}
          onChange={(e) => set({ requests: e.target.value })}
        />
        <TextAreaField
          label="Message"
          rows={2}
          value={f.message}
          onChange={(e) => set({ message: e.target.value })}
        />
      </div>
      {error ? (
        <p role="alert" className="text-danger mt-3 text-sm">
          {error}
        </p>
      ) : null}
      <DialogButtons busy={busy} onCancel={onClose} onSave={() => void save()} label="Save RSVP" />
    </>
  );
}
