import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { importGuests, type GuestRow } from '@/lib/api/guests';
import { toAppError } from '@/lib/errors';
import {
  csvBlob,
  downloadBlob,
  GUEST_FIELDS,
  guessMapping,
  mapRows,
  parseCsv,
  SAMPLE_CSV,
  type ColumnMapping,
  type GuestField,
} from './csv';

type Step = 'file' | 'map';

export function CsvImportDialog({
  open,
  invitationId,
  existing,
  onClose,
  onImported,
}: {
  open: boolean;
  invitationId: string;
  existing: Pick<GuestRow, 'name' | 'email' | 'phone' | 'code'>[];
  onClose: () => void;
  onImported: () => void;
}) {
  const [step, setStep] = useState<Step>('file');
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => (step === 'map' ? mapRows(rows, mapping, existing) : []),
    [step, rows, mapping, existing],
  );
  const valid = results.filter((r) => r.row && !r.duplicateOf && !r.errors.length);
  const invalid = results.filter((r) => r.errors.length);
  const dups = results.filter((r) => r.duplicateOf);

  const reset = () => {
    setStep('file');
    setHeaders([]);
    setRows([]);
    setMapping({});
    setError(null);
    setFileName('');
  };
  const close = () => {
    reset();
    onClose();
  };

  const onFile = async (file: File) => {
    setError(null);
    if (file.size > 2 * 1024 * 1024) return setError('The file is larger than 2 MB.');
    if (!/\.(csv|txt)$/i.test(file.name))
      return setError('Choose a .csv file (in Excel: File → Save As → CSV UTF-8).');
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.error) return setError(parsed.error);
    if (!parsed.rows.length) return setError('The file has no guest rows.');
    setFileName(file.name);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setMapping(guessMapping(parsed.headers));
    setStep('map');
  };

  const doImport = async () => {
    if (!mapping.name) return setError('Choose which column holds the guest name.');
    setBusy(true);
    try {
      const n = await importGuests(
        invitationId,
        valid.map((r) => r.row!),
        existing.map((g) => g.code),
      );
      toast.success(`Imported ${n} guest(s)`, {
        description:
          invalid.length || dups.length
            ? `${invalid.length} with errors and ${dups.length} duplicate(s) skipped.`
            : undefined,
      });
      onImported();
      close();
    } catch (err) {
      setError(toAppError(err, 'Import failed. Nothing was imported from the failing batch.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Import guests from CSV"
      size="lg"
      dismissible={!busy}
      footer={
        step === 'map' ? (
          <>
            <Button variant="ghost" className="sm:mr-auto" onClick={reset} disabled={busy}>
              Choose another file
            </Button>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void doImport()} loading={busy} disabled={!valid.length || !mapping.name}>
              Import {valid.length} guest(s)
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
        )
      }
    >
      {step === 'file' ? (
        <div className="space-y-4">
          <div className="border-line-strong bg-canvas/50 flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center">
            <FileUp className="text-accent size-7" aria-hidden />
            <p className="text-sm">Choose a CSV file with one guest per row and a header row.</p>
            <Button variant="secondary" onClick={() => input.current?.click()}>
              Choose CSV file
            </Button>
            <input
              ref={input}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="sr-only"
              aria-label="Choose CSV file"
              data-testid="csv-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void onFile(f);
              }}
            />
          </div>
          <p className="text-muted text-sm">
            Columns can be in any order - you match them in the next step. Supported: name, email, mobile,
            allowed seats, plus-one (yes/no), table, seat, group, guest code, notes.
          </p>
          <Button
            variant="ghost"
            size="sm"
            icon={<Download className="size-3.5" />}
            onClick={() => downloadBlob(csvBlob(SAMPLE_CSV), 'guest-list-template.csv')}
          >
            Download a template
          </Button>
          {error ? (
            <p role="alert" className="text-danger text-sm">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          <p className="text-ink-soft text-sm">
            <strong>{fileName}</strong> - {rows.length} row(s). Match the columns:
          </p>
          <div className="grid gap-3 sm:grid-cols-2" data-testid="csv-mapping">
            {GUEST_FIELDS.map((f) => (
              <label key={f.key} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink-soft font-medium">
                  {f.label}
                  {f.required ? <span className="text-danger"> *</span> : null}
                </span>
                <select
                  aria-label={`Column for ${f.label}`}
                  value={mapping[f.key] ?? ''}
                  onChange={(e) =>
                    setMapping((m) => {
                      const n = { ...m };
                      if (e.target.value) n[f.key as GuestField] = e.target.value;
                      else delete n[f.key as GuestField];
                      return n;
                    })
                  }
                  className="border-line-strong bg-surface h-9 w-44 rounded-lg border px-2"
                >
                  <option value="">- not in file -</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 text-sm" role="status" data-testid="csv-summary">
            <span className="bg-success-soft text-success rounded-full px-3 py-1">{valid.length} ready</span>
            <span className="bg-danger-soft text-danger rounded-full px-3 py-1">
              {invalid.length} with errors
            </span>
            <span className="bg-warning-soft text-warning rounded-full px-3 py-1">
              {dups.length} duplicate(s)
            </span>
          </div>

          {invalid.length || dups.length ? (
            <div className="border-line max-h-48 overflow-y-auto rounded-xl border">
              <ul className="divide-line divide-y text-sm">
                {invalid.map((r) => (
                  <li key={`e${r.line}`} className="flex gap-2 px-3 py-2">
                    <AlertTriangle className="text-danger mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      <strong>Row {r.line}:</strong> {r.errors.join('; ')}
                    </span>
                  </li>
                ))}
                {dups.map((r) => (
                  <li key={`d${r.line}`} className="flex gap-2 px-3 py-2">
                    <AlertTriangle className="text-warning mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      <strong>Row {r.line}:</strong> “{r.row?.name}” duplicates {r.duplicateOf} - skipped
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="border-line overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Preview of the first rows</caption>
              <thead className="bg-canvas text-muted text-xs uppercase">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Mobile</th>
                  <th className="px-3 py-2">Seats</th>
                  <th className="px-3 py-2">Table</th>
                </tr>
              </thead>
              <tbody>
                {valid.slice(0, 8).map((r) => (
                  <tr key={r.line} className="border-line border-t">
                    <td className="text-muted px-3 py-1.5">{r.line}</td>
                    <td className="px-3 py-1.5">{r.row!.name}</td>
                    <td className="px-3 py-1.5">{r.row!.email}</td>
                    <td className="px-3 py-1.5">{r.row!.phone}</td>
                    <td className="px-3 py-1.5">
                      {r.row!.allowed_seats}
                      {r.row!.plus_one_allowed ? ' +1' : ''}
                    </td>
                    <td className="px-3 py-1.5">{r.row!.table_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {error ? (
            <p role="alert" className="text-danger text-sm">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
