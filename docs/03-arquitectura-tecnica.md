# 03. Arquitectura técnica

**Estado:** aprobado por el fundador el 21 de diciembre de 2026. Las reglas de acceso de la sección 7 se probaron con un modelo reducido en una base temporal (33 comprobaciones correctas). En el Sprint 1 se probaron la base de organizaciones, cuentas, worker y plataforma en PostgreSQL 18 con conexiones reales ([informe de aislamiento](pruebas/s1-09-aislamiento.md)). Las reglas de solicitudes y archivos se probarán al crear sus tablas, y todas deben repetirse en el proveedor.

## 1. Vista general

```mermaid
flowchart TB
  V[Visitante / Consumidor] --> W
  C[Comercio / Técnico] --> W
  P[Administrador de plataforma] --> W
  W["apps/web<br/>Next.js: sitio público, /panel, /admin"]
  W -->|"/api, mismo dominio"| A["apps/api<br/>NestJS: monolito modular"]
  K["worker<br/>mismo código, otro proceso"]
  A --> DB[("PostgreSQL + PostGIS<br/>datos, búsqueda y tareas")]
  K --> DB
  V -->|subida directa firmada| S3[(Almacenamiento S3)]
  C -->|subida directa firmada| S3
  K --> S3
  K --> M[Correo transaccional]
  W -.-> MP[Proveedor de mapas]
```

Tres procesos (web, API y worker), una base de datos y un almacenamiento de archivos.

## 2. Decisiones y alternativas

| Decisión | Elegida | Alternativa | Por qué |
|---|---|---|---|
| Estilo | Monolito modular | Microservicios | Un desarrollador y un solo despliegue lógico |
| Backend | NestJS separado | Todo en Next.js | Más trabajo inicial, pero reglas y API independientes de la web para futuros clientes |
| Frontend | Una app con tres áreas | Tres apps | Menos configuración y despliegues; la seguridad está en la API y la base de datos |
| API | REST + OpenAPI | GraphQL, tRPC | Simple, cacheable y utilizable por terceros |
| ORM | Drizzle | Prisma | Ver sección 5.1 |
| Autenticación | Implementación propia mínima: Argon2id, sesiones opacas en base de datos y TOTP | Better Auth, servicio externo | Better Auth guarda el token de sesión sin hash; ver §6 |
| Tareas | Tabla `jobs` y worker | pg-boss, Redis + BullMQ | Cumple la decisión aprobada; pg-boss queda como reemplazo si crece |
| Búsqueda | PostgreSQL | Meilisearch | Sin segunda fuente de datos que sincronizar |
| Mapas | Mapbox | Google Maps | Ver sección 9 |

## 3. Monolito modular

| Módulo | Responsabilidad | Puede usar |
|---|---|---|
| `identity` | Cuentas, sesiones y consentimientos | `notifications` |
| `organizations` | Organizaciones, miembros y permisos | `identity` |
| `businesses` | Negocios, sucursales, cobertura y perfil de servicios | `organizations`, `territory` |
| `territory` | País, departamento, ciudad y barrio | Ninguno |
| `catalog` | Categorías, publicaciones y ofertas | `businesses`, `media` |
| `media` | Subida y procesamiento de archivos | `jobs` |
| `search` | Índice, consulta y sinónimos | `catalog`, `territory` |
| `service-requests` | Solicitudes y cotizaciones | `businesses`, `media`, `notifications` |
| `reviews` | Reseñas | `service-requests` |
| `imports` | Importación | `catalog`, `media`, `jobs` |
| `analytics` | Eventos y métricas | Ninguno |
| `moderation` | Verificación, reportes y sanciones | `businesses`, `catalog`, `reviews` |
| `notifications` | Correos | `jobs` |
| `jobs`, `audit` | Infraestructura compartida | Ninguno |

**Reglas:** un módulo usa el servicio público de otro, nunca sus tablas; no hay dependencias circulares; una transacción puede abarcar varios módulos porque comparten base de datos.

Pedidos, pagos, inventario y POS serán módulos nuevos que dependan de `catalog` y `businesses`, sin modificar los existentes.

## 4. Frontend

| Área | Ruta | Render | Indexable |
|---|---|---|:-:|
| Marketplace | `/`, `/buscar`, `/[ciudad]/[categoria]`, `/negocio/[slug]`, `/p/[slug]` | Servidor; caché solo en catálogos | Sí, excepto `/buscar` |
| Cuenta y solicitudes | `/cuenta/*` | Servidor + cliente | No |
| Panel comercial | `/panel/[org]/*` | Servidor + cliente | No |
| Plataforma | `/admin/*` | Servidor + cliente | No |

- Next.js reenvía `/api/*` a NestJS. Todo queda en el mismo dominio: cookies sencillas y sin CORS.
- Las respuestas privadas llevan `Cache-Control: no-store`. **Solo se almacenan en caché datos leídos con acceso público.**
- Cada página del panel comprueba sesión, organización y permisos con `loadPanel`, no en un layout: Next no vuelve a ejecutar los layouts al navegar (S2-07).
- El mapa se carga cuando el usuario lo abre, para ahorrar datos y costos.
- La PWA guarda recursos estáticos y una página sin conexión. Nunca guarda respuestas del panel.
- Las páginas de categoría sin publicaciones no se indexan, para no crear páginas vacías.
- **Caché de lo público (S3-03):** ciudades, categorías y mapa del sitio, 5 minutos. Publicaciones y negocios se leen en cada visita: la caché de Next entrega una vez la copia vencida, sin importar su antigüedad, y así una publicación pausada o suspendida seguiría viéndose (CA-01). Si el tráfico lo pide, se revisa con invalidación al cambiar el estado.
- **Indexación:** depende de `SITE_URL`, la dirección pública definitiva. Sin ella (desarrollo y staging) ninguna página se indexa, no hay URL canónica y el mapa del sitio sale vacío.

## 5. Backend

- Cada petición pasa por: identificador de petición → límite de uso → sesión → organización activa → permiso → validación Zod → servicio.
- Errores con formato único (`application/problem+json`): código, mensaje, campo y `requestId`.
- Paginación por cursor. Prefijo `/api/v1` para las rutas de negocio; las de cuenta y salud, ya creadas, no llevan versión (`/api/auth`, `/api/health`).
- Operaciones sensibles a reintentos (crear solicitud, aceptar cotización) reciben `Idempotency-Key`.

### Contratos iniciales

| Método y ruta | Acceso | Uso |
|---|---|---|
| `GET /v1/public/search` | Público | Búsqueda con filtros y cursor (S3-04): texto, ciudad, categoría, tipo, precio, disponibilidad y barrio |
| `POST /v1/public/search/nearby` | Público | La misma búsqueda, cerca de un punto o de un barrio (S4-01). Es `POST` para que la ubicación no quede en direcciones ni registros |
| `POST /v1/public/search/sites` | Público | Puntos del mapa para las primeras 100 publicaciones; se pide solo al abrirlo |
| `GET /v1/public/businesses/:slug` · `/listings/:slug` | Público | Páginas públicas |
| `GET /v1/public/listings?business=` o `?city=&category=` | Público | Publicaciones de un negocio, o de una categoría en una ciudad, de a 24 |
| `GET /v1/public/pages` | Público | Páginas con contenido, para el mapa del sitio |
| `GET /v1/public/cities` · `/cities/:slug/neighborhoods` · `/categories` · `/service-types` | Público | Catálogos para formularios y filtros (S2-02, S2-04) |
| `POST /v1/public/events` | Público limitado | Vistas y contactos |
| `POST /v1/service-requests` | Usuario | Crear solicitud |
| `POST /v1/service-requests/:id/quotes/:quoteId/accept` | Solicitante | Aceptar cotización |
| `GET` · `POST /v1/orgs` | Usuario | Organizaciones propias y alta (S2-01) |
| `GET /v1/orgs/:orgId` · `/members` | Miembro | Organización, rol, permisos y equipo (S2-01) |
| `GET /v1/orgs/:orgId/legal-info` | `org.manage` | Datos legales (S2-01) |
| `PATCH /v1/orgs/:orgId/members/:id` · `POST .../:id/revoke` | `members.manage` | Cambiar rol y retirar (S2-01) |
| `GET` · `POST /v1/orgs/:orgId/invitations` · `/:id/revoke` | `members.manage`; propietarios, solo un propietario | Ver, enviar y anular invitaciones (S2-12) |
| `POST /v1/orgs/:orgId/leave` | Miembro | Salir de la organización, salvo el último propietario (S2-12) |
| `POST /v1/invitations/preview` | Quien tiene el enlace | Ver la invitación sin sesión (S2-12) |
| `GET /v1/invitations` · `POST .../:id/accept` | Cuenta con el correo invitado | Ver y aceptar las propias (S2-12) |
| `GET /v1/orgs/:orgId/businesses` · `/:id` | Miembro | Negocios, con sus sucursales y ubicaciones (S2-03) |
| `POST /v1/orgs/:orgId/businesses` · `PUT .../:id` | `business.manage` | Crear y editar negocio (S2-03) |
| `POST .../businesses/:id/branches` · `PUT .../branches/:branchId` | `business.manage` | Sucursal con horario y ubicación (S2-03) |
| `PUT` · `DELETE .../businesses/:id/private-base` | `business.manage` | Base de quien no atiende en un local (S2-03) |
| `PUT` · `DELETE .../businesses/:id/service-profile` · `/coverage` | `business.manage` | Servicios y zona de cobertura (S2-04) |
| `POST .../businesses/:id/archive` | `org.manage` | Archivar (S2-03) |
| `PUT /v1/orgs/:orgId/legal-info` | `org.manage` | Confirmar por primera vez, que acepta la organización, o corregir los datos legales (S3-02) |
| `POST /v1/orgs/:orgId/businesses/:id/verification` | `business.manage` | Enviar o reenviar a verificación (S3-02) |
| `GET /v1/orgs/:orgId/listings` · `/:id` | Miembro | Publicaciones, con filtro por estado y negocio, 24 por página, y cupo usado (S3-01) |
| `POST /v1/orgs/:orgId/listings` · `PUT .../:id` | `listings.edit` | Crear y editar, con su oferta (S3-01) |
| `PUT .../listings/:id/images` · `POST .../:id/confirm` | `listings.edit` | Fotos en orden y confirmar que la oferta sigue vigente (S3-01) |
| `POST /v1/orgs/:orgId/listings/:id/publish` · `/pause` · `/archive` | `listings.publish` | Cambiar estado (S3-01) |
| `POST /v1/orgs/:orgId/listings/match-photos` | `listings.edit` | Fotos en lote: a qué publicación corresponde cada archivo, sin guardar nada (S4-11) |
| `GET` · `POST /v1/orgs/:orgId/imports` · `GET .../:id` · `/:id/rows` | `imports.run` | Importaciones recientes, crear desde un archivo ya subido, vista previa y sus filas, 50 por página (S4-03) |
| `POST /v1/orgs/:orgId/imports/:id/cancel` | `imports.run` | Descartar la vista previa (S4-03) |
| `GET /v1/orgs/:orgId/imports/template.xlsx` · `/template.csv` | `imports.run` | Plantillas (S4-03) |
| `POST /v1/orgs/:orgId/imports/:id/confirm` | `imports.run` | Importar; publicar exige además `listings.publish` (S4-04) |
| `GET /v1/orgs/:orgId/imports/:id/errors.csv` | `imports.run` | Errores por fila (S4-04) |
| `POST /v1/orgs/:orgId/requests/:id/quotes` | `quotes.manage` | Cotizar |
| `POST /v1/orgs/:id/media/uploads` · `/media/:id/complete` · `GET /media/:id` | Miembro con el permiso del propósito | Obtener subida firmada, avisar que terminó y consultar el estado (S2-06). La de consumidores llega con las solicitudes |
| `PUT` · `DELETE /v1/orgs/:id/businesses/:id/logo` | `business.manage` | Asociar o quitar el logo |
| `/v1/admin/verifications` · `/:id` · `/:id/take` · `/:id/decision` | Administrador de plataforma | Bandeja, detalle, tomar y decidir (S3-02) |
| `/v1/admin/listings` · `/:id` · `/:id/decision` | Administrador de plataforma | Publicaciones retenidas por una alerta (S3-02) |
| `/v1/admin/organizations` · `/:id` · `/:id/owner-invitation` · `/:id/listing-limit` · `/:id/legal-info` | Administrador de plataforma | Buscar, alta asistida, invitar al propietario, límite y datos legales con motivo (S3-02) |
| `/v1/admin/synonyms` · `/:id` | Administrador de plataforma | Listar, agregar y quitar sinónimos (S3-04) |
| `POST /v1/reports` | Cuenta | Reportar lo que está publicado, por su dirección (S4-06) |
| `/v1/admin/reports` · `/:id` · `/:id/take` · `/:id/decision` | Administrador de plataforma | Bandeja, detalle, tomar y decidir (S4-06) |
| `POST /v1/admin/{listings,businesses,organizations}/:id/moderation` | Administrador de plataforma | Suspender o restaurar con motivo (S4-06) |
| `GET /v1/admin/{listings,organizations}/:id/moderation` | Administrador de plataforma | Historial de decisiones (S4-06) |
| Resto de `/v1/admin/*` | Administrador de plataforma | Operación |

Los estados cambian mediante acciones explícitas, no con un `PATCH status`.

**Reglas desde S2-01:**
- Toda ruta con `:orgId` lleva `@OrganizationAccess(permiso)`. Una organización ajena, suspendida o inexistente responde 404; una propia sin permiso, 403.
- Las funciones SQL lanzan `MP400`, `MP403`, `MP404` o `MP409` con un código; cada módulo lo traduce a un texto.
- **OpenAPI:** `@nestjs/swagger` 12, que lee directamente los esquemas Zod de `contracts`. Se consulta en `/api/docs`, solo en desarrollo.

### 5.1 ORM: Drizzle frente a Prisma

Revisado el 21 de diciembre de 2026:

| Criterio | Drizzle | Prisma |
|---|---|---|
| Versión en npm | 0.45.4 estable; 1.0 en candidata (rc.6) | La etiqueta `latest` apunta a 8.0.0-rc.45 |
| PostGIS | Tipos `geometry` documentados | En v7 la columna es `Unsupported`; la v8 ofrece una extensión |
| RLS | Políticas en el esquema y transacciones con `set_config` | Documentado en la línea nueva |
| SQL propio | Natural, con tipos | Mediante consultas sin procesar |
| Facilidad para CRUD | Buena | Muy buena |

**Recomendación: Drizzle 0.45.x con versión fija.** Este proyecto depende mucho de SQL (búsqueda, PostGIS y RLS). La desventaja es que habrá que migrar a la 1.0; se hará solo cuando sea estable. Las políticas, funciones e índices especiales irán en migraciones SQL revisadas a mano.

## 6. Autenticación

- Correo y contraseña, con verificación y recuperación por enlaces de un solo uso.
- Sesión opaca en base de datos y cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Se puede revocar de inmediato.
- Segundo factor (TOTP) obligatorio para administradores de plataforma.
- Mensajes idénticos exista o no la cuenta.
- Protección CSRF: verificación de `Origin` en operaciones que modifican datos.
- **Decisión del Sprint 1: implementación propia mínima.** Se revisó el código de Better Auth 1.7.31 (21 de diciembre de 2026). Guarda el token de sesión tal cual en la tabla de sesiones, lo que contradice la regla de guardar solo su hash; además usa `emailVerified` booleano en lugar del estado de la cuenta y cifra los códigos de respaldo en lugar de guardar su hash. Adaptarlo exigiría modificar su núcleo. No se hizo una integración completa: la decisión se basa en esa revisión.
- **Lo implementado:** contraseñas con Argon2id (`@node-rs/argon2`, parámetros por defecto: 19 MiB, 2 iteraciones); tokens de 256 bits guardados como SHA-256; sesiones de 30 días (12 horas para plataforma); enlaces de verificación (24 h) y recuperación (1 h) de un solo uso, que invalidan los anteriores; TOTP según RFC 6238 con secreto cifrado (AES-256-GCM), sin reutilizar códigos y con 10 códigos de respaldo guardados como hash.
- **Límite de intentos en memoria** por IP y por correo (registro, inicio de sesión, reenvío y recuperación) y 5 códigos TOTP fallidos cada 15 minutos. Sirve mientras haya una sola instancia de la API; con varias habrá que llevar el contador a PostgreSQL.
- El token de los enlaces va después de `#`, para que no quede en registros de servidores ni en la cabecera Referer.

## 7. Autorización y multi-tenancy

Dos controles independientes. Un error en uno no debe exponer datos.

1. **API:** comprueba membresía activa y permiso para cada acción.
2. **PostgreSQL:** limita las filas aunque la API olvide un filtro.

### 7.1 Separación de accesos

Cada contexto usa **credenciales y pool distintos**. Ninguno es dueño de tablas ni tiene `BYPASSRLS`.

| Rol de base de datos | Lo usa | Puede acceder a |
|---|---|---|
| `app_public` | Marketplace, incluso con sesión iniciada | Solo lectura de vistas del esquema `pub`; registrar eventos mediante funciones |
| `app_user` | Panel y cuenta | Tablas con RLS por organización o usuario |
| `app_platform` | `/admin` | Moderación y soporte; datos sensibles solo mediante funciones auditadas |
| `app_worker` | Worker | Datos de la organización o archivo de la tarea en curso |
| `app_auth` | Autenticación | Credenciales y sesiones |
| `app_owner` | Migraciones | Todo; nunca en ejecución |

```mermaid
flowchart LR
  Q1[Búsqueda pública] --> R1[app_public] --> VW["Vistas pub.*<br/>solo aprobado y columnas permitidas"]
  VW --> T[(Tablas)]
  Q2[Panel comercial] --> R2[app_user] --> RLS["RLS<br/>organización activa"]
  RLS --> T
  Q3[Administración] --> R3[app_platform] --> AUD["Políticas de plataforma<br/>+ auditoría"]
  AUD --> T
```

**Por qué funciona:**
- RLS limita filas, no columnas. Las vistas públicas también excluyen documentos, direcciones ocultas y notas internas.
- PostgreSQL combina con `OR` las políticas permisivas. Una política «lo publicado es visible» para `app_user` haría que el panel mostrara productos ajenos. Por eso **esa política no existe**: lo público solo se lee por `app_public`.

### 7.2 Lectura pública

```sql
CREATE VIEW pub.listings AS
SELECT l.id, l.business_id, l.category_id, l.listing_type, l.slug, l.title, l.description,
  l.brand, l.model_reference, l.last_confirmed_at
FROM public.listings l
JOIN pub.businesses b ON b.id = l.business_id   -- negocio y organización activos
JOIN pub.categories c ON c.id = l.category_id   -- categoría y su madre activas
WHERE l.status = 'PUBLISHED';

GRANT SELECT ON pub.listings TO app_public;
```

- Las vistas pertenecen a `app_owner` y se ejecutan con sus permisos. Son una frontera de seguridad: cada cambio exige revisión y una prueba de columnas expuestas.
- `pub.business_cities` dice en qué ciudades está o atiende un negocio, también si su ubicación es `HIDDEN`: solo la ciudad, para que aparezca en sus páginas. Barrio, dirección y punto siguen ocultos (CA-08).
- **No usarán `security_barrier`:** impediría aprovechar índices de texto y geográficos. Es aceptable porque `app_public` solo ejecuta consultas parametrizadas y no puede crear funciones.

### 7.3 Acceso privado

```sql
-- Por transacción, con parámetros:
SELECT set_config('app.user_id', $1, true), set_config('app.org_id', $2, true);

CREATE FUNCTION app.current_org_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT m.organization_id
  FROM public.memberships m
  JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    AND m.organization_id = nullif(current_setting('app.org_id', true), '')::uuid
    AND m.status = 'ACTIVE' AND o.status = 'ACTIVE'
$$;

ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY listings_tenant ON listings FOR ALL TO app_user
  USING (organization_id = (SELECT app.current_org_id()))
  WITH CHECK (organization_id = (SELECT app.current_org_id()));
```

- Desde S3-02 también devuelve una organización **sin aceptar** a un administrador de plataforma sin membresía: es la carga asistida (§7.6).
- La base de datos verifica la membresía. No confía en el `org_id` recibido.
- Sin contexto, la función devuelve `NULL` y no se ve ninguna fila.
- `set_config(..., true)` dura una transacción; así el contexto no se filtra a otra petición que reutilice la conexión. Toda consulta de `app_user` debe pasar por un único ayudante transaccional.
- La función pertenece a `app_owner`, por lo que no provoca recursión con las políticas de `memberships`. Por eso no se activa `FORCE ROW LEVEL SECURITY` en esa tabla.
- `app_user` no puede cambiar por SQL directo `status`, límites ni campos de verificación: se controlan con permisos por columna y funciones de transición.
- Las claves foráneas compuestas `(organization_id, business_id)` impiden relacionar datos de dos organizaciones.

### 7.4 Solicitudes, archivos y estados

Una solicitud tiene dos partes: el cliente, que es un usuario, y las organizaciones que la reciben. Para no mezclar sus vistas, cada transacción usa **un solo contexto**:

| Contexto | `app.user_id` | `app.org_id` | Función que identifica |
|---|:-:|:-:|---|
| Cuenta del consumidor | Sí | Vacío | `app.account_user_id()` |
| Panel comercial | Sí | Sí | `app.current_org_id()` |

Así, un comerciante que también es cliente no ve sus solicitudes personales dentro del panel del negocio.

**Lectura mediante RLS.** Las políticas usan funciones de comprobación: `is_request_requester`, `is_request_recipient` y `can_read_request_private`. Son `SECURITY DEFINER` porque las políticas de solicitudes y destinatarios se consultarían entre sí y producirían recursión.

```sql
CREATE POLICY requests_read ON service_requests FOR SELECT TO app_user
  USING (requester_user_id = (SELECT app.account_user_id())
         OR app.is_request_recipient(id));

CREATE POLICY private_read ON service_request_private_details FOR SELECT TO app_user
  USING (app.can_read_request_private(service_request_id));
```

El proveedor aceptado lee dirección y teléfono solo en `ACCEPTED`, `IN_PROGRESS`, `AWAITING_CONFIRMATION` y `DISPUTED`. Al completar o cancelar pierde el acceso en la plataforma.

**Escritura mediante funciones.** Aceptar una cotización modifica filas de varias organizaciones, algo que RLS debe impedir a cualquier usuario. Por eso `app_user` **no tiene** `INSERT`, `UPDATE` ni `DELETE` directos en solicitudes, destinatarios, cotizaciones, historial ni reseñas:

| Función | Quién | Efecto atómico |
|---|---|---|
| `create_organization` | Usuario, desde su cuenta | Organización, datos legales, propietario y auditoría |
| `save_legal_info` | `org.manage` | Datos legales; la primera vez acepta la organización, después abre otra verificación si cambia el titular |
| `submit_verification` | `business.manage` | Verificación y estado del negocio; comprueba los requisitos |
| `take_verification`, `decide_verification`, `review_listing` | Plataforma | Estado de la verificación, del negocio y de sus publicaciones, con auditoría |
| `create_assisted_organization`, `invite_owner`, `set_listing_limit` | Plataforma | Alta sin propietario, su invitación y el límite, con auditoría |
| `change_member_role`, `revoke_member` | `members.manage`; propietarios, solo otro propietario | Membresía y auditoría; siempre queda un propietario activo |
| `archive_business` | `org.manage` | Estado del negocio y auditoría |
| `submit_service_request` | Cliente | Solicitud, datos privados, fotos, destinatarios, avisos |
| `cancel_service_request` | Cliente o proveedor aceptado | Estado, historial, cierre de cotizaciones y destinatarios |
| `mark_request_viewed`, `decline_request` | Destinatario | Estado del destinatario |
| `submit_quote`, `withdraw_quote` | Destinatario | Cotización, ítems y estado de la solicitud |
| `accept_quote`, `reject_quote` | Cliente | Cotizaciones, solicitud y destinatarios |
| `start_service`, `finish_service` | Proveedor aceptado | Estado e historial |
| `confirm_completion`, `open_dispute` | Cliente | Estado e historial |
| `create_review`, `reply_review` | Cliente · organización reseñada | Reseña y promedio |
| `transition_business` | Según permiso | Estado, sin `UPDATE` directo de `status` |
| `transition_listing` | `listings.publish` | Publicar, pausar y archivar; comprueba límite, negocio y alertas |
| `set_listing_images` | `listings.edit` | Fotos de la publicación y su orden |

Reglas de estas funciones:
- Pertenecen a `app_owner`, fijan `search_path` y comprueban identidad, permiso y estado **por sí mismas**, porque RLS no las limita.
- Se revoca `EXECUTE` a `PUBLIC` y se concede solo al rol necesario.
- Son la única autoridad de las transiciones. El código TypeScript traduce errores y decide qué mostrar; no duplica la regla.

**Archivos.** RLS protege la fila de `media_assets`, no el archivo en S3. La API genera un enlace de 5 minutos **solo después** de leer la fila con el rol del usuario. Quien reciba ese enlace podrá abrirlo hasta que venza; es un riesgo residual aceptado.

### 7.5 Acceso del worker (`app_worker`)

El worker procesa archivos no confiables, así que se diseña suponiendo que podría fallar o ser comprometido.

1. Cada tarea guarda `organization_id` y, si aplica, `subject_type` y `subject_id`.
2. El worker toma la tarea y abre la transacción con `app.job_id`.
3. `worker_org_id()` y `worker_subject_id()` obtienen el alcance desde la tarea `RUNNING`, no desde un parámetro.

| Tipo de tarea | Acceso |
|---|---|
| Importación e indexación | Lectura y escritura solo de la organización de la tarea |
| Procesar un archivo de consumidor | Solo ese archivo; no la solicitud |
| Enviar un correo | Función que devuelve nombre y correo del aviso de esa tarea |
| Vencimientos, resumen diario y retención | Funciones globales específicas, por lotes; sin lectura directa entre organizaciones |

- **Sin acceso** a autenticación, datos legales, datos privados de solicitudes ni auditoría.
- **No lee ni modifica `jobs`** (S2-05). Toma, termina o falla una tarea solo con `claim_job`, `complete_job` y `fail_job`, que exigen ser el worker y el intento vigentes. Una tarea terminada no vuelve a `RUNNING`.
- Las tareas se crean con funciones específicas, que usan la función interna `enqueue_job`, como `enqueue_import` o `enqueue_media`, que comprueban que el recurso pertenece a quien la solicita.
- **H-1 corregido en S2-05** ([informe](pruebas/s1-09-aislamiento.md)): un worker comprometido ya no puede reactivar tareas terminadas ni ver la cola.
- **Riesgo residual:** podría tomar y usar el alcance de tareas en cola o en ejecución. Se limita con concurrencia baja y una credencial exclusiva.

Los correos con enlaces de acceso (verificación, recuperación e invitación) los envía directamente la API. Así el token original nunca se guarda en `jobs`.

**Invitaciones (S2-12):** el enlace vence a los 7 días y solo muestra la invitación. Para aceptarla hay que entrar con una cuenta confirmada de ese mismo correo, así que reenviar el enlace no da acceso. Invitar de nuevo al mismo correo anula el enlace anterior. Si el correo no sale, la invitación queda guardada y se puede reenviar.

### 7.6 Acceso de plataforma (`app_platform`)

`app.is_platform_admin()` exige un registro vigente en `platform_admins`. La API exige además sesión con segundo factor.

| Datos | Acceso |
|---|---|
| Negocios, publicaciones, reportes, reseñas | Lectura; estados mediante funciones de moderación |
| Organización aún **no aceptada** | Crear y editar datos comerciales para la carga asistida |
| Organización **aceptada** | Sin edición de contenido; solo estado, límite y programa |
| Solicitudes, destinatarios, cotizaciones e historial | Solo lectura, sin datos privados |
| Datos legales | `read_legal_info(organización, motivo)` |
| Dirección y teléfono de una solicitud | `read_request_private(solicitud, motivo)`, solo en `DISPUTED` |
| Fotos de una solicitud | `authorize_request_media(archivo, motivo)`, solo en `DISPUTED` |
| Contraseñas, sesiones y secretos | Sin acceso |

**Carga asistida (S3-02):** la plataforma usa las mismas rutas y pantallas del panel, sin membresía y solo con `business.manage`, `listings.edit` e `imports.run`. No publica, no ve datos legales y no administra el equipo. El acceso termina en cuanto existe `owner_accepted_at`, sin que nadie tenga que retirarlo.

Las funciones con motivo guardan la auditoría **en la misma transacción** en que entregan el dato. Los cambios de `platform_admins` se hacen por un procedimiento de mantenimiento, no desde `/admin`.

La matriz completa por tabla está en el [modelo de datos](04-modelo-datos.md#14-matriz-de-acceso-y-rls).

### 7.7 Pruebas obligatorias

Lo cubierto y lo pendiente al cierre del Sprint 1 está en el [informe de aislamiento](pruebas/s1-09-aislamiento.md).

- **Organizaciones:** leer, crear, editar y borrar datos ajenos; sin contexto; membresía revocada; conexión reutilizada.
- **Público:** ningún acceso a tablas; columnas exactas de cada vista.
- **Solicitudes:** cliente, destinatario, competidor, proveedor aceptado, proveedor tras completar y persona con ambos papeles.
- **Archivos:** mismo conjunto de actores antes de generar un enlace.
- **Worker:** tarea ajena, en cola y terminada; intento de leer datos privados.
- **Plataforma:** organización aceptada, administrador revocado, motivo vacío y auditoría creada.
- **Catálogo de PostgreSQL:** falla si hay una tabla privada sin RLS, una función ejecutable por `PUBLIC` o un rol de ejecución con `BYPASSRLS`.

## 8. Archivos

1. La API valida permiso, tipo y tamaño, y entrega una URL firmada de corta duración.
2. El navegador sube el archivo a una zona privada.
3. El worker comprueba el contenido real, limita dimensiones, elimina metadatos EXIF (incluido el GPS) y genera tres tamaños WebP.
4. Las imágenes de publicaciones pasan al espacio público. Las de solicitudes permanecen privadas y se ven con enlaces temporales.
5. Los archivos sin asociar se borran a las 24 horas.

Límites: JPG, PNG o WebP; 10 MB y 25 megapíxeles por imagen (12,5 si es progresiva o entrelazada, por memoria). No se acepta SVG. HEIC se evaluará si los teléfonos de los comercios lo exigen.

**Implementado en S2-06** (`modules/media`), por ahora solo para el logo:

- La firma incluye el tipo y el tamaño. El worker los vuelve a comprobar y nunca lee más de 10 MB.
- El original se borra al terminar, porque conserva los metadatos. Solo quedan los tres tamaños.
- Los tamaños se publican con un nombre que no se puede adivinar, aunque el negocio esté en borrador. La dirección solo la ve su organización hasta que el negocio se publique.
- La limpieza revisa cada hora los archivos que nadie usa desde hace 24 horas, también el logo reemplazado.
- **Memoria:** procesar la imagen más pesada admitida lleva la API con el worker incluido a unos 165 MB de sus 256 MB. Sin los valores `MALLOC_*` del `Dockerfile`, varias seguidas agotaban la memoria.
- **Local:** VersityGW en `compose.yaml`, con la misma API S3. Sin las variables `S3_*` la API arranca, pero subir imágenes responde 503.

## 9. Mapas y geolocalización

Precios públicos consultados el 21 de diciembre de 2026, en USD:

| | Google Maps | Mapbox |
|---|---:|---:|
| Cargas de mapa web gratis al mes | 10.000 | 50.000 |
| Siguiente bloque, por 1.000 | $7,00 | $5,00 |
| Geocodificación gratis al mes | 10.000 | 100.000 (temporal) |
| Geocodificación adicional, por 1.000 | $5,00 | $0,75 (temporal) |
| Resultado almacenable, por 1.000 | Revisar condiciones | $5,00, sin nivel gratuito |
| **Costo con 30.000 cargas** | **$140** | **$0** |
| **Costo con 100.000 cargas** | **$630** | **$250** |

Fuentes: [Google Maps Platform](https://developers.google.com/maps/billing-and-pricing/pricing) y [Mapbox](https://www.mapbox.com/pricing/).

**Recomendación: Mapbox**, condicionado a probar 20 direcciones y barrios reales de Neiva en el Sprint 1. El componente de mapa quedará aislado para poder reemplazarlo.

**Estado (22-12-2026):** aprobado de forma provisional con 3 de 20 lugares probados, todos correctos ([informe S1-07](pruebas/s1-07-mapbox-neiva.md)). El mapa vive en `apps/web/src/components/map` con interfaz propia (`LocationPicker` y `PointsMap`); solo `components/map/mapbox/` importa Mapbox GL.

- La distancia es hasta la sede pública más cercana. **No indica existencias en esa sede:** precio y disponibilidad son generales por negocio.
- El negocio ubica su punto manualmente: el MVP **no necesita geocodificación**.
- «Cómo llegar» abre un enlace externo a la aplicación de mapas. Solo aparece en sedes públicas: es el único caso en que la API pública entrega el punto.
- Coordenadas en `geography(Point, 4326)` con índice GiST. Como cada negocio cuenta por su sede más cercana, se mide a todas las sedes visibles de la ciudad con `ST_Distance`; con miles de sedes convendría filtrar antes con `ST_DWithin` y el índice.
- Si el usuario niega la ubicación, se usa el centro del barrio elegido. La ubicación exacta no se guarda en la analítica: solo se registra que se buscó cerca.
- **Ubicación del visitante (S4-01):** se redondea a tres decimales (unos 100 m) en su navegador y viaja en una cookie de 30 minutos que solo recibe `/buscar`. Nunca va en la dirección, que queda en historiales y enlaces compartidos.
- **Un radio de cobertura no se compara con el punto.** Un servicio que atiende por radio aparece igual desde cualquier lugar de la ciudad, con «Pregunta si llega hasta tu zona». Con GPS, una cobertura por barrios recibe el mismo texto, porque no hay límites de barrios para saber en cuál está la persona.
- **Barrio sin centro:** se muestran los negocios que están o atienden allí, sin distancias y con un aviso. Tienen centro 88 de los 225, tomados de OpenStreetMap ([lista](pruebas/s4-01-centros-barrios.md)). **No se marcan sobre el mapa:** los términos de Mapbox prohíben extraer datos de él.

## 10. Búsqueda

**Índice:** `listing_search_documents` contiene una fila por publicación, preparada por el worker.

1. **Normalizar:** minúsculas, sin tildes, espacios y símbolos uniformes, y singular de los plurales en -as y -os. Una medida (`1/2`, `2,5`) es una sola palabra.
2. **Expandir:** aplicar sinónimos exactos o muy parecidos, por ejemplo `cuchiya` ≈ `cuchilla` → `aspa`.
3. **Consultar:** texto completo en español con pesos (título A; marca, referencia y categoría B; descripción C), más `pg_trgm` para errores. El parecido se mide sobre cómo suena la palabra (`ll`=`y`, `b`=`v`, `s`=`c`=`z`), y solo si la palabra exacta tiene menos de 3 resultados; nunca con números ni palabras de menos de 4 letras. Deben coincidir al menos el 60 % de las palabras. Las referencias técnicas usan además una configuración sin raíces de palabras.
4. **Filtrar:** contra las vistas públicas, así una suspensión se aplica de inmediato.
5. **Ordenar:** palabras encontradas, relevancia textual, disponibilidad general confirmada por el negocio, distancia y calidad de la ficha. Los pesos se ajustan con un conjunto de unas 50 consultas reales. Se guardan en `apps/api/test/search-queries.ts`.

**Reindexación (S3-04):** guardar una publicación publicada crea `search.reindex-listing` en la misma transacción. La función SQL de la tarea prepara el texto; el worker no lee publicaciones ni el índice. Un índice atrasado solo afecta el texto: precio, disponibilidad y visibilidad se leen siempre de las vistas públicas.

**Medición (S3-04):** con 10.000 publicaciones ficticias en un equipo local, p95 de 236 ms en la API con 5 búsquedas a la vez. Falta medir en staging. **Con cercanía (S4-01):** 10.000 publicaciones y 1.000 sedes, p95 de 293 ms; puntos del mapa, 90 ms. Los pesos son provisionales hasta reunir las consultas reales.

**Barrio:** cuentan los negocios que muestran estar allí o que declaran atender el barrio o la ciudad. Un radio de cobertura no cuenta, porque ayudaría a ubicar su centro.

Los sinónimos se aplican al buscar, no al indexar: se corrigen desde `/admin` sin reconstruir el índice.

**No se mostrará compatibilidad** de repuestos salvo que el comercio la haya escrito.

**Cuándo reconsiderar Meilisearch:** p95 superior a 500 ms tras optimizar, o relevancia insuficiente en el conjunto de consultas.

## 11. Importación masiva

- CSV y XLSX procesados por el worker; la API solo recibe el archivo.
- CSV con `csv-parse`. XLSX con un lector propio y mínimo sobre `fflate` (descomprimir) y `saxes` (XML): se descartó `read-excel-file` porque no documenta un límite de tamaño descomprimido. **No usar `xlsx` desde npm:** sus correcciones de [contaminación de prototipos](https://nvd.nist.gov/vuln/detail/cve-2023-30533) y [denegación de servicio](https://nvd.nist.gov/vuln/detail/CVE-2024-22363) no se publicaron en ese registro.
- Límites: 5 MB, 2.000 filas, 30 columnas, 25 MB descomprimidos, 8 millones de caracteres en total y 5 minutos por tarea. No se ejecutan fórmulas ni macros: de una fórmula se toma su último resultado guardado. El formato sale del contenido, no del nombre.
- La lectura va por partes y corta en cuanto algo crece sin fin: etiquetas anidadas, textos o etiquetas de más de 1 MB, filas interminables. Así un archivo hostil termina con su motivo sin agotar la memoria ni detener el proceso, que en staging comparten la API y el worker (S4-07).
- Solo productos. La plantilla trae `codigo`, `nombre`, `descripcion`, `categoria`, `marca`, `referencia`, `tipo_precio`, `precio`, `unidad` y `disponibilidad`; la de Excel añade listas desplegables y una hoja con instrucciones y categorías. Se aceptan pocos títulos parecidos, sin adivinar los ambiguos. Hace falta `nombre` o `codigo`; un producto nuevo exige nombre y categoría.
- Las columnas no reconocidas se muestran por su título y no se guardan sus datos: pueden ser costos o proveedores. El archivo se borra del almacenamiento al terminar de leerlo.
- Detectar separador `,` o `;` y codificación UTF-8 o Windows-1252, comunes en Excel en español.
- Validar primero e importar después, por bloques de 100 filas.
- Una sola importación en ejecución por negocio.

### Idempotencia

Hay dos problemas distintos: **reintentar** la misma importación y **volver a subir** productos.

| Situación | Fila con código | Fila sin código |
|---|---|---|
| Identidad | `(business_id, external_ref)` | Ninguna estable |
| Reintento del worker | Repite la misma actualización | Cada bloque crea la publicación y marca su fila en la misma transacción: nunca se crea dos veces |
| Producto sin coincidencias | Crea | Crea |
| Ya existe | **Actualiza** los campos informados | **Nunca actualiza**; se omite por defecto |
| Repetida en el archivo | Ambas inválidas | Se crea la primera y se omiten las demás |

- El código se guarda como texto, sin espacios en los extremos y sin distinguir mayúsculas. `00123` y `123` son distintos; si Excel entregó un número, se advierte que pudo perder ceros.
- Una celda vacía no borra el valor existente. Actualizar no cambia el estado de la publicación; una archivada se omite con aviso.
- Para detectar repetidos se calcula `content_fingerprint` con título, marca, referencia y unidad normalizados. No incluye precio ni disponibilidad, porque cambian.
- La huella **solo detecta posibles duplicados; no es identidad**. Dos productos distintos podrían coincidir y uno renombrado parecería nuevo.
- El usuario elige `SKIP_DUPLICATES` (predeterminado) o `CREATE_ALL`. Con la segunda, subir de nuevo el archivo sí puede duplicar y se advierte antes de confirmar.
- Si se añade un código a un producto cargado antes sin él, la coincidencia se trata como posible duplicado: por defecto se omite y se pide poner el código en la publicación existente. No se vinculan automáticamente.

- Los errores exportados neutralizan celdas que empiezan por `=`, `+`, `-` o `@`.
- La importación se ejecuta con los permisos de quien confirmó, comprobados en cada bloque. Si los perdió o el negocio se archivó, se detiene y conserva lo ya importado.

## 12. Tareas asíncronas

La tarea se inserta en la **misma transacción** que el cambio de negocio. El worker toma filas con `FOR UPDATE SKIP LOCKED`.

- Entrega «al menos una vez»: cada proceso debe ser idempotente mediante `idempotency_key` o claves naturales.
- Reintentos a 1, 5, 30 y 120 minutos; luego estado `DEAD` y aviso.
- Una tarea `RUNNING` sin señal durante 10 minutos vuelve a la cola y cuenta como intento fallido. La señal es el momento en que se tomó: cada tarea tiene un máximo de 5 minutos. Si alguna necesita más, habrá que añadir una señal periódica.
- Cada fallo se guarda en `job_failures`, sin datos personales: de un error imprevisto solo se guarda el código.
- Un error permanente, como un archivo dañado, pasa a `DEAD` sin reintentos.
- Tareas periódicas: vencimientos, resumen diario, limpieza y retención. Se añaden con la primera que haga falta.
- **Implementado en S2-05:** se procesa una tarea a la vez. El aviso de una tarea `DEAD` es por ahora un registro de error («Tarea sin más reintentos»); la alerta se conecta con el monitoreo (§14).
- **Dónde corre:** dentro de la API en desarrollo y staging (`WORKER_IN_API`); en producción, como proceso aparte (`dist/worker.js`) que solo recibe `DATABASE_URL_WORKER`. Mientras vaya dentro de la API, un fallo grave en una tarea también la afecta.

## 13. Analítica

Eventos en tablas propias. **No se incorpora PostHog** en el MVP: los indicadores aprobados se obtienen con SQL.

- La visita se representa con un hash que cambia a diario; permite descartar repeticiones, no seguir personas. Su clave se deriva de `AUTH_ENCRYPTION_KEY` (HKDF), sin otro secreto por ambiente.
- Antes de guardar una búsqueda se eliminan correos y números de siete cifras o más (teléfonos y cédulas). Si se quitó algo, el texto no llega a la lista de búsquedas sin resultados.
- La web registra búsquedas, vistas y contactos desde el navegador, después de mostrar la página: sin JavaScript no se cuentan.
- Se guarda barrio, no coordenadas. No se guarda IP ni usuario.
- Retención propuesta: 90 días de detalle y totales diarios sin límite. El worker borra el detalle cada día (`app.purge_analytics`, S4-05). **Los totales diarios llegan con S4-12:** deben existir antes de los 90 días de uso real, o se pierde ese historial.
- Se excluyen robots conocidos y miembros del propio negocio.

## 14. Logging y monitoreo

- JSON estructurado con `requestId`, ruta, duración, organización y código de error. Nunca contraseñas, cookies, documentos, teléfonos ni contenido de solicitudes.
- `/health/live` y `/health/ready` para la plataforma.
- Alertas mínimas: caída, errores 5xx, tareas `DEAD`, cola atrasada y espacio de la base de datos.
- La herramienta de seguimiento de errores se decidirá antes de producción tras comparar costos.

## 15. Seguridad

| Amenaza | Control |
|---|---|
| Acceso a datos ajenos | Permisos en API, RLS, claves compuestas y pruebas |
| Fuerza bruta | Límite por IP y cuenta, con respuestas uniformes |
| Inyección SQL | Consultas parametrizadas y roles limitados |
| XSS | Texto plano en contenidos, CSP y sin HTML de usuarios |
| Archivos maliciosos | Validación, reprocesamiento y worker separado |
| Extracción masiva o eventos falsos | Límite de uso y tamaño máximo de página |
| Exposición de secretos | Variables por ambiente, escaneo en CI y rotación |
| Abuso administrativo | Segundo factor y auditoría inmutable |

El límite de uso vive en memoria mientras exista una sola instancia de API. Antes de añadir otra deberá moverse a PostgreSQL u otro almacén compartido.

## 16. Testing

| Nivel | Qué cubre |
|---|---|
| Unitario | Reglas, precios, normalización y transiciones |
| Integración con PostgreSQL real | RLS, búsqueda, importación, concurrencia y migraciones |
| E2E con Playwright | Registro, publicar, buscar y contactar, importar, solicitar y cotizar |
| Seguridad | Acceso cruzado por cada endpoint privado |

No habrá una meta global de cobertura: la prioridad son permisos, dinero expresado, estados e importación.

## 17. Despliegue y ambientes

| | Desarrollo | Staging | Producción |
|---|---|---|---|
| Servicios | Local; PostgreSQL en Docker | Web + API con worker incluido | Web, API y worker separados |
| Datos | Ficticios | Ficticios; nunca copias de producción | Reales |
| Archivos | S3 local o carpeta de pruebas | Bucket propio | Bucket propio |
| Correo | Captura local | Solo destinatarios permitidos | Real |
| Despliegue | Manual | Automático desde `main` | Con aprobación manual |

**Recomendación:** [Render](https://render.com/pricing) para procesos y PostgreSQL ([admite PostGIS](https://render.com/docs/postgresql-extensions)) y Cloudflare R2 para archivos. Alternativas: Neon o Supabase para la base de datos. Se prefiere tener procesos y datos en un solo proveedor y red privada.

**Staging (D-03, diciembre de 2026):** web en Vercel y API con PostgreSQL en un VPS con Dokploy; el detalle está en [deploy/staging](../deploy/staging/README.md). Como la web y la API van en servidores distintos, la web reenvía `/api` con la IP del visitante y un secreto compartido para que los límites por IP sigan funcionando.

- Migraciones antes de publicar la versión nueva, compatibles con la anterior.
- Recuperación a un punto en el tiempo del proveedor y copia lógica semanal cifrada fuera de él.
- Restauración ensayada antes del lanzamiento.
- Costos en el [documento 08](08-riesgos-y-decisiones.md#7-costos-recurrentes).

## 18. Cuándo añadir infraestructura

| Componente | Señal que lo justifica |
|---|---|
| Redis | Varias instancias de API o caché con beneficio medido |
| Meilisearch | Búsqueda lenta o poco relevante tras optimizar |
| WebSockets | Pedidos en vivo; hasta entonces basta con actualizar la página o consultar periódicamente |
| Servicio separado | Un módulo con escala o equipo realmente distinto |
