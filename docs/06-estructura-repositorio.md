# 06. Estructura del repositorio

**Estado:** aprobado por el fundador el 21 de diciembre de 2026. La base del monorepo se creó en el Sprint 1; las carpetas de módulos aparecen a medida que se implementan. El árbol muestra el destino: al cierre del Sprint 1 aún no existen `seeds/`, `e2e/`, `docs/adr/` ni `docs/operacion/`, y de los módulos solo están `auth`, `mail`, `health` y, desde el Sprint 2, `organizations`, `territory` y `catalog`. Los datos iniciales van en migraciones, no en `seeds/`.

## 1. ¿Conviene un monorepo?

**Sí, con pnpm workspaces y sin herramientas adicionales al inicio.**

| Ventajas | Desventajas |
|---|---|
| API y web cambian juntas en un solo commit | La integración continua puede tardar más |
| Validaciones y tipos compartidos | Riesgo de compartir demasiado |
| Una versión de TypeScript, ESLint y dependencias | Los despliegues deben filtrar qué cambió |
| Un solo lugar para documentación | Configuración inicial algo mayor |

### Paquetes evaluados

| Propuesto | Decisión | Motivo |
|---|---|---|
| `apps/web` | Sí | Sitio, panel y administración |
| `apps/api` | Sí | API y worker comparten código, con dos puntos de entrada |
| `packages/shared` | Sí, llamado `contracts` | Esquemas Zod, estados y permisos; un nombre concreto evita un cajón de sastre |
| `packages/types` | **No** | Los tipos se infieren de Zod; otro paquete los duplicaría |
| `packages/config` | Sí | TypeScript, ESLint y formato |

Turborepo o Nx se considerarán si la compilación completa supera unos 5 minutos.

## 2. Estructura

```text
marketplace-local/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── main.ts                 # API
│   │   │   ├── worker.ts               # Tareas
│   │   │   ├── config/                 # Variables validadas
│   │   │   ├── common/                 # Errores, permisos, paginación
│   │   │   ├── database/
│   │   │   │   ├── schema/             # Un archivo por módulo
│   │   │   │   └── database.service.ts # Cinco conexiones y entradas únicas por contexto
│   │   │   └── modules/
│   │   │       ├── auth/               # Módulo identity del documento 03
│   │   │       ├── mail/
│   │   │       ├── health/
│   │   │       ├── organizations/
│   │   │       ├── businesses/
│   │   │       ├── territory/
│   │   │       ├── catalog/
│   │   │       ├── media/
│   │   │       ├── search/
│   │   │       ├── service-requests/
│   │   │       ├── reviews/
│   │   │       ├── imports/
│   │   │       ├── analytics/
│   │   │       ├── moderation/
│   │   │       ├── notifications/
│   │   │       ├── jobs/
│   │   │       └── audit/
│   │   ├── migrations/                 # SQL versionado: tablas, RLS y funciones
│   │   ├── seeds/                      # Roles, categorías, territorio y demo
│   │   └── test/
│   │       ├── *.test.ts               # Integración: cuentas y salud
│   │       └── isolation/              # Acceso cruzado
│   └── web/
│       ├── public/
│       ├── src/
│       │   ├── app/
│       │   │   ├── (marketplace)/      # Portada, categorías, negocios y publicaciones
│       │   │   ├── cuenta/
│       │   │   ├── panel/[org]/
│       │   │   ├── admin/
│       │   │   └── bocetos/            # Temporal: flujos para entrevistas, datos ficticios
│       │   ├── components/ui/          # Base visual
│       │   ├── components/map/         # Mapa con interfaz propia; Mapbox solo en map/mapbox/
│       │   ├── features/               # Por dominio
│       │   └── lib/                    # Cliente API, formato y sesión
│       └── e2e/
├── packages/
│   ├── contracts/src/                  # Esquemas, estados y permisos
│   └── config/
├── docs/
│   ├── adr/                            # Decisiones posteriores
│   ├── pruebas/                        # Informes de pruebas técnicas (Mapbox, aislamiento)
│   └── operacion/                      # Despliegue y recuperación
├── deploy/staging/                     # Compose para Dokploy y guía de staging
├── .github/workflows/                  # ci.yml y staging.yml
├── compose.yaml                        # PostgreSQL + PostGIS y correo local
├── .env.example
├── pnpm-workspace.yaml
└── README.md
```

## 3. Módulos del backend

```text
modules/catalog/
├── catalog.module.ts
├── listings.controller.ts        # HTTP y permisos
├── listings.service.ts           # Casos de uso y transacciones
├── listings.repository.ts        # Consultas
├── listing-errors.ts             # Traduce errores de las funciones SQL
├── index.ts                      # Lo único que importan otros módulos
└── *.spec.ts
```

- El controlador no consulta la base de datos; el repositorio no decide reglas.
- Otros módulos solo importan desde `index.ts`. Una regla de ESLint lo comprueba.
- No se crean interfaces para cada clase ni capas vacías. Se abstraen solo mapa, archivos y correo.

## 4. Frontend

- `components/ui`: botones, campos y diálogos, sin conocimiento del negocio.
- `components/map`: `LocationPicker` y sus tipos. Solo `components/map/mapbox/` importa Mapbox GL; ESLint lo impide en el resto.
- `features/<dominio>`: formularios, listas y acciones de cada dominio.
- `app`: rutas y composición.
- Componentes de servidor por defecto; componentes de cliente solo para interacción.
- La sesión y los permisos del frontend sirven para mostrar u ocultar opciones. **No son una medida de seguridad.**

## 5. Nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Archivos y carpetas | `kebab-case` | `service-requests` |
| Clases y componentes | `PascalCase` | `ListingCard` |
| Variables y funciones | `camelCase` | `publishListing` |
| Tablas y columnas | `snake_case`, tablas en plural | `service_quotes` |
| Estados | `UPPER_SNAKE_CASE` | `PENDING_REVIEW` |
| Permisos | `recurso.accion` | `listings.publish` |
| Tareas | `modulo.accion` | `search.reindex-listing` |
| Ramas | `tipo/descripcion` | `feat/importacion-csv` |
| Commits | Conventional Commits | `feat(catalog): ...` |

Código, tablas y API en inglés. Interfaz, rutas visibles y documentación en español.

## 6. Validaciones compartidas

- `contracts` contiene esquemas de entrada y salida, estados, permisos y límites.
- La web los usa para ayudar al usuario; la API **siempre** vuelve a validar.
- La API genera OpenAPI a partir de los mismos esquemas; se usa `@nestjs/swagger` (documento 03, §5).
- `contracts` no puede importar NestJS, React, Drizzle ni variables de entorno.
- Las reglas que necesitan datos, como el límite de publicaciones, quedan solo en la API.

## 7. Variables de entorno

- `.env.example` documenta cada variable sin valores reales. `.env*` queda excluido de Git.
- Se validan al arrancar; si falta una obligatoria, el proceso no inicia.
- Solo lo que pueda ser público lleva `NEXT_PUBLIC_`.
- Secretos distintos por ambiente, guardados en el proveedor de alojamiento.

| Grupo | Ejemplos |
|---|---|
| Base de datos | `DATABASE_URL_PUBLIC`, `_USER`, `_PLATFORM`, `_WORKER`, `_AUTH`, `_OWNER` |
| Aplicación | `WEB_ORIGIN`, `API_INTERNAL_URL`, `AUTH_ENCRYPTION_KEY` (de ella se deriva la clave de la analítica) |
| Archivos | `S3_ENDPOINT`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `S3_PUBLIC_URL` y credenciales. Opcionales, pero todas o ninguna |
| Externos | `NEXT_PUBLIC_MAPBOX_TOKEN`, `SMTP_URL`, `MAIL_FROM` |

`DATABASE_URL_OWNER` solo está disponible durante las migraciones, nunca en web, API o worker. El token del mapa se restringe por dominio.

## 8. Migraciones

1. Se genera el cambio desde el esquema y se **revisa el SQL**.
2. RLS, roles, vistas, funciones de transición, triggers e índices especiales se escriben manualmente.
3. Una migración publicada no se modifica; se crea otra.
4. Los cambios incompatibles se hacen en dos pasos: agregar y usar; después, retirar.
5. La integración continua aplica todas desde cero y prueba la actualización.
6. Toda tabla privada incluye en la misma migración permisos, RLS y prueba de aislamiento.

Los datos de demostración nunca se ejecutan en producción.

## 9. Tests

| Ubicación | Herramienta propuesta |
|---|---|
| Junto al código (`*.spec.ts`) | Vitest |
| `apps/api/test` y `apps/api/test/isolation` | Vitest + PostgreSQL en contenedor |
| `apps/web/test` | Vitest contra la web compilada |
| `apps/web/e2e` (S6-01) | Playwright |

En cada cambio: formato, lint, tipos, unitarias, integración, aislamiento y compilación. E2E en `main` y antes de publicar.

## 10. Documentación

- Los documentos 01–09 son la referencia aprobada.
- Cada decisión importante posterior va en `docs/adr/NNNN-titulo.md`: contexto, decisión y consecuencias.
- Un cambio de estados o tablas actualiza los documentos 04 y 05 en el mismo commit.

## 11. Scripts

`db:seed` y `test:e2e` aún no existen.

| Comando | Uso |
|---|---|
| `pnpm dev` | Web, API y worker |
| `pnpm db:up` · `db:migrate` · `db:seed` | Base local |
| `pnpm db:reset` | Recrear solo la base local; se niega en otros ambientes |
| `pnpm check` | Formato, lint y tipos |
| `pnpm test` · `test:integration` · `test:web` · `test:e2e` | Pruebas |
| `pnpm build` | Compilación completa |

**Entorno observado en este equipo:** Node.js 24.21, pnpm 10.22 y Docker 29.8. Docker Desktop debe estar abierto para usar la base local.
