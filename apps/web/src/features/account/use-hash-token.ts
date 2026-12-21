'use client';
import { useSyncExternalStore } from 'react';

// Un token por ruta: se lee una sola vez y se quita de la barra de direcciones,
// para que no quede en el historial ni se comparta por error.
const captured = new Map<string, string | null>();

function read(): string | null {
  const path = window.location.pathname;
  if (!captured.has(path)) {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (token) history.replaceState(null, '', path);
    captured.set(path, token);
  }
  return captured.get(path)!;
}

const subscribe = () => () => {};

/** undefined mientras se renderiza en el servidor; null si el enlace no trae token. */
export function useHashToken(): string | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
