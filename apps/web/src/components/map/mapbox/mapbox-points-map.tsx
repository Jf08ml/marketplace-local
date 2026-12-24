'use client';

import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { PointsMapProps } from '../types';
import { describeError, STYLE, toLngLat } from './shared';

const POINT =
  'size-7 cursor-pointer rounded-full border-3 border-white bg-brand-700 shadow-md aria-pressed:z-10 aria-pressed:size-9 aria-pressed:bg-accent-700';
/** Contorno punteado: es una zona, no un lugar. */
const APPROXIMATE =
  'size-9 cursor-pointer rounded-full border-3 border-dashed border-brand-700 bg-brand-100/80 shadow-md aria-pressed:z-10 aria-pressed:border-accent-700';

export default function MapboxPointsMap({
  view,
  points,
  origin,
  selected,
  onSelect,
  label,
  accessToken,
}: PointsMapProps & { accessToken: string }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const onSelectRef = useRef(onSelect);
  const initialView = useRef(view);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Un solo mapa por visita: cada `new Map` cuenta como una carga en la tarifa de Mapbox.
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
    instance.on('error', (event) => setError(describeError(event)));
    map.current = instance;
    return () => {
      map.current = null;
      instance.remove();
      element.replaceChildren();
    };
  }, [accessToken]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const created = buttons.current;
    const bounds = new mapboxgl.LngLatBounds();
    const markers = points.map(({ id, position, label: name, approximate }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = approximate ? APPROXIMATE : POINT;
      button.setAttribute('aria-label', name);
      button.addEventListener('click', () => onSelectRef.current(id));
      created.set(id, button);
      bounds.extend(toLngLat(position));
      return new mapboxgl.Marker({ element: button }).setLngLat(toLngLat(position)).addTo(instance);
    });
    if (origin) {
      const dot = document.createElement('div');
      dot.className = 'size-4 rounded-full border-3 border-white bg-ink shadow-md';
      dot.setAttribute('role', 'img');
      dot.setAttribute('aria-label', 'Desde donde buscas');
      markers.push(
        new mapboxgl.Marker({ element: dot }).setLngLat(toLngLat(origin)).addTo(instance),
      );
      bounds.extend(toLngLat(origin));
    }
    if (!bounds.isEmpty()) instance.fitBounds(bounds, { padding: 48, maxZoom: 15, animate: false });
    return () => {
      markers.forEach((marker) => marker.remove());
      created.clear();
    };
  }, [points, origin]);

  useEffect(() => {
    buttons.current.forEach((button, id) =>
      button.setAttribute('aria-pressed', String(id === selected)),
    );
  }, [selected, points]);

  return (
    <div className="grid gap-2">
      <div className="overflow-hidden rounded-card border border-line">
        <div
          ref={container}
          className="h-[60vh] max-h-[36rem] min-h-80 w-full"
          role="region"
          aria-label={label}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
