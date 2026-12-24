/**
 * Interfaz propia del mapa. El resto de la aplicación solo conoce estos tipos: el proveedor
 * (hoy Mapbox) vive en `./mapbox/` y se puede reemplazar sin tocar quien usa el mapa.
 */

/** Grados decimales en WGS 84, el mismo sistema que `geography(Point, 4326)` en la base. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface MapView {
  center: Coordinates;
  /** Nivel de zoom web habitual: 12 es la ciudad, 16 una manzana. */
  zoom: number;
}

export interface LocationPickerProps {
  /** Vista con la que abre el mapa. Cambiarla después mueve el mapa sin crear otro. */
  view: MapView;
  /** Ubicación elegida, o `null` si aún no hay. */
  value: Coordinates | null;
  /** Se llama cuando la persona elige un punto, con un clic o con el centro del mapa. */
  onChange: (value: Coordinates) => void;
  /** Nombre accesible del mapa, por ejemplo «Ubicación de Ferretería El Centro». */
  label: string;
  className?: string;
}

export interface MapPoint {
  id: string;
  position: Coordinates;
  /** Nombre accesible del punto. */
  label: string;
  /** El centro de un barrio, no el lugar. Se dibuja distinto. */
  approximate: boolean;
}

export interface PointsMapProps {
  /** Vista si no hay puntos. Con ellos, el mapa los encuadra. */
  view: MapView;
  points: MapPoint[];
  /** Desde dónde se busca. */
  origin?: Coordinates;
  selected: string | null;
  onSelect: (id: string) => void;
  label: string;
}
