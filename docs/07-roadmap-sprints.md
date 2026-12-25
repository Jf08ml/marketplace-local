# 07. Plan de desarrollo y sprints

**Estado:** aprobado por el fundador el 21 de diciembre de 2026. Es una estimación, no una garantía. Las semanas son relativas porque aún no hay fecha de inicio.

## 1. Capacidad

12 semanas × 40 horas = **480 horas**, en seis sprints de dos semanas.

| Uso | Horas | Porcentaje |
|---|---:|---:|
| Diseño, desarrollo, pruebas, despliegue y lanzamiento | 356 | 74% |
| Investigación e incorporación comercial | 66 | 14% |
| Planificación y documentación | 18 | 4% |
| Reserva para imprevistos | 40 | 8% |
| **Total** | **480** | **100%** |

| Sprint | Desarrollo | Comercial | Documentación | Reserva | Total |
|---|---:|---:|---:|---:|---:|
| 1 | 59 | 12 | 3 | 6 | 80 |
| 2 | 60 | 11 | 3 | 6 | 80 |
| 3 | 60 | 10 | 3 | 7 | 80 |
| 4 | 60 | 10 | 3 | 7 | 80 |
| 5 | 62 | 9 | 2 | 7 | 80 |
| 6 | 55 | 14 | 4 | 7 | 80 |
| **Total** | **356** | **66** | **18** | **40** | **480** |

Las 5 horas de lanzamiento privado (S6-09) cuentan como desarrollo.

La reserva es ajustada. El Sprint 6 añade 14 horas de corrección de errores, incluidas en la primera fila.

**Lectura honesta del plazo:** 12 semanas alcanzan si no hay desvíos importantes. Diez semanas equivalen a 400 horas: habría que retirar 80. Todos los P1 suman 21 horas y la reserva 40, así que aún faltarían 19. **Diez semanas no son realistas sin recortar P0**; el plan debe tratarse como de 12.

## 2. Orden y dependencias

```mermaid
gantt
  title Plan de 12 semanas (fechas relativas de ejemplo)
  dateFormat YYYY-MM-DD
  axisFormat Sem %W
  section Producto
  S1 Fundamentos           :s1, 2027-01-04, 14d
  S2 Negocios              :s2, after s1, 14d
  S3 Publicar y buscar     :s3, after s2, 14d
  S4 Mapa e importación    :s4, after s3, 14d
  S5 Solicitudes           :s5, after s4, 14d
  S6 Calidad y lanzamiento :s6, after s5, 14d
  section Comercial
  Entrevistas              :c1, 2027-01-04, 42d
  Incorporación            :c2, after c1, 42d
```

El 4 de enero de 2027 solo sirve para dibujar el diagrama; no es una fecha acordada.

## 3. Sprints

### Sprint 1 · Semanas 1–2 · Fundamentos

**Objetivo:** una persona puede registrarse en staging y el aislamiento está demostrado.

| ID | Tarea | Prioridad | Horas | Depende de |
|---|---|:-:|---:|---|
| S1-01 | Monorepo, calidad e integración continua | P0 | 8 | Aprobación |
| S1-02 | PostgreSQL + PostGIS, roles y migraciones base | P0 | 8 | S1-01 |
| S1-03 | Prueba de RLS, cinco roles, funciones y contexto por transacción | P0 | 8 | S1-02 |
| S1-04 | Registro, sesión, recuperación, consentimiento y segundo factor | P0 | 14 | S1-02 |
| S1-05 | Bocetos de flujos principales y base visual | P0 | 12 | Ninguna |
| S1-06 | Staging y despliegue automático | P0 | 6 | S1-01 |
| S1-07 | Prueba de Mapbox con 20 puntos de Neiva | P0 | 3 | Ninguna |
| S1-08 | Entrevistas: comercios 1–6 y consumidores 1–3 | P0 | 12 | Guion aprobado |
| S1-09 | Planificación y documentación | P0 | 3 | Ninguna |
| S1-10 | Reserva | | 6 | |
| | **Total** | | **80** | |

**Entregables:** staging, registro funcional, informe de aislamiento y bocetos.
**Terminado cuando:** las pruebas de acceso cruzado pasan y la autenticación propia o con Better Auth queda decidida. *(Decidido el 21 de diciembre de 2026: implementación propia; ver documento 03, §6.)*
**Riesgo:** integración de autenticación con NestJS. Límite: 8 horas antes de usar la alternativa.

#### Cierre del Sprint 1 (22 de diciembre de 2026)

**El objetivo técnico está cumplido.** El sprint no está completo: faltan las entrevistas (S1-08).

| ID | Estado | Evidencia o pendiente |
|---|---|---|
| S1-01 a S1-05 | Terminadas | Integración continua aprobada en `b08175f` |
| S1-06 | Terminada | Registro, correo, verificación e ingreso comprobados en staging |
| S1-07 | Cerrada con evidencia reducida | 3 de 20 lugares ([informe](pruebas/s1-07-mapbox-neiva.md)); completar antes de S4-01 |
| S1-08 | **Pendiente** | 0 de 6 comercios y 0 de 3 consumidores. Falta aprobar el guion del [documento 09](09-plan-investigacion-comercial.md) |
| S1-09 | Terminada | [Informe de aislamiento](pruebas/s1-09-aislamiento.md) y documentos revisados |

Las horas reales no se registraron, así que no se puede calcular el desvío. Para aplicar la sección 7 conviene anotarlas desde el Sprint 2.

### Sprint 2 · Semanas 3–4 · Organizaciones y negocios

**Objetivo:** un propietario crea su negocio, sucursal y cobertura.

| ID | Tarea | Prioridad | Horas | Depende de |
|---|---|:-:|---:|---|
| S2-01 | Organizaciones, membresías y permisos | P0 | 9 | S1-03, S1-04 |
| S2-12 | Invitar miembros | P1 | 3 | S2-01 |
| S2-02 | Territorio y categorías iniciales con fuente registrada | P0 | 5 | S1-02 |
| S2-03 | Negocios, sucursales, horarios y ubicación con visibilidad | P0 | 13 | S2-01, S2-02 |
| S2-04 | Perfil de servicios y cobertura | P0 | 6 | S2-03 |
| S2-05 | Tabla de tareas y worker | P0 | 7 | S1-02 |
| S2-06 | Subida y procesamiento de imágenes | P0 | 9 | S2-05 |
| S2-07 | Estructura del panel comercial | P0 | 5 | S1-05 |
| S2-08 | Pruebas de aislamiento de tablas nuevas | P0 | 3 | S2-01 a S2-06 |
| S2-09 | Entrevistas: comercios 7–12 y consumidores 4–5; primer análisis | P0 | 11 | S1-08 |
| S2-10 | Planificación y documentación | P0 | 3 | Ninguna |
| S2-11 | Reserva | | 6 | |
| | **Total** | | **80** | |

**Entregables:** alta de negocio completa e imágenes sin metadatos.
**Terminado cuando:** un técnico registra cobertura sin exponer su dirección y una tarea fallida se reintenta.
**Decisión comercial:** confirmar o ajustar categorías con las entrevistas disponibles.
**Riesgo:** datos territoriales incompletos. Alternativa: lista de barrios con centro aproximado, sin límites.

#### Avance

- **S2-01, terminada el 22 de diciembre de 2026:** alta con datos legales, organizaciones propias, equipo, cambio de rol y retiro, con 404 ante organizaciones ajenas. Es solo API y base de datos: las pantallas van en S2-07. Quedan fuera las invitaciones (S2-12) y el cierre de la organización, que depende de qué pase con sus negocios (S2-03).
- **S2-02, terminada el 22 de diciembre de 2026:** municipios del DANE, 225 [barrios de Neiva](pruebas/s2-02-barrios.md) sin centro, categorías provisionales, vistas públicas y ciudad de notificación. Quedan pendientes los centros de los barrios (antes de S4-01) y confirmar las categorías con las entrevistas.
- **S2-07, terminada el 22 de diciembre de 2026:** entrada al panel, alta de organización, cambio entre organizaciones, equipo y consulta de datos legales, con menú según permisos. Los negocios se añadieron al menú con S2-03 y las invitaciones con S2-12. Limitación conocida: los datos legales no se editan.
- **S2-03, terminada el 22 de diciembre de 2026:** tablas, permisos, vistas públicas y API de negocios, sucursales, horarios y ubicaciones, con pruebas de privacidad (CA-08) y aislamiento; y las pantallas del panel, con el mapa y la opción «No atiendo en un local». Limitaciones conocidas: un negocio archivado no se reactiva, la zona de cobertura llegó con S2-04 y el envío a verificación con S3-02.
- **S2-04, terminada el 22 de diciembre de 2026:** tipos de servicio provisionales, perfil de servicios y zona de cobertura por ciudad, barrios o radio, con sus pantallas, pruebas de privacidad y aislamiento. Un técnico registra su cobertura sin publicar su dirección. Limitaciones conocidas: el centro de un radio lo ve todo el equipo del negocio, y recibir solicitudes llega con S5-01.
- **S2-05, terminada el 22 de diciembre de 2026:** cola de tareas con reintentos, recuperación de tareas abandonadas y registro de fallos, y corrección de H-1. El worker va dentro de la API en staging y puede ejecutarse aparte. Aún no procesa ningún tipo de tarea: el primero llega con las imágenes (S2-06).
- **S2-06, terminada en local el 23 de diciembre de 2026:** subida directa, procesamiento en tres tamaños sin metadatos, limpieza a las 24 horas y logo del negocio en el panel. En staging falta el almacenamiento: hasta entonces responde que no está disponible. La vista pública del logo llega con S3-03 y las fotos de publicaciones con S3-01.
- **S2-12, terminada en local el 23 de diciembre de 2026:** invitar por correo con un rol, reenviar, anular y aceptar, y salida voluntaria de cualquier miembro salvo el último propietario. La invitación de la plataforma al propietario (RF-ADM-01) va en S3-02. Falta definir cuánto se conservan los correos de quienes no aceptaron, junto con la política de datos.

#### Preparación del Sprint 2

**Orden propuesto:** S2-01 → S2-02 → S2-07 → S2-03 → S2-04 → S2-05 → S2-06 → S2-12. Las pruebas de S2-08 se escriben junto con cada tabla, no al final. Las entrevistas (S1-08 y S2-09) van en paralelo.

| Antes de | Hace falta | Quién |
|---|---|---|
| S2-02 | Fuente de barrios: **aprobada**, sin centros ([informe](pruebas/s2-02-barrios.md)) | Hecho |
| S2-02, cierre | Confirmar o ajustar categorías con las entrevistas; hasta entonces son provisionales | Fundador |
| S2-04, cierre | Confirmar o ajustar los tipos de servicio con las entrevistas; hasta entonces son provisionales | Fundador |
| S2-06 | Almacenamiento S3 para staging, sin contratar. En local se puede avanzar sin él | Fundador |
| S2-09 | Terminar S1-08 | Fundador |

**Incluido por el cierre del Sprint 1:**
- S2-01: respuesta 404 ante una organización ajena (CA-05), herramienta de OpenAPI y regla de importación entre módulos. **Hecho.**
- S2-02: añadir la ciudad de notificación a los datos legales, obligatoria. **Hecho.**
- S2-04: `service_types` se crea con el perfil de servicios. **Hecho.**
- S3-02: decidir qué cambios obligan a verificar de nuevo un negocio `ACTIVE`. **Hecho:** nombre legal y documento.
- S3-02: al activar un negocio, publicar sus publicaciones `PENDING_REVIEW` sin alertas y dejar en revisión las demás. **Hecho.**
- S3-03: página con la atribución de las [fuentes de datos](fuentes-de-datos.md).
- S2-05: impedir que el worker reactive tareas terminadas ([H-1](pruebas/s1-09-aislamiento.md#hallazgos)), con su prueba. **Hecho.**

### Sprint 3 · Semanas 5–6 · Publicar y buscar

**Objetivo:** una publicación aprobada se encuentra desde el buscador.

| ID | Tarea | Prioridad | Horas | Depende de |
|---|---|:-:|---:|---|
| S3-01 | Publicaciones, ofertas, galerías y estados | P0 | 14 | S2-03, S2-06 |
| S3-02 | Panel de plataforma, verificación e incorporación asistida | P0 | 10 | S2-01, S2-03 |
| S3-03 | Vistas públicas y páginas indexables | P0 | 11 | S3-01 |
| S3-04 | Búsqueda de texto, errores, sinónimos e indexación | P0 | 14 | S3-01, S2-05 |
| S3-05 | Interfaz de búsqueda, filtros y aviso de disponibilidad general | P0 | 7 | S3-04 |
| S3-10 | Sugerencias cuando no hay resultados | P1 | 1 | S3-05 |
| S3-06 | Pruebas de visibilidad y relevancia | P0 | 3 | S3-03, S3-04 |
| S3-07 | Entrevistas: comercios 13–15 y consumidores 6–8; listados reales autorizados | P0 | 10 | S2-09 |
| S3-08 | Planificación y documentación | P0 | 3 | Ninguna |
| S3-09 | Reserva | | 7 | |
| | **Total** | | **80** | |

**Avance:**
- **S3-01, terminada en local el 23 de diciembre de 2026:** publicaciones de productos y servicios con precio, disponibilidad, hasta 8 fotos, estados y límite, en la API y el panel. Todavía no hay página pública (S3-03) ni búsqueda (S3-04), y ningún negocio puede activarse hasta S3-02, así que lo publicado queda en revisión. Falta definir las palabras prohibidas y el precio atípico.
- **S3-02, terminada en local el 23 de diciembre de 2026:** administración en `/admin` con bandeja de verificación, publicaciones retenidas y organizaciones; incorporación asistida hasta que el propietario acepta (CA-07 y CA-10); envío a verificación y edición de datos legales en el panel. Quedan para después: reportes y suspensión (S4-06), consulta de auditoría (S4-13) y fechas del programa Fundadores. El registro de comprobaciones sigue la recomendación de D-07, pendiente del abogado.
- **S3-03, terminada en local el 23 de diciembre de 2026:** páginas de publicación, negocio y categoría, portada con categorías, fuentes de los datos, `robots.txt` y mapa del sitio, con pruebas de visibilidad (CA-01, CA-08 y CA-09). Nada se indexa hasta definir `SITE_URL` en el lanzamiento (D-10). WhatsApp llega con S4-02, reportar con S4-06 y pedir cotización en el Sprint 5. Falta medir RNF-02 en un celular real sobre 4G.
- **S3-04, terminada en local el 23 de diciembre de 2026:** búsqueda pública en la API con errores de escritura, sinónimos y filtros; indexación por el worker y sinónimos administrables en `/admin`. Cumple CA-01 en las pruebas. La pantalla `/buscar` llega con S3-05. Las consultas de prueba son ejemplos: faltan las reales de las entrevistas para ajustar los pesos, y repetir la medición de RNF-01 en staging.
- **S3-05, terminada en local el 23 de diciembre de 2026:** `/buscar` con filtros por categoría, tipo, precio, disponibilidad y barrio, buscador en la portada y aviso de disponibilidad general (CA-09). Funciona sin JavaScript y nunca se indexa. Ordenar por distancia y ver el mapa llegan con S4-01; sugerir categorías sin resultados, con S3-10.
- **S3-10, terminada en local el 24 de diciembre de 2026:** sin resultados, `/buscar` sugiere hasta 6 categorías con publicaciones en la ciudad, primero la elegida y su familia. Ofrecer una solicitud de servicio (el resto de RF-BUS-08) espera al Sprint 5.
- **S3-06, terminada en local el 24 de diciembre de 2026:** el recorrido registro → verificación → publicación → búsqueda se prueba completo en la API, también con incorporación asistida (`apps/api/test/journey.test.ts`). CA-01, CA-05, CA-07, CA-08 y CA-09 tienen pruebas automáticas. Las 22 consultas de relevancia están en `apps/api/test/search-queries.ts` y todas son ejemplos: ahí se agregan las reales de las entrevistas (S3-07). Las pruebas en navegador llegan con S6-01.

**Entregables:** recorrido registro → verificación → publicación → búsqueda.
**Terminado cuando:** se cumplen CA-01, CA-05, CA-07, CA-08 y CA-09.
**Riesgo:** ajustar la relevancia sin límite. Se usa un conjunto fijo de consultas y se detiene al cumplir CA-01.

### Sprint 4 · Semanas 7–8 · Mapa, contacto, importación y analítica

**Objetivo:** cargar un listado real y medir el interés que genera.

| ID | Tarea | Prioridad | Horas | Depende de |
|---|---|:-:|---:|---|
| S4-01 | Búsqueda por cercanía, cobertura y mapa | P0 | 10 | S3-04, S1-07 |
| S4-02 | WhatsApp y registro de clics | P0 | 5 | S3-03 |
| S4-03 | Plantilla, lectura, validación y vista previa | P0 | 14 | S3-01, S2-05 |
| S4-04 | Importación idempotente y errores descargables | P0 | 8 | S4-03 |
| S4-11 | Imágenes en lote | P1 | 3 | S4-04 |
| S4-05 | Eventos y búsquedas sin resultados | P0 | 7 | S3-04, S4-02 |
| S4-12 | Métricas para el negocio | P1 | 3 | S4-05 |
| S4-06 | Reportes, suspensión y registro de auditoría | P0 | 6 | S3-02 |
| S4-13 | Consulta de auditoría y tareas fallidas | P1 | 1 | S4-06 |
| S4-07 | Pruebas con archivos maliciosos, grandes y defectuosos | P0 | 3 | S4-04 |
| S4-08 | Preparar los primeros 4–5 negocios y medir el tiempo | P0 | 10 | S3-07 |
| S4-09 | Planificación y documentación | P0 | 3 | Ninguna |
| S4-10 | Reserva | | 7 | |
| | **Total** | | **80** | |

**Avance:**
- **S4-02, terminada en local el 24 de diciembre de 2026:** botón de WhatsApp con el nombre de la publicación, número propio por sede, «Cómo llegar» en las sedes públicas y registro de clics de WhatsApp y teléfono en `contact_events` (CA-02). El negocio verá sus totales con S4-12. Falta medir en staging que se registra al menos el 95% de los clics.
- **S4-05, terminada en local el 24 de diciembre de 2026:** registro de búsquedas y vistas sin identificar a la persona, lista de búsquedas sin resultados en `/admin/busquedas` para clasificarlas (RF-ANA-01 y RF-ANA-02) y borrado diario del detalle con más de 90 días. Los totales diarios quedan para S4-12, que debe estar lista antes de cumplir 90 días de uso real.
- **S4-06, terminada en local el 24 de diciembre de 2026:** reportar publicaciones y negocios con cuenta, bandeja en `/admin/reportes`, suspender y restaurar publicaciones, negocios y organizaciones con motivo, aviso por correo a los propietarios e historial de decisiones (RF-VER-03, RF-VER-04 y RF-VER-05). Reportar reseñas llega con S5-05. No hay pantalla para suspender cuentas de usuario. Falta definir el canal de soporte por donde el negocio pide revisión.
- **S4-03, terminada el 24 de diciembre de 2026:** plantillas de Excel y CSV, lectura con límites, validación por fila y vista previa en `/panel/:org/publicaciones/importar` (RF-IMP-01, RF-IMP-02 y RF-IMP-03). Solo productos.
- **S4-04, terminada el 24 de diciembre de 2026:** confirmar, crear o actualizar por código sin duplicar, publicar los nuevos si se elige y descargar los errores (RF-IMP-04 y RF-IMP-05). El caso de 95 filas válidas y 5 inválidas de CA-03 pasa con datos ficticios, y 2.000 filas se importaron en unos 5 segundos en local. Falta probar los dos listados reales que exige CA-03.
- **S4-07, terminada el 24 de diciembre de 2026:** 30 archivos hostiles, enormes o dañados y 2 legítimos de gran tamaño, medidos con el mismo límite de memoria de Node que staging (160 MB). Se corrigieron dos Excel de pocos KB que agotaban la memoria, un CSV que detenía el proceso varios segundos y un error al guardar textos cortados en medio de un emoji.
- **S4-11, terminada el 24 de diciembre de 2026:** fotos en lote por código o título, con revisión previa y reintento de lo que falte (RF-IMP-06). El límite de 200 subidas por persona cada hora sigue vigente. En staging depende de activar Cloudflare R2.
- **S4-01, terminada el 24 de diciembre de 2026:** «Cerca de mí» o cerca de un barrio, con radio de 2 a 20 km, orden por relevancia o distancia, y mapa que solo carga al abrirlo. Las sedes ocultas no aparecen y un radio de cobertura responde igual desde cualquier punto. **Pendiente:** 137 barrios siguen sin centro y no dan distancias ([88 cargados](pruebas/s4-01-centros-barrios.md)); y faltan 17 de los 20 lugares de Mapbox (D-04).

**Entregables:** importación de extremo a extremo, mapa y panel de búsquedas.
**Terminado cuando:** se cumplen CA-02, CA-03 y CA-10. CA-03 se prueba con al menos dos listados reales, uno con códigos y otro sin ellos.
**Decisión:** con el tiempo real por negocio se ajusta la meta de incorporación.
**Riesgo:** listados muy desordenados. Alternativa: plantilla propia y limpieza asistida, no más automatización.

### Sprint 5 · Semanas 9–10 · Solicitudes y cotizaciones

**Objetivo:** completar un servicio de principio a fin.

| ID | Tarea | Prioridad | Horas | Depende de |
|---|---|:-:|---:|---|
| S5-01 | Crear solicitud, fotos, datos privados y distribución | P0 | 14 | S2-04, S2-06 |
| S5-02 | Bandeja del proveedor y cotización por ítems | P0 | 12 | S5-01 |
| S5-03 | Aceptación, estados, historial y vencimientos | P0 | 11 | S5-02 |
| S5-04 | Correos y bandeja de solicitudes sin respuesta | P0 | 6 | S5-01 |
| S5-05 | Reseñas verificadas y respuesta | P1 | 8 | S5-03 |
| S5-06 | Pruebas de privacidad y concurrencia | P0 | 5 | S5-03 |
| S5-07 | Producción, dominio, correo y copias de seguridad | P0 | 6 | S1-06 |
| S5-08 | Incorporar negocios en producción | P0 | 9 | S4-08, S5-07 |
| S5-09 | Planificación y documentación | P0 | 2 | Ninguna |
| S5-10 | Reserva | | 7 | |
| | **Total** | | **80** | |

**Entregables:** flujo completo de solicitud y producción preparada.
**Terminado cuando:** se cumple CA-04; CA-06 se exige si se entregan las reseñas en este sprint.
**Riesgo:** es el sprint más denso. Escribir las transiciones como funciones de base de datos podría añadir entre 6 y 10 horas, por medir en S1-03. Se cubrirían con las 7 de reserva y, si no alcanza, aplazando las reseñas (8 horas).

### Sprint 6 · Semanas 11–12 · Calidad y lanzamiento privado

**Objetivo:** abrir a un grupo controlado con riesgos conocidos y recuperación probada.

| ID | Tarea | Prioridad | Horas | Depende de |
|---|---|:-:|---:|---|
| S6-01 | Pruebas E2E de recorridos críticos | P0 | 9 | S5-03 |
| S6-02 | Revisión de seguridad y límites de uso | P0 | 9 | S5-06 |
| S6-03 | Responsive, accesibilidad y rendimiento | P0 | 7 | S5-03 |
| S6-11 | PWA instalable y aviso sin conexión | P1 | 2 | S6-03 |
| S6-04 | Corrección de errores | P0 | 14 | S6-01 a S6-03 |
| S6-05 | Alertas, restauración y guía de incidentes | P0 | 5 | S5-07 |
| S6-06 | Textos legales aprobados y solicitudes de datos personales | P0 | 4 | Revisión legal |
| S6-07 | Manuales y documentación | P0 | 4 | S6-03 |
| S6-08 | Incorporación y capacitación de negocios | P0 | 14 | S5-08 |
| S6-09 | Lanzamiento privado y seguimiento | P0 | 5 | S6-01 a S6-08 |
| S6-10 | Reserva | | 7 | |
| | **Total** | | **80** | |

**Entregables:** MVP en producción, manuales y primer informe.
**Riesgo:** textos legales tardíos. La revisión debe contratarse a más tardar en la semana 4.

## 4. Condiciones para el lanzamiento privado

**Obligatorias**
- Todos los P0 aceptados. Los P1 aplazados tienen aprobación y fecha.
- Cero errores conocidos de acceso cruzado, pérdida de datos o exposición de datos personales.
- Copia restaurada con éxito.
- Textos legales revisados y publicados.
- Una solicitud real o supervisada completada de principio a fin.
- Oferta mínima propuesta: **15 negocios y 300 publicaciones**, con al menos 3 negocios por vertical.

**No son requisito:** 50 negocios, 1.000 publicaciones ni 100 negocios.

Si no se cumple la oferta mínima, se prolonga la captación sin abrir al público.

## 5. Metas de validación

La columna de resultado está vacía a propósito.

| Indicador | Meta propuesta | Fuente | Resultado real |
|---|---|---|---|
| Entrevistas comerciales | 10–15 | Fichas de entrevista | Pendiente |
| Entrevistas a consumidores | 5–8 | Fichas de entrevista | Pendiente |
| Negocios al abrir | 15 | `businesses` activos | Pendiente |
| Negocios incorporados | 50, meta posterior a la apertura | `businesses` activos | Pendiente |
| Publicaciones al abrir | 300 | `listings` publicadas | Pendiente |
| Publicaciones cargadas | 1.000, meta posterior a la apertura | `listings` | Pendiente |
| Publicaciones completas | ≥ 80% | Foto, categoría, descripción, y precio o «a consultar» | Pendiente |
| Búsquedas sin resultados clasificadas | 100% semanal de términos repetidos 2 veces o más | `search_term_reviews` | Pendiente |
| Clics de WhatsApp registrados | ≥ 95% en prueba controlada | Prueba frente a `contact_events` | Pendiente |
| Solicitudes con al menos una cotización en 24 h | ≥ 60% | `service_requests` | Pendiente |
| Solicitudes completadas de principio a fin | ≥ 5 | `service_requests` | Pendiente |

Todos los umbrales son hipótesis. Se revisan cuatro semanas después de abrir.

## 6. Brecha de incorporación

| Concepto | Cálculo | Resultado |
|---|---|---:|
| Horas reservadas en semanas 7–12 | 10 + 9 + 14 | 33 h |
| A 2 horas por negocio | 33 / 2 | 16 negocios |
| A 3 horas por negocio | 33 / 3 | 11 negocios |
| Horas necesarias para 50 negocios | 50 × 2 a 3 | 100–150 h |

Alcanzar 50 dentro del plazo exige entre **67 y 117 horas adicionales** de otra persona, o unas semanas más después de abrir. El umbral de 15 negocios también requiere acercarse a 2 horas por negocio. El tiempo por negocio es un supuesto por medir en S4-08.

### Tiempo para entrevistas

Las 33 horas de las semanas 1–6 incluyen también a los consumidores, sin ampliar el calendario:

| Concepto | Supuesto | Horas |
|---|---|---:|
| 15 comercios | 1,5 h con traslado y ficha | 22,5 |
| 8 consumidores | 0,75 h, llamada o encuentro corto | 6 |
| Análisis y listados | Resto | 4,5 |
| **Total** | | **33** |

Es ajustado. Con los mínimos (10 comercios y 5 consumidores) quedarían 14,25 horas para análisis y listados. Si el tiempo no alcanza, se reduce la cantidad de entrevistas, no el análisis.

## 7. Control de cambios y recortes

Cada viernes se comparan horas reales y estimadas.

| Desvío acumulado | Acción |
|---|---|
| Hasta 10% | Usar reserva |
| 10–20% | Aplazar P1 |
| Más de 20% | Replanificar con el fundador; no compensar con horas extra permanentes |

**Orden de recorte de P1 (21 horas):**
1. Reseñas (8 h).
2. Imágenes en lote (3 h).
3. Métricas para el negocio, conservando los eventos (3 h).
4. PWA instalable (2 h).
5. Invitar miembros (3 h).
6. Consulta de auditoría (1 h) y sugerencias sin resultados (1 h).

**Nunca se recorta:** aislamiento, consentimiento, copias, validación de archivos ni privacidad de solicitudes.

## 8. Definición de terminado

- Cumple sus criterios de aceptación.
- Permisos comprobados en API y base de datos.
- Pruebas relevantes aprobadas.
- Errores, carga y estado vacío visibles en la interfaz.
- Probado en móvil.
- Documentación actualizada y desplegado en staging.

## 9. Después del lanzamiento

Semanas 13–16: atender errores, completar la captación, entregar P1 aplazados y revisar métricas. No se inicia carrito, POS ni pagos antes de esa revisión.
