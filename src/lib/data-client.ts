import { withBasePath } from './paths';
import type { ChunkData, ManifestData, SearchIndexData, VerseRecord } from './types';

const MAX_CACHED_CHUNKS = 6;

const chunkCache = new Map<number, ChunkData>();
const inFlightChunks = new Map<number, Promise<ChunkData>>();

let manifestPromise: Promise<ManifestData> | null = null;
let searchIndexPromise: Promise<SearchIndexData> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while loading ${url}`);
  }
  return (await response.json()) as T;
}

export function loadManifest(): Promise<ManifestData> {
  if (!manifestPromise) {
    manifestPromise = fetchJson<ManifestData>(
      withBasePath('/data/manifest.json'),
    ).catch((err) => {
      manifestPromise = null;
      throw err;
    });
  }
  return manifestPromise;
}

export function loadSearchIndex(): Promise<SearchIndexData> {
  if (!searchIndexPromise) {
    searchIndexPromise = fetchJson<SearchIndexData>(
      withBasePath('/data/search-index.json'),
    ).catch((err) => {
      searchIndexPromise = null;
      throw err;
    });
  }
  return searchIndexPromise;
}

function touchChunkCache(chunkIndex: number, data: ChunkData): void {
  if (chunkCache.has(chunkIndex)) {
    chunkCache.delete(chunkIndex);
  }
  chunkCache.set(chunkIndex, data);
  while (chunkCache.size > MAX_CACHED_CHUNKS) {
    const oldestKey = chunkCache.keys().next().value;
    if (oldestKey === undefined) break;
    chunkCache.delete(oldestKey);
  }
}

export function getCachedChunk(chunkIndex: number): ChunkData | undefined {
  const hit = chunkCache.get(chunkIndex);
  if (hit) {
    touchChunkCache(chunkIndex, hit);
  }
  return hit;
}

export function loadChunk(chunkIndex: number): Promise<ChunkData> {
  const cached = getCachedChunk(chunkIndex);
  if (cached) return Promise.resolve(cached);

  const active = inFlightChunks.get(chunkIndex);
  if (active) return active;

  const request = fetchJson<ChunkData>(
    withBasePath(`/data/chunks/chunk-${chunkIndex}.json`),
  )
    .then((data) => {
      touchChunkCache(chunkIndex, data);
      return data;
    })
    .finally(() => {
      inFlightChunks.delete(chunkIndex);
    });

  inFlightChunks.set(chunkIndex, request);
  return request;
}

export function prefetchAdjacentChunks(
  currentChunk: number,
  chunkCount: number,
): void {
  const candidates = [currentChunk - 1, currentChunk + 1];
  for (const idx of candidates) {
    if (idx >= 0 && idx < chunkCount && !chunkCache.has(idx) && !inFlightChunks.has(idx)) {
      void loadChunk(idx).catch(() => {
        // Silent prefetch failure; active navigation surfaces retry UI if needed
      });
    }
  }
}

export async function loadVerseByPage(
  page: number,
  chunkSize = 25,
  chunkCount = 122,
): Promise<VerseRecord> {
  const clamped = Math.max(1, page);
  const chunkIndex = Math.floor((clamped - 1) / chunkSize);
  const chunk = await loadChunk(chunkIndex);
  prefetchAdjacentChunks(chunkIndex, chunkCount);
  const verse = chunk.verses.find((v) => v.verseNumber === clamped);
  if (!verse) {
    throw new Error(`Verse #${clamped} missing from chunk ${chunkIndex}`);
  }
  return verse;
}
