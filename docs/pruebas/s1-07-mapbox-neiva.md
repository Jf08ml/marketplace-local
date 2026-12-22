# S1-07 · Prueba de Mapbox en Neiva

**Estado:** ejecutada en parte (3 de 20 lugares) el 22-12-2026; cerrada por decisión del fundador
con evidencia reducida. **Decisión afectada:** D-04 (documento 08), aprobada de forma provisional.

## Pregunta

¿Mapbox permite que un habitante o comerciante ubique correctamente un negocio en Neiva?

## Alcance

- Se prueba el **mapa** y la **ubicación manual**, que es lo que usa el MVP (documento 03, §9).
- **Fuera de alcance:** la búsqueda de direcciones escritas (geocodificación). Es otro producto de
  Mapbox con otra tarifa, y el MVP no la necesita. Se decidirá aparte si vale la pena evaluarla.
- No es el módulo de mapas del MVP: la búsqueda por cercanía y el mapa de resultados son S4-01.

## Montaje

| Elemento   | Valor                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------- |
| Página     | `/bocetos/prueba-mapa`, oculta con los bocetos (`HIDE_SKETCHES=true`)                    |
| Biblioteca | `mapbox-gl` 3.37.1 (licencia de Mapbox: requiere cuenta y token)                         |
| Estilo     | `mapbox://styles/mapbox/streets-v12`, etiquetas en español                               |
| Tokens     | Dos tokens públicos con restricción de URL: uno local y otro de staging (ver más abajo)  |
| Datos      | Los lugares y respuestas se guardan solo en el navegador; la tabla exportada no lleva coordenadas |

## Método

1. Se eligen **20 lugares reales**: 8 negocios del centro y zonas comerciales, 8 barrios de
   distintas comunas y 4 lugares públicos conocidos. Sin domicilios particulares ni datos privados.
2. Para cada lugar, se parte de la vista completa de Neiva y se busca **sin ayuda externa**, solo
   moviendo y acercando el mapa.
3. Se marca el lugar (toque en el mapa o «Marcar el centro del mapa») y se responde:
   - ¿Se identifican las calles a nivel de calle, con nombres y trazado?
   - ¿Se pudo ubicar el lugar correctamente a mano?
4. Se anotan las dificultades: calles sin nombre, barrios sin etiqueta, tiempo de búsqueda.
5. Se copia la tabla de la página en la sección de resultados.

Dispositivo de la prueba: computador, en `http://localhost:3000` con el token local. No se probó en
celular.

## Criterios de aceptación

| Prueba                                | Aprobación                     | Resultado                                                    |
| ------------------------------------- | ------------------------------ | ------------------------------------------------------------ |
| Calles identificables a nivel de calle | 16/20                          | **3/3** (muestra incompleta: 3 de 20)                        |
| Ubicación manual correcta             | 16/20                          | **3/3** (muestra incompleta: 3 de 20)                        |
| Consumo de mapa                       | Dentro del nivel gratuito      | Sin cifra del panel; previsiblemente unas pocas cargas       |
| Aislamiento del proveedor             | Componente independiente       | **Cumple** (ver abajo)                                       |

### Aislamiento del proveedor (comprobado el 22-12-2026)

- El resto de la aplicación usa `LocationPicker` de `apps/web/src/components/map`, con tipos
  propios: recibe una vista (`center`, `zoom`) y la ubicación actual, y devuelve la elegida por
  `onChange` en `{ latitude, longitude }`. Nada de esa interfaz pertenece a Mapbox.
- Mapbox GL solo se importa en `components/map/mapbox/`. ESLint rechaza `mapbox-gl` en cualquier
  otro archivo (`no-restricted-imports`); se comprobó con un archivo de prueba.
- El código de Mapbox (≈1,8 MB sin comprimir) se descarga solo en las páginas que muestran un
  mapa: no aparece en el HTML inicial de la portada, de los bocetos ni de la propia página de
  prueba.
- Cambiar de proveedor implica reemplazar `components/map/mapbox/` y la carga en
  `location-picker.tsx`.

### Consumo y tarifa

- Tarifa publicada de Mapbox GL JS: **50.000 cargas de mapa al mes** gratis. Una carga se cuenta al
  crear un objeto `Map`; mover, acercar o cambiar de estilo en esa sesión no suma otra. La página
  crea un solo mapa y cambia de lugar con `flyTo`.
- Al crear la cuenta, anotar si Mapbox pide tarjeta y si aplica algún límite distinto sin ella. No
  activar facturación durante la prueba.
- Cuenta creada: 22-12-2026 · ¿Pidió tarjeta?: no informado · Cargas usadas: no informado. Cada
  visita a la página crea un solo mapa, así que la prueba consumió del orden de decenas de cargas
  como mucho, frente a 50.000 gratis; queda por confirmar en el panel.

## Tokens

Dos tokens públicos (`pk.`), creados en Mapbox → Tokens, con los permisos públicos mínimos (sin
permisos secretos) y restricción de URL. La restricción por URL es una protección adicional, no una
garantía. No se usa el token predeterminado de la cuenta si no permite restricciones.

| Token   | Restringido a                            | Dónde vive                                    |
| ------- | ---------------------------------------- | --------------------------------------------- |
| Local   | `http://localhost:3000`                  | `apps/web/.env.local` (ignorado por git)       |
| Staging | `https://staging-marketplace.juanfe.dev` | Vercel → Environment Variables                |

En los dos sitios la variable se llama `NEXT_PUBLIC_MAPBOX_TOKEN`: cada ambiente compila con su
propio token, así que el de staging nunca llega a una compilación local ni al revés. Next la incluye
en el código del navegador al compilar; cambiarla exige volver a compilar.

## Resultados

| # | Lugar | Tipo | Referencia | Calles identificables | Ubicación correcta | Notas |
| -: | --- | --- | --- | :-: | :-: | --- |
| 1 | Galaxia Glamour | Negocio | Cra 7A#18A-90 | Sí | Sí | — |
| 2 | Estudio Rosa | Negocio | Av Buganviles Cl. 20 #36a-12 | Sí | Sí | — |
| 3 | El tesoro | Barrio | — | Sí | Sí | — |

Calles identificables: 3/3. Ubicación correcta: 3/3. Umbral aprobado: 16/20 en cada criterio.

Faltan 17 lugares: 6 negocios, 7 barrios y los 4 lugares públicos.

### Qué se puede concluir y qué no

- **Sí:** el mapa carga con un token restringido por URL, muestra Neiva con calles y barrios
  etiquetados en español, y permite marcar un lugar con un toque o con la mira central.
- **Sí:** en los 3 lugares probados, las calles se identificaron y la ubicación fue correcta.
- **No:** la muestra no alcanza el umbral aprobado. Los 3 lugares están en zonas bien mapeadas; no
  se probaron barrios periféricos ni calles recientes, que es donde un mapa suele fallar. Con 3
  aciertos de 3 no se puede descartar una tasa de fallos alta.

## Decisión

**Mapbox aprobado de forma provisional** por decisión del fundador (22-12-2026), con evidencia
reducida: 3 de 20 lugares, todos correctos, y aislamiento del proveedor comprobado.

Condición para confirmarlo: **antes de empezar S4-01** (búsqueda por cercanía y mapa), completar los
17 lugares que faltan en la misma página, con prioridad para barrios periféricos de distintas
comunas, y anotar si Mapbox pidió tarjeta y las cargas consumidas.

- Si se alcanzan 16/20 en los dos criterios: D-04 queda confirmada.
- Si no: evaluar Google Maps antes de S4-01. El cambio afecta solo a `components/map/mapbox/`.
