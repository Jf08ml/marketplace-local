'use client';

// Único archivo que conoce Mapbox GL. Para cambiar de proveedor se reemplaza esta carpeta y la
// carga en `../location-picker.tsx`; quien usa `LocationPicker` no cambia.
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cx } from '@/lib/cx';
import type { Coordinates, LocationPickerProps, MapView } from '../types';

// Estilo clásico de calles: etiquetas de calles y barrios, y más liviano que el estándar 3D en
// celulares modestos.
const STYLE = 'mapbox://styles/mapbox/streets-v12';

const toLngLat = ({ latitude, longitude }: Coordinates): [number, number] => [longitude, latitude];
const fromLngLat = ({ lat, lng }: mapboxgl.LngLat): Coordinates => ({
  latitude: lat,
  longitude: lng,
});

interface Props extends LocationPickerProps {
  accessToken: string;
}

export default function MapboxLocationPicker({
  view,
  value,
  onChange,
  label,
  className,
  accessToken,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const marker = useRef<mapboxgl.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const initialView = useRef<MapView>(view);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Un solo mapa por página: cada `new Map` cuenta como una carga en la tarifa de Mapbox.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const instance = new mapboxgl.Map({
      container: element,
      accessToken,
      style: STYLE,
      center: toLngLat(initialView.current.center),
      zoom: initialView.current.zoom,
      language: 'es',
      cooperativeGestures: true,
    });
    instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    instance.on('click', (event) => onChangeRef.current(fromLngLat(event.lngLat)));
    instance.on('error', (event) => {
      const status = (event.error as { status?: number } | undefined)?.status;
      const rejected = status === 401 || status === 403;
      if (rejected) console.error('Mapbox rechazó el token: revisa que permita esta dirección.');
      setError(
        rejected
          ? 'El mapa no está disponible por ahora. Inténtalo de nuevo más tarde.'
          : 'No se pudo cargar parte del mapa. Revisa la conexión.',
      );
    });
    map.current = instance;
    return () => {
      marker.current = null;
      map.current = null;
      instance.remove();
      // Mapbox deja nodos al quitarse; el contenedor debe quedar vacío si el efecto se repite.
      element.replaceChildren();
    };
  }, [accessToken]);

  // Cambiar de vista mueve el mapa existente; no genera otra carga.
  useEffect(() => {
    if (view === initialView.current) return;
    map.current?.flyTo({ center: toLngLat(view.center), zoom: view.zoom, essential: true });
  }, [view]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (!value) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      marker.current = new mapboxgl.Marker({ color: '#0f766e' }).setLngLat(toLngLat(value));
      marker.current.addTo(instance);
    } else {
      marker.current.setLngLat(toLngLat(value));
    }
  }, [value]);

  function markCenter() {
    const center = map.current?.getCenter();
    if (center) onChangeRef.current(fromLngLat(center));
  }

  return (
    <div className={cx('grid gap-2', className)}>
      <div className="relative overflow-hidden rounded-card border border-line">
        {/* Altura propia: el CSS de Mapbox fuerza `position: relative` en el contenedor. */}
        <div
          ref={container}
          className="h-[60vh] max-h-[36rem] min-h-80 w-full"
          role="region"
          aria-label={label}
        />
        {/* Mira fija en el centro: permite marcar sin clic preciso, también con teclado. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 size-6 -translate-1/2 rounded-full border-2 border-ink/70"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Button variant="secondary" onClick={markCenter}>
          Marcar el centro del mapa
        </Button>
        <span>
          O toca el lugar en el mapa. Con teclado: flechas para mover, + y − para acercar.
        </span>
      </div>
    </div>
  );
}
