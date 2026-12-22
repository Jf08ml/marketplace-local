import { base } from '@marketplace/config/eslint';
import next from 'eslint-config-next/core-web-vitals';

const web = next.map((entry) =>
  entry.ignores ? entry : { ...entry, files: ['apps/web/**/*.{ts,tsx,mjs}'] },
);

export default [
  ...base,
  ...web,
  { settings: { next: { rootDir: 'apps/web' }, react: { version: '19' } } },
  // El proveedor del mapa queda aislado: solo su adaptador lo importa (documento 03, §9).
  {
    files: ['apps/web/**/*.{ts,tsx,mjs}'],
    ignores: ['apps/web/src/components/map/mapbox/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['mapbox-gl', 'mapbox-gl/*'],
              message: 'Usa LocationPicker de @/components/map; Mapbox solo vive en su adaptador.',
            },
          ],
        },
      ],
    },
  },
];
