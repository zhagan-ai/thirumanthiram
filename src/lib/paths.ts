const RAW_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const NORMALIZED_BASE =
  RAW_BASE_PATH === '/' ? '' : RAW_BASE_PATH.replace(/\/+$/, '');

export function withBasePath(relativePath: string): string {
  const clean = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${NORMALIZED_BASE}${clean}`;
}
