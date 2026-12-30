import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    '.cache/**',
    'public/data/**',
    'public/thirumanthiram-songs.json',
    'next-env.d.ts',
    'cache/**',
    'data/**',
    'pipeline/**',
    'tests/**',
  ]),
]);

export default eslintConfig;
