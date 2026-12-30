import type { Metadata } from 'next';
import { UniverseShell } from '@/components/universe/UniverseShell';

export const metadata: Metadata = {
  title: 'Spiral Galaxy · திருமந்திரம் Knowledge Graph',
  description:
    '9-arm spiral galaxy graph of Tantras 1–9 around Payiram with Agama floor plates, chapter convex hulls, and verified cross-Tantra lexical bridges.',
};

export default function GalaxyPage() {
  return <UniverseShell initialView="galaxy" />;
}
