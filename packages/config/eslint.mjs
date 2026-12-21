import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export const base = [
  { ignores: ['**/dist/**', '**/.next/**', '**/next-env.d.ts', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
  {
    files: ['apps/api/src/modules/**/*.ts'],
    rules: {
      // Las consultas pasan por DatabaseService, que fija rol y contexto.
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'pg', message: 'Usa DatabaseService.' }] },
      ],
    },
  },
  {
    files: ['packages/contracts/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@nestjs/*', 'react', 'react/*', 'next/*', 'drizzle-orm', 'drizzle-orm/*'] },
      ],
      'no-restricted-globals': ['error', 'process'],
    },
  },
];
