# 02. PRD del MVP

**Estado:** aprobado por el fundador el 21 de diciembre de 2026 · Las metas numéricas son propuestas, no resultados.

## 1. Objetivo

Que una persona en Neiva encuentre un producto o servicio local, sepa quién lo ofrece y pueda contactarlo o pedir una cotización.

## 2. Problema

- **Ciudadanos:** buscan entre redes, recomendaciones y recorridos físicos.
- **Comercios:** muchos podrían no tener un catálogo digital que se pueda buscar.
- **Técnicos:** dependen de referidos y no tienen una reputación comprobable.

Son hipótesis pendientes de validar con el [plan de investigación](09-plan-investigacion-comercial.md).

## 3. Usuarios y roles

| Rol | Quién es | Cómo se representa |
|---|---|---|
| Visitante | Persona sin cuenta | Sin registro |
| **Consumidor** | Persona con cuenta | `users` sin membresía |
| **Propietario** | Responsable de la organización | Membresía `OWNER` |
| **Administrador de negocio** | Gestiona la operación | Membresía `ADMIN` |
| **Empleado** | Atiende y actualiza | Membresía `EMPLOYEE` |
| **Técnico independiente** | Trabaja por cuenta propia | `OWNER` de una organización `INDIVIDUAL` con perfil de servicios |
| **Administrador de plataforma** | Opera el marketplace | Registro en `platform_admins` |

Una misma persona puede ser consumidora y pertenecer a varias organizaciones. El técnico no es un sistema aparte: usa el mismo panel con un registro simplificado.

### Matriz de permisos

✅ sí · ❌ no · 🔹 solo lo propio

| Acción | Visitante | Consumidor | Empleado | Admin. negocio | Propietario / Técnico | Admin. plataforma |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Buscar y ver publicaciones | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Contactar por WhatsApp | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Reportar una publicación | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Crear y aceptar solicitudes como cliente | ❌ | 🔹 | 🔹 | 🔹 | 🔹 | ❌ |
| Escribir reseña verificada | ❌ | 🔹 | 🔹 | 🔹 | 🔹 | ❌ |
| Editar contenido, precio y disponibilidad (`listings.edit`) | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ asistida |
| Publicar, pausar y archivar (`listings.publish`) | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ |
| Importar archivos (`imports.run`) | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ asistida |
| Ver solicitudes recibidas (`requests.view`) | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ soporte |
| Enviar y retirar cotizaciones (`quotes.manage`) | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ |
| Ver métricas (`analytics.view`) | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Editar negocio y sucursales (`business.manage`) | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ asistida |
| Invitar y retirar miembros (`members.manage`) | ❌ | ❌ | ❌ | ✅ excepto propietarios | ✅ | ❌ |
| Datos legales y cierre de la organización (`org.manage`) | ❌ | ❌ | ❌ | ❌ | ✅ | Solo lectura de datos legales |
| Verificar negocios y moderar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Gestionar categorías, sinónimos y territorio | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

**«Asistida»** significa que la plataforma puede cargar datos **solo hasta que el propietario acepta** la organización. Después, su intervención se limita a verificar, moderar y ajustar límites. Los datos legales y los datos privados de una solicitud se consultan con motivo y quedan auditados.

Todas las acciones del panel se limitan a la organización activa. Nadie puede reseñar una organización a la que pertenece.

## 4. Casos de uso

| ID | Caso de uso | Actor |
|---|---|---|
| CU-01 | Encontrar quién vende un repuesto cerca | Visitante |
| CU-02 | Contactar al negocio por WhatsApp | Visitante |
| CU-03 | Solicitar un servicio y comparar cotizaciones | Consumidor |
| CU-04 | Calificar un servicio completado | Consumidor |
| CU-05 | Crear el negocio y enviarlo a verificación | Propietario, técnico |
| CU-06 | Cargar un listado de productos | Propietario, administrador |
| CU-07 | Responder una solicitud con cotización | Miembros con `quotes.manage` |
| CU-08 | Incorporar un negocio de forma asistida | Administrador de plataforma |
| CU-09 | Verificar negocios y atender reportes | Administrador de plataforma |
| CU-10 | Revisar búsquedas sin resultados | Administrador de plataforma |

## 5. Historias de usuario

**Consumidor**
- HU-01. Quiero escribir «cuchilla ventilador samurai», aunque me equivoque, para saber quién la vende.
- HU-02. Quiero ver primero lo cercano para no recorrer la ciudad.
- HU-03. Quiero abrir WhatsApp con un mensaje listo para preguntar por la publicación.
- HU-04. Quiero describir un daño con fotos y recibir cotizaciones comparables.
- HU-05. Quiero que mi dirección exacta y teléfono solo los vea el técnico que elija.
- HU-06. Quiero calificar el servicio recibido.

**Propietario**
- HU-07. Quiero registrar mi negocio y sus sucursales para aparecer en las búsquedas.
- HU-08. Quiero subir mi lista de precios y corregir solo las filas con error.
- HU-09. Quiero saber cuántas personas vieron y contactaron mi negocio.
- HU-10. Quiero dar acceso a un empleado sin entregarle mi cuenta.

**Administrador de negocio**
- HU-11. Quiero publicar, pausar y actualizar productos para no ofrecer lo agotado.

**Empleado**
- HU-12. Quiero cambiar un precio o la disponibilidad rápidamente desde el celular.
- HU-13. Quiero responder solicitudes en nombre del negocio.

**Técnico independiente**
- HU-14. Quiero mostrar mis servicios y las zonas que atiendo sin publicar la dirección de mi casa.
- HU-15. Quiero recibir solicitudes de mi especialidad y zona, y cotizarlas por ítems.

**Administrador de plataforma**
- HU-16. Quiero cargar un negocio que visité e invitar a su propietario a aprobarlo.
- HU-17. Quiero revisar documentos, aprobar o pedir correcciones con un motivo.
- HU-18. Quiero ver las solicitudes sin respuesta para avisar a los técnicos.
- HU-19. Quiero clasificar las búsquedas sin resultados para decidir a quién captar.

## 6. Prioridades

- **P0:** sin esto no hay lanzamiento privado.
- **P1:** forma parte del MVP y del plan. Si el calendario se aprieta, puede entregarse hasta dos semanas después, con aprobación del fundador.
- **P2:** compatible con el MVP, sin horas asignadas.

| P1 | Horas | Tarea |
|---|---:|---|
| Invitar miembros (RF-NEG-08) | 3 | S2-12 |
| Sugerencias sin resultados (RF-BUS-08) | 1 | S3-10 |
| Imágenes en lote (RF-IMP-06) | 3 | S4-11 |
| Métricas para el negocio (RF-ANA-03) | 3 | S4-12 |
| Consulta de auditoría y tareas fallidas (RF-ADM-05) | 1 | S4-13 |
| Reseñas verificadas (RF-RES-01 a 03) | 8 | S5-05 |
| PWA instalable y aviso sin conexión (RF-PWA-02 y 03) | 2 | S6-11 |
| **Total** | **21** | |

## 7. Requisitos funcionales y alcance por módulo

### 7.1 Identidad (ID)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-ID-01 | Registro con nombre, correo y contraseña, y aceptación de términos y tratamiento de datos | P0 |
| RF-ID-02 | Verificación del correo | P0 |
| RF-ID-03 | Inicio y cierre de sesión, incluidos otros dispositivos | P0 |
| RF-ID-04 | Recuperación de contraseña | P0 |
| RF-ID-05 | Edición del perfil | P0 |
| RF-ID-06 | Solicitud de eliminación de cuenta; el proceso puede ser asistido | P0 |
| RF-ID-07 | Segundo factor obligatorio para administradores de plataforma | P0 |
| RF-ID-08 | Inicio de sesión con Google | P2 |

### 7.2 Organizaciones y negocios (NEG)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-NEG-01 | Crear organización con nombre o razón social, documento, dirección de notificaciones y teléfono | P0 |
| RF-NEG-02 | Crear uno o varios negocios con descripción, logo, categorías y WhatsApp | P0 |
| RF-NEG-03 | Crear sucursales con horario, teléfono y ubicación en el mapa | P0 |
| RF-NEG-04 | Elegir visibilidad de la ubicación: pública, aproximada u oculta | P0 |
| RF-NEG-05 | Definir zonas de cobertura por ciudad, barrio o radio | P0 |
| RF-NEG-06 | Perfil de servicios: tipos, experiencia y descripción | P0 |
| RF-NEG-07 | Cambiar entre organizaciones | P0 |
| RF-NEG-08 | Invitar miembros por correo y asignar rol | P1 |

### 7.3 Verificación y moderación (VER)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-VER-01 | Enviar negocio a verificación | P0 |
| RF-VER-02 | Aprobar, rechazar o pedir información, con motivo | P0 |
| RF-VER-03 | Suspender o restaurar negocios y publicaciones | P0 |
| RF-VER-04 | Reportar publicaciones, negocios o reseñas | P0 |
| RF-VER-05 | Registrar cada acción de moderación | P0 |

### 7.4 Publicaciones (PUB)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-PUB-01 | Crear publicaciones `PRODUCT` y `SERVICE` | P0 |
| RF-PUB-02 | Producto: precio fijo, «desde» o a consultar; disponibilidad y fecha de confirmación, **generales para todo el negocio** | P0 |
| RF-PUB-03 | Servicio: tipo, modalidad de precio y valor de visita | P0 |
| RF-PUB-04 | Hasta 8 imágenes, con orden y portada | P0 |
| RF-PUB-05 | Publicar, pausar y archivar | P0 |
| RF-PUB-06 | Aplicar el límite de publicaciones de la organización | P0 |
| RF-PUB-07 | Vincular opcionalmente a un producto común, desde el panel de plataforma | P2 |
| RF-PUB-08 | Favoritos | P2 |

**Precio y disponibilidad por negocio.** En el MVP hay un solo precio y una sola disponibilidad por publicación, aunque el negocio tenga varias sucursales. No se confirma en qué sede está el producto. La interfaz mostrará: «Información general del negocio. Confirma precio y disponibilidad en la sede antes de ir».

### 7.5 Búsqueda y geografía (BUS)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-BUS-01 | Buscar por texto sin distinguir tildes ni mayúsculas | P0 |
| RF-BUS-02 | Tolerar errores de escritura y aplicar sinónimos administrables | P0 |
| RF-BUS-03 | Filtrar por categoría, tipo, precio, disponibilidad y barrio | P0 |
| RF-BUS-04 | Ordenar por relevancia o distancia a la sede pública más cercana, sin afirmar que allí hay existencias | P0 |
| RF-BUS-05 | Filtrar técnicos cuya cobertura incluya el punto o barrio | P0 |
| RF-BUS-06 | Ver resultados en lista o mapa | P0 |
| RF-BUS-07 | Usar barrio elegido manualmente si se niega el permiso de ubicación | P0 |
| RF-BUS-08 | Sin resultados: ofrecer categorías cercanas o crear una solicitud de servicio | P1 |

### 7.6 Contacto (CON)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-CON-01 | Abrir WhatsApp con mensaje prellenado mediante enlace `wa.me` | P0 |
| RF-CON-02 | Registrar el clic sin bloquear la apertura | P0 |

### 7.7 Solicitudes y cotizaciones (SOL)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-SOL-01 | Crear solicitud con tipo, descripción, barrio, preferencia de fecha y hasta 5 fotos | P0 |
| RF-SOL-02 | Dirigirla a un negocio o a varios compatibles, máximo 5 | P0 |
| RF-SOL-03 | Mantener ocultos dirección y teléfono hasta aceptar una cotización | P0 |
| RF-SOL-04 | Cotizar con ítems, total, vigencia y condiciones, o declinar | P0 |
| RF-SOL-05 | Comparar, aceptar o rechazar cotizaciones | P0 |
| RF-SOL-06 | Seguir estados: inicio, finalización, confirmación, cancelación y disputa | P0 |
| RF-SOL-07 | Vencer solicitudes y cotizaciones automáticamente | P0 |
| RF-SOL-08 | Avisar por correo los cambios importantes | P0 |

### 7.8 Reseñas (RES)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-RES-01 | Una reseña de 1 a 5 y comentario por solicitud completada | P1 |
| RF-RES-02 | Respuesta pública del negocio | P1 |
| RF-RES-03 | Moderar reseñas reportadas | P1 |

### 7.9 Importación (IMP)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-IMP-01 | Descargar plantilla CSV y XLSX | P0 |
| RF-IMP-02 | Subir hasta 5 MB y 2.000 filas | P0 |
| RF-IMP-03 | Validar y previsualizar antes de modificar datos | P0 |
| RF-IMP-04 | Importar filas válidas y descargar los errores por fila | P0 |
| RF-IMP-05 | Con código: crear o actualizar. Sin código: solo crear, omitiendo por defecto posibles duplicados | P0 |
| RF-IMP-06 | Subir imágenes en lote y asociarlas por nombre de archivo | P1 |

Se puede importar sin cantidades: la disponibilidad acepta «a confirmar». No se descargarán imágenes desde URLs externas, por riesgos de seguridad y derechos de autor.

### 7.10 Analítica (ANA)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-ANA-01 | Registrar búsquedas, resultados, vistas y contactos sin identificar a la persona | P0 |
| RF-ANA-02 | Listar y clasificar búsquedas sin resultados | P0 |
| RF-ANA-03 | Mostrar al negocio vistas, contactos y solicitudes por período | P1 |

### 7.11 Panel de plataforma (ADM)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-ADM-01 | Incorporación asistida con invitación al propietario | P0 |
| RF-ADM-02 | Bandejas de verificación y reportes | P0 |
| RF-ADM-03 | Solicitudes sin respuesta, con enlace de WhatsApp para avisar | P0 |
| RF-ADM-04 | Administrar categorías, sinónimos y límites | P0 |
| RF-ADM-05 | Consultar auditoría y tareas fallidas | P1 |

### 7.12 PWA y experiencia (PWA)

| ID | Requisito | Prioridad |
|---|---|:-:|
| RF-PWA-01 | Interfaz usable desde 360 px | P0 |
| RF-PWA-02 | Instalación en pantalla de inicio | P1 |
| RF-PWA-03 | Pantalla de aviso sin conexión; no habrá modo sin conexión completo | P1 |

## 8. Requisitos no funcionales

| ID | Requisito | Objetivo propuesto |
|---|---|---|
| RNF-01 | Búsqueda | p95 < 500 ms en API con 10.000 publicaciones |
| RNF-02 | Página pública | LCP < 2,5 s en móvil de gama media con 4G |
| RNF-03 | Aislamiento | 100% de tablas privadas con pruebas de acceso cruzado |
| RNF-04 | Disponibilidad | 99% mensual durante la fase privada |
| RNF-05 | Recuperación | Pérdida máxima de 24 h; restauración en menos de 4 h, ensayada |
| RNF-06 | Accesibilidad | WCAG 2.2 AA en flujos principales |
| RNF-07 | Privacidad | Consentimiento con versión; analítica sin identificar personas |
| RNF-08 | SEO | Páginas públicas renderizadas en servidor, con sitemap y URL canónica |
| RNF-09 | Compatibilidad | Dos últimas versiones de Chrome, Safari, Edge y Firefox |
| RNF-10 | Importación | 2.000 filas validadas en menos de 2 minutos |

## 9. Criterios de aceptación clave

**CA-01 · Búsqueda (RF-BUS-01, 02)**
- Dada una publicación activa «Aspa para ventilador Samurai 18"» y el sinónimo «cuchilla = aspa», cuando busco `cuchiya ventilador samurai`, entonces aparece en la primera página.
- Dada una publicación pausada o suspendida, entonces nunca aparece, aunque el índice esté atrasado.

**CA-02 · Contacto (RF-CON-01, 02)**
- Al tocar WhatsApp se abre el chat con el nombre de la publicación y se registra un evento.
- Si falla el registro, WhatsApp se abre igualmente.
- El clic no habilita una reseña.

**CA-03 · Importación (RF-IMP)**
- Un archivo con 95 filas válidas y 5 inválidas importa 95 y devuelve 5 errores con fila, columna, valor y motivo.
- Con la opción predeterminada, importar dos veces el mismo archivo no crea duplicados, tenga o no códigos.
- Una fila con código existente actualiza esa publicación y no cambia su estado.
- Una fila sin código **nunca** actualiza: si parece repetida se omite con el motivo; si el usuario elige «crear de todas formas», se crea.
- Dos filas del mismo archivo con el mismo código se marcan ambas como inválidas.
- Si el worker se interrumpe y reintenta, ninguna fila crea dos publicaciones, con cualquier opción.
- `85.000`, `85000` y `$ 85.000` se interpretan como 85.000 COP; un valor ambiguo se marca como error.

**CA-04 · Solicitud (RF-SOL)**
- Un proveedor sin cotización aceptada no puede obtener dirección ni teléfono, ni siquiera llamando directamente a la API.
- Dos aceptaciones simultáneas producen una sola cotización aceptada.
- Al aceptar una, las demás vigentes pasan a `REJECTED`.

**CA-05 · Aislamiento (RNF-03)**
- Un miembro de la organización A que envía un identificador de la organización B recibe 404.
- El panel no lista publicaciones de otras organizaciones, aunque sean públicas.

**CA-06 · Reseñas (RF-RES, P1)**
- Solo el solicitante de una solicitud `COMPLETED` puede crear una reseña, una sola vez, hasta 60 días después.
- Un miembro del negocio no puede reseñarlo.

**CA-07 · Incorporación asistida (RF-ADM-01)**
- Un negocio creado por la plataforma no se publica hasta que el propietario acepte la invitación y los términos.

**CA-08 · Ubicación privada (RF-NEG-04)**
- Una ubicación `HIDDEN` no devuelve coordenadas ni dirección; una `APPROXIMATE` solo devuelve el centro del barrio.

**CA-09 · Precio y disponibilidad generales (RF-PUB-02, RF-BUS-04)**
- Un negocio con dos sucursales muestra el mismo precio y disponibilidad en ambas, con el aviso de confirmar.
- Ningún texto, filtro o marcador del mapa afirma que una sede concreta tiene existencias.

**CA-10 · Acceso de plataforma y worker (RNF-03)**
- La plataforma no puede editar publicaciones de una organización ya aceptada.
- Consultar datos legales o privados sin motivo falla; con motivo deja auditoría.
- Una tarea de la organización A no puede leer ni modificar datos de la B.

## 10. Trazabilidad

| Módulo | Tablas principales | Flujos | Sprint |
|---|---|---|:-:|
| ID | `users`, `user_profiles`, `user_consents`, `sessions` | F1 | 1, 6 |
| NEG | `organizations`, `memberships`, `businesses`, `branches`, `business_locations`, `service_coverage_areas`, `service_profiles` | F2, F3 | 2 |
| VER | `business_verifications`, `reports`, `moderation_actions` | F4, F13 | 3, 4 |
| PUB | `listings`, `product_offers`, `service_offers`, `listing_images` | F5 | 3 |
| BUS | `listing_search_documents`, `search_synonyms`, `search_events` | F7, F8 | 3, 4 |
| CON | `contact_events` | F9 | 4 |
| SOL | `service_requests`, `service_request_recipients`, `service_quotes` | F10, F11, F12 | 5 |
| RES | `reviews` | F14 | 5 |
| IMP | `import_jobs`, `import_job_rows`, `import_errors` | F6 | 4 |
| ANA | `search_events`, `listing_views`, `business_daily_metrics` | F7, F9 | 4 |
| ADM | `platform_admins`, `audit_logs`, `jobs` | F4, F13 | 3–5 |
| PWA | No aplica | No aplica | 6 |

## 11. Funcionalidades futuras

Orden sugerido, sujeto a evidencia:

1. **V1.1:** pedidos con confirmación del comercio, sin pago en línea; avisos por WhatsApp API.
2. **V1.2:** inventario por sucursal y suscripciones.
3. **V1.3:** POS básico y pagos integrados con proveedor externo.
4. **V2:** domicilios, alquileres, inmuebles, split payments y búsqueda asistida por IA.

## 12. Programa Negocios Fundadores

Condiciones aprobadas el 21 de diciembre de 2026. El texto público debe revisarlo el abogado.

| Condición | Definición |
|---|---|
| Quién participa | Las primeras **100 organizaciones** aceptadas en las verticales activas. Es un cupo, no una meta obligatoria |
| Costo | $0, sin medio de pago |
| Límite | **200 publicaciones por organización**, sumando todos sus negocios. Cuentan las publicadas, pausadas y en revisión |
| Duración | **6 meses** desde la activación del primer negocio de la organización |
| Incluye | Funciones disponibles del MVP, configuración inicial, carga asistida de hasta 50 publicaciones y una capacitación |
| No incluye | POS, inventario, pagos, exclusividad, posición preferente, ni promesas de clientes o ventas |
| Compromiso del negocio | Datos veraces, revisar precios y disponibilidad al menos cada 30 días y responder solicitudes |
| Incumplimiento | Dos avisos en 15 días; después pueden pausarse las publicaciones vencidas. El fraude se modera de inmediato |
| Salida | El negocio puede retirarse cuando quiera, sin costo |

### Al terminar los 6 meses

1. Se avisa con **30 días** de anticipación.
2. **Si aún no existe un plan de pago**, el beneficio continúa sin costo hasta que exista y se avise con otros 30 días.
3. **Si existe**, el negocio decide si lo contrata. **Nunca hay cobro ni cambio automático a un plan pago.**
4. Si no lo contrata, pasa al plan gratuito general de **10 publicaciones**. Elige cuáles conservar; las demás quedan pausadas, no borradas.
5. Si no elige, permanecen visibles las 10 confirmadas más recientemente.
6. Un precio preferencial solo se ofrecerá por escrito cuando haya planes y precios validados. Hoy no se promete.

La plataforma registra inicio y fin, y cambia el límite manualmente. Avisos y paso de plan también son manuales: no se añade automatización al MVP. Aplica RF-PUB-06 y RF-ADM-04.
