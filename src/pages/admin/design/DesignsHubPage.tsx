import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Card, PageHeader } from '@/components/ui/Feedback';
import { SubTabs } from '@/components/ui/SubTabs';
import { DESIGN_TABS } from '@/layouts/areaTabs';
import { NAV_ITEMS } from '@/layouts/nav';

const AREAS = [
  {
    label: 'Templates',
    title: 'Templates',
    text: 'Ready-made invitation designs for every occasion, plus the ones you saved.',
  },
  {
    label: 'Design library',
    title: 'Design library',
    text: 'Colour palettes, font pairings and decorative styles to mix and match.',
  },
  {
    label: 'Reusable sections',
    title: 'Reusable sections',
    text: 'Blocks you saved from an invitation, ready to drop into the next one.',
  },
  {
    label: 'Media library',
    title: 'Media library',
    text: 'Your uploaded photos and short videos. Crop and caption them once, reuse anywhere.',
  },
] as const;

/** /admin/designs - one place for everything that shapes how invitations look. */
export function DesignsHubPage() {
  return (
    <>
      <PageHeader title="Designs" description="Everything that shapes how your invitations look." />
      <SubTabs label="Designs" tabs={DESIGN_TABS} />
      <ul className="grid gap-4 sm:grid-cols-2">
        {AREAS.map((a) => {
          const item = NAV_ITEMS.find((i) => i.label === a.label)!;
          return (
            <li key={a.label}>
              <Link to={item.to} className="group block h-full rounded-xl">
                <Card className="group-hover:border-line-strong flex h-full items-start gap-4 p-6 transition-colors">
                  <span className="bg-sunken text-accent flex size-11 shrink-0 items-center justify-center rounded-full">
                    <item.icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-ink block text-lg font-medium">{a.title}</span>
                    <span className="text-muted mt-1 block text-sm leading-relaxed">{a.text}</span>
                  </span>
                  <ArrowRight
                    className="text-muted group-hover:text-accent mt-1 size-5 shrink-0"
                    aria-hidden
                  />
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
