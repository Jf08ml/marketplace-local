// Crea .env para desarrollo con contraseñas aleatorias. No sobrescribe uno existente.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const admin = randomBytes(24).toString('hex');

const content = readFileSync(new URL('.env.example', root), 'utf8')
  .split('\n')
  .filter((line) => !line.startsWith('# `pnpm') && !line.startsWith('# No escribas'))
  .map((line) => {
    if (line.startsWith('POSTGRES_ADMIN_PASSWORD=')) return `POSTGRES_ADMIN_PASSWORD=${admin}`;
    if (line.startsWith('DATABASE_URL_ADMIN=')) return line.replace('CLAVE', admin);
    if (line.startsWith('AUTH_ENCRYPTION_KEY=')) {
      return `AUTH_ENCRYPTION_KEY=${randomBytes(32).toString('base64')}`;
    }
    if (line.startsWith('S3_SECRET_ACCESS_KEY=')) {
      return `S3_SECRET_ACCESS_KEY=${randomBytes(24).toString('hex')}`;
    }
    return line.replace(':CLAVE@', `:${randomBytes(24).toString('hex')}@`);
  })
  .join('\n')
  .trimStart();

try {
  writeFileSync(new URL('.env', root), content, { flag: 'wx' });
  console.log('Se creó .env con contraseñas locales.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('.env ya existe; no se modificó.');
}
