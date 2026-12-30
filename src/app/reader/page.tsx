import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { ReaderCockpit } from '@/components/ReaderCockpit';
import type { ChunkData, InitialVersePayload, ManifestData } from '@/lib/types';

export const metadata: Metadata = {
  title: 'திருமந்திரம் · Split-Folio Reader',
  description:
    'Read all 3,047 canonical Tamil verses of Thirumoolar in the distraction-free split-folio reader with four themes, provenance, and grammar audit overlays.',
};

function loadInitialPayload(): InitialVersePayload {
  const manifestPath = path.join(process.cwd(), 'public', 'data', 'manifest.json');
  const chunk0Path = path.join(
    process.cwd(),
    'public',
    'data',
    'chunks',
    'chunk-0.json',
  );

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, 'utf8'),
  ) as ManifestData;
  const chunk0 = JSON.parse(fs.readFileSync(chunk0Path, 'utf8')) as ChunkData;
  const firstVerse = chunk0.verses[0];
  if (!firstVerse) {
    throw new Error('chunk-0.json does not contain verse tm-0001');
  }
  const tantram = manifest.tantrams[firstVerse.tantramIdx];
  const chapter = manifest.chapters[firstVerse.chapterIdx];

  return {
    verse: firstVerse,
    tantramTitle: tantram?.title ?? null,
    tantramNumber: tantram?.number ?? 0,
    chapterTitle: chapter?.title ?? null,
    totalVerses: manifest.totalVerses,
  };
}

export default function ReaderPage() {
  const initialPayload = loadInitialPayload();
  return <ReaderCockpit initialPayload={initialPayload} />;
}
