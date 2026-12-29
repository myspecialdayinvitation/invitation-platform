import { CheckCircle2, CircleAlert, Mail, ShieldCheck } from 'lucide-react';
import { Badge, Card, PageHeader, Skeleton } from '@/components/ui/Feedback';
import { useAsync } from '@/hooks/useAsync';
import { fetchIntegrationStatus } from '@/lib/api/rsvp';

/**
 * Settings: honest integration status. Email only works once a provider key
 * is configured as an Edge Function secret - the page never claims otherwise.
 */
export function SettingsPage() {
  const status = useAsync(() => fetchIntegrationStatus(), []);
  const email = status.data?.email;
  return (
    <>
      <PageHeader title="Settings" description="Integrations and data protection." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3 p-5" data-testid="email-status">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-medium">
              <Mail className="size-4" aria-hidden /> Email notifications
            </h2>
            {!status.data ? (
              <Skeleton className="h-5 w-24" />
            ) : email?.configured ? (
              <Badge tone="success">Configured</Badge>
            ) : (
              <Badge tone="warning">Not configured</Badge>
            )}
          </div>
          {status.data && !status.data.reachable ? (
            <p className="text-warning flex items-start gap-2 text-sm">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Could not reach the RSVP service to check its configuration.
            </p>
          ) : null}
          {email?.configured ? (
            <p className="text-ink-soft flex items-start gap-2 text-sm">
              <CheckCircle2 className="text-success mt-0.5 size-4 shrink-0" aria-hidden />
              New RSVPs are emailed to every active administrator. Guests receive a confirmation when the
              invitation has “Email guests a confirmation” turned on and they entered an email.
            </p>
          ) : (
            <div className="text-ink-soft space-y-2 text-sm">
              <p>
                <strong>Email notifications: not configured.</strong> No emails are sent. New RSVPs still
                appear under Notifications (bell icon) and in Guests &amp; RSVPs.
              </p>
              <p>To turn emails on, the site owner needs to:</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Create a free account at resend.com and verify a sending domain (or sender address).</li>
                <li>Create an API key.</li>
                <li>
                  Add two secrets to the Supabase project (Edge Functions → Secrets):{' '}
                  <code>RESEND_API_KEY</code> and <code>RSVP_EMAIL_FROM</code> (e.g.{' '}
                  <code>My Special Day &lt;rsvp@yourdomain.com&gt;</code>).
                </li>
              </ol>
              {email ? (
                <p className="text-muted text-xs">
                  API key: {email.api_key_set ? 'set' : 'missing'} · Sender:{' '}
                  {email.sender_set ? 'set' : 'missing'}
                </p>
              ) : null}
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-medium">
            <ShieldCheck className="size-4" aria-hidden /> Guest privacy (RA 10173)
          </h2>
          <ul className="text-ink-soft list-disc space-y-1 pl-5 text-sm">
            <li>
              Guest lists and RSVP answers are readable only by signed-in administrators (database row-level
              security).
            </li>
            <li>Guests can only see and change their own answer (personal link or the same device).</li>
            <li>
              Every RSVP form shows a privacy notice and requires consent; edit the text per invitation in
              step 5.
            </li>
            <li>IP addresses are never stored - only a salted hash used for rate limiting.</li>
            <li>Uploaded photos are re-encoded in the browser, which removes EXIF and GPS location data.</li>
          </ul>
        </Card>

        <Card className="space-y-2 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Backups (export / restore)</h2>
            <Badge>M8</Badge>
          </div>
          <p className="text-muted text-sm">
            Not built yet. Until then, export guests and responses as CSV from Guests &amp; RSVPs.
          </p>
        </Card>
      </div>
    </>
  );
}
