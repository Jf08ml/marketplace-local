# 05. Flujos funcionales y estados

**Estado:** aprobado por el fundador el 21 de diciembre de 2026. Los estados coinciden con el [modelo de datos](04-modelo-datos.md). Los plazos son propuestas configurables.

## Reglas comunes

- Cada transición valida estado anterior, permiso y propiedad dentro de una transacción.
- Repetir una acción ya aplicada devuelve el mismo resultado, sin duplicarla.
- Correos e indexación se registran como tareas en la misma transacción.
- Los cambios de estado se ejecutan mediante funciones de base de datos; ningún rol modifica `status` directamente.
- Un salto de estado no permitido devuelve `409 Conflict`.

## F1. Registro de usuario

```mermaid
flowchart TD
  A[Nombre, correo y contraseña] --> B{¿Acepta términos y datos?}
  B -- No --> A
  B -- Sí --> C{¿Correo ya registrado?}
  C -- Sí --> D[Mismo mensaje en pantalla<br/>y aviso al correo existente]
  C -- No --> E[Crear usuario y consentimiento]
  E --> F[Enviar enlace de un solo uso]
  F --> G{¿Enlace válido?}
  G -- No --> H[Ofrecer reenvío] --> F
  G -- Sí --> I[Cuenta ACTIVE]
```

```mermaid
stateDiagram-v2
  [*] --> PENDING_VERIFICATION
  PENDING_VERIFICATION --> ACTIVE: verifica correo
  ACTIVE --> SUSPENDED: plataforma
  SUSPENDED --> ACTIVE: plataforma
  ACTIVE --> DELETED: solicitud aprobada
  PENDING_VERIFICATION --> DELETED: solicitud o 30 días
  DELETED --> [*]
```

## F2. Registro de organización

```mermaid
flowchart TD
  A{¿Quién registra?}
  A -- Propietario --> B[Tipo de organización y datos legales]
  B --> C{¿Documento ya registrado?}
  C -- Sí --> D[Bloquear y enviar a soporte<br/>sin revelar al titular]
  C -- No --> E[Crear organización y membresía OWNER]
  A -- Plataforma, asistido --> F[Crear organización sin propietario]
  F --> G[Invitar al propietario]
  G --> H{¿Acepta invitación y términos?}
  H -- No --> I[No se puede publicar]
  H -- Sí --> J[Confirma datos legales] --> E
  E --> K[Registrar owner_accepted_at]
```

```mermaid
stateDiagram-v2
  [*] --> ACTIVE
  ACTIVE --> SUSPENDED: plataforma
  SUSPENDED --> ACTIVE: plataforma
  ACTIVE --> CLOSED: propietario
  SUSPENDED --> CLOSED: plataforma
  CLOSED --> [*]
```

`ACTIVE` permite usar el panel. Para publicar se necesita, además, `owner_accepted_at`.

**Precisiones de S3-02:** la plataforma no escribe los datos legales, porque los declara quien responde por ellos. Aceptar la invitación da entrada al panel; confirmar los datos legales y los términos registra `owner_accepted_at`. Una invitación nueva al propietario anula la anterior.

La carga asistida termina cuando el propietario acepta. Después, la plataforma no edita su contenido; el propietario puede importar con acompañamiento presencial o remoto.

## F3. Creación de negocio

```mermaid
flowchart TD
  A[Nombre, categorías y WhatsApp] --> B[Negocio DRAFT]
  B --> C{¿Atiende en un local?}
  C -- Sí --> D[Sucursal, horario y punto en el mapa]
  C -- No --> E[Base privada: oculta o aproximada]
  D --> F{¿Ofrece servicios?}
  E --> G[Perfil de servicios y cobertura]
  F -- Sí --> G
  F -- No --> H[Revisar requisitos]
  G --> H
  H --> I{¿Está completo?}
  I -- No --> J[Mostrar lo que falta] --> H
  I -- Sí --> K[Enviar a verificación]
```

**Requisitos:** datos legales, categoría principal, WhatsApp y al menos una sucursal pública o una zona de cobertura.

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PENDING_VERIFICATION: enviar
  PENDING_VERIFICATION --> ACTIVE: aprobar
  PENDING_VERIFICATION --> REJECTED: rechazar
  REJECTED --> PENDING_VERIFICATION: corregir y reenviar
  ACTIVE --> SUSPENDED: plataforma
  SUSPENDED --> ACTIVE: plataforma
  DRAFT --> ARCHIVED: propietario
  REJECTED --> ARCHIVED: propietario
  ACTIVE --> ARCHIVED: propietario
  ARCHIVED --> [*]
```

## F4. Verificación de negocio

```mermaid
sequenceDiagram
  actor N as Negocio
  participant S as Plataforma
  actor R as Revisor
  N->>S: Enviar verificación
  S->>R: Aparece en la bandeja
  R->>S: Tomar revisión
  R->>S: Registrar comprobaciones
  alt Falta información
    S-->>N: Pedir corrección con motivo
    N->>S: Corregir y reenviar
  else Aprobada
    S->>S: Negocio ACTIVE y publicar pendientes sin alertas
    S-->>N: Avisar aprobación
  else Rechazada
    S-->>N: Avisar motivo
  end
```

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED
  SUBMITTED --> IN_REVIEW: revisor
  IN_REVIEW --> NEEDS_INFO: pedir datos
  NEEDS_INFO --> SUBMITTED: negocio reenvía
  IN_REVIEW --> APPROVED
  IN_REVIEW --> REJECTED
  APPROVED --> [*]
  REJECTED --> [*]
```

- Durante `NEEDS_INFO`, el negocio sigue en `PENDING_VERIFICATION`.
- Un nuevo intento tras un rechazo crea otra verificación.
- Cambiar razón social o documento obliga a verificar de nuevo; el negocio permanece activo durante la revisión, salvo que el revisor lo suspenda.
- **Precisiones de S3-02:** si cambian el nombre legal o el documento, se quita `verified_at` y se abre otra verificación; si ya la estaban revisando, vuelve a la bandeja. Cambiar el nombre comercial, el contacto o la ubicación no obliga a verificar de nuevo. Un negocio activo no se rechaza: se pide información o se suspende (S4-06). Al aprobar se comprueban otra vez los requisitos. Si el correo de aviso falla, la decisión se guarda y el revisor lo sabe.
- La insignia dirá «Datos verificados». No garantiza la calidad del servicio.

## F5. Creación de publicación

```mermaid
flowchart TD
  A[Crear DRAFT] --> B[Categoría, datos, precio e imágenes]
  B --> C[Publicar]
  C --> D{¿Datos completos y propietario aceptado?}
  D -- No --> B
  D -- Sí --> E{¿Dentro del límite?}
  E -- No --> F[Informar límite]
  E -- Sí --> G{¿Negocio ACTIVE y sin alertas?}
  G -- Sí --> H[PUBLISHED y tarea de indexación]
  G -- No --> I[PENDING_REVIEW]
```

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PUBLISHED: negocio activo sin alertas
  DRAFT --> PENDING_REVIEW: negocio pendiente o alerta
  PENDING_REVIEW --> PUBLISHED: aprobar
  PENDING_REVIEW --> REJECTED: rechazar
  REJECTED --> DRAFT: corregir
  PUBLISHED --> PAUSED: negocio
  PAUSED --> PUBLISHED: negocio
  PUBLISHED --> PENDING_REVIEW: edición con alerta
  PUBLISHED --> SUSPENDED: plataforma
  SUSPENDED --> PUBLISHED: restaurar
  DRAFT --> ARCHIVED
  PAUSED --> ARCHIVED
  PUBLISHED --> ARCHIVED
  REJECTED --> ARCHIVED
  ARCHIVED --> [*]
```

- El límite es por organización. Cuentan `PUBLISHED`, `PAUSED` y `PENDING_REVIEW`.
- Precio y disponibilidad se informan una vez para todo el negocio, no por sucursal.
- Al terminar el programa Fundadores, el excedente se pausa según las [condiciones](02-prd-mvp.md#12-programa-negocios-fundadores); no se borra.
- Las alertas son reglas simples: palabras prohibidas, precio atípico o enlaces. No hay moderación automática por IA. S3-01 implementa solo la de enlaces; las otras dos esperan una lista de palabras y unos umbrales aprobados.

**Precisiones de S3-01:**
- Mientras el negocio no esté `ACTIVE`, todo lo que se publica queda `PENDING_REVIEW`. El negocio puede corregirlo, pero no retirarlo ni archivarlo.
- Volver a publicar una pausada comprueba de nuevo el negocio y las alertas, así que puede pasar a `PENDING_REVIEW`.
- Si la organización ya supera su límite, volver a publicar cuenta solo las publicadas y en revisión. Así el propietario elige cuáles conserva.
- Las publicaciones de negocios archivados no cuentan para el límite.
- Guardar una `REJECTED` la devuelve a `DRAFT` y conserva el motivo. Editar una `SUSPENDED` no cambia su estado.
- La foto y la descripción se recomiendan, pero no son obligatorias.
- Cambiar el precio o la disponibilidad, o pulsar «Sigue vigente», renueva la fecha de confirmación. Cambiar el texto no.
- Un empleado crea y edita, pero no publica, pausa ni archiva.

## F6. Importación masiva

```mermaid
sequenceDiagram
  actor C as Comercio
  participant A as API
  participant S as Almacenamiento
  participant W as Worker
  C->>A: Solicitar subida
  A-->>C: URL firmada
  C->>S: Subir CSV o XLSX
  C->>A: Crear importación
  A->>W: Tarea de validación
  W->>S: Leer con límites
  W->>W: Validar cada fila
  W-->>C: Vista previa y errores
  C->>A: Confirmar filas válidas
  A->>W: Tarea de importación
  loop Bloques de 100
    W->>W: Crear o actualizar por código
  end
  W-->>C: Resumen y errores descargables
```

```mermaid
stateDiagram-v2
  [*] --> UPLOADED
  UPLOADED --> VALIDATING
  VALIDATING --> READY: hay filas válidas
  VALIDATING --> FAILED: archivo inválido o sin filas válidas
  READY --> IMPORTING: confirma
  READY --> CANCELLED: cancela o 7 días
  IMPORTING --> COMPLETED: sin errores
  IMPORTING --> COMPLETED_WITH_ERRORS: filas inválidas o fallidas
  IMPORTING --> FAILED: agota reintentos, sin permiso o negocio archivado
  COMPLETED --> [*]
  COMPLETED_WITH_ERRORS --> [*]
  FAILED --> [*]
  CANCELLED --> [*]
```

**Filas:** `PENDING` → `VALID` o `INVALID`; `VALID` → `IMPORTED`, `FAILED` o `SKIPPED`.

**Decisión por fila válida:**

```mermaid
flowchart TD
  A{¿Tiene código?}
  A -- Sí --> B{¿Existe en el negocio?}
  B -- No --> J{¿Coincide con una publicación sin código?}
  J -- No --> C[Crear]
  J -- Sí --> G
  B -- Sí --> D{¿Está archivada?}
  D -- No --> E[Actualizar campos informados]
  D -- Sí --> F[SKIPPED: ARCHIVED_LISTING]
  A -- No --> K{¿Coincide la huella?}
  K -- No --> C
  K -- Sí --> G{¿Qué eligió el usuario?}
  G -- SKIP_DUPLICATES --> H[SKIPPED: POSSIBLE_DUPLICATE]
  G -- CREATE_ALL --> C
```

- La comparación se repite al importar, porque el catálogo pudo cambiar después de la vista previa.
- Las filas omitidas aparecen en el resumen y no cuentan como error.

- Por defecto se crean borradores. Si se elige publicar, se aplican las reglas de F5; lo que supera el límite queda en borrador y se avisa en su fila.
- Las filas sin código siguen la decisión del diagrama siguiente.
- Un reintento solo toma las filas pendientes: crear la publicación y marcar su fila ocurren juntos.
- Si falla a mitad, el reintento continúa con las filas pendientes. Los bloques terminados no se revierten.
- Las publicaciones que no aparecen en el archivo **no** se archivan.
- **Imágenes en lote (S4-11):** van aparte de la importación, en `/panel/:org/publicaciones/fotos`. Cada archivo se asocia por su nombre con el código de la publicación o, si no tiene, con su título. No se usa la columna `imagenes` prevista al inicio: obligaría a escribir cada nombre dos veces y no serviría para lo ya publicado.
  - `A100.jpg` es la portada; `A100-2.jpg` y `A100 (2).jpg`, las siguientes. El nombre completo manda: si existe el código `TUB-12`, no es la foto 12 de `TUB`.
  - Si un nombre no coincide o sirve para dos publicaciones, no se adivina. Antes de subir se muestra a dónde va cada foto y cuáles quedan por fuera, con el motivo.
  - Las publicaciones que ya tienen fotos se omiten, salvo que se elija agregarlas. Así, repetir el lote tras un corte no duplica.
  - Hasta 200 fotos por lote, de una en una. Cada publicación se guarda al terminar las suyas; si algo falla, se reintenta solo lo que falta.

## F7. Búsqueda de productos

```mermaid
flowchart TD
  A[Texto y filtros] --> B[Normalizar y expandir sinónimos]
  B --> C[Texto completo + similitud]
  C --> D[Filtrar con vistas públicas]
  D --> E{¿Hay resultados?}
  E -- Sí --> F[Ordenar y mostrar]
  E -- No --> G[Sugerir categorías<br/>o solicitud de servicio]
  F --> H[Registrar evento sin datos personales]
  G --> H
  H --> I[Bandeja de búsquedas sin resultados]
```

La búsqueda no tiene estados. El registro del evento ocurre después de responder y su fallo no afecta al usuario. Clasificación de una búsqueda sin resultados: `sin revisar` → `NO_SUPPLY`, `MISSING_SYNONYM`, `TYPO`, `OUT_OF_SCOPE` o `SPAM`.

## F8. Búsqueda geográfica

```mermaid
flowchart TD
  A[Buscar cerca] --> B{¿Autoriza ubicación?}
  B -- Sí --> C[Usar punto redondeado, sin guardarlo en los registros]
  B -- No --> D[Elegir barrio] --> E[Usar centro del barrio]
  C --> F{Tipo}
  E --> F
  F -- Producto --> G[Sucursales públicas dentro del radio]
  F -- Servicio --> H[Coberturas de la ciudad o del barrio; por radio, preguntar]
  G --> I[Ordenar por relevancia y distancia]
  H --> I
  I --> J[Lista; mapa solo si se abre]
```

- La distancia corresponde a la sede. La disponibilidad es general del negocio y se muestra con el aviso «Confirma precio y disponibilidad en la sede antes de ir».
- Radio inicial: 5 km, ampliable. Si hay pocos resultados se sugiere ampliar, sin hacerlo en silencio.
- Una ubicación `APPROXIMATE` usa el centro del barrio e indica «aproximada». Una `HIDDEN` no aparece en el mapa.
- Una cobertura por barrio se compara con el barrio elegido. Con GPS, mientras no haya límites ni centros de barrios, se muestra con «Pregunta si llega hasta tu zona».
- Una cobertura por radio nunca se compara con el punto: aparece siempre con ese mismo texto, para no revelar su centro.

## F9. Contacto por WhatsApp

```mermaid
sequenceDiagram
  actor U as Visitante
  participant W as Web
  participant A as API
  participant X as WhatsApp
  U->>W: Tocar «WhatsApp»
  W-)A: Registrar clic en segundo plano
  W->>X: Abrir wa.me con mensaje
  A->>A: Guardar contact_event
```

No tiene estados. Mide **intención de contacto**, no mensajes enviados, ventas ni servicios. La plataforma no lee la conversación.

## F10. Solicitud de servicio

```mermaid
flowchart TD
  A[Elegir servicio] --> B[Describir, barrio y fotos]
  B --> C{¿Sesión con correo verificado?}
  C -- No --> D[Ingresar y conservar borrador en el navegador] --> E
  C -- Sí --> E[Contacto y dirección privados]
  E --> F{Distribución}
  F -- Un negocio --> G[DIRECT]
  F -- Varios --> H[MATCHED: servicio + cobertura<br/>máximo 5]
  G --> I{¿Hay destinatarios?}
  H --> I
  I -- Sí --> J[Solicitud OPEN y avisos]
  I -- No --> K[No enviar; mostrar negocios<br/>y registrar falta de oferta]
```

En `MATCHED` se eligen negocios activos que aceptan solicitudes, priorizando cercanía y luego quien haya recibido menos solicitudes recientes. No se cobra por posición.

```mermaid
stateDiagram-v2
  [*] --> OPEN
  OPEN --> QUOTED: primera cotización
  QUOTED --> OPEN: sin cotizaciones vigentes
  QUOTED --> ACCEPTED: cliente acepta
  ACCEPTED --> IN_PROGRESS: proveedor inicia
  IN_PROGRESS --> AWAITING_CONFIRMATION: proveedor termina
  AWAITING_CONFIRMATION --> COMPLETED: cliente confirma o 7 días
  AWAITING_CONFIRMATION --> DISPUTED: cliente no está conforme
  DISPUTED --> COMPLETED: plataforma
  DISPUTED --> CANCELLED: plataforma
  OPEN --> EXPIRED: 7 días
  QUOTED --> EXPIRED: 7 días después de la última cotización
  OPEN --> CANCELLED: cliente
  QUOTED --> CANCELLED: cliente
  ACCEPTED --> CANCELLED: cliente o proveedor
  IN_PROGRESS --> CANCELLED: cualquiera, con motivo
  COMPLETED --> [*]
  CANCELLED --> [*]
  EXPIRED --> [*]
```

El plazo de 7 días usa `completion_method = AUTO`. En una disputa la plataforma registra el resultado; no devuelve dinero, porque no lo recibió.

## F11. Recepción de cotizaciones

```mermaid
sequenceDiagram
  actor T as Proveedor
  participant S as Sistema
  actor C as Cliente
  actor P as Plataforma
  S-->>T: Correo de nueva solicitud
  T->>S: Abrir solicitud
  Note over T,S: Ve barrio y fotos, no dirección ni teléfono
  alt Cotiza
    T->>S: Ítems, total y vigencia
    S-->>C: Cotización disponible
  else Declina
    T->>S: Motivo opcional
  else Sin respuesta en 4 horas hábiles
    S-->>P: Bandeja de pendientes
    P->>T: Aviso manual por WhatsApp
  end
```

**Destinatario:** `NOTIFIED` → `VIEWED` → `QUOTED` o `DECLINED`. Puede cotizar o declinar sin pasar por `VIEWED`. Pasa a `CLOSED` cuando la solicitud termina o se acepta a otro.

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED
  SUBMITTED --> ACCEPTED: cliente acepta
  SUBMITTED --> REJECTED: cliente rechaza o acepta otra
  SUBMITTED --> WITHDRAWN: proveedor retira
  SUBMITTED --> EXPIRED: fin de vigencia
  ACCEPTED --> [*]
  REJECTED --> [*]
  WITHDRAWN --> [*]
  EXPIRED --> [*]
```

El proveedor ve el historial de la solicitud solo después de ser aceptado.

Una cotización aceptada no cambia si luego se cancela el servicio; la cancelación queda en la solicitud.

## F12. Aceptación de cotización

```mermaid
flowchart TD
  A[Cliente toca Aceptar] --> B[Bloquear la solicitud]
  B --> C{¿Solicitud QUOTED y cotización vigente?}
  C -- No --> D[409: mostrar estado actual]
  C -- Sí --> E[Cotización ACCEPTED]
  E --> F[Otras vigentes REJECTED]
  F --> G[Solicitud ACCEPTED, destinatarios restantes CLOSED]
  G --> H[Habilitar datos privados al proveedor]
  H --> I[Historial, auditoría y avisos]
```

Todo sucede en la función `accept_quote`, dentro de una transacción. Antes de confirmar, el cliente ve qué datos compartirá. Al completar o cancelar, la plataforma retira el acceso, pero no puede borrar lo que el proveedor ya haya visto.

## F13. Moderación de publicaciones

```mermaid
flowchart TD
  A[Reporte de usuario] --> C[Bandeja]
  B[Alerta al publicar] --> C
  C --> D[Revisar contenido e historial]
  D --> E{Decisión}
  E -- Correcto --> F[Desestimar o aprobar]
  E -- Corregible --> G[Rechazar con motivo]
  E -- Grave --> H[Suspender publicación o negocio]
  F --> I[Registrar acción]
  G --> I
  H --> I
  I --> J[Avisar al negocio]
  J --> K{¿Pide revisión?}
  K -- Sí --> D
```

**Reporte:** `OPEN` → `IN_REVIEW` → `RESOLVED` (con acción) o `DISMISSED` (sin acción).

- Los estados de la publicación están en F5. Una publicación ya visible con un problema corregible se suspende y se restaura al corregirse.
- El negocio no conoce la identidad de quien reportó.
- La petición de revisión se recibe por el canal de soporte; no hay módulo de apelaciones.
- **Precisiones de S4-06:**
  - Solo se reporta lo que está a la vista. Hay que tomar el reporte antes de decidirlo.
  - Desestimar exige motivo, queda en la auditoría y no se avisa. Suspender cierra los demás reportes abiertos de lo mismo.
  - Desde una publicación reportada se puede suspender su negocio. Las publicaciones del negocio no cambian de estado y vuelven con él.
  - Solo se suspende lo visible: una publicación pausada no, según F5. Mientras esté suspendida, el negocio puede corregirla, pero no publicarla, pausarla ni archivarla.
  - Restaurar no comprueba el límite de publicaciones: lo decide la plataforma.
  - Si el negocio cambió sus datos legales estando suspendido, al restaurarlo se abre otra verificación.
  - Suspender la organización oculta todo y cierra su panel; el motivo llega solo por correo.

## F14. Reseñas verificadas

```mermaid
flowchart TD
  A[Solicitud COMPLETED] --> B[Invitar al cliente]
  B --> C{¿Es el solicitante, no miembro,<br/>sin reseña y dentro de 60 días?}
  C -- No --> D[No permitir]
  C -- Sí --> E{¿Se completó automáticamente?}
  E -- Sí --> F[Cliente declara que recibió el servicio]
  E -- No --> G[Calificación y comentario]
  F --> G
  G --> H{¿Tiene alertas?}
  H -- Sí --> I[PENDING_MODERATION]
  H -- No --> J[PUBLISHED y actualizar promedio]
```

```mermaid
stateDiagram-v2
  [*] --> PENDING_MODERATION: con alerta
  [*] --> PUBLISHED: sin alerta
  PENDING_MODERATION --> PUBLISHED: aprobar
  PENDING_MODERATION --> REJECTED: rechazar
  PUBLISHED --> HIDDEN: moderar
  HIDDEN --> PUBLISHED: restaurar
  REJECTED --> [*]
```

La plataforma no oculta una reseña por ser negativa. Si la solicitud termina `CANCELLED`, no hay reseña verificada.

## Futuro: pedidos

Fuera del MVP. **El pedido se registra antes de confirmar disponibilidad.**

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> CONFIRMED: comercio confirma
  PENDING --> REJECTED: sin disponibilidad
  PENDING --> EXPIRED: sin respuesta
  PENDING --> CANCELLED: cliente
  CONFIRMED --> PREPARING
  CONFIRMED --> CANCELLED: según política
  PREPARING --> READY
  PREPARING --> CANCELLED: según política
  READY --> OUT_FOR_DELIVERY: domicilio
  READY --> DELIVERED: recoge en tienda
  READY --> CANCELLED: no recogido
  OUT_FOR_DELIVERY --> DELIVERED
  OUT_FOR_DELIVERY --> DELIVERY_FAILED
  DELIVERY_FAILED --> OUT_FOR_DELIVERY: reintento
  DELIVERY_FAILED --> CANCELLED
  DELIVERED --> COMPLETED
  REJECTED --> [*]
  EXPIRED --> [*]
  CANCELLED --> [*]
  COMPLETED --> [*]
```

- El pago tendrá su **propia** máquina de estados; un pedido confirmado no implica un pago aprobado.
- La reserva de inventario ocurriría en `CONFIRMED`; cancelar la libera.
- Solo `COMPLETED` habilitaría una reseña verificada.
