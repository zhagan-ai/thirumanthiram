import type { Metadata } from 'next';
import { UniverseShell } from '@/components/universe/UniverseShell';

export const metadata: Metadata = {
  title: 'Twilight Veil · திருமந்திரம் Knowledge Graph',
  description:
    'Sandhyabhasha split-plane graph contrasting outer literal imagery with inner contemplative concepts across Thirumanthiram.',
};

export default function VeilPage() {
  return <UniverseShell initialView="veil" />;
}
