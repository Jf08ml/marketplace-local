# 01. Análisis crítico actualizado

**Estado:** aprobado por el fundador el 21 de diciembre de 2026 · **Fecha:** 21 de diciembre de 2026

Este documento reemplaza a la propuesta inicial en alcance, calendario y decisiones técnicas. La propuesta sigue vigente como visión de largo plazo.

## 1. Evaluación del proyecto

**Conclusión:** el proyecto es técnicamente viable para un solo desarrollador con el alcance aprobado. El límite principal no es el software: es **conseguir y cargar la oferta** con el mismo par de manos que programa.

| Dimensión | Evaluación |
|---|---|
| Problema | Plausible y concreto («¿dónde consigo esto en Neiva?»), pero sin validar con entrevistas |
| Diferenciador | Cobertura local profunda y búsqueda con nombres populares. No es la tecnología en sí |
| Viabilidad técnica | Alta. No hay componentes experimentales; el punto más delicado es el aislamiento entre organizaciones |
| Viabilidad del calendario | Ajustada. 12 semanas suman 480 horas; unas 40 quedan como reserva |
| Viabilidad comercial | Desconocida. No hay evidencia de disposición de pago |
| Ingresos en el MVP | Cero, por diseño |

### Hallazgo que afecta el lanzamiento

El plan de sprints reserva unas **33 horas** para incorporar negocios (semanas 7 a 12). Si cada negocio exige entre 2 y 3 horas entre visita, fotos, carga y capacitación, el fundador solo alcanzaría entre **11 y 16 negocios**, no 50. El tiempo por negocio es un supuesto que se medirá con los primeros cinco.

Propuesta: lanzar en privado con un umbral menor y tratar los 50 negocios y 1.000 publicaciones como meta posterior, o contratar apoyo para la carga. Ver [decisión D-01](08-riesgos-y-decisiones.md#8-decisiones-que-necesitan-aprobación).

## 2. Decisiones aprobadas

| # | Decisión | Consecuencia técnica |
|---|---|---|
| 1 | MVP de descubrimiento, contacto y solicitudes | No existen tablas de pedidos ni pagos en el MVP |
| 2 | Tres verticales iniciales | Las demás categorías existen, pero con `is_active = false` |
| 3 | Next.js, NestJS, PostgreSQL + PostGIS | Búsqueda y tareas asíncronas dentro de PostgreSQL |
| 4 | Independencia total de AgenditApp | Sin código, datos, dominio ni usuarios compartidos |
| 5 | Un desarrollador, 40 h semanales, 10–12 semanas | Un solo módulo complejo a la vez |
| 6 | Sin custodia de dinero | Los pagos entre cliente y negocio ocurren fuera de la plataforma |
| 7 | Reseña verificada solo con solicitud o pedido registrado | Un clic en WhatsApp nunca habilita una reseña |

## 3. Alcance definitivo del MVP

Prioridades según el [PRD](02-prd-mvp.md#6-prioridades). Lo no indicado es P0.

1. Registro, inicio de sesión y recuperación de cuenta.
2. Organizaciones, negocios, sucursales, miembros y permisos. Invitar empleados es **P1**.
3. Categorías y subcategorías de las tres verticales.
4. Publicaciones de productos y servicios, con galería.
5. Buscador con filtros, tolerancia a errores y sinónimos.
6. Búsqueda geográfica y mapa.
7. Página pública indexable de cada negocio y publicación.
8. Contacto por WhatsApp con registro de clics.
9. Solicitudes de servicio, cotizaciones y seguimiento.
10. Panel de comercios y panel de plataforma.
11. Carga masiva CSV/XLSX. Las imágenes en lote son **P1**; subirlas desde cada publicación es P0.
12. Verificación de negocios y moderación.
13. Analítica básica. El resumen de métricas para cada negocio es **P1**.
14. Diseño responsive (**P0**) y PWA instalable (**P1**).
15. Reseñas verificadas de servicios (**P1**).

Favoritos, ingreso con Google y vínculo con productos comunes son **P2**: no tienen horas asignadas.

**Verticales activas:** ferreterías y repuestos; técnicos y servicios del hogar; técnicos de celulares y tecnología.

## 4. Funcionalidades excluidas

| Excluido | Qué queda preparado |
|---|---|
| Carrito, pedidos y checkout | Ofertas con precio y máquina de estados documentada |
| Pagos y split payments | Montos con moneda explícita; sin tablas de pago |
| POS, caja e inventario avanzado | Diseño de inventario y movimientos por sucursal |
| Domicilios | Direcciones y coordenadas normalizadas |
| Alquileres, inmuebles y clasificados | Campo `listing_type` ampliable |
| IA conversacional | Eventos de búsqueda como base de aprendizaje |
| Suscripciones y cobro | Límite de publicaciones configurable por organización |

## 5. Dependencias

```mermaid
flowchart LR
  A[Identidad y organizaciones] --> B[Negocios y sucursales]
  B --> C[Publicaciones]
  D[Territorio y categorías] --> B
  E[Archivos y tareas] --> C
  C --> F[Búsqueda y mapa]
  C --> G[Importación masiva]
  B --> H[Verificación y moderación]
  H --> F
  F --> I[WhatsApp y analítica]
  B --> J[Solicitudes y cotizaciones]
  J --> K[Reseñas verificadas]
  L[Entrevistas] -.valida.-> D
```

**Externas:** alojamiento, almacenamiento S3, proveedor de mapas, correo transaccional, dominio, revisión legal y datos territoriales de Neiva. Ver [documento 08](08-riesgos-y-decisiones.md).

## 6. Riesgos principales

| Riesgo | Por qué importa | Respuesta |
|---|---|---|
| Poca oferta al abrir | Un buscador vacío no recibe segunda visita | Umbral mínimo de lanzamiento por vertical |
| Técnicos que no ven el correo | Las solicitudes quedarían sin cotizar | Bandeja de solicitudes sin atender y aviso manual por WhatsApp |
| Fuga de datos entre organizaciones | Daño legal y de confianza | Doble control: API y Row Level Security |
| Sobrecarga del fundador | Retrasa programa y captación a la vez | Reserva semanal y lista de recortes acordada |
| Datos desactualizados | Precios o existencias falsas | Fecha de última confirmación visible |

## 7. Supuestos por validar

Ninguno está comprobado.

| Supuesto | Cómo se valida | Si es falso |
|---|---|---|
| Los habitantes tienen dificultad para encontrar repuestos y técnicos | 5–8 entrevistas a consumidores y búsquedas reales | Revisar la propuesta de valor |
| Los negocios mantendrán la información actualizada | Seguimiento a los primeros negocios | Recordatorios o caducidad de publicaciones |
| Los precios y existencias generales por negocio son suficientes | Entrevistas y mensajes de WhatsApp | Adelantar ofertas por sucursal |
| Los comercios pueden entregar un listado de productos | Pedir una muestra en la entrevista | Más carga asistida y menos autoservicio |
| Los técnicos cotizarán desde la plataforma | Piloto con solicitudes reales | Simplificar la cotización o moverla a WhatsApp |
| Los usuarios tienen y revisan correo electrónico | Preguntar en entrevistas | Evaluar ingreso por teléfono |
| Existe disposición de pago | [Plan de investigación](09-plan-investigacion-comercial.md) | Revisar planes antes de construir SaaS |

## 8. Decisiones técnicas pendientes

| Tema | Recomendación | Cuándo se cierra |
|---|---|---|
| ORM | Drizzle | Aprobado con la arquitectura |
| Mapas | Mapbox, tras probar direcciones reales de Neiva | Sprint 1 |
| Autenticación | Implementación propia mínima con Argon2id | Decidida en Sprint 1 (ver documento 03, §6) |
| Alojamiento | Render + Cloudflare R2 | Aprobado con la arquitectura; falta autorizar la contratación |
| Aviso de solicitudes por WhatsApp | Manual en el MVP; API después | Al medir el tiempo de respuesta |

## 9. Contradicciones detectadas y resolución

| # | Contradicción | Resolución |
|---|---|---|
| 1 | POS y pagos aparecían en el MVP y también en los meses 4 y 5 | Fuera del MVP |
| 2 | Se prometía administrar ventas y un mes premium inexistente | Negocios Fundadores solo ofrece funciones disponibles |
| 3 | Reseñas «verificadas» a partir de contactos | Exigen una solicitud completada |
| 4 | El comercio confirmaba antes de registrarse el pedido | El pedido nace en `PENDING` |
| 5 | Comisiones cobradas por separado con montos muy pequeños | No se proyectan hasta tener un cobro viable |
| 6 | Plan Business sumaba $6.000.000 | Son $5.995.000 (ver sección 10) |
| 7 | `organizations` y `businesses` se confundían | Definidos en el [modelo de datos](04-modelo-datos.md#2-organizations-frente-a-businesses) |
| 8 | Comparar ofertas exigía un catálogo común | Vínculo opcional a `products` |
| 9 | El plan gratuito limita a 10 publicaciones, pero 50 negocios × 10 son 500, no 1.000 | 200 para Fundadores, según las [condiciones del programa](02-prd-mvp.md#12-programa-negocios-fundadores) |
| 10 | Reseñas y favoritos están en el modelo solicitado, pero no en la lista aprobada del MVP | Reseñas como P1, porque se pidió su flujo; favoritos como P2 |
| 11 | El inventario avanzado está excluido, pero se pidieron sus tablas | Se diseñan ahora y se crean cuando se implemente el módulo |
| 12 | Las ferreterías no podrán tener reseñas verificadas sin pedidos | Limitación aceptada del MVP: solo habrá reseñas de servicios |
| 13 | La búsqueda por cercanía podía sugerir existencias en cada sucursal | Precio y disponibilidad son **generales por negocio**; la distancia solo indica dónde queda la sede |
| 14 | Importar dos veces podía duplicar filas sin código | Se omiten por defecto las coincidencias; solo un código permite actualizar |

## 10. Modelo financiero corregido

Escenario **hipotético**, sin relación con la meta inicial:

| Plan | Negocios | Precio (COP) | Mensual (COP) |
|---|---:|---:|---:|
| Emprendedor | 100 | $29.900 | $2.990.000 |
| Negocio | 150 | $59.900 | $8.985.000 |
| Business | 50 | $119.900 | $5.995.000 |
| **Total SaaS** | **300** | | **$17.970.000** |
| Comisiones hipotéticas | | | $2.800.000 |
| **Total del escenario** | | | **$20.770.000** |

- La meta inicial es captar 100 negocios, muchos de ellos gratuitos.
- Las comisiones **no se contabilizan** hasta que exista una forma rentable de cobrarlas.
- Para planificar caja durante el MVP, los ingresos deben suponerse en **$0**.
