# S1-09 · Informe de aislamiento del Sprint 1

**Fecha:** 22-12-2026 · **Versión revisada:** `b08175f` · **Pruebas creadas en:** S1-03 y S1-04.

## Conclusión

**El aislamiento de la base existente está demostrado en PostgreSQL local y en integración
continua:** una organización no lee ni modifica datos de otra, aunque la API pida la organización
equivocada. Las 35 pruebas de aislamiento pasan.

Tres límites de esa conclusión:

1. **Todavía no hay negocios, publicaciones ni solicitudes.** El patrón que usarán se probó con una
   tabla temporal, no con las tablas reales.
2. **Un worker comprometido tendría más alcance del que decía el documento 03** (hallazgo H-1). El
   worker aún no existe, así que hoy no hay exposición; debe corregirse en S2-05.
3. **Las pruebas no se han ejecutado contra la base de staging**, solo comprobaciones indirectas.

## Qué se ejecutó

| Comprobación | Dónde | Resultado |
|---|---|---|
| `test/isolation/tenant-isolation.test.ts` | Local, base `marketplace_test` | 26 de 26 |
| `test/isolation/catalog.test.ts` | Local, base `marketplace_test` | 9 de 9 |
| Resto de integración (cuentas y salud) | Local | 20 de 20 |
| Las mismas 55 pruebas | GitHub Actions, commit `b08175f` | Aprobadas |
| Sondas manuales de este informe | Local, base `marketplace_test` | Ver «Sondas» |

Entorno: PostgreSQL 18.6 y PostGIS 3.6.4, con una conexión real por cada rol, sin simulaciones.
Las migraciones se aplican desde cero, y dos veces, antes de cada ejecución.

Para repetirlo (recrea solo la base de pruebas, no la de desarrollo):

```sh
pnpm db:up
pnpm test:integration
```

## Qué queda demostrado

| Actor | Comprobado |
|---|---|
| **Panel** (`app_user`) | Solo lee su organización. Con el identificador de otra no ve filas ni recibe permisos. No crea, mueve ni borra filas ajenas. No cambia por SQL membresías, límites ni estados |
| **Pérdida de acceso** | Inmediata al revocar la membresía o suspender la cuenta o la organización |
| **Permisos** | Lo que concede la base coincide con la matriz de `contracts` para `OWNER`, `ADMIN` y `EMPLOYEE` |
| **Cuenta personal** | Solo su perfil y sus organizaciones; no abre datos del panel |
| **Conexiones compartidas** | 200 peticiones simultáneas de dos organizaciones, sin mezclas. El contexto se borra tras un error |
| **Público** (`app_public`) | Sin privilegios sobre ninguna tabla |
| **Worker** (`app_worker`) | Alcance tomado de la tarea `RUNNING`. No cambia la organización de una tarea ni lee cuentas o auditoría |
| **Plataforma** (`app_platform`) | Exige administrador vigente. No lee correos, no borra auditoría y no nombra administradores |
| **Autenticación** (`app_auth`) | Es el único rol que accede a contraseñas, sesiones, enlaces y segundo factor |

Las 15 tablas tienen RLS. Las pruebas de catálogo revisan toda la base, así que fallarán si una
tabla futura se crea sin RLS, si una función queda abierta a `PUBLIC` o si un rol gana privilegios.

### Sondas

Comprobaciones hechas a mano para este informe. **No forman parte de la suite automática.**

| Sonda | Resultado |
|---|---|
| Sin contexto, `app_user` y `app_platform` cuentan filas en sus tablas con datos de personas u organizaciones | 0 en todas |
| Una persona lee consentimientos | Solo el propio en su cuenta; ninguno desde el panel |
| `app_auth` lee organizaciones, membresías, tareas, auditoría o perfiles | Denegado |
| `app_platform` lee perfiles, consentimientos o administradores | Denegado |
| `app_worker` crea una tarea | Denegado |
| `app_worker` pasa a `RUNNING` una tarea en cola o ya terminada de otra organización | **Lo consigue y obtiene su alcance (H-1)** |
| Con la conexión de `app_user`, cambiar por SQL el usuario y la organización del contexto | **Lo consigue (H-2)** |

## Hallazgos

### H-1 · El worker puede reactivar cualquier tarea · corregido en S2-05

> **Corregido el 22 de diciembre de 2026** (migración `0017`). `app_worker` ya no lee ni modifica
> `jobs`; cambia el estado solo mediante funciones. Las pruebas de `apps/api/test/jobs.test.ts`
> comprueban que una tarea `SUCCEEDED`, `DEAD` o `CANCELLED` no se reactiva. Lo que sigue describe
> el hallazgo original.

`app_worker` lee toda la cola y puede cambiar `jobs.status`. Quien controle esa credencial puede
poner en `RUNNING` una tarea de cualquier organización, incluso terminada, y usar su alcance. El
documento 03 (§7.5) limitaba el riesgo a tareas que ya estuvieran en ejecución; se corrigió.

- **Exposición actual:** ninguna conocida. No hay worker ni código que procese tareas.
- **Corrección propuesta:** quitar a `app_worker` el `UPDATE` directo sobre `jobs`. Tomar, terminar
  y reintentar se harían con funciones que solo admitan las transiciones válidas; una tarea
  terminada no podría volver a `RUNNING`.
- **Lo que seguiría siendo posible:** tomar tareas en cola, porque ese es su trabajo.
- **Prueba que debe acompañarla:** reactivar una tarea `SUCCEEDED`, `DEAD` o `CANCELLED` se deniega.

### H-2 · RLS no protege frente a inyección SQL en el panel · riesgo aceptado

El contexto se fija con `set_config` y la base confía en el identificador de usuario que envía la
API. RLS protege si se olvida un filtro, pero no si alguien logra ejecutar SQL propio con la
conexión de `app_user` y conoce los identificadores de otra persona y su organización.

- **Control:** consultas siempre parametrizadas y `DatabaseService` como única entrada.
- **Regla para el Sprint 2:** no usar `sql.raw` con datos recibidos.

## Qué no está demostrado

| Pendiente | Cuándo |
|---|---|
| CA-05 completo: responder 404 desde la API ante un identificador ajeno. Aún no hay rutas por organización | S2-01 y S2-03 |
| Tablas reales de negocios, sucursales, cobertura e imágenes, con claves compuestas | S2-08 |
| Rechazo de tareas terminadas reactivadas (H-1) | **Hecho en S2-05** |
| Columnas expuestas en las vistas públicas: el esquema `pub` está vacío | S3-03 y S3-06 |
| Funciones de plataforma con motivo y auditoría | S3-02 |
| Solicitudes, cotizaciones y archivos privados | Sprint 5 |
| Repetir las pruebas en el proveedor de producción | S5-07 |

**Staging:** el 22-12-2026 `/api/health/ready` respondió 200, lo que exige que los cinco roles se
conecten, y usa la misma imagen de PostgreSQL y las mismas migraciones. La suite no se ejecuta allí
porque borra y recrea la base; solo acepta bases de este equipo.

**Límites de las propias pruebas:** no se introdujeron fallos a propósito para confirmar que cada
prueba los detecta. La revisión de RLS cubre el esquema `public`, y la de `search_path`, el esquema
`app`; si se crean tablas o funciones en otros esquemas, habrá que ampliarla.
