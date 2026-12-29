import { getSectionDef } from '@/features/sections/registry';
import { useRenderer } from '../context';
import { SectionShell, type SectionProps } from './shared';

const PLACEHOLDER_LABEL: Record<string, string> = {
  wishes: 'Wishes wall - not available yet (hidden on the public page)',
  qr_code: 'QR code - available in M7',
};

/** wishes / qr_code until they are built. */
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
