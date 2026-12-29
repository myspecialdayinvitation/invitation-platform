import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export const PRIVACY_CONTACT = 'myspecialday.invitation@gmail.com';

/**
 * Public privacy notice for guests (Philippine Data Privacy Act of 2012,
 * RA 10173). Plain language; describes what the platform actually does.
 */
export function PrivacyPage() {
  useEffect(() => {
    const prev = document.title;
    document.title = 'Privacy notice · My Special Day';
    return () => {
      document.title = prev;
    };
  }, []);
  return (
    <main className="min-h-dvh bg-[#faf8f5] px-5 py-10 text-[#2b2622]">
      <article className="mx-auto max-w-2xl space-y-6 text-[15px] leading-relaxed">
        <header className="space-y-2">
          <p className="text-sm font-medium tracking-wide text-[#7a2f3e] uppercase">My Special Day</p>
          <h1 className="font-display text-3xl font-medium">Privacy notice for guests</h1>
          <p className="text-sm text-[#5f574f]">
            How your information is handled when you open an invitation, RSVP or leave a wish. Written with
            the Philippine Data Privacy Act of 2012 (Republic Act No. 10173) in mind.
          </p>
        </header>

        <Section title="Who handles your information">
          <p>
            Invitations on this site are created and managed by <strong>My Special Day</strong> on behalf of
            the hosts of each event. The hosts decide which RSVP questions are asked. Questions or requests:{' '}
            <a className="text-[#7a2f3e] underline" href={`mailto:${PRIVACY_CONTACT}`}>
              {PRIVACY_CONTACT}
            </a>
            .
          </p>
        </Section>

        <Section title="What we collect">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>RSVP answers you type in</strong>: your name, attendance, number of guests, companions’
              names, and, only if the hosts ask for them, email, mobile number, meal preference, dietary
              needs, special requests, a message, and answers to the hosts’ questions.
            </li>
            <li>
              <strong>Wishes</strong> you choose to post (name and message). They become public on the
              invitation only after the hosts approve them.
            </li>
            <li>
              <strong>Technical data for spam protection</strong>: a one-way, salted fingerprint (hash) of
              your IP address and of a random token stored in your browser. We never store your raw IP
              address.
            </li>
            <li>
              If the hosts added you to their guest list, they entered your name and possibly your email or
              mobile number to send you a personal link.
            </li>
          </ul>
          <p>
            We do not use advertising or tracking cookies, and we do not sell or share your data with
            marketers.
          </p>
        </Section>

        <Section title="Why we use it">
          <p>
            Only to organise the event: to let the hosts know who is coming, plan seats, meals and check-in,
            and to confirm your RSVP if you asked for a confirmation email. Your consent is requested on the
            RSVP form.
          </p>
        </Section>

        <Section title="Who can see it">
          <p>
            Only the signed-in administrator who manages the hosts’ invitation. Guest lists and RSVP answers
            are never shown on the public invitation, and other guests cannot see them. Data is stored with
            our hosting provider (Supabase, servers in Tokyo, Japan) and protected by access rules, encryption
            in transit (HTTPS) and audit logs.
          </p>
        </Section>

        <Section title="How long we keep it">
          <p>
            Guest personal data is kept only as long as needed for the event. After the event, the
            administrator removes or anonymises guest details using the platform’s retention tool (by default
            about 90 days after the event). Backups downloaded by the administrator follow the same rule.
          </p>
        </Section>

        <Section title="Your rights">
          <p>
            Under RA 10173 you may ask to be informed, to access a copy of your data, to correct it, to
            object, and to have it erased or blocked, and you may file a complaint with the National Privacy
            Commission (privacy.gov.ph). Email us at{' '}
            <a className="text-[#7a2f3e] underline" href={`mailto:${PRIVACY_CONTACT}`}>
              {PRIVACY_CONTACT}
            </a>{' '}
            with the invitation link and the name you used; we will export or delete your data and reply
            within a reasonable time.
          </p>
        </Section>

        <footer className="border-t border-[#e5ddd2] pt-4 text-xs text-[#5f574f]">
          <p>Last updated: December 2026.</p>
          <p className="mt-2">
            <Link to="/" className="underline">
              Home
            </Link>
          </p>
        </footer>
      </article>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl font-medium">{title}</h2>
      {children}
    </section>
  );
}

export default PrivacyPage;
