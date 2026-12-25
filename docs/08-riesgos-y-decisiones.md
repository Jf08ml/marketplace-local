# 08. Riesgos, costos y decisiones pendientes

**Estado:** aprobado por el fundador el 21 de diciembre de 2026 · Precios consultados el 21 de diciembre de 2026.

**P** = probabilidad e **I** = impacto: A alto, M medio, B bajo. Son juicios de planificación, no mediciones.

## 1. Riesgos técnicos

| ID | Riesgo | P | I | Mitigación | Señal de alerta |
|---|---|:-:|:-:|---|---|
| RT-01 | Fuga entre organizaciones | M | A | API + RLS + claves compuestas + pruebas | Prueba cruzada fallida |
| RT-02 | Una vista pública expone columnas privadas | M | A | Columnas explícitas y prueba de contrato | Columna nueva sin aprobar |
| RT-03 | RLS bloquea consultas públicas legítimas | M | M | Rol y vistas públicas independientes del panel | Página vacía con datos publicados |
| RT-04 | Contexto de una petición pasa a otra | B | A | `set_config` local a la transacción y ayudante único | Prueba de reutilización fallida |
| RT-05 | Búsqueda irrelevante o lenta | M | A | Consultas reales, sinónimos y medición | p95 > 500 ms |
| RT-06 | Drizzle cambia al salir la 1.0 | A | M | Versión fija y migración planificada | Fin de soporte de 0.x |
| RT-07 | Integración de autenticación más difícil | M | M | Prueba limitada a 8 horas. **Cerrado:** implementación propia (D-02) | Límite superado |
| RT-08 | Memoria insuficiente al procesar imágenes o XLSX | M | M | Límites, concurrencia de 1 y worker separado | Reinicios |
| RT-09 | Tareas repetidas | M | M | Idempotencia | Correos o filas duplicadas |
| RT-10 | Una función `SECURITY DEFINER` omite un permiso | M | A | Lista cerrada, revisión y prueba por actor; sin `EXECUTE` a `PUBLIC` | Prueba negativa fallida |
| RT-11 | Las funciones de transición toman más tiempo del estimado (6–10 h) | M | M | S2-01 escribió tres funciones con bloqueo, permisos y auditoría sin bloquear la tarea, pero sin registrar horas; las de solicitudes son más complejas. Anotar horas en S2-03. Reserva del Sprint 5 y aplazar reseñas | Más de 2 h por función compleja |
| RT-12 | El alojamiento limita roles o permisos necesarios | B | A | En staging los cinco roles se crearon y conectan. Repetir en el proveedor de producción (S5-07) | Error al crear roles o conceder permisos |
| RT-13 | Productos sin código duplicados u omitidos por coincidencia | M | M | Omitir por defecto, explicar el motivo y recomendar códigos | Más de 5% de filas omitidas por error |

## 2. Riesgos comerciales

| ID | Riesgo | P | I | Mitigación |
|---|---|:-:|:-:|---|
| RC-01 | Oferta insuficiente al abrir | A | A | Umbral de lanzamiento y ayuda para cargar |
| RC-02 | No existe disposición de pago | M | A | Investigar antes de construir módulos de pago |
| RC-03 | Usuarios buscan una vez y no vuelven | M | A | Empezar por necesidades concretas y medir vacíos |
| RC-04 | El contacto sale a WhatsApp y se pierde el resultado | A | M | Medir intención y preguntar al negocio periódicamente |
| RC-05 | Los técnicos no responden | M | A | Bandeja de pendientes, avisos y pausa de quienes no contestan |
| RC-06 | Tres verticales dispersan el esfuerzo | M | M | Decidir en la semana 4 cuál recibe más captación |
| RC-07 | El cliente llega a una sede sin el producto, porque la disponibilidad es general | M | A | Aviso visible, fecha de confirmación y contacto previo |
| RC-08 | Fundadores rechazan bajar de 200 a 10 publicaciones | M | M | Condiciones escritas, 30 días de aviso y nada se borra |

## 3. Riesgos operativos

| ID | Riesgo | P | I | Mitigación |
|---|---|:-:|:-:|---|
| RO-01 | El fundador es el único punto de fallo | A | A | Documentación, automatización y acceso de emergencia |
| RO-02 | Incorporar negocios consume el tiempo de desarrollo | A | A | Medir horas y contratar apoyo si se quiere llegar a 50 |
| RO-03 | Información vencida | A | M | Mostrar última confirmación y pedir renovación |
| RO-04 | Acumulación de verificaciones y reportes | M | M | Revisión breve y priorización |
| RO-05 | Fallo o pérdida de base de datos | B | A | Copias en dos lugares y restauración ensayada |

## 4. Riesgos de seguridad

### 4.1 Separación entre marketplace y panel

| Regla | Marketplace público | Panel privado |
|---|---|---|
| Rol | `app_public` | `app_user` |
| Alcance | Aprobado, de todas las organizaciones | Solo la organización activa |
| Mecanismo | Vistas con filas y columnas permitidas | Permisos de API + RLS |
| Sin contexto | Funciona | No devuelve datos |
| Escritura | Solo eventos, mediante funciones | Según permiso; estados mediante funciones |

El worker solo accede al alcance de la tarea en curso. La plataforma consulta datos legales o privados mediante funciones que exigen motivo y dejan auditoría.

**Prohibido:** políticas «ver lo publicado» para `app_user`, consultas del panel con el rol público y credenciales de `app_owner` en ejecución. El diseño completo está en la [arquitectura](03-arquitectura-tecnica.md#7-autorización-y-multi-tenancy).

### 4.2 Otros riesgos

| ID | Riesgo | P | I | Mitigación |
|---|---|:-:|:-:|---|
| RS-01 | XLSX malicioso, comprimido en exceso o con fórmulas | M | A | Límites, sin ejecutar fórmulas, worker y librería mantenida |
| RS-02 | CSV exportado ejecuta fórmulas al abrirse | M | M | Neutralizar prefijos peligrosos |
| RS-03 | Archivo disfrazado de imagen | M | M | Comprobar contenido y volver a generar la imagen |
| RS-04 | Fotos revelan ubicación por GPS | A | A | Eliminar EXIF |
| RS-05 | Fotos de solicitudes quedan públicas | B | A | Bucket privado y enlaces temporales |
| RS-06 | Dirección de un técnico expuesta | M | A | Visibilidad oculta por defecto para `INDIVIDUAL` |
| RS-07 | Robo de cuenta de plataforma | B | A | Segundo factor, sesiones cortas y auditoría |
| RS-08 | Copia masiva de teléfonos o listados | A | M | Límites y teléfono entregado al tocar contacto |
| RS-09 | Clics o vistas falsos | M | M | Límite, descarte de repeticiones y métricas orientativas |
| RS-10 | Worker comprometido por un archivo malicioso | B | A | Credencial propia, alcance por tarea y sin datos privados o legales. Desde S2-05 no puede reactivar tareas terminadas ni leer la cola. En staging comparte proceso con la API, así que ahí la credencial no está separada; en producción sí |
| RS-12 | Inyección SQL en la conexión del panel: RLS confía en el usuario que envía la API | B | A | Consultas parametrizadas, `DatabaseService` como única entrada y sin `sql.raw` con datos recibidos |
| RS-11 | Un enlace temporal de foto se comparte | M | M | Vigencia de 5 minutos |

RS-08 reduce la extracción, pero no la impide: el teléfono comercial es información pública.

## 5. Riesgos legales

Este apartado orienta el diseño; **no es asesoría legal**. Debe revisarlo un abogado colombiano antes de recibir datos reales.

### Ley 1480 de 2011, Estatuto del Consumidor

El [artículo 53](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=44306) regula los portales de contacto. Exige identificar a todos los oferentes en un registro con, como mínimo: nombre o razón social, documento de identificación, dirección física de notificaciones y teléfonos. Un comprador puede consultarlos para presentar una queja o reclamo, y deben entregarse a la autoridad competente que los solicite.

**En el diseño:** estos datos son obligatorios en `organization_legal_info` y se comprueban antes de activar el negocio. La entrega a un comprador será asistida y auditada.

**Preguntas para el abogado:**
1. ¿La plataforma encaja como portal de contacto si también gestiona solicitudes y cotizaciones?
2. ¿Qué cambia al registrar una aceptación, distribuir solicitudes o cobrar comisión?
3. ¿Qué debe demostrar un usuario para consultar los datos del oferente?
4. ¿Qué responsabilidad implica mostrar «Datos verificados»?
5. ¿Qué reglas aplican a publicaciones destacadas y reseñas?

### Ley 1581 de 2012, protección de datos

| Aspecto | Diseño previsto | Por confirmar |
|---|---|---|
| Autorización | Previa, expresa, con versión y fecha | Textos finales |
| Finalidad | Separar servicio y mercadeo | Lista de finalidades |
| Derechos del titular | Canal para consultar, corregir y eliminar | Plazos y procedimiento |
| Proveedores fuera de Colombia | Inventario y contratos | Requisitos de transferencia o transmisión |
| Conservación | Plazos por tipo de dato | Tiempo de datos legales y auditoría |
| Incidentes | Guía y registro | Obligación de informar |

El [Decreto 090 de 2018](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=85039) limita el Registro Nacional de Bases de Datos a sociedades y entidades sin ánimo de lucro con activos superiores a 100.000 UVT, y a personas jurídicas públicas. Estar fuera del registro **no** elimina las demás obligaciones de la Ley 1581. Debe confirmarse que no haya cambios posteriores.

### Verificación, reputación y reclamaciones

- Verificar significa comprobar identidad y contacto, no certificar capacidad técnica, garantía o calidad.
- Algunas actividades pueden requerir credenciales, por ejemplo trabajos eléctricos. No se mostrará «profesional certificado» sin definir qué documento se comprueba.
- Las reseñas negativas no se eliminan por solicitud comercial. Se moderan insultos, datos personales y contenido falso demostrado.
- Hacen falta reglas públicas de moderación, un canal de reclamos y conservación de evidencias.
- Los propietarios declararán que tienen derecho a usar las fotos cargadas.

## 6. Dependencias externas

| Dependencia | Necesaria para | Estado | Alternativa |
|---|---|---|---|
| Alojamiento y PostgreSQL | Sprint 1 | Staging en uso: Vercel y VPS con Dokploy (D-03). Producción sin contratar (D-03b) | Neon o Supabase |
| Mapbox | Sprint 1 | Cuenta y token creados; prueba con 3 de 20 lugares, 3/3 correctos ([S1-07](pruebas/s1-07-mapbox-neiva.md)). S4-01 se hizo sin completar los 20; siguen pendientes. Falta confirmar con Mapbox que cada negocio pueda guardar el punto que marca de su propia sede (términos de producto, cláusula 1.6) | Google Maps |
| Correo transaccional | Sprint 1 | Resend en uso en staging, solo a destinatarios permitidos | Otro proveedor compatible |
| Datos de barrios | Sprint 2 | Lista de la Alcaldía cargada; 88 de 225 con centro de OpenStreetMap ([lista](pruebas/s4-01-centros-barrios.md)). Los demás no dan distancias | Lista manual con centros aproximados |
| Almacenamiento S3 | Sprint 2 | Sin contratar | Otro proveedor S3 |
| Marca y dominio | Sprint 5 | Pendiente | Nombre provisional solo en staging |
| Revisión legal | Semana 4 | Sin contratar | Ninguna para datos reales |
| WhatsApp API | Después del MVP | Sin verificar cuenta ni tarifa en Colombia | Enlaces `wa.me` |

**WhatsApp:** los enlaces del MVP no usan la API. Según [Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), los mensajes se cobran por entrega, categoría y país, y anuncia tarifas más altas de utilidad, autenticación y servicio para Colombia desde el 1 de enero de 2027. No se encontró un valor oficial en esta revisión, por lo que no se presupuesta.

## 7. Costos recurrentes

Valores mensuales en USD, sin impuestos:

| Concepto | Staging | Producción | Fuente |
|---|---:|---:|---|
| Web | $7 | $7 | [Render](https://render.com/pricing), 512 MB |
| API | $7 | $7 | Render, 512 MB |
| Worker | Incluido en API | $7 | Render; se supone la misma tarifa |
| PostgreSQL | $6 | $19 | Render, 256 MB y 1 GB |
| Disco de base de datos | $0,30 | $3 | Render, supuesto de 1 GB y 10 GB a $0,30 |
| Imágenes | $0 | $0 | [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/), hasta 10 GB; después, US$0,0185 por GB al mes. Revisado el 22 de diciembre de 2026. Exige completar una suscripción («checkout»); su documentación no dice si pide tarjeta |
| Mapa | $0 | $0 | [Mapbox](https://www.mapbox.com/pricing/), hasta 50.000 cargas |
| Correo | $0 | $0 | Resend, según [tercero](https://apidog.com/blog/cloudflare-email-service-vs-resend/): 3.000 al mes y 100 al día |
| **Total** | **$20,30** | **$43** | |

- **Ambos ambientes: US$63,30 al mes.** Con una tasa **ilustrativa** de $4.000 COP por dólar serían $253.200 COP. Debe recalcularse con la TRM.
- Queda justo por encima del máximo de $250.000 previsto en la propuesta.
- Si la web necesita 2 GB ($25), el total sube a US$81,30: $325.200 con la misma tasa.
- Las semanas 1–8 solo necesitan staging. Producción empieza en el Sprint 5.
- **Staging real (D-03):** US$0 extra, porque usa el Vercel Pro y el VPS que el fundador ya paga. La tabla queda como referencia para producción.
- No incluye dominio, seguimiento de errores, copias externas adicionales, asesoría legal, marca ni apoyo para captar negocios.

## 8. Decisiones que necesitan aprobación

### Resueltas con tu aprobación de la arquitectura, el PRD y el modelo

| ID | Decisión |
|---|---|
| D-02 | Drizzle 0.45.x; autenticación propia mínima, porque Better Auth guarda el token de sesión sin hash (documento 03, §6) |
| D-04 | Mapbox, **aprobado de forma provisional** el 22 de diciembre de 2026 con evidencia reducida: 3 de 20 lugares de Neiva, todos correctos, y proveedor aislado en `components/map`. Se confirma si los 20 lugares alcanzan 16/20 antes de S4-01; si no, se evalúa Google Maps ([informe](pruebas/s1-07-mapbox-neiva.md)) |
| D-06 | Cuenta con correo verificado para solicitar servicios; buscar y contactar, sin cuenta |
| D-08 | Reseñas y PWA instalable P1; responsive P0; favoritos P2 |
| D-09 | Tablas de inventario diseñadas, sin crear en el MVP |
| D-05 | Fundadores: 200 publicaciones, 6 meses, 100 cupos y sin cobro automático ([condiciones](02-prd-mvp.md#12-programa-negocios-fundadores)); el abogado revisa el texto antes de ofrecerlo |
| D-03 | **Staging** (decidido el 21 de diciembre de 2026): web en Vercel Pro (cuenta personal del fundador) y API con PostgreSQL + PostGIS en el VPS de Vultr que ya tiene, con Dokploy. Sin coste extra. El VPS se comparte **temporalmente** con otro proyecto, con proyecto, red, base de datos, variables y límites de memoria propios ([guía](../deploy/staging/README.md)). **Producción** queda pendiente: máquina propia, sin compartir, antes de S5-07 |

### Pendientes

| ID | Decisión | Recomendación | Fecha límite |
|---|---|---|---|
| **D-03b** | Alojamiento de producción | Máquina o servicio propio, sin compartir con otros proyectos; revisar costos de la sección 7 | Antes de S5-07 |
| **D-01** | Apoyo para incorporar negocios | Abrir con 15 negocios y 300 publicaciones; contratar horas si se quiere llegar antes a 50 | Antes del Sprint 4 |
| **D-07** | Documentos de verificación | Registrar comprobaciones sin guardar copias de cédula, sujeto al abogado | Antes del Sprint 3 |
| **D-10** | Marca, dominio y titular legal | Elegir nombre y definir persona natural o sociedad | Semana 4 |
| **D-11** | Asesoría legal | Revisión acotada de textos, preguntas de la sección 5 y programa Fundadores | Semana 4 |

D-03 quedó resuelta para staging; la parte de producción sigue pendiente como D-03b.
