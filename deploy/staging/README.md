# Staging

Ambiente de pruebas con datos ficticios. No es producción: no hay copias externas ni alta
disponibilidad, y el servidor es compartido de forma temporal (D-03, documento 08).

| Parte                   | Dónde                                                   | Dominio                              |
| ----------------------- | ------------------------------------------------------- | ------------------------------------ |
| Web (Next.js)           | Vercel Pro                                              | `staging-marketplace.juanfe.dev`     |
| API (NestJS)            | VPS de Vultr en Miami, con Dokploy                      | `api-staging-marketplace.juanfe.dev` |
| PostgreSQL 18 + PostGIS | Mismo VPS, contenedor propio, sin puertos publicados    | —                                    |
| Correo                  | Resend por SMTP (puerto 465), solo a la lista permitida | —                                    |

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
4. Cierra el puerto 3000 hacia fuera. Traefik llega al panel por la red interna
   (`http://dokploy:3000` en `/etc/dokploy/traefik/dynamic/dokploy.yml`), así que basta con quitar
   la publicación del servicio:

   ```sh
   docker service update --publish-rm published=3000,target=3000,mode=host dokploy
   # Deshacer: docker service update --publish-add published=3000,target=3000,mode=host dokploy
   ```

   Tras cada actualización de Dokploy, comprueba que no volvió a publicarse:
   `docker service inspect dokploy --format '{{json .Endpoint.Ports}}'` debe dar `[]` o `null`.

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

- `SMTP_URL` y `MAIL_FROM`: con Resend, `smtps://resend:CLAVE_DE_RESEND@smtp.resend.com:465` (la
  clave, de tipo _Sending access_ y restringida al dominio) y un remitente del dominio verificado en
  Resend (`juanfe.dev`). Es `smtps://`: el puerto 465 cifra desde el inicio.
- `MAIL_ALLOWED_RECIPIENTS`: los correos (o `@dominios`) que pueden recibir correo de staging.

Guarda una copia segura: si se pierde `.env.staging`, las contraseñas de la base solo se
recuperan cambiándolas.

### 4. Proyecto en Dokploy (tú)

1. Crea un proyecto **separado** del otro proyecto del servidor, por ejemplo `marketplace-staging`.
2. Añade un servicio **Compose**, de tipo **Docker Compose** (no _Stack_: Swarm ignora
   `mem_limit` y la espera a las migraciones), con origen **Git**: `https://github.com/Jf08ml/marketplace-local.git`,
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
3. En Environment Variables (Production), las de `.env.staging.vercel`. Para el mapa, además,
   `NEXT_PUBLIC_MAPBOX_TOKEN` con el token de staging restringido a
   `https://staging-marketplace.juanfe.dev` (docs/pruebas/s1-07-mapbox-neiva.md); se incluye al
   compilar, así que hay que redesplegar la web después de añadirlo.
4. En Domains, añade `staging-marketplace.juanfe.dev` y crea en Cloudflare el registro que indique.

### 6. Secretos de GitHub (tú)

En el repositorio → Settings → Environments → crea `staging` con estos secretos:

| Secreto              | Valor                                                                |
| -------------------- | -------------------------------------------------------------------- |
| `DOKPLOY_URL`        | `https://dokploy.juanfe.dev` (debe ser https)                        |
| `DOKPLOY_API_KEY`    | Dokploy → Settings → Profile → API/CLI, una clave solo para esto     |
| `DOKPLOY_COMPOSE_ID` | El identificador del servicio Compose (aparece en su URL en Dokploy) |

Sin estos secretos el flujo publica las imágenes y avisa de que el despliegue queda manual.

Guárdalos con `gh secret set NOMBRE --env staging`, que pide el valor sin dejarlo en el historial.
La clave de Dokploy no se puede limitar a un servicio: puede lo mismo que tu usuario del panel. Por
eso solo vive en este secreto y se crea con caducidad. Cuando caduque, el paso «Redesplegar en
Dokploy» falla: genera otra, repite `gh secret set DOKPLOY_API_KEY --env staging` y borra la vieja.
El flujo usa la API (`x-api-key`), no el _Webhook URL_ del servicio.

### 7. Imágenes con Cloudflare R2 (tú, cuando quieras activarlas)

Sin este paso todo funciona menos subir imágenes. Activar R2 exige completar una suscripción en
Cloudflare. El plan gratuito incluye 10 GB al mes; lo que lo supere se cobra. Revisa lo que muestra la
pantalla antes de aceptar.

1. Crea dos buckets: `marketplace-staging-private` y `marketplace-staging-public`.
2. En el **público** → Settings → Custom Domains, añade `media-staging-marketplace.juanfe.dev`. En el
   privado no actives ningún acceso público.
3. En el **privado** → Settings → CORS Policy, permite que la web suba archivos:

   ```json
   [
     {
       "AllowedOrigins": ["https://staging-marketplace.juanfe.dev"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["content-type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

4. En el **privado** → Settings → Object lifecycle rules, borra a los 2 días lo que empiece por
   `uploads/`. Es una segunda red: el worker ya borra los originales.
5. Crea un token de API de R2 con permiso **Object Read & Write**, limitado a esos dos buckets.
6. En Dokploy → Environment, completa `S3_ENDPOINT` (`https://ID_DE_CUENTA.r2.cloudflarestorage.com`),
   `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, los dos nombres de bucket y
   `S3_PUBLIC_URL=https://media-staging-marketplace.juanfe.dev`. Redespliega. Si falta alguna, la API no
   arranca y su registro dice cuál.
7. Sube un logo desde el panel. Falta confirmar con R2 real que respeta el tamaño firmado; en local sí.

### 8. Comprobar

- `https://api-staging-marketplace.juanfe.dev/api/health/ready` responde `{"status":"ok"}`.
- Registro completo en `https://staging-marketplace.juanfe.dev/registro` con un correo de la lista.
- Las pruebas de aislamiento (`pnpm test:integration`) siguen pasando en la integración continua.
- En el VPS, `docker stats` muestra la base y la API muy por debajo de sus 256 MB.

## Tareas en segundo plano

El worker corre dentro de la API (`WORKER_IN_API` en `compose.yaml`) para no ocupar memoria con otro
contenedor. Al arrancar, el registro de la API muestra «Worker iniciado». Una tarea que agota sus
reintentos aparece como «Tarea sin más reintentos».

## Límites de memoria

El VPS tiene 1,9 GB y lo comparte otro proyecto. PostgreSQL y la API tienen 256 MB cada uno como
máximo; en una prueba local usaron unos 68 MB y 60 MB. Al procesar las imágenes más pesadas, la API
llegó a unos 165 MB. La web no ocupa memoria del VPS.

## Pendiente

- Copias de la base: volcado periódico fuera del servidor antes de cargar datos que importen.
- Producción (S5-07): máquina propia, sin compartir.
