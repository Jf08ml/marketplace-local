# 04. Modelo de datos

**Estado:** aprobado por el fundador el 21 de diciembre de 2026 · PostgreSQL + PostGIS

## 1. Convenciones

- **PK:** `id uuid` (UUIDv7 generado por la aplicación), salvo indicación contraria.
- **Auditoría básica:** todas las tablas tienen `created_at timestamptz NOT NULL`. Las editables tienen también `updated_at`. Las marcadas con **[A]** añaden `created_by` y `updated_by` → `users`, nulos si actuó el sistema.
- **Obligatoriedad:** los campos son `NOT NULL`, salvo los marcados con `?`.
- **Tenant:** las tablas marcadas con **[T]** tienen `organization_id uuid` y RLS. Sus relaciones usan FK compuestas `(organization_id, padre_id)`; cada tabla padre tiene `UNIQUE (organization_id, id)`.
- **Estados:** `text` con `CHECK`. Son más fáciles de ampliar que un `enum`.
- **Dinero:** `numeric(14,2)` y `currency char(3)`, inicialmente `COP`.
- **Fechas:** UTC en base de datos; se muestran en `America/Bogota`.
- **Borrado:** se archiva. El borrado definitivo se reserva a eliminación de datos personales, eventos vencidos y archivos huérfanos.
- **FK:** `ON DELETE RESTRICT` por defecto; `CASCADE` solo en detalles sin vida propia, como imágenes de una publicación.

## 2. `organizations` frente a `businesses`

| | `organizations` | `businesses` |
|---|---|---|
| Qué es | Entidad propietaria y administrativa | Presencia comercial en el marketplace |
| La ve el público | No | Sí, cuando está activa |
| Contiene | Datos legales, miembros, límites y futuro plan | Nombre comercial, logo, categorías, WhatsApp y reputación |
| Función técnica | **Frontera de aislamiento** | Agrupa sucursales y publicaciones |

Ejemplo: «Inversiones Pérez S.A.S.» (organización) puede tener «Ferretería El Tornillo» y «Repuestos Pérez» (negocios). La primera puede tener dos sucursales. Un técnico tiene una organización `INDIVIDUAL` y un negocio con su nombre comercial.

## 3. Diagramas

### 3.1 Identidad, organizaciones y territorio

```mermaid
erDiagram
  users ||--|| user_profiles : tiene
  users ||--o{ sessions : abre
  users ||--o{ user_consents : otorga
  users ||--o{ memberships : participa
  organizations ||--o{ memberships : incluye
  organizations ||--|| organization_legal_info : identifica
  organizations ||--o{ membership_invitations : invita
  roles ||--o{ memberships : asigna
  roles ||--o{ role_permissions : agrupa
  permissions ||--o{ role_permissions : compone
  users ||--o| platform_admins : puede_ser
  organizations ||--o{ businesses : posee
  businesses ||--o{ branches : opera
  businesses ||--o{ business_locations : ubica
  branches ||--o| business_locations : tiene
  businesses ||--o{ service_coverage_areas : cubre
  countries ||--o{ departments : contiene
  departments ||--o{ cities : contiene
  cities ||--o{ neighborhoods : contiene
  cities ||--o{ business_locations : situa
  neighborhoods |o--o{ business_locations : situa
```

### 3.2 Catálogo e importación

```mermaid
erDiagram
  categories |o--o{ categories : subcategoria
  businesses }o--o{ categories : business_categories
  businesses ||--o{ listings : publica
  categories ||--o{ listings : clasifica
  products |o--o{ listings : vinculo_opcional
  products ||--o{ product_attributes : describe
  listings ||--o{ product_offers : ofrece
  listings ||--o| service_offers : ofrece
  listings ||--o{ listing_images : muestra
  media_assets ||--o{ listing_images : usa
  listings ||--o| listing_search_documents : indexa
  businesses ||--o{ import_jobs : importa
  import_jobs ||--o{ import_job_rows : contiene
  import_job_rows ||--o{ import_errors : reporta
  import_job_rows }o--o| listings : genera
```

### 3.3 Servicios y confianza

```mermaid
erDiagram
  businesses ||--o| service_profiles : describe
  service_profiles ||--o{ service_profile_types : ofrece
  service_types ||--o{ service_profile_types : clasifica
  users ||--o{ service_requests : solicita
  service_types ||--o{ service_requests : clasifica
  service_requests ||--|| service_request_private_details : protege
  service_requests ||--o{ service_request_attachments : adjunta
  service_requests ||--o{ service_request_recipients : llega_a
  businesses ||--o{ service_request_recipients : recibe
  service_request_recipients ||--o{ service_quotes : responde
  service_quotes ||--|{ service_quote_items : detalla
  service_requests ||--o{ service_request_status_history : registra
  service_requests ||--o| reviews : habilita
  businesses ||--o{ reviews : recibe
  businesses ||--o{ business_verifications : solicita
  reports |o--o{ moderation_actions : origina
```

### 3.4 Analítica

```mermaid
erDiagram
  listings ||--o{ listing_views : recibe
  businesses ||--o{ business_profile_views : recibe
  businesses ||--o{ contact_events : recibe
  listings |o--o{ contact_events : origina
  users ||--o{ listing_favorites : guarda
  listings ||--o{ listing_favorites : guardada
  businesses ||--o{ business_daily_metrics : resume
```

## 4. Identidad y organizaciones

**`users`** — cuenta de acceso

| Campo | Tipo | Reglas |
|---|---|---|
| email | text | `UNIQUE (lower(email))` |
| email_verified_at | timestamptz? | |
| status | text | `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `DELETED` |
| last_login_at, deleted_at | timestamptz? | Al eliminar, el correo se reemplaza por un valor anónimo |

**Tablas de autenticación** (`app_auth` únicamente)

| Tabla | Campos | Reglas |
|---|---|---|
| `auth_accounts` | user_id FK, provider text, provider_account_id text, password_hash text? | `UNIQUE (provider, provider_account_id)` |
| `sessions` | user_id FK, token_hash text, expires_at, revoked_at?, two_factor_verified_at?, user_agent text? | `UNIQUE (token_hash)`; índice `(user_id, expires_at)` |
| `verification_tokens` | user_id FK, purpose text, token_hash text, expires_at, used_at? | `UNIQUE (token_hash)`; un solo uso |
| `two_factor_credentials` | user_id PK FK, secret_encrypted text, backup_codes_hash text[], last_used_step bigint?, enabled_at? | Solo administradores de plataforma |

Implementadas en el Sprint 1 (migraciones `0003` y `0004`). `provider` admite por ahora solo `PASSWORD`. Los cambios de estado de la cuenta pasan por `app.activate_user()`.

**`user_profiles`** — PK `user_id` → users

| Campo | Tipo | Reglas |
|---|---|---|
| full_name | text | 2–120 caracteres |
| phone | text? | Formato E.164; no se publica |
| default_neighborhood_id | uuid? FK | |

**`user_consents`** — prueba del consentimiento, solo inserción

| Campo | Tipo | Reglas |
|---|---|---|
| user_id | uuid FK | |
| document_type | text | `TERMS`, `PRIVACY`, `MARKETING` |
| document_version | text | |
| action | text | `ACCEPTED`, `REVOKED` |
| source | text | Pantalla de origen |

Índice: `(user_id, document_type, created_at DESC)`.

**`organizations`** [A]

| Campo | Tipo | Reglas |
|---|---|---|
| name | text | Nombre interno |
| type | text | `COMPANY`, `INDIVIDUAL` |
| status | text | `ACTIVE`, `SUSPENDED`, `CLOSED` |
| listing_limit | integer | `>= 0`; solo lo cambia la plataforma |
| owner_accepted_at | timestamptz? | Obligatorio para publicar. Desde esa fecha la plataforma no puede editar su contenido |
| program_code | text? | `FOUNDER` o nulo |
| program_started_at, program_ends_at | timestamptz? | Obligatorias si hay programa; fin posterior al inicio |

`listing_limit` es 10 por defecto y 200 en `FOUNDER`, sumando todos los negocios. El cambio al terminar es manual.

**`organization_legal_info`** — PK `organization_id`; visible para el propietario y la plataforma

| Campo | Tipo | Reglas |
|---|---|---|
| legal_name | text | Nombre o razón social |
| document_type | text | `NIT`, `CC`, `CE`, `PPT`, `PASSPORT` |
| document_number | text | `UNIQUE (document_type, document_number)` |
| notification_address | text | Dirección física de notificaciones |
| notification_city_id | uuid FK | |
| phone | text | E.164 |

Estos campos cubren el registro mínimo que exige el artículo 53 de la Ley 1480.

Implementada en S2-01 y completada con la ciudad en S2-02. El número se guarda sin puntos, espacios ni guiones, y el NIT sin dígito de verificación. Si alguien escribe ese dígito sin guion no se puede distinguir del número, así que la pantalla debe pedirlo aparte.

**`roles`, `permissions`, `role_permissions`** — catálogos del sistema

| Tabla | Campos | Reglas |
|---|---|---|
| `roles` | code text, name text | `UNIQUE (code)`: `OWNER`, `ADMIN`, `EMPLOYEE` |
| `permissions` | code text, description text | `UNIQUE (code)`: los de la [matriz del PRD](02-prd-mvp.md#matriz-de-permisos) |
| `role_permissions` | role_id FK, permission_id FK | PK compuesta |

El MVP no permite roles personalizados.

**`memberships`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| user_id | uuid FK | `UNIQUE (organization_id, user_id)` |
| role_id | uuid FK | |
| status | text | `ACTIVE`, `SUSPENDED`, `REVOKED` |

Índice: `(user_id, status)`. Toda organización aceptada conserva al menos un `OWNER` activo; se comprueba en transacción.

**`membership_invitations`** [T]: email text, role_id FK, token_hash text `UNIQUE`, status (`PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED`), expires_at, invited_by FK. Único `(organization_id, lower(email))` cuando está `PENDING`.

Implementada en S2-12 (migraciones `0020` y `0021`). El panel solo lee, sin `token_hash` y con `members.manage`; los cambios pasan por `invite_member`, `revoke_invitation`, `accept_invitation` y `leave_organization`. Una vencida sigue `PENDING` hasta que se reenvía, pero ya no se puede aceptar. Al retirar a quien invitó o cambiar su rol se anulan sus invitaciones pendientes. Quien fue retirado y vuelve recupera su fila de `memberships` con el rol nuevo. Falta definir cuánto se conservan los correos de quienes no aceptaron.

**`platform_admins`**: PK `user_id` → users, granted_by FK?, revoked_at?.

**`businesses`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| name | text | 2–120 |
| slug | text | `UNIQUE` |
| description | text? | Hasta 2.000 caracteres |
| logo_media_id | uuid? FK | |
| whatsapp_phone, public_phone | text? | E.164; WhatsApp obligatorio para publicar |
| status | text | `DRAFT`, `PENDING_VERIFICATION`, `ACTIVE`, `REJECTED`, `SUSPENDED`, `ARCHIVED` |
| status_reason | text? | Motivo de la suspensión; el negocio lo ve (S4-06) |
| verified_at | timestamptz? | |
| rating_average | numeric(3,2)? | Derivado de reseñas |
| rating_count | integer | Por defecto 0 |

Índices: `(organization_id, status)`; parcial `(id) WHERE status = 'ACTIVE'`.

**`business_categories`** [T]: business_id, category_id, is_primary boolean. PK `(business_id, category_id)`; una sola principal mediante índice parcial.

**`branches`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | FK compuesta |
| name | text | `UNIQUE (business_id, name)` |
| phone, whatsapp_phone | text? | Sustituyen a los del negocio |
| opening_hours | jsonb? | Horario por día, validado por esquema |
| is_primary | boolean | Una por negocio, índice parcial |
| status | text | `ACTIVE`, `INACTIVE` |

`opening_hours` guarda hasta tres franjas por día (`mon` a `sun`) en hora local. Un día ausente es cerrado; el campo nulo es «sin informar». Una franja que pasa de medianoche se divide en dos días. Una sucursal no se borra: se marca `INACTIVE` y deja de ser pública.

Implementadas en S2-03 (migraciones `0011` y `0012`). `logo_media_id` llegó con S2-06. `verified_at` llegó con S3-02. Faltan los promedios de reseñas, que se añadirán con esa función. El `slug` sale del nombre al crear el negocio y no cambia al renombrarlo.

## 5. Territorios y cobertura

| Tabla | Campos | Reglas |
|---|---|---|
| `countries` | code char(2), name | `UNIQUE (code)` |
| `departments` | country_id FK, code text, name | `UNIQUE (country_id, code)` |
| `cities` | department_id FK, code text, name, slug, center geography(Point,4326), is_active | `UNIQUE (department_id, code)`, `UNIQUE (slug)` |
| `neighborhoods` | city_id FK, name, slug, zone text?, center geography(Point,4326)?, boundary geography(MultiPolygon,4326)?, source text | `UNIQUE (city_id, slug)`; GiST en center y boundary |

`source` registra el origen del dato. Los límites de barrios son opcionales hasta conseguir una fuente confiable.

Implementadas en S2-02 (migraciones `0007` a `0010`), sin la columna `boundary`, que se añadirá si aparece esa fuente. `cities` contiene los 1.122 municipios y áreas del DANE para las direcciones de notificación; solo Neiva tiene `is_active`. Fuentes en [fuentes de datos](fuentes-de-datos.md).

**`business_locations`** [T] — separa la **sucursal** (unidad que atiende) de la **ubicación** (lugar físico)

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | |
| branch_id | uuid? FK | `UNIQUE`; nulo para la base privada de un técnico |
| city_id | uuid FK | |
| neighborhood_id | uuid? FK | Debe pertenecer a la ciudad |
| address, address_notes | text? | Dirección obligatoria si es `PUBLIC` |
| position | geography(Point,4326)? | Obligatoria si es `PUBLIC` |
| visibility | text | `PUBLIC`, `APPROXIMATE`, `HIDDEN` |

Índice: GiST `(position)`. La vista pública solo entrega la posición exacta si es `PUBLIC`. Implementada en S2-03: `HIDDEN` por defecto, `APPROXIMATE` exige barrio y la base privada nunca es `PUBLIC`. **Mientras los barrios no tengan centro, una ubicación aproximada sale sin punto, solo con el barrio.** Solo se aceptan ciudades con `is_active`. El panel guarda lo mínimo: con `APPROXIMATE` solo envía el barrio y con `HIDDEN` solo la ciudad, así que ocultar una ubicación borra la dirección y el punto anteriores.

**`service_coverage_areas`** [T]

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | |
| area_type | text | `CITY`, `NEIGHBORHOOD`, `RADIUS` |
| city_id | uuid FK | |
| neighborhood_id | uuid? FK | Obligatorio solo en `NEIGHBORHOOD` |
| center | geography(Point,4326)? | Obligatorio solo en `RADIUS`; no se publica |
| radius_m | integer? | 500–50.000; solo en `RADIUS` |

`CHECK` según `area_type`. Índices: GiST `(center)` y `(city_id, neighborhood_id)`. Implementada en S2-04: la API guarda la cobertura completa y de un solo tipo a la vez (ciudad, barrios o radio). La vista pública de un radio solo entrega la ciudad: ni el centro ni la distancia. **La búsqueda de S4-01 tampoco debe revelarlos:** responder «cubre o no» a muchos puntos cercanos permitiría deducir el centro. Desde S4-01 un radio aparece igual para cualquier punto de la ciudad. La vista `pub.neighborhoods` incluye el centro del barrio, que ya era público en las ubicaciones aproximadas.

## 6. Archivos

**`media_assets`** [A]

| Campo | Tipo | Reglas |
|---|---|---|
| organization_id | uuid? FK | Nulo si pertenece a un consumidor |
| owner_user_id | uuid FK | Quien lo subió |
| purpose | text | `BUSINESS_LOGO`, `LISTING_IMAGE`, `REQUEST_ATTACHMENT`, `IMPORT_FILE` |
| status | text | `PENDING_UPLOAD`, `PROCESSING`, `READY`, `REJECTED` |
| storage_key | text | `UNIQUE`; generado, nunca el nombre original |
| original_filename | text | |
| mime_type | text? | Detectado del contenido |
| size_bytes, width, height | integer? | |
| variants | jsonb? | Claves de tamaños generados |
| visibility | text | `PUBLIC`, `PRIVATE` |

RLS: organización activa o usuario dueño.

Implementada en S2-06 (migraciones `0018` y `0019`), con `BUSINESS_LOGO`; `LISTING_IMAGE` llegó con S3-01 (`0023`). El panel no escribe en la tabla: usa `create_media`, `enqueue_media` y `set_business_logo`. El worker solo cierra el archivo de su tarea y limpia con `take_expired_media` y `forget_media`.

## 7. Catálogo y publicaciones

| Concepto | Tabla | Ejemplo |
|---|---|---|
| Producto común | `products` | Aspa Samurai 18" |
| Publicación | `listings` | «Aspa para ventilador» de Ferretería A |
| Oferta | `product_offers` | $18.000, a confirmar |
| Inventario | `inventory` (futuro) | 3 unidades en la sede Centro |

Una publicación funciona sin producto común ni inventario.

**`categories`** — incluye las subcategorías

| Campo | Tipo | Reglas |
|---|---|---|
| parent_id | uuid? FK | Nulo = categoría; con valor = **subcategoría** |
| name, slug | text | `UNIQUE (slug)`; nombre único por padre |
| vertical | text | `HARDWARE`, `HOME_SERVICES`, `TECH_REPAIR`, `FUTURE` |
| allowed_listing_types | text[] | |
| is_active | boolean | |
| sort_order | integer | |

Las subcategorías comparten tabla porque tienen los mismos campos. Un trigger impide más de dos niveles. Si se desea separarlas en consultas, basta una vista `subcategories`. Las categorías cargadas en S2-02 son **provisionales** hasta las entrevistas.

**`products`** — catálogo común opcional, administrado por la plataforma

| Campo | Tipo | Reglas |
|---|---|---|
| category_id | uuid FK | |
| name | text | |
| brand, model_reference | text? | |
| gtin | text? | `UNIQUE` cuando existe |
| status | text | `ACTIVE`, `MERGED`, `ARCHIVED` |
| merged_into_id | uuid? FK | Obligatorio si es `MERGED` |

**`product_attributes`**: product_id FK, key text, value text, unit text?. `UNIQUE (product_id, key)`.

**`listings`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | FK compuesta |
| listing_type | text | `PRODUCT`, `SERVICE`. Futuro: `RENTAL`, `PROPERTY`, `CLASSIFIED` |
| category_id | uuid FK | Activa y compatible con el tipo |
| product_id | uuid? FK | Solo si es `PRODUCT` |
| external_ref | text? | Código del comercio. Índice único `(business_id, upper(btrim(external_ref)))` si existe |
| title | text | 5–140 |
| slug | text | `UNIQUE` |
| description | text? | Hasta 5.000 |
| brand, model_reference | text? | |
| attributes | jsonb | Atributos sencillos, `{}` por defecto |
| status | text | `DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `PAUSED`, `REJECTED`, `SUSPENDED`, `ARCHIVED` |
| status_reason | text? | |
| published_at | timestamptz? | |
| last_confirmed_at | timestamptz? | Última vez que el negocio confirmó los datos |

Índices: `(organization_id, status, updated_at DESC)`, `(business_id, status)`, `(category_id) WHERE status = 'PUBLISHED'`, `(product_id) WHERE product_id IS NOT NULL`.

**`listing_images`** [T]: listing_id FK (CASCADE), media_id FK, position smallint, alt_text text?. `UNIQUE (listing_id, position)`; máximo 8. La posición 0 es la portada.

**`product_offers`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| listing_id | uuid FK | Tipo `PRODUCT` |
| branch_id | uuid? FK | Reservado. `CHECK (branch_id IS NULL)` durante el MVP |
| price_type | text | `FIXED`, `FROM`, `ON_REQUEST` |
| price_amount | numeric(14,2)? | `> 0`; nulo solo en `ON_REQUEST` |
| currency | char(3) | `COP` |
| unit | text | `UNIT`, `METER`, `KG`, `BOX`, `PACK`, `OTHER` |
| availability | text | `IN_STOCK`, `ON_REQUEST`, `OUT_OF_STOCK`, `UNKNOWN`. General del negocio |
| availability_confirmed_at | timestamptz? | Se muestra al público |

`UNIQUE NULLS NOT DISTINCT (listing_id, branch_id)`. Índice `(price_amount)`.

**En el MVP hay una sola oferta por publicación.** Su precio y disponibilidad son informados por el negocio en general y no confirman existencias en ninguna sucursal. Habilitar ofertas por sede exigirá retirar el `CHECK` y cambiar la interfaz.

**`service_offers`** [T][A] — PK `listing_id`

| Campo | Tipo | Reglas |
|---|---|---|
| service_type_id | uuid FK | |
| pricing_model | text | `FIXED`, `FROM`, `HOURLY`, `QUOTE` |
| price_amount | numeric(14,2)? | Nulo solo en `QUOTE` |
| visit_fee_amount | numeric(14,2)? | `>= 0`; nulo = no informado |
| currency | char(3) | |

Estas cuatro tablas se implementaron en S3-01 (migraciones `0022` y `0023`). Los precios se aceptan solo en pesos enteros. La categoría de un servicio sale de su tipo de servicio, y el tipo de publicación no cambia después de crearla. Se añadirán con la función que las use: `product_id` (P2), `attributes` y `alt_text`; mientras tanto, el texto alternativo de las fotos es el título.

**`inventory` e `inventory_movements`** — diseñadas, no creadas en el MVP

| Tabla | Campos | Reglas |
|---|---|---|
| `inventory` [T] | listing_id FK, branch_id FK, quantity_on_hand numeric(14,3), quantity_reserved numeric(14,3), reorder_point numeric(14,3)? | `UNIQUE (listing_id, branch_id)`; reservado entre 0 y existencias |
| `inventory_movements` [T] | inventory_id FK, type (`INITIAL`, `PURCHASE`, `SALE`, `RETURN`, `ADJUSTMENT`, `TRANSFER_IN`, `TRANSFER_OUT`), quantity_delta numeric(14,3) `<> 0`, balance_after numeric(14,3), reason text?, reference_type text?, reference_id uuid?, idempotency_key text `UNIQUE`, created_by FK | Solo inserción; índice `(inventory_id, created_at)` |

Cada movimiento y su saldo se escribirán en la misma transacción.

## 8. Búsqueda

**`listing_search_documents`** [T] — PK `listing_id`; escribe el worker

| Campo | Tipo | Reglas |
|---|---|---|
| organization_id | uuid | FK |
| normalized_text | text | Como suena; GIN `gin_trgm_ops` |
| search_vector | tsvector | GIN |
| quality_score | real | Fotos, precio y descripción |
| indexed_at | timestamptz | |

No copia negocio, categoría, ciudad, tipo ni precio (S3-04): se leen de las vistas públicas, así un índice atrasado no filtra con datos viejos y un negocio puede aparecer en varias ciudades. La vigencia tampoco se copia, porque cambia con el paso de los días.

**`search_synonyms`**: term text, expansion text, two_way boolean, created_at, created_by FK?. Único por `(lower(term), lower(expansion))`. Se quitan en vez de desactivarse; la auditoría conserva el cambio. Sin categoría por ahora: se añadirá si un sinónimo real la necesita.

**`search_term_reviews`**: PK normalized_query text, classification (`NO_SUPPLY`, `MISSING_SYNONYM`, `TYPO`, `OUT_OF_SCOPE`, `SPAM`), notes text?, reviewed_by FK, reviewed_at.

## 9. Servicios

**`service_profiles`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | `UNIQUE` |
| headline, bio | text? | |
| years_experience | smallint? | 0–80; declarado por el negocio |
| accepts_requests | boolean | |
| provides_warranty | boolean? | Nulo = no informado |

Sirve tanto a técnicos independientes como a empresas. Implementada en S2-04 (migraciones `0013` a `0015`), con hasta 20 tipos por negocio.

| Tabla | Campos | Reglas |
|---|---|---|
| `service_types` | category_id FK, name, slug, is_active, sort_order | `UNIQUE (slug)` |
| `service_profile_types` [T] | service_profile_id FK, service_type_id FK | PK compuesta; índice inverso |

Los 16 tipos cargados en `0015` son **provisionales**: se confirman con las entrevistas.

**`service_requests`** — pertenece al solicitante

| Campo | Tipo | Reglas |
|---|---|---|
| requester_user_id | uuid FK | |
| service_type_id | uuid FK | |
| title | text | 5–140 |
| description | text | 20–3.000 |
| city_id | uuid FK | |
| neighborhood_id | uuid FK | Visible para proveedores |
| preferred_date | date? | |
| urgency | text | `NORMAL`, `SOON`, `URGENT` |
| distribution | text | `DIRECT`, `MATCHED` |
| status | text | `OPEN`, `QUOTED`, `ACCEPTED`, `IN_PROGRESS`, `AWAITING_CONFIRMATION`, `COMPLETED`, `CANCELLED`, `EXPIRED`, `DISPUTED` |
| accepted_quote_id | uuid? FK | Obligatorio desde `ACCEPTED`; diferible |
| expires_at | timestamptz | |
| completed_at | timestamptz? | |
| completion_method | text? | `CUSTOMER`, `AUTO`, `PLATFORM` |
| cancel_reason | text? | |

Índices: `(requester_user_id, created_at DESC)`, `(status, expires_at)`.

**`service_request_private_details`** — PK `service_request_id`: contact_name text, contact_phone text, address text?, position geography(Point,4326)?. RLS: solicitante o proveedor aceptado.

**`service_request_attachments`**: service_request_id FK, media_id FK, position smallint. `UNIQUE (service_request_id, position)`; máximo 5.

**`service_request_recipients`** [T]

| Campo | Tipo | Reglas |
|---|---|---|
| service_request_id | uuid FK | `UNIQUE (service_request_id, business_id)` |
| business_id | uuid FK | |
| status | text | `NOTIFIED`, `VIEWED`, `QUOTED`, `DECLINED`, `CLOSED` |
| viewed_at, responded_at | timestamptz? | Permiten medir respuesta |
| decline_reason | text? | |

Índice: `(organization_id, status, created_at DESC)`.

**`service_quotes`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| service_request_id | uuid FK | |
| recipient_id | uuid FK | |
| business_id | uuid FK | |
| status | text | `SUBMITTED`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `EXPIRED` |
| subtotal_amount, total_amount | numeric(14,2) | Calculados en servidor |
| currency | char(3) | |
| estimated_start | date? | |
| estimated_duration_hours | numeric(6,2)? | |
| terms, warranty_terms | text? | |
| valid_until | timestamptz | |
| responded_at | timestamptz? | |

Índices únicos parciales: una `ACCEPTED` por solicitud y una `SUBMITTED` por solicitud y negocio. Una cotización enviada no se edita: se retira y se envía otra.

**`service_quote_items`** [T]: quote_id FK (CASCADE), position smallint, kind (`LABOR`, `MATERIAL`, `VISIT`, `OTHER`), description text, quantity numeric(12,3) `> 0`, unit_amount numeric(14,2) `>= 0`, line_amount numeric(14,2). `UNIQUE (quote_id, position)`.

**`service_request_status_history`**: service_request_id FK, from_status text?, to_status text, actor_type (`CUSTOMER`, `BUSINESS`, `PLATFORM`, `SYSTEM`), actor_user_id FK?, reason text?. Solo inserción; índice `(service_request_id, created_at)`.

## 10. Interacciones y analítica

Estas tablas no guardan usuario, IP ni coordenadas, excepto `listing_favorites`, que es una función de la cuenta.

| Tabla | Campos | Índices |
|---|---|---|
| `search_events` | visitor_hash text, query_text text? (depurado), normalized_query text?, filters jsonb, city_id FK, neighborhood_id FK?, results_count smallint (primera página) | `(created_at)`; `(normalized_query, created_at) WHERE results_count = 0` |
| `listing_views` [T] | listing_id FK, business_id FK, visitor_hash, source (`SEARCH`, `CATEGORY`, `BUSINESS`, `LISTING`, `OTHER`, `EXTERNAL`) | `UNIQUE (listing_id, visitor_hash)` |
| `business_profile_views` [T] | business_id FK, visitor_hash, source | `UNIQUE (business_id, visitor_hash)` |
| `contact_events` [T] | business_id FK, branch_id FK?, listing_id FK?, channel (`WHATSAPP`, `PHONE`), visitor_hash | `(business_id, created_at)` |
| `listing_favorites` (P2) | user_id FK, listing_id FK | PK compuesta |
| `business_daily_metrics` [T] | business_id FK, date, profile_views, listing_views, contacts, requests, quotes: integer | PK `(business_id, date)` |

El hash cambia cada día, así que los índices únicos equivalen a una vista diaria por visitante. Los contactos se guardan todos y se descartan repeticiones al calcular métricas. No se guarda qué publicaciones mostró cada búsqueda ni se enlazan con los contactos (S4-05): ningún indicador aprobado lo usa. El origen de la vista ya dice cuáles vienen de la búsqueda.

## 11. Moderación y confianza

**`business_verifications`** [T]

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | Una abierta por negocio, índice parcial |
| status | text | `SUBMITTED`, `IN_REVIEW`, `NEEDS_INFO`, `APPROVED`, `REJECTED` |
| submitted_by, submitted_at | uuid FK, timestamptz | Se renuevan al reenviar |
| reviewed_by | uuid FK? | Nulo hasta que alguien toma la revisión |
| method | text? | `VISIT`, `CALL`, `PUBLIC_REGISTRY`, `DOCUMENT_REVIEW` |
| checklist | jsonb | `IDENTITY`, `CONTACT`, `LOCATION`, `ACTIVITY`. Aprobar exige las dos primeras |
| message_to_business | text? | Obligatorio en `NEEDS_INFO` y `REJECTED` |
| reviewed_at | timestamptz? | |

Se registra **qué se comprobó**, sin guardar copias de cédulas. Implementada en S3-02 (migraciones `0024` y `0025`). La organización ve el estado y el mensaje, no quién revisó ni cómo.

**`reviews`** [T]

| Campo | Tipo | Reglas |
|---|---|---|
| service_request_id | uuid FK | `UNIQUE`. Futuro: `order_id`, con exactamente uno de los dos |
| business_id | uuid FK | El de la cotización aceptada |
| author_user_id | uuid FK | El solicitante, y no miembro de la organización |
| rating | smallint | 1–5 |
| comment | text? | Hasta 2.000 |
| status | text | `PENDING_MODERATION`, `PUBLISHED`, `HIDDEN`, `REJECTED` |
| reply_text, replied_at, replied_by | text?, timestamptz?, uuid? | Respuesta del negocio |

La inserción se realiza mediante una función que comprueba todas las condiciones. Índice `(business_id, status, created_at DESC)`. El negocio puede responder, pero no editar ni ocultar.

**`reports`**: reporter_user_id FK, target_type (`LISTING`, `BUSINESS`, `REVIEW`), target_id uuid, reason (`FALSE_INFO`, `FRAUD`, `PROHIBITED`, `OFFENSIVE`, `DUPLICATE`, `OTHER`), details text?, status (`OPEN`, `IN_REVIEW`, `RESOLVED`, `DISMISSED`), assigned_to FK?, resolved_at?. Un reporte abierto por usuario y objetivo. `REVIEW` se agrega con las reseñas.

**`moderation_actions`**: actor_user_id FK, report_id FK?, target_type, target_id, action (`APPROVE`, `REJECT`, `REQUEST_INFO`, `SUSPEND`, `RESTORE`, `HIDE`), reason text, previous_status text, new_status text. Solo inserción; índice `(target_type, target_id, created_at)`.

En S4-06 (migraciones `0033` y `0034`), `moderation_actions` admite también `ORGANIZATION` y `HIDE` espera a las reseñas. La plataforma no puede leer `reporter_user_id`.

`target_id` no puede tener FK por apuntar a tres tablas; el servicio comprueba su existencia.

## 12. Importaciones

**`import_jobs`** [T][A]

| Campo | Tipo | Reglas |
|---|---|---|
| business_id | uuid FK | |
| media_id | uuid? FK | Archivo privado, único. Queda nulo cuando se borra su registro |
| file_name | text | Nombre original |
| format | text | `CSV`, `XLSX` |
| status | text | `UPLOADED`, `VALIDATING`, `READY`, `IMPORTING`, `COMPLETED`, `COMPLETED_WITH_ERRORS`, `FAILED`, `CANCELLED` |
| file_sha256 | text | Advierte archivos repetidos |
| column_mapping | jsonb | Título que tenía cada columna reconocida |
| ignored_columns | jsonb | Títulos no reconocidos |
| total_rows, valid_rows, invalid_rows, imported_rows | integer | Por defecto 0 |
| publish_on_import | boolean | Por defecto `false`; solo afecta a publicaciones nuevas |
| unidentified_policy | text | `SKIP_DUPLICATES` (predeterminado) o `CREATE_ALL`. Decide las coincidencias que no se pueden identificar por código |
| failure_code | text? | |
| confirmed_by | uuid? FK | Quien confirmó; la importación usa sus permisos |
| confirmed_at, finished_at | timestamptz? | |

Índice único parcial: una importación `IMPORTING` por negocio.

**`import_job_rows`** [T]: import_job_id FK CASCADE, row_number integer, raw_data jsonb, normalized_data jsonb?, external_ref text?, content_fingerprint text?, status (`PENDING`, `VALID`, `INVALID`, `IMPORTED`, `FAILED`, `SKIPPED`), operation (`CREATE`, `UPDATE`)?, skip_reason (`POSSIBLE_DUPLICATE`, `ARCHIVED_LISTING`)?, listing_id FK?. `UNIQUE (import_job_id, row_number)`. `UPDATE` exige `external_ref`.

**`import_errors`** [T]: import_job_id FK, import_job_row_id FK?, column_name text?, code text, message text, received_value text?. Índice `(import_job_id)`. Sin fila cuando el error es del archivo completo.

La huella (`app.content_fingerprint`) es el SHA-256 de título, marca, referencia y unidad normalizados. No se guarda en `listings`: se calcula al comparar, así no puede quedar desactualizada.

Implementadas en S4-03 (migraciones `0035` y `0036`) y S4-04 (`0037` y `0038`). No se añadió `source_import_row_id` a `listings`: la publicación y el estado de su fila (`listing_id`) se guardan en la misma transacción, y eso basta para no crearla dos veces. El panel solo lee, con `imports.run`; el worker usa únicamente las funciones de su tarea. `app.clean_imports` cancela las vistas previas de más de 7 días, cierra como `FAILED` las que agotaron reintentos y borra filas y errores a los 90 días de terminar.

## 13. Tareas, avisos y auditoría

**`jobs`**

| Campo | Tipo | Reglas |
|---|---|---|
| type | text | |
| organization_id | uuid? FK | Alcance de la tarea; nulo en tareas globales o de consumidor |
| subject_type, subject_id | text?, uuid? | Recurso autorizado, por ejemplo `MEDIA`. Ambos o ninguno |
| payload | jsonb | Identificadores, no datos personales ni tokens |
| status | text | `QUEUED`, `RUNNING`, `SUCCEEDED`, `DEAD`, `CANCELLED` |
| idempotency_key | text? | `UNIQUE` si existe |
| priority | smallint | |
| attempts, max_attempts | smallint | |
| run_at | timestamptz | |
| locked_at, locked_by | timestamptz?, text? | |

`organization_id`, `subject_type` y `subject_id` no cambian después de crear la tarea. Índice parcial: `(priority DESC, run_at) WHERE status = 'QUEUED'`.

| Tabla | Campos | Uso |
|---|---|---|
| `job_failures` | job_id FK, attempt smallint, error_code text, error_message text? | Un registro por fallo; `UNIQUE (job_id, attempt)`. Implementada en S2-05 (migraciones `0016` y `0017`) |
| `notification_deliveries` | user_id FK?, channel (`EMAIL`), template text, status (`QUEUED`, `SENT`, `FAILED`), provider_message_id text?, idempotency_key `UNIQUE`, sent_at? | Trazabilidad de correos |
| `idempotency_records` | user_id FK, key text, route text, request_hash text, response_status, response_body jsonb, expires_at | `UNIQUE (user_id, key, route)` |

| | `audit_logs` | `activity_logs` [T] |
|---|---|---|
| Para qué | Seguridad y responsabilidad | Historial útil para el negocio |
| Quién lo ve | Plataforma | Propietario y administrador |
| Ejemplos | Cambio de permisos, consulta de datos legales, suspensión | Precio actualizado, publicación pausada |
| Campos | actor_user_id?, actor_type, organization_id?, action, target_type, target_id?, changes jsonb (sin secretos), request_id, ip_address inet? | actor_user_id?, action, target_type, target_id, summary text, metadata jsonb |
| Reglas | Solo inserción; sin `UPDATE` ni `DELETE` para los roles de ejecución | Solo inserción; retención propuesta de 12 meses |

Índices: `audit_logs (organization_id, created_at)` y `(target_type, target_id)`; `activity_logs (organization_id, created_at DESC)`.

## 14. Matriz de acceso y RLS

El mecanismo está en la [arquitectura](03-arquitectura-tecnica.md#74-solicitudes-archivos-y-estados). **ƒ** = solo mediante función que valida identidad, permiso y estado. **❌** = sin privilegio. «Org.» = organización activa; «tarea» = organización o archivo de la tarea en curso.

### Datos comerciales

| Tablas | `app_public` | `app_user` | `app_worker` | `app_platform` |
|---|---|---|---|---|
| `businesses`, `branches`, `listings`, `product_offers`, `service_offers`, `listing_images` | Vista filtrada | Org.; estados ƒ | Tarea | Lee; edita solo si no fue aceptada; estados ƒ |
| `business_locations`, `service_coverage_areas` | Vista según visibilidad | Org. | Tarea, solo lectura | Lee; edita solo si no fue aceptada |
| `organizations` | ❌ | Lee org.; alta y cierre ƒ | ❌ | Lee; alta asistida; estado, límite y programa ƒ |
| `organization_legal_info` | ❌ | Solo `OWNER`; cambios ƒ | ❌ | Lectura ƒ con motivo |
| `memberships`, `membership_invitations` | ❌ | Lee org.; cambios ƒ | ❌ | Lee; invitación inicial ƒ |
| `business_verifications` | ❌ | Lee org.; envío ƒ | ❌ | Lee; decisión ƒ |
| `business_categories`, `service_profiles`, `service_profile_types` | Vista filtrada | Org. | Tarea, solo lectura | Lee; edita solo si no fue aceptada |
| Catálogos: `categories`, `service_types`, `products`, `product_attributes`, territorio | Vista de los activos | Solo lectura | Solo lectura | Administra |
| `search_synonyms` | Vista de los activos | ❌ | Solo lectura | Administra |
| `search_term_reviews` | ❌ | ❌ | ❌ | Administra ƒ |
| `roles`, `permissions`, `role_permissions` | ❌ | Solo lectura | ❌ | Solo lectura |
| `platform_admins` | ❌ | ❌ | ❌ | Solo mediante `is_platform_admin()` |

### Solicitudes

En todas, `app_public` no tiene acceso y `app_user` escribe solo mediante ƒ.

| Tabla | Cliente (cuenta) | Proveedor (panel) | `app_worker` | `app_platform` |
|---|---|---|---|---|
| `service_requests` | Las propias | Si es destinatario | Vencimientos ƒ | Lee |
| `service_request_private_details` | Las propias | Solo aceptado, de `ACCEPTED` a `DISPUTED` | ❌ | ƒ con motivo, en `DISPUTED` |
| `service_request_recipients` | De sus solicitudes | Solo su fila | Vencimientos ƒ | Lee |
| `service_quotes`, `service_quote_items` | De sus solicitudes | Solo las propias | Vencimientos ƒ | Lee |
| `service_request_status_history` | De sus solicitudes | Desde que es aceptado | ƒ | Lee |
| `service_request_attachments` | De sus solicitudes | Si es destinatario | ❌ | Lee la relación, no el archivo |
| `reviews` | La propia | Lee las de la org.; respuesta ƒ | ❌ | Lee; moderación ƒ |

Al público, las reseñas llegan por una vista con las publicadas y sin identidad completa del autor.

### Archivos

| Propósito en `media_assets` | Quién obtiene un enlace o URL |
|---|---|
| `BUSINESS_LOGO`, `LISTING_IMAGE` | Público si la publicación o negocio es visible; organización siempre |
| `REQUEST_ATTACHMENT` | Cliente dueño y organizaciones destinatarias; plataforma ƒ con motivo |
| `IMPORT_FILE` | Organización con `imports.run`; plataforma solo en su carga asistida; worker de esa tarea |

`app_user` crea archivos a su nombre mediante ƒ. El worker cambia solo estado, dimensiones y variantes del archivo de su tarea.

### Procesos, analítica y auditoría

| Tablas | `app_public` | `app_user` | `app_worker` | `app_platform` |
|---|---|---|---|---|
| `import_jobs`, `import_job_rows`, `import_errors` | ❌ | Lee org. con `imports.run`; crear, confirmar y cancelar ƒ | Tarea ƒ | Lee; carga asistida ƒ |
| `listing_search_documents` | Vista filtrada | ❌ | Tarea | ❌ |
| `jobs`, `job_failures` | ❌ | Encola ƒ | Toma, termina y falla ƒ; sin lectura | Lee |
| `notification_deliveries` | ❌ | ❌ | ƒ para el aviso de la tarea | Lee |
| `idempotency_records` | ❌ | Las propias | Limpieza ƒ | ❌ |
| Eventos de búsqueda, vista y contacto | Registra ƒ | ❌ | Resumen y limpieza ƒ | Solo el resumen de búsquedas sin resultados ƒ |
| `business_daily_metrics` | ❌ | Lee org. | Escribe ƒ | Lee |
| `listing_favorites` (P2) | ❌ | Los propios | ❌ | ❌ |
| `reports` | ❌ | Crea ƒ; leer los propios, cuando haya pantalla | ❌ | Lee, salvo quién reportó; estados ƒ |
| `moderation_actions` | ❌ | ❌ | ❌ | Lee; inserta ƒ |
| `audit_logs` | ❌ | Inserta ƒ | Inserta ƒ | Lee |
| `activity_logs` | ❌ | Lee org.; inserta ƒ | Inserta ƒ | ❌ |
| `users`, `user_profiles`, `user_consents` | ❌ | Los propios | ƒ para el aviso de la tarea | Lee estado; datos de contacto ƒ con motivo |
| Autenticación | ❌ | ❌ | ❌ | ❌ |

La matriz es el destino: `app_worker` y `app_platform` reciben cada acceso en la tarea que lo use. `app_platform` lee negocios, ubicaciones y publicaciones desde S3-02; `app_worker` no lee publicaciones ni el índice: S3-04 usa una función limitada a la publicación de su tarea. El público consulta los sinónimos solo mediante `pub.search_terms`.

`app_auth` accede a las tablas de autenticación y a los campos necesarios de `users`. Los permisos finos, como `imports.run`, se comprueban en la API y dentro de cada función de escritura.

Un proveedor nunca ve las cotizaciones de sus competidores.

## 15. Extensiones futuras

No se crean durante el MVP.

```mermaid
erDiagram
  users ||--o{ orders : compra
  branches ||--o{ orders : atiende
  orders ||--|{ order_items : contiene
  product_offers |o--o{ order_items : origina
  orders ||--o{ payments : registra
  orders ||--o| deliveries : entrega
  orders ||--o{ commissions : genera
  organizations ||--o{ subscriptions : contrata
  listings ||--o| rentals : especializa
  rentals ||--o{ rental_bookings : reserva
  listings ||--o| properties : especializa
  branches ||--o{ cash_registers : opera
  cash_registers ||--o{ cash_sessions : abre
  cash_sessions ||--o{ sales : registra
```

| Entidad | Campos esenciales | Punto de extensión |
|---|---|---|
| `orders` | buyer_user_id, organization_id, branch_id, status, totales, expires_at | Nace en `PENDING` |
| `order_items` | order_id, offer_id?, nombre y precio **copiados al comprar**, cantidad | No depende de cambios posteriores |
| `payments` | order_id, provider, provider_reference, status, amount, idempotency_key | Sin datos de tarjeta ni custodia |
| `subscriptions` | organization_id, plan, status, period_start, period_end | Reemplaza el control manual de `listing_limit` |
| `commissions` | order_id o service_request_id, rate, amount, status | Solo con cobro viable |
| `rentals`, `rental_bookings` | listing_id, tarifa, depósito, disponibilidad | Nuevo `listing_type`; reservas sin traslape |
| `properties` | listing_id, operación, área, habitaciones, matrícula | Nuevo `listing_type` |
| `deliveries` | order_id, operador, estado, origen y destino | Usa ubicaciones existentes |
| POS: `cash_registers`, `cash_sessions`, `sales`, `sale_items` | branch_id, apertura, cierre, medios de pago | Comparte movimientos de inventario |

**Cambios previstos en tablas existentes:** añadir `reviews.order_id`, ampliar `listing_type` y permitir ofertas por sucursal. Son cambios aditivos.
