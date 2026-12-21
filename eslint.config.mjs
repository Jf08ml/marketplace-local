import { base } from '@marketplace/config/eslint';
import next from 'eslint-config-next/core-web-vitals';

const web = next.map((entry) =>
  entry.ignores ? entry : { ...entry, files: ['apps/web/**/*.{ts,tsx,mjs}'] },
);

export default [
  ...base,
  ...web,
  { settings: { next: { rootDir: 'apps/web' }, react: { version: '19' } } },
];
