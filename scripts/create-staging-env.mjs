// Genera las variables de staging con contraseñas aleatorias, en dos archivos ignorados por git:
//   .env.staging         → pegar en Dokploy (proyecto del marketplace → Environment)
//   .env.staging.vercel  → definir en Vercel (proyecto de la web → Settings → Environment Variables)
// No sobrescribe archivos existentes. Uso:
//   pnpm env:staging [https://dominio-web] [https://dominio-api]
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const [
  webOrigin = 'https://staging-marketplace.juanfe.dev',
  apiOrigin = 'https://api-staging-marketplace.juanfe.dev',
] = process.argv.slice(2);
for (const value of [webOrigin, apiOrigin]) {
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(value)) throw new Error(`Origen no válido: ${value}`);
}

const secret = (bytes = 24) => randomBytes(bytes).toString('hex');
const url = (role, password) => `postgresql://${role}:${password}@postgres:5432/marketplace`;
const admin = secret();
const proxySecret = secret(32);

const dokploy = `# Staging · Dokploy. Contiene secretos: no lo subas a git ni lo pegues en chats.
POSTGRES_ADMIN_PASSWORD=${admin}
DATABASE_URL_ADMIN=${url('postgres', admin)}
DATABASE_URL_OWNER=${url('app_owner', secret())}
DATABASE_URL_PUBLIC=${url('app_public', secret())}
DATABASE_URL_USER=${url('app_user', secret())}
DATABASE_URL_PLATFORM=${url('app_platform', secret())}
DATABASE_URL_WORKER=${url('app_worker', secret())}
DATABASE_URL_AUTH=${url('app_auth', secret())}
AUTH_ENCRYPTION_KEY=${randomBytes(32).toString('base64')}
PROXY_SHARED_SECRET=${proxySecret}
WEB_ORIGIN=${webOrigin}
# Completar con el SMTP del proveedor (puerto 587). Codifica en la URL los caracteres especiales.
SMTP_URL=smtp://USUARIO:CLAVE@SERVIDOR_SMTP:587
MAIL_FROM=Marketplace Neiva (staging) <REMITENTE_VERIFICADO>
# Solo estos destinatarios reciben correo: correos o @dominios separados por comas.
MAIL_ALLOWED_RECIPIENTS=TU_CORREO@ejemplo.com
# Imágenes (Cloudflare R2). Vacías: no se pueden subir. Ver deploy/staging/README.md.
S3_ENDPOINT=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_BUCKET_PRIVATE=
S3_BUCKET_PUBLIC=
S3_PUBLIC_URL=
LOG_LEVEL=info
IMAGE_TAG=staging
`;

const vercel = `# Staging · Vercel (proyecto de la web). Contiene un secreto: no lo subas a git.
API_INTERNAL_URL=${apiOrigin}
API_PROXY_SECRET=${proxySecret}
HIDE_SKETCHES=false
# Token público de Mapbox para staging, restringido a la URL de la web (ver docs/pruebas).
NEXT_PUBLIC_MAPBOX_TOKEN=
`;

for (const [file, content] of [
  ['.env.staging', dokploy],
  ['.env.staging.vercel', vercel],
]) {
  try {
    writeFileSync(new URL(`../${file}`, import.meta.url), content, { flag: 'wx' });
    console.log(`Se creó ${file}.`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    console.log(`${file} ya existe; no se modificó.`);
  }
}
