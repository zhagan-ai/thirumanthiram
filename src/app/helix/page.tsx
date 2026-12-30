import type { Metadata } from 'next';
import { UniverseShell } from '@/components/universe/UniverseShell';

export const metadata: Metadata = {
  title: 'Mantra Helix · திருமந்திரம் Knowledge Graph',
  description:
    '3D rotating double helix visualizing cyclic Panchakshara (நமசிவாய / சிவாயநம) permutations and Tantra 4 mantra verses.',
};

export default function HelixPage() {
  return <UniverseShell initialView="helix" />;
}
