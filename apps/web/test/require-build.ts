import { existsSync } from 'node:fs';

export default function requireBuild(): void {
  if (!existsSync(new URL('../.next/BUILD_ID', import.meta.url))) {
    throw new Error(
      'Falta la compilación de la web. Ejecuta `pnpm --filter @marketplace/web build`.',
    );
  }
}
