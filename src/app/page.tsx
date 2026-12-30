import type { Metadata } from 'next';
import { UniverseShell } from '@/components/universe/UniverseShell';

export const metadata: Metadata = {
  title: 'திருமந்திரம் · Spiral Galaxy Knowledge Graph',
  description:
    'Explore all 3,047 canonical Tamil verses of Thirumoolar across 9 spiral arms orbiting Payiram, with verified lexical bridges, Agama overlays, and Song <-> JSON inspection.',
};

export default function HomePage() {
  return <UniverseShell initialView="galaxy" />;
}
