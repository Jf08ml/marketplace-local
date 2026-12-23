# Fuentes de datos

Datos de terceros incluidos en el producto. Cada fuente nueva se registra aquí en el mismo cambio.

| Datos | Fuente | Licencia | Consulta | Cambios |
|---|---|---|---|---|
| Departamentos y municipios (`departments`, `cities`), con su punto central | DANE, [DIVIPOLA – Códigos municipios](https://www.datos.gov.co/d/gdxc-w37w), actualizada el 24-01-2025 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es) | 22-12-2026 | Mayúsculas y minúsculas, e identificador para direcciones web |
| Barrios de Neiva (`neighborhoods`), con su comuna | Alcaldía de Neiva, [Juntas de Acción Comunal 2022–2026](https://www.datos.gov.co/d/fip2-3q6w) y [Escenarios deportivos 2022](https://www.datos.gov.co/d/8thx-84fi) | CC BY-SA 4.0 | 22-12-2026 | Etapas unidas, prefijos quitados y ortografía corregida ([detalle](pruebas/s2-02-barrios.md)) |

- Los datos derivados de esta tabla se comparten con la misma licencia. Están en las migraciones
  `0009_territory_data.sql` y `0010_neiva_neighborhoods.sql` de `apps/api/migrations`.
- El sitio muestra estas atribuciones en `/legal/fuentes`
  (`apps/web/src/app/legal/fuentes/page.tsx`): se actualizan juntas.
- Las categorías y los tipos de servicio son propios.
