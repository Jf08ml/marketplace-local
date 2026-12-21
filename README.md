# Marketplace local

Marketplace de productos y servicios para Neiva. En desarrollo: Sprint 1.

## Requisitos

Node.js 24, pnpm 10 y Docker en ejecución.

## Empezar

```sh
pnpm install
pnpm env:create   # crea .env con contraseñas locales aleatorias
pnpm db:up        # PostgreSQL + PostGIS (127.0.0.1:54329) y Mailpit
pnpm db:migrate
pnpm dev          # web en :3000 y API en :4000
```

## Comprobar

```sh
pnpm check              # formato, lint y tipos
pnpm test               # pruebas unitarias
pnpm test:integration   # aislamiento y API; usa la base marketplace_test
pnpm build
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
- Los enlaces de los correos apuntan a `/cuenta/verificar` y `/cuenta/restablecer` de la web.
  Esas pantallas llegan con la base visual (S1-05).
- Para crear un administrador de plataforma hace falta un procedimiento de mantenimiento; aún
  no existe, por ahora se hace a mano con la credencial de migración.

## Documentación

Alcance, arquitectura, modelo de datos y plan en [`docs/`](docs/).
