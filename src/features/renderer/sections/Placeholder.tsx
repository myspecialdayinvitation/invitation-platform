import { getSectionDef } from '@/features/sections/registry';
import { useRenderer } from '../context';
import { SectionShell, type SectionProps } from './shared';

const PLACEHOLDER_LABEL: Record<string, string> = {
  rsvp: 'RSVP form - available in M6',
  wishes: 'Wishes wall - available in M6',
  qr_code: 'QR code - available in M7',
};

/** rsvp / wishes / qr_code until their milestones land. */
export function PlaceholderSection({ section }: SectionProps) {
  const { mode } = useRenderer();
  if (mode !== 'preview') return null;
  const def = getSectionDef(section.type);
  const label = PLACEHOLDER_LABEL[section.type] ?? `${def?.label ?? section.type} - coming soon`;
  return (
    <SectionShell section={section}>
      <div className="inv-stub" role="note" aria-disabled="true" data-testid={`placeholder-${section.type}`}>
        <span className="inv-stub__badge">Preview only</span>
        <p>{label}</p>
      </div>
    </SectionShell>
  );
}

export function NothingSection() {
  return null;
}
