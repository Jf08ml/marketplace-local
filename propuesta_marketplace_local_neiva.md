# Proyecto: Marketplace local de Neiva

**Dirección estratégica:** marca independiente · comercio híbrido ·
operación híbrida

## 1. Concepto y posicionamiento

Construir una plataforma independiente que nazca en Neiva, Huila, y
pueda convertirse en una red de marketplaces locales para diferentes
ciudades de Colombia.

La plataforma conectará a los habitantes con productos, negocios,
profesionales, servicios y alquileres disponibles en su entorno.

### Decisiones estratégicas

-   **Marca independiente:** no será una extensión visible de
    AgenditApp.
-   **Comercio híbrido:** permitirá descubrir y contactar negocios, pero
    también comprar, reservar y solicitar servicios desde la plataforma.
-   **Operación híbrida:** inicialmente conectará a las partes;
    progresivamente asumirá operaciones de pedidos, pagos, domicilios y
    servicios donde exista una oportunidad rentable.

**Principio central:** no construir simplemente una aplicación de
domicilios, sino una plataforma de infraestructura comercial local que
también permita realizar transacciones.

### Misión

Conectar las necesidades de los habitantes de una ciudad con los
productos, negocios y profesionales que existen en su propio entorno,
facilitando su descubrimiento, comercialización y gestión digital.

### Propuesta de valor por segmento

  -----------------------------------------------------------------------
  Segmento                Problema                Solución
  ----------------------- ----------------------- -----------------------
  Ciudadanos              No saben dónde          Buscador local
                          conseguir algo          

  Comercios               No tienen presencia     Catálogo y marketplace
                          digital suficiente      

  Técnicos                Dependen de             Perfil, reputación y
                          recomendaciones         solicitudes

  Inmobiliarias           Difícil gestionar       Publicaciones y CRM
                          interesados             

  Emprendedores           No pueden pagar un      Tienda digital sencilla
                          ecommerce completo      

  Consumidores            Quieren comprar         Pedidos y pagos
                          localmente              integrados
  -----------------------------------------------------------------------

El nombre de marca debe ser independiente, corto, fácil de pronunciar y
no depender de la palabra Neiva, porque la expansión es parte de la
visión.

------------------------------------------------------------------------

## 2. Arquitectura funcional del producto

El ecosistema tendrá cuatro grandes aplicaciones o experiencias,
compartiendo el mismo backend.

### 2.1 Marketplace

Aplicación pública para ciudadanos.

**Módulos:**

-   Inicio y descubrimiento.
-   Búsqueda inteligente.
-   Categorías y filtros.
-   Productos y servicios.
-   Tiendas y perfiles.
-   Carrito y pedidos.
-   Solicitudes y cotizaciones.
-   Alquileres y reservas.
-   Calificaciones y favoritos.
-   Cuenta, historial y soporte.

**Tipos de publicación:**

-   `PRODUCT`: producto con precio y disponibilidad.
-   `SERVICE`: servicio con precio fijo o cotizable.
-   `RENTAL`: artículo o equipo en alquiler.
-   `PROPERTY`: inmueble en venta o arriendo.
-   `CLASSIFIED`: publicación general.

No todos los negocios tendrán carrito. Una ferretería puede vender
directamente, un plomero puede recibir solicitudes de cotización y una
inmobiliaria puede recibir interesados en un inmueble.

### 2.2 Business OS

Sistema de gestión para negocios. Cada comercio tendrá su propio espacio
de administración y una vitrina pública.

**Módulos compartidos:**

  Módulo        Funcionalidad
  ------------- ---------------------------------
  Dashboard     Resumen del negocio
  POS           Ventas, caja y medios de pago
  Inventario    Existencias y movimientos
  Catálogo      Productos, precios y fotos
  Clientes      Información e historial
  Pedidos       Compras y estados
  Gastos        Egresos y categorías
  Empleados     Usuarios y permisos
  Reportes      Ventas, utilidad y rendimiento
  Marketing     Promociones y campañas
  Marketplace   Publicaciones y posicionamiento

**Módulos especializados por vertical:**

-   **Comercios:** inventario, códigos de barras, proveedores, compras,
    caja, ventas, devoluciones y productos.
-   **Técnicos y profesionales:** agenda, zonas de cobertura,
    solicitudes, cotizaciones, órdenes de trabajo, fotografías y
    seguimiento.
-   **Inmobiliarias y arrendadores:** propiedades, disponibilidad,
    prospectos, visitas, documentos y seguimiento comercial.
-   **Supermercados y tiendas:** POS, inventario, productos por peso,
    domicilios, pedidos y control de caja.

Construir un núcleo común y agregar módulos verticales. No desarrollar
un software diferente para cada categoría.

### 2.3 Operations Center

Centro de operaciones exclusivo para la administración de la plataforma.

-   Comercios registrados y pendientes de aprobación.
-   Documentación y verificación.
-   Publicaciones reportadas.
-   Pedidos pendientes.
-   Pedidos con problemas.
-   Pagos y reembolsos.
-   Solicitudes de servicio.
-   Domiciliarios y operadores.
-   Comisiones.
-   Liquidaciones.
-   Atención al cliente.

**Ejemplo de operación de compra:**

1.  El cliente realiza el pedido.
2.  El comercio confirma disponibilidad.
3.  El sistema registra el pedido.
4.  Si hay entrega, se ofrece un domicilio.
5.  El comercio prepara el producto.
6.  Se entrega al cliente.
7.  Se confirma la operación.
8.  Se calcula la comisión correspondiente.

**Ejemplo de solicitud de servicio:**

1.  El usuario publica su necesidad.
2.  Los profesionales disponibles reciben la solicitud.
3.  Uno o varios presentan cotizaciones.
4.  El cliente elige.
5.  Se agenda el trabajo.
6.  Se registra su finalización.
7.  El cliente califica el servicio.

El sistema debe estar preparado para operar estos procesos, pero la
empresa decidirá cuáles asume realmente y cuándo.

### 2.4 Local Intelligence

Motor inteligente compartido:

-   Búsqueda semántica.
-   Recomendaciones.
-   Asistente de IA.
-   Análisis de demanda.
-   Detección de productos relacionados.
-   Inteligencia comercial.

La IA debe interpretar necesidades y consultar el catálogo y los
servicios registrados. Nunca debe inventar existencias, proveedores,
precios ni compatibilidades.

------------------------------------------------------------------------

## 3. Arquitectura técnica y modelo de datos

Se recomienda una arquitectura modular, multi-tenant y API-first.

No comenzar con microservicios. Para la etapa inicial, un monolito
modular bien organizado será más sencillo de mantener, desplegar y
escalar.

### 3.1 Stack tecnológico recomendado

  Capa                   Tecnología
  ---------------------- ----------------------------
  Marketplace web        Next.js + TypeScript
  Panel administrativo   Next.js + TypeScript
  Backend                NestJS + TypeScript
  Base de datos          PostgreSQL + PostGIS
  Búsqueda               Meilisearch
  Caché                  Redis
  Archivos e imágenes    S3 compatible
  Colas                  BullMQ + Redis
  Tiempo real            WebSockets
  Mapas                  Google Maps o Mapbox
  Notificaciones         WhatsApp Cloud API + email
  Analítica              PostHog

PostgreSQL será la base transaccional principal por la consistencia
requerida en pedidos, pagos e inventarios, las relaciones estructuradas
y las consultas complejas. PostGIS permitirá búsquedas geográficas.
JSONB aportará flexibilidad para atributos específicos de productos y
publicaciones.

### 3.2 Arquitectura lógica

**Frontend** - Marketplace público. - Business OS. - Operations Center.

**API Gateway / Backend NestJS** - Autenticación. - Autorización. -
Validación. - Rate limiting.

**Módulos del backend** - Identity. - Business. - Catalog. -
Inventory. - Marketplace. - Orders. - Services. - Rentals. - POS. -
Payments. - CRM. - Reviews. - Subscriptions. - Notifications. -
Operations.

**Infraestructura de datos** - PostgreSQL + PostGIS. - Redis. -
Meilisearch. - Almacenamiento S3 compatible.

### 3.3 Modelo de datos principal

  Entidad              Responsabilidad
  -------------------- ----------------------------------------
  `users`              Personas registradas
  `organizations`      Empresas y propietarios
  `memberships`        Relación entre usuarios y empresas
  `businesses`         Negocios y proveedores
  `branches`           Sucursales y ubicaciones
  `categories`         Clasificación comercial
  `listings`           Publicaciones del marketplace
  `products`           Catálogo de productos
  `variants`           Referencias y variaciones
  `inventory`          Existencias y movimientos por sucursal
  `service_profiles`   Perfil de técnicos
  `service_requests`   Solicitudes de trabajo
  `properties`         Inmuebles
  `rentals`            Recursos y alquileres
  `orders`             Pedidos
  `order_items`        Productos de cada pedido
  `payments`           Operaciones financieras
  `reviews`            Calificaciones
  `subscriptions`      Planes comerciales
  `commissions`        Ingresos por transacción

### 3.4 Multi-tenancy

Cada organización tendrá un identificador único.

Ejemplos: - Organización A: ferretería. - Organización B: técnico
independiente. - Organización C: inmobiliaria.

Los datos comerciales estarán relacionados con su organización y, cuando
corresponda, con una sucursal.

Esto permitirá que: - Un usuario tenga acceso a varias empresas. - Una
empresa tenga múltiples empleados. - Una empresa gestione varias
sucursales. - Los datos de cada organización estén aislados.

Implementar aislamiento de datos desde el principio, incluyendo
autorización en backend y políticas de seguridad en la base de datos.
Nunca depender únicamente de ocultar información en el frontend.

### 3.5 Separar catálogo, oferta e inventario

Un producto puede existir en varias tiendas.

Ejemplo: ventilador de 18 pulgadas.

  Comercio           Precio Disponibilidad
  -------------- ---------- ----------------
  Ferretería A     \$85.000 3 unidades
  Tienda B         \$79.000 5 unidades
  Almacén C        \$89.000 Confirmar

El producto representa qué se vende; la oferta comercial representa
quién lo vende y a qué precio; el inventario representa cuántas unidades
tiene disponibles cada sucursal.

Así se podrán comparar ofertas, incluso cuando los comercios tengan
sistemas de gestión distintos.

Para servicios, el modelo equivalente será un servicio común con ofertas
de distintos profesionales.

### 3.6 Búsqueda

El buscador debe comprender:

-   Sinónimos.
-   Errores ortográficos.
-   Marcas y referencias.
-   Nombres populares de productos.
-   Ubicación.
-   Distancia.
-   Disponibilidad.
-   Categorías relacionadas.

Ejemplo: si el usuario escribe «cuchilla ventilador Samurai», el motor
debe identificar que busca un repuesto, relacionarlo con ventiladores y
presentar ofertas de comercios que hayan publicado ese producto o una
referencia compatible.

La IA puede ayudar a interpretar la consulta, pero la disponibilidad y
compatibilidad deben estar respaldadas por información del comercio.

------------------------------------------------------------------------

## 4. Modelo de negocio y monetización

El negocio tendrá cuatro líneas principales de ingresos.

### 4.1 SaaS

Suscripciones mensuales de comercios, técnicos e inmobiliarias.

### 4.2 Marketplace

Comisiones por compras, reservas y servicios cuando la plataforma
intervenga en la transacción.

### 4.3 Publicidad local

-   Publicaciones destacadas.
-   Promociones.
-   Banners.
-   Posicionamiento patrocinado.

### 4.4 Servicios adicionales

-   Domicilios.
-   Herramientas de marketing.
-   Automatización.
-   Integraciones.
-   Servicios premium.

### 4.5 Planes comerciales propuestos

Precios experimentales en COP, sujetos a validación con comercios
reales.

  ------------------------------------------------------------------------
  Plan                                Precio mensual Funcionalidades
  --------------------- ---------------------------- ---------------------
  Presencia                                      \$0 Perfil, ubicación,
                                                     contacto, hasta 10
                                                     publicaciones y
                                                     solicitudes

  Emprendedor                               \$29.900 Catálogo ampliado,
                                                     clientes,
                                                     solicitudes, pedidos
                                                     y reportes básicos

  Negocio                                   \$59.900 Lo anterior + POS,
                                                     caja, inventario,
                                                     gastos, empleados y
                                                     reportes

  Business                                 \$119.900 Lo anterior +
                                                     sucursales,
                                                     automatizaciones,
                                                     analítica avanzada,
                                                     marketing e
                                                     integraciones
  ------------------------------------------------------------------------

Para inmobiliarias o empresas con necesidades especiales, ofrecer planes
personalizados.

No cobrar a todos los comercios desde el primer día. Primero se necesita
suficiente oferta para que los ciudadanos encuentren valor al entrar.

### 4.6 Comisiones experimentales

  Operación                               Comisión experimental
  ----------------------- -------------------------------------
  Pedido de productos                                     3--5%
  Reserva de servicios                                    5--8%
  Alquiler de equipos                                     5--8%
  Alquiler inmobiliario     Tarifa por lead o acuerdo comercial

Las comisiones deben cobrarse cuando exista una operación atribuible y
verificable, no simplemente por generar una consulta.

Para el inicio, permitir contacto directo sin comisión y ofrecer
transacciones integradas como opción.

### 4.7 Pagos y custodia

Para el MVP: - El comercio recibe directamente el pago mediante su
proveedor. - El marketplace registra la transacción. - La comisión se
factura o cobra de forma separada, según el acuerdo. - Posteriormente se
pueden incorporar pagos con distribución automática entre las partes
mediante un proveedor que admita marketplace o split payments.

No asumir custodia de dinero ni prometer liquidaciones centralizadas sin
diseñar previamente el esquema jurídico, tributario y regulatorio con
especialistas en Colombia.

------------------------------------------------------------------------

## 5. Proyección económica ilustrativa

### Escenario: 300 negocios afiliados

  Plan            Negocios   Precio mensual
  ------------- ---------- ----------------
  Emprendedor          100         \$29.900
  Negocio              150         \$59.900
  Business              50        \$119.900

**Ingresos recurrentes mensuales estimados: \$17.975.000 COP.**

  Fuente           Ingreso mensual
  ------------- ------------------
  Emprendedor          \$2.990.000
  Negocio              \$8.985.000
  Business             \$6.000.000
  **Total**       **\$17.975.000**

No incluye impuestos, costos operativos, comisiones, descuentos ni
cancelaciones.

### Escenario transaccional ilustrativo

Supuestos: - 1.000 pedidos mensuales. - Ticket promedio de \$70.000. -
Comisión promedio del 4%.

Resultados: - Volumen transaccionado: \$70.000.000 COP. - Comisión
bruta: \$2.800.000 COP.

En este escenario, la suma de SaaS y comisiones sería \$20.775.000 COP
mensuales antes de costos.

No es una predicción ni una garantía de ingresos. Es un modelo para
entender cómo se complementan las dos líneas de negocio.

La métrica principal no debe ser cuántos negocios se registran, sino
cuántos utilizan activamente la plataforma y cuánto valor económico
generan.

------------------------------------------------------------------------

## 6. Plan de lanzamiento en Neiva

### Etapa 1. Investigación y validación --- Semanas 1--2

Objetivo: conocer cómo se comportan los negocios locales y cuáles son
sus necesidades digitales.

Entrevistas propuestas: - 10 ferreterías. - 10 técnicos de celulares y
electrodomésticos. - 10 plomeros, electricistas y técnicos de aires. - 5
papelerías. - 5 supermercados. - 5 inmobiliarias.

Preguntas: 1. ¿Cómo consiguen nuevos clientes? 2. ¿Publican productos en
redes sociales? 3. ¿Tienen catálogo digital? 4. ¿Cómo controlan su
inventario? 5. ¿Cómo registran ventas? 6. ¿Reciben pedidos por WhatsApp?
7. ¿Qué problema les gustaría solucionar? 8. ¿Pagarían por un sistema
que además les consiga clientes?

No desarrollar todas las funcionalidades antes de identificar qué
categorías tienen más problemas de descubrimiento y qué negocios están
dispuestos a participar.

### Etapa 2. Construcción del MVP --- Semanas 3--8

  Prioridad   Funcionalidad
  ----------- --------------------------------
  P0          Registro y autenticación
  P0          Perfiles comerciales
  P0          Categorías
  P0          Publicaciones
  P0          Buscador
  P0          Ubicación y mapas
  P0          Contacto por WhatsApp
  P0          Panel de administración
  P1          Solicitudes de servicios
  P1          Carrito y pedidos
  P1          Confirmación de disponibilidad
  P1          Reseñas verificadas
  P2          Pagos integrados
  P2          POS
  P2          Inventario avanzado

El MVP debe permitir que alguien entre, encuentre algo útil y pueda
resolver su necesidad.

### Etapa 3. Lanzamiento privado --- Semanas 9--10

Objetivo: conseguir los primeros 50 negocios.

Oferta inicial: - Registro gratuito. - Configuración de perfil. - Carga
inicial de productos o servicios. - Fotografías y descripción. -
Capacitación. - Acceso al panel administrativo.

Se puede ofrecer un mes de acceso gratuito a funcionalidades premium.

La meta es abrir al público con suficiente oferta.

### Etapa 4. Lanzamiento público --- Semanas 11--12

Mensaje de campaña:

**¿No sabes dónde conseguir algo en Neiva? Búscalo aquí.**

Campañas: - ¿Quién vende repuestos para ventiladores en Neiva? -
¿Necesitas un técnico para tu celular? - ¿Buscas un plomero
recomendado? - ¿Dónde conseguir materiales de construcción? - ¿Buscas
una casa en arriendo en Neiva?

Canales: - Instagram. - TikTok. - Facebook. - Google. - WhatsApp.

Crear páginas indexables en Google para búsquedas locales: - Ferreterías
en Neiva. - Técnicos de celulares en Neiva. - Plomeros en Neiva. -
Papelerías en Neiva. - Apartamentos en arriendo en Neiva.

Cada negocio debe tener su propia página pública indexable, con
información real y actualizada.

------------------------------------------------------------------------

## 7. Geografía y expansión

Empezar cubriendo Neiva y organizar la plataforma para crecer por zonas.

La plataforma debe permitir filtrar por: - Ciudad. - Barrio. -
Distancia. - Zona de cobertura. - Disponibilidad. - Tipo de negocio.

Crecimiento potencial: 1. Neiva. 2. Municipios cercanos del Huila. 3.
Garzón, Pitalito y La Plata. 4. Otras ciudades colombianas.

La arquitectura debe incluir desde el principio: - `country` -
`department` - `city` - `neighborhood` - Coordenadas geográficas.

Las zonas iniciales de trabajo de campo pueden incluir el centro de
Neiva, sectores comerciales de las avenidas Circunvalar y Tenerife,
Canaima y El Caguán. Son referencias geográficas para organizar el
trabajo, no un inventario comercial verificado.

------------------------------------------------------------------------

## 8. Estrategia comercial: primeros 100 negocios

Crear un programa llamado provisionalmente **Negocios Fundadores**.

Beneficios: - Perfil comercial verificado. - Configuración gratuita. -
Carga inicial de publicaciones. - Capacitación. - Precio preferencial
durante un periodo definido. - Participación en decisiones de evolución
del producto.

A cambio, los negocios deben mantener información actualizada y atender
las solicitudes.

### Metas comerciales iniciales

  Categoría                          Objetivo
  -------------------------------- ----------
  Ferreterías y repuestos                  20
  Técnicos y servicios del hogar           25
  Tecnología y celulares                   15
  Papelerías y supermercados               15
  Inmobiliarias y alquileres               10
  Otros comercios                          15
  **Total**                           **100**

Son metas comerciales, no cifras verificadas de disponibilidad en el
mercado.

Propuesta comercial:

«Estamos creando una plataforma para que las personas de Neiva
encuentren negocios locales. Queremos incluir tu negocio, mostrar lo que
vendes y ayudarte a conseguir clientes. Además, tendrás herramientas
para administrar tus ventas».

Vender resultados, no funcionalidades técnicas.

------------------------------------------------------------------------

## 9. Indicadores principales (KPI)

  Indicador                  Qué mide
  -------------------------- ----------------------------
  Comercios activos          Oferta real
  Publicaciones activas      Catálogo disponible
  Búsquedas mensuales        Demanda
  Búsquedas sin resultados   Oportunidades no cubiertas
  Contactos generados        Intención comercial
  Solicitudes atendidas      Calidad de respuesta
  Pedidos completados        Actividad transaccional
  Comercios de pago          Monetización
  Retención de negocios      Valor del SaaS
  Recompra                   Fidelidad del consumidor

Medir especialmente las búsquedas sin resultados. Si muchas personas
buscan repuestos para electrodomésticos y no encuentran proveedores, eso
indica qué oferta se debe conseguir.

Establecer objetivos de tiempo de respuesta para solicitudes, pero no
prometer disponibilidad instantánea hasta contar con datos suficientes
para garantizarla.

------------------------------------------------------------------------

## 10. Riesgos y mitigaciones

  Riesgo                               Mitigación
  ------------------------------------ -------------------------------------
  Productos sin disponibilidad         Confirmación y sincronización
  Negocios que no responden            Indicadores de respuesta
  Publicaciones falsas                 Verificación y moderación
  Malas experiencias                   Reclamaciones y reseñas verificadas
  Poco tráfico                         Enfoque en categorías concretas
  Costos de domicilios                 Operación bajo demanda
  Comercios que abandonan              Herramientas SaaS útiles
  Competencia de grandes plataformas   Profundidad y cobertura local

### Cumplimiento y aspectos legales

-   Implementar políticas de tratamiento de datos, autorizaciones y
    seguridad conforme a la Ley 1581 de 2012.
-   Definir responsabilidades de intermediación, garantías, publicidad,
    protección al consumidor, facturación y tratamiento de pagos según
    el rol efectivo de la plataforma.
-   Antes de habilitar transacciones y operar domicilios, revisar
    términos y responsabilidades con asesoría jurídica y contable
    colombiana.

------------------------------------------------------------------------

## 11. Roadmap de seis meses

  -----------------------------------------------------------------------
  Periodo                 Objetivo                Entregables
  ----------------------- ----------------------- -----------------------
  Mes 1                   Descubrimiento y diseño Investigación,
                                                  identidad, UX/UI,
                                                  arquitectura y modelo
                                                  de datos

  Mes 2                   Marketplace             Autenticación,
                                                  perfiles, categorías,
                                                  catálogo, buscador y
                                                  ubicación

  Mes 3                   Gestión y lanzamiento   Panel de negocios,
                                                  solicitudes, pedidos,
                                                  administración y
                                                  primeros 50--100
                                                  comercios

  Mes 4                   Monetización            Suscripciones, POS
                                                  básico, inventario,
                                                  pedidos integrados y
                                                  primeros clientes de
                                                  pago

  Mes 5                   Operaciones             Pagos integrados,
                                                  domicilios bajo
                                                  demanda, cotizaciones,
                                                  incidencias y
                                                  reputación

  Mes 6                   Optimización y          Búsqueda inteligente,
                          crecimiento             analítica,
                                                  automatizaciones,
                                                  nuevas categorías y
                                                  evaluación de
                                                  municipios
  -----------------------------------------------------------------------

### Equipo mínimo

  Rol            Responsabilidad
  -------------- -------------------------------------
  Fundador       Producto, arquitectura y desarrollo
  Comercial      Captación de negocios
  Diseño UX/UI   Experiencia y marca
  Operaciones    Onboarding y soporte
  Marketing      Lanzamiento y adquisición

Algunos roles pueden ser externos o compartidos al principio.

### Presupuesto orientativo de validación

  Concepto                         Presupuesto
  --------------------- ----------------------
  Infraestructura         \$100.000--\$250.000
  Servicios y APIs         \$50.000--\$150.000
  Diseño y marca          \$300.000--\$700.000
  Marketing               \$300.000--\$600.000
  Captación comercial     \$300.000--\$600.000
  Imprevistos             \$200.000--\$400.000

**Total orientativo: \$1.250.000--\$2.700.000 COP.**

No incluye el valor del tiempo de desarrollo del fundador, salarios
completos ni costos legales y de formalización.

------------------------------------------------------------------------

## 12. Recomendaciones estratégicas

### 12.1 No depender exclusivamente del tráfico

Un negocio puede llegar por el marketplace, pero también puede contratar
el sistema porque necesita administrar sus ventas. Esto permite
monetizar antes de alcanzar grandes volúmenes de consumidores.

### 12.2 Convertir los datos en una ventaja competitiva

Con el tiempo, la plataforma podrá conocer: - Qué productos buscan los
habitantes. - Qué categorías tienen poca oferta. - Qué barrios tienen
más demanda. - Qué servicios se solicitan frecuentemente.

Esto permitirá tomar decisiones comerciales y ofrecer información
valiosa a los negocios.

### 12.3 Construir infraestructura reutilizable

Una vez que el modelo funcione en Neiva, abrir una nueva ciudad debería
consistir principalmente en configurar su territorio, categorías,
negocios y operación comercial, no en desarrollar otro software.

------------------------------------------------------------------------

## 13. Entregables previos al desarrollo

Antes de comenzar a programar, definir:

1.  **Product Requirements Document (PRD):** funcionalidades completas y
    comportamiento del producto.
2.  **Arquitectura técnica:** servicios, módulos, entidades, relaciones
    y APIs.
3.  **Diseño UX/UI:** experiencia del consumidor, comerciante y
    administrador.
4.  **Modelo de negocio:** planes, comisiones, costos y operaciones.
5.  **Plan de ejecución:** tareas, prioridades y entregables de cada
    sprint.

No comenzar con todos los módulos. Primero construir un MVP sólido,
medible y extensible.

------------------------------------------------------------------------

## 14. Visión del proyecto

La plataforma debe convertirse en el lugar donde los habitantes de Neiva
descubren lo que necesitan y donde los negocios encuentran clientes,
administran sus operaciones y crecen.

No es simplemente otro directorio comercial ni una aplicación de
domicilios. Es una plataforma de infraestructura comercial local que
combina:

1.  **Marketplace local:** adquisición y conexión entre consumidores y
    negocios.
2.  **Business OS:** ingresos recurrentes y digitalización de comercios.
3.  **Local Intelligence:** búsqueda inteligente, información de oferta
    y demanda y ventaja tecnológica.

La visión de largo plazo es replicar el modelo ciudad por ciudad,
construyendo una red de marketplaces locales sobre una infraestructura
tecnológica compartida.

------------------------------------------------------------------------

# Instrucciones para continuar el proyecto con Claude Code

Actúa como arquitecto de software senior, product manager y líder
técnico de este proyecto.

Usa este documento como fuente de verdad del producto. No reduzcas el
alcance estratégico ni conviertas el proyecto en una simple aplicación
de domicilios o un directorio de negocios.

## Forma de trabajo

1.  Primero analiza la propuesta completa.
2.  Identifica decisiones técnicas pendientes, riesgos, dependencias y
    contradicciones.
3.  Propón una arquitectura funcional y técnica detallada antes de crear
    código.
4.  Define el PRD del MVP y separa claramente MVP, versiones posteriores
    y funcionalidades futuras.
5.  Diseña el modelo de datos, relaciones, índices, permisos y
    estrategia multi-tenant.
6.  Define contratos API, flujos principales y estados de pedidos,
    solicitudes, pagos y publicaciones.
7.  Diseña la estructura del repositorio y los módulos del backend y
    frontend.
8.  Propón un plan de implementación por fases y tareas pequeñas
    verificables.
9.  No implementes funcionalidades fuera del alcance acordado sin
    explicar primero su impacto.
10. No inventes integraciones, credenciales, datos comerciales ni
    disponibilidad de productos.

## Reglas técnicas

-   Prioriza TypeScript.
-   Utiliza Next.js para las experiencias web.
-   Utiliza NestJS para el backend modular.
-   Utiliza PostgreSQL y PostGIS como base transaccional y geográfica.
-   Diseña multi-tenancy desde el inicio.
-   Aplica autorización en backend y aislamiento estricto de datos por
    organización.
-   Separa productos, ofertas comerciales e inventario.
-   Mantén trazabilidad de movimientos de inventario y operaciones
    financieras.
-   Diseña pagos para integrarse con proveedores externos sin asumir
    custodia de fondos por defecto.
-   Implementa validación, manejo de errores, logging y pruebas.
-   No uses microservicios prematuramente.
-   Mantén documentación técnica actualizada.

## Primera tarea

No empieces a programar todavía.

Entrega inicialmente:

1.  Análisis crítico de la propuesta.
2.  PRD del MVP.
3.  Arquitectura de alto nivel.
4.  Modelo entidad-relación inicial.
5.  Estructura propuesta del repositorio.
6.  Flujos funcionales principales.
7.  Plan de desarrollo por sprints.
8.  Riesgos técnicos y decisiones que necesitan aprobación.

Señala las decisiones que requieren validación del fundador. Después de
presentar estos entregables, espera aprobación antes de iniciar la
implementación.
