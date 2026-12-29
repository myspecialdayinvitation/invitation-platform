import { readMeta } from '@/features/media/meta';
import { cn } from '@/lib/utils';
import { Check, Copy, ExternalLink, Globe, Mail, Phone, Radio } from 'lucide-react';
import { useCopy, useRenderer } from '../context';
import { isHttpUrl, items, lines, str, telHref } from '../helpers';
import { Btn, EmptySection, Img, Prose, SectionShell, type SectionProps } from './shared';

function Intro({ text }: { text: string }) {
  return text ? <Prose text={text} className="inv-muted inv-center inv-intro" /> : null;
}

export function FaqSection({ section, content }: SectionProps) {
  const qs = items(content.items).filter((q) => str(q.question));
  if (!qs.length)
    return <EmptySection section={section} hint="Add questions and answers in the Content step." />;
  return (
    <SectionShell section={section}>
      <div className="inv-faq">
        {qs.map((q, i) => (
          <details key={i} className="inv-faq__item">
            <summary>{str(q.question)}</summary>
            {str(q.answer) && <Prose text={str(q.answer)} className="inv-muted" />}
          </details>
        ))}
      </div>
    </SectionShell>
  );
}

/** love_story, story, timeline */
export function TimelineSection({ section, content }: SectionProps) {
  const moments = items(content.items).filter((m) => str(m.title) || str(m.description));
  if (!moments.length) return <EmptySection section={section} hint="Add moments in the Content step." />;
  return (
    <SectionShell section={section}>
      <Intro text={str(content.intro)} />
      <ol className="inv-timeline">
        {moments.map((m, i) => (
          <li key={i} className="inv-timeline__item">
            <span className="inv-timeline__dot" aria-hidden="true" />
            {str(m.date) && <p className="inv-eyebrow inv-timeline__date">{str(m.date)}</p>}
            {str(m.title) && <h3 className="inv-h3">{str(m.title)}</h3>}
            {str(m.description) && <Prose text={str(m.description)} className="inv-muted" />}
            {isHttpUrl(m.image) && (
              <Img
                className="inv-timeline__img"
                src={str(m.image)}
                meta={readMeta(m.imageMeta)}
                alt={str(m.title) || 'Moment'}
                width={800}
                height={560}
              />
            )}
          </li>
        ))}
      </ol>
    </SectionShell>
  );
}

/** entourage, sponsors */
export function GroupsSection({ section, content }: SectionProps) {
  const groups = items(content.groups)
    .map((g) => ({ role: str(g.role), names: lines(g.names) }))
    .filter((g) => g.names.length);
  if (!groups.length)
    return <EmptySection section={section} hint="Add groups and names in the Content step." />;
  return (
    <SectionShell section={section} className="inv-center">
      <Intro text={str(content.intro)} />
      <div className="inv-groups">
        {groups.map((g, i) => (
          <div key={i} className="inv-group">
            {g.role && <h3 className="inv-eyebrow inv-group__role">{g.role}</h3>}
            <ul className={cn('inv-names-list', g.names.length > 5 && 'inv-names-list--cols')}>
              {g.names.map((n, j) => (
                <li key={j}>{n}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

export function GiftRegistrySection({ section, content }: SectionProps) {
  const message = str(content.message);
  const list = items(content.items).filter((g) => str(g.label) || str(g.description));
  if (!message && !list.length)
    return <EmptySection section={section} hint="Add a gift message or registry links." />;
  return (
    <SectionShell section={section}>
      {message && <Prose text={message} className="inv-center inv-lead" />}
      {list.length > 0 && (
        <ul className="inv-cards">
          {list.map((g, i) => (
            <li key={i} className="inv-mini-card">
              {str(g.label) && <h3 className="inv-h3">{str(g.label)}</h3>}
              {str(g.description) && <Prose text={str(g.description)} className="inv-muted" />}
              {isHttpUrl(g.url) && (
                <Btn alt href={str(g.url)} icon={<ExternalLink aria-hidden="true" />}>
                  View
                </Btn>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

function AccountCard({ a }: { a: Record<string, unknown> }) {
  const [copied, copy] = useCopy();
  const number = str(a.accountNumber);
  return (
    <li className="inv-mini-card inv-account">
      {str(a.label) && <h3 className="inv-h3">{str(a.label)}</h3>}
      {str(a.accountName) && <p className="inv-muted">{str(a.accountName)}</p>}
      {number && <p className="inv-account__number">{number}</p>}
      {isHttpUrl(a.qrImage) && (
        <Img
          className="inv-account__qr"
          src={str(a.qrImage)}
          alt={`${str(a.label) || 'Payment'} QR code`}
          width={320}
          height={320}
        />
      )}
      {number && (
        <button
          type="button"
          className="inv-btn inv-btn--alt"
          onClick={() => copy(number.replace(/\s+/g, ''))}
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span>{copied ? 'Copied!' : 'Copy number'}</span>
        </button>
      )}
      <span className="inv-sr" aria-live="polite">
        {copied ? 'Account number copied' : ''}
      </span>
    </li>
  );
}

export function MonetaryGiftSection({ section, content }: SectionProps) {
  const message = str(content.message);
  const accounts = items(content.accounts).filter((a) => str(a.accountNumber) || isHttpUrl(a.qrImage));
  if (!message && !accounts.length)
    return <EmptySection section={section} hint="Add GCash or bank details in the Content step." />;
  return (
    <SectionShell section={section}>
      {message && <Prose text={message} className="inv-center inv-lead" />}
      {accounts.length > 0 && (
        <ul className="inv-cards">
          {accounts.map((a, i) => (
            <AccountCard key={i} a={a} />
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

export function LivestreamSection({ section, content }: SectionProps) {
  const url = isHttpUrl(content.url) ? str(content.url) : '';
  if (!url) return <EmptySection section={section} hint="Add the livestream link in the Content step." />;
  const platform = str(content.platform);
  const note = str(content.note);
  return (
    <SectionShell section={section} className="inv-center">
      {platform && <p className="inv-eyebrow">{platform}</p>}
      {note && <Prose text={note} className="inv-muted" />}
      <div className="inv-btn-row">
        <Btn href={url} icon={<Radio aria-hidden="true" />}>
          Watch live
        </Btn>
      </div>
    </SectionShell>
  );
}

/** accommodation, transportation */
export function InfoCardsSection({ section, content }: SectionProps) {
  const list = items(content.items).filter((c) => str(c.title) || str(c.description));
  const intro = str(content.intro);
  if (!list.length && !intro)
    return <EmptySection section={section} hint="Add places or tips in the Content step." />;
  return (
    <SectionShell section={section}>
      <Intro text={intro} />
      {list.length > 0 && (
        <ul className="inv-cards">
          {list.map((c, i) => (
            <li key={i} className="inv-mini-card">
              {str(c.title) && <h3 className="inv-h3">{str(c.title)}</h3>}
              {str(c.description) && <Prose text={str(c.description)} className="inv-muted" />}
              <div className="inv-btn-row inv-btn-row--start">
                {isHttpUrl(c.url) && (
                  <Btn alt href={str(c.url)} icon={<ExternalLink aria-hidden="true" />}>
                    Details
                  </Btn>
                )}
                {str(c.phone) && (
                  <Btn alt href={telHref(str(c.phone))} icon={<Phone aria-hidden="true" />} external={false}>
                    {str(c.phone)}
                  </Btn>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

export function MenuSection({ section, content }: SectionProps) {
  const courses = items(content.courses)
    .map((c) => ({ course: str(c.course), dishes: lines(c.dishes) }))
    .filter((c) => c.course || c.dishes.length);
  if (!courses.length)
    return <EmptySection section={section} hint="Add courses and dishes in the Content step." />;
  return (
    <SectionShell section={section} className="inv-center">
      <Intro text={str(content.intro)} />
      <div className="inv-menu">
        {courses.map((c, i) => (
          <div key={i} className="inv-menu__course">
            {c.course && <h3 className="inv-eyebrow">{c.course}</h3>}
            <ul>
              {c.dishes.map((d, j) => (
                <li key={j}>{d}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

const PLATFORM_LABEL: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  x: 'X',
  website: 'Website',
};

export function SocialSection({ section, content }: SectionProps) {
  const links = items(content.links).filter((l) => isHttpUrl(l.url));
  if (!links.length) return <EmptySection section={section} hint="Add social links in the Content step." />;
  return (
    <SectionShell section={section} className="inv-center">
      <Intro text={str(content.intro)} />
      <div className="inv-btn-row">
        {links.map((l, i) => (
          <Btn key={i} alt href={str(l.url)} icon={<Globe aria-hidden="true" />}>
            {str(l.label) || PLATFORM_LABEL[str(l.platform)] || 'Link'}
          </Btn>
        ))}
      </div>
    </SectionShell>
  );
}

export function RemindersSection({ section, content }: SectionProps) {
  const list = items(content.items)
    .map((r) => str(r.text))
    .filter(Boolean);
  if (!list.length) return <EmptySection section={section} hint="Add reminders in the Content step." />;
  return (
    <SectionShell section={section}>
      <Intro text={str(content.intro)} />
      <ul className="inv-reminders">
        {list.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </SectionShell>
  );
}

export function ContactSection({ section, content }: SectionProps) {
  const { model } = useRenderer();
  const e = model.event;
  let people = items(content.people)
    .map((p) => ({ name: str(p.name), role: str(p.role), phone: str(p.phone), email: str(p.email) }))
    .filter((p) => p.name || p.phone || p.email);
  if (!people.length && (e.contact_name || e.contact_phone || e.contact_email)) {
    people = [
      { name: str(e.contact_name), role: '', phone: str(e.contact_phone), email: str(e.contact_email) },
    ];
  }
  if (!people.length)
    return <EmptySection section={section} hint="Add contacts here or a contact person in Event info." />;
  return (
    <SectionShell section={section}>
      <Intro text={str(content.intro)} />
      <ul className="inv-cards inv-contacts">
        {people.map((p, i) => (
          <li key={i} className="inv-mini-card inv-center">
            {p.name && <h3 className="inv-h3">{p.name}</h3>}
            {p.role && <p className="inv-muted">{p.role}</p>}
            <div className="inv-btn-row">
              {p.phone && (
                <Btn
                  href={telHref(p.phone)}
                  external={false}
                  icon={<Phone aria-hidden="true" />}
                  label={`Call ${p.name || p.phone}`}
                >
                  {p.phone}
                </Btn>
              )}
              {p.email && (
                <Btn
                  alt
                  href={`mailto:${p.email}`}
                  external={false}
                  icon={<Mail aria-hidden="true" />}
                  label={`Email ${p.name || p.email}`}
                >
                  Email
                </Btn>
              )}
            </div>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
