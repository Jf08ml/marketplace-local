# Marketplace local

Marketplace de productos y servicios para Neiva. Sprint 1 terminado en lo técnico; sigue el Sprint 2
([estado](docs/07-roadmap-sprints.md)).

## Requisitos

Node.js 24, pnpm 10 y Docker en ejecución.

## Empezar

```sh
pnpm install
pnpm env:create   # crea .env con contraseñas locales aleatorias
pnpm db:up        # PostgreSQL + PostGIS (127.0.0.1:54329), Mailpit y archivos S3
pnpm db:migrate
pnpm dev          # web en :3000 y API en :4000 (documentación en :4000/api/docs)
```

## Comprobar

```sh
pnpm check              # formato, lint y tipos
pnpm test               # pruebas unitarias
pnpm test:integration   # aislamiento y API; usa la base marketplace_test
pnpm build
pnpm test:web           # web compilada: ocultación de bocetos y avisos; requiere pnpm build
```

`pnpm db:reset` borra y recrea **solo** la base local de desarrollo.

## Base de datos

- La API usa cinco credenciales, una por contexto. Todo acceso pasa por
  [`DatabaseService`](apps/api/src/database/database.service.ts).
- Para cambiar tablas: edita `apps/api/src/database/schema`, ejecuta
  `pnpm db:generate --name=descripcion` y revisa el SQL.
- Cada tabla nueva necesita RLS, permisos y una prueba de aislamiento en el mismo cambio.
- `app_owner` solo aplica migraciones; nunca se entrega a la API, la web o el worker.

## Cuentas y correo

- La autenticación es propia (documento 03, §6): rutas en `/api/auth/*`, sesión en cookie `HttpOnly`.
- En local, los correos no salen del equipo: se ven en Mailpit, en http://127.0.0.1:8025.
- Pantallas: `/registro`, `/ingresar`, `/cuenta`, `/cuenta/verificar`, `/cuenta/recuperar`,
  `/cuenta/restablecer` y `/admin/segundo-factor`.
- `/legal/terminos` y `/legal/privacidad` solo avisan que el texto está pendiente de revisión legal.
- Para crear un administrador de plataforma hace falta un procedimiento de mantenimiento; aún
  no existe, por ahora se hace a mano con la credencial de migración.

## Páginas públicas

- `/`, `/[ciudad]/[categoria]`, `/negocio/[slug]` y `/p/[slug]` leen solo las vistas `pub`, sin sesión.
- Los buscadores no indexan nada hasta definir `SITE_URL` (variable de la web, sin recompilar).
  Con ella aparecen la URL canónica, `/robots.txt` con el mapa del sitio y `/sitemap.xml`.

## Base visual y bocetos

- Colores y tipografía en [`globals.css`](apps/web/src/app/globals.css); componentes en
  `apps/web/src/components/ui`. La identidad es provisional (D-10): cambiarla toca solo esas variables.
- `pnpm check:contrast` comprueba que los pares de color usados cumplan contraste WCAG 2.2 AA;
  se ejecuta dentro de `pnpm check`. Si un componente usa un par nuevo, hay que añadirlo al script.
- `/bocetos` reúne los flujos para las entrevistas del documento 09, con datos ficticios.
  Los formularios de cotización y publicación no envían nada. **El buscador sí:** manda el término
  escrito en la URL (`?q=`) al servidor de la web, que solo filtra los datos ficticios; no lo
  guarda ni lo envía a la API.
- `HIDE_SKETCHES=true` los oculta en ejecución, sin recompilar: `src/proxy.ts` responde 404 a
  `/bocetos/*` (también en la navegación interna) y cada página lo comprueba de nuevo.
  `pnpm test:web` lo verifica con la compilación existente. Se borran antes del lanzamiento.

## Staging

La web va en Vercel y la API con PostgreSQL en un VPS con Dokploy (D-03). La guía completa,
con los pasos que necesitan cuentas, está en [`deploy/staging/README.md`](deploy/staging/README.md).

- `pnpm env:staging` genera las variables de staging en archivos ignorados por git.
- Cada push a `main` que pasa la integración continua publica la imagen de la API y redespliega.

## Documentación

Alcance, arquitectura, modelo de datos y plan en [`docs/`](docs/).
