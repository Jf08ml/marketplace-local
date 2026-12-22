# Staging

Ambiente de pruebas con datos ficticios. No es producción: no hay copias externas ni alta
disponibilidad, y el servidor es compartido de forma temporal (D-03, documento 08).

| Parte                   | Dónde                                                       | Dominio                              |
| ----------------------- | ----------------------------------------------------------- | ------------------------------------ |
| Web (Next.js)           | Vercel Pro                                                  | `staging-marketplace.juanfe.dev`     |
| API (NestJS)            | VPS de Vultr en Miami, con Dokploy                          | `api-staging-marketplace.juanfe.dev` |
| PostgreSQL 18 + PostGIS | Mismo VPS, contenedor propio, sin puertos publicados        | —                                    |
| Correo                  | Proveedor SMTP por el puerto 587, solo a la lista permitida | —                                    |

## Cómo fluye una petición

1. El navegador solo habla con la web. Las llamadas a `/api/*` las reenvía `src/proxy.ts` a la
   API, así que la cookie de sesión queda en el dominio de la web y no hace falta CORS.
2. Al reenviar, la web añade la IP del visitante (la que escribe Vercel en `X-Forwarded-For`) y
   un secreto compartido. La API solo acepta esa IP si el secreto coincide
   (`apps/api/src/common/client-ip.ts`); así los límites por IP funcionan por visitante.
3. Traefik (de Dokploy) es el único proxy delante de la API: `TRUST_PROXY_HOPS=1`.

## Despliegue

- **Web:** Vercel despliega cada push a `main`.
- **API:** cuando la integración continua pasa en `main`, `.github/workflows/staging.yml` publica
  las imágenes `marketplace-local-api` y `marketplace-local-migrate` en GHCR con las etiquetas
  `staging` y el SHA, y pide a Dokploy que redespliegue. Cada despliegue ejecuta primero las
  migraciones (contenedor `migrate`); la API nueva arranca solo si terminan bien.
- Para volver a una versión anterior: en Dokploy, cambia `IMAGE_TAG` por el SHA de esa versión
  y redespliega. Las migraciones no se deshacen solas: deben ser compatibles con la versión anterior.

## Primera puesta en marcha

Los pasos marcados con **(tú)** necesitan tus cuentas. Las credenciales van en el panel de cada
servicio o en los secretos de GitHub, nunca en el repositorio ni en chats.

### 1. Proteger el panel de Dokploy (tú, antes que nada)

Hoy el panel responde en `http://45.32.173.2:3000`, sin cifrar. Docker publica ese puerto por
encima del firewall.

1. En Cloudflare, crea `A dokploy.juanfe.dev → 45.32.173.2` (o el nombre que prefieras), en **DNS only**.
2. En Dokploy → Settings → Web Server, asigna ese dominio con HTTPS (Let's Encrypt).
3. Comprueba que entras por `https://dokploy.juanfe.dev`.
4. Cierra el puerto 3000 hacia fuera. Afecta al otro proyecto del servidor: hazlo cuando puedas
   revisar que sigue funcionando.

La clave de la API de Dokploy que usa GitHub (paso 6) solo se envía por HTTPS; el flujo se niega
a usar una URL `http://`.

### 2. DNS (tú)

En Cloudflare → `juanfe.dev` → DNS, ambos en **DNS only** (nube gris):

| Tipo  | Nombre                    | Valor                                               |
| ----- | ------------------------- | --------------------------------------------------- |
| A     | `api-staging-marketplace` | `45.32.173.2`                                       |
| CNAME | `staging-marketplace`     | el que indique Vercel al añadir el dominio (paso 5) |

### 3. Variables

```sh
pnpm env:staging
```

Crea `.env.staging` (Dokploy) y `.env.staging.vercel` (Vercel) con contraseñas aleatorias. Ambos
están ignorados por git. Completa en `.env.staging`:

- `SMTP_URL` y `MAIL_FROM`, con los datos del proveedor de correo.
- `MAIL_ALLOWED_RECIPIENTS`: los correos (o `@dominios`) que pueden recibir correo de staging.

Guarda una copia segura: si se pierde `.env.staging`, las contraseñas de la base solo se
recuperan cambiándolas.

### 4. Proyecto en Dokploy (tú)

1. Crea un proyecto **separado** del otro proyecto del servidor, por ejemplo `marketplace-staging`.
2. Añade un servicio **Compose** con origen **Git**: `https://github.com/Jf08ml/marketplace-local.git`,
   rama `main`, ruta `deploy/staging/compose.yaml`. Desactiva el autodespliegue: lo dispara GitHub
   cuando las imágenes ya están publicadas.
3. En **Environment**, pega el contenido de `.env.staging`.
4. En **Domains**, añade `api-staging-marketplace.juanfe.dev` → servicio `api`, puerto `4000`, HTTPS.
5. Las imágenes de GHCR ya son públicas (heredan la visibilidad del repositorio); Dokploy las
   descarga sin credenciales.

La API se une a la red `dokploy-network`, igual que las aplicaciones que Traefik ya publica en el
servidor. La base de datos y la migración no la comparten.

### 5. Proyecto en Vercel (tú)

1. Importa el repositorio en tu cuenta personal, con **Root Directory** `apps/web`. La instalación y
   la compilación están en `apps/web/vercel.json`.
2. Node.js 24 en Settings → General.
3. En Environment Variables (Production), las de `.env.staging.vercel`.
4. En Domains, añade `staging-marketplace.juanfe.dev` y crea en Cloudflare el registro que indique.

### 6. Secretos de GitHub (tú)

En el repositorio → Settings → Environments → crea `staging` con estos secretos:

| Secreto              | Valor                                                                |
| -------------------- | -------------------------------------------------------------------- |
| `DOKPLOY_URL`        | `https://dokploy.juanfe.dev` (debe ser https)                        |
| `DOKPLOY_API_KEY`    | Dokploy → Settings → Profile → API/CLI, una clave solo para esto     |
| `DOKPLOY_COMPOSE_ID` | El identificador del servicio Compose (aparece en su URL en Dokploy) |

Sin estos secretos el flujo publica las imágenes y avisa de que el despliegue queda manual.

### 7. Comprobar

- `https://api-staging-marketplace.juanfe.dev/api/health/ready` responde `{"status":"ok"}`.
- Registro completo en `https://staging-marketplace.juanfe.dev/registro` con un correo de la lista.
- Las pruebas de aislamiento (`pnpm test:integration`) siguen pasando en la integración continua.
- En el VPS, `docker stats` muestra la base y la API muy por debajo de sus 256 MB.

## Límites de memoria

El VPS tiene 1,9 GB y lo comparte otro proyecto. PostgreSQL y la API tienen 256 MB cada uno como
máximo; en una prueba local usaron unos 68 MB y 52 MB. La web no ocupa memoria del VPS.

## Pendiente

- Copias de la base: volcado periódico fuera del servidor antes de cargar datos que importen.
- Producción (S5-07): máquina propia, sin compartir.
