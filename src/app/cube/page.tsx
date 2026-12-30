import type { Metadata } from 'next';
import { UniverseShell } from '@/components/universe/UniverseShell';

export const metadata: Metadata = {
  title: 'Projection Cube · திருமந்திரம் Knowledge Graph',
  description:
    '3D orthogonal projection cube mapping every Thirumanthiram verse by Tantra, concept cluster, and source provenance completeness.',
};

export default function CubePage() {
  return <UniverseShell initialView="cube" />;
}
