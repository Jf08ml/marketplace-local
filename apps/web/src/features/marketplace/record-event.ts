import type { PublicEvent, ViewSource } from '@marketplace/contracts';

const EVENTS = '/api/v1/public/events';

/**
 * Registra algo en segundo plano, sin datos del visitante. Nunca lanza ni espera: si falla, la
 * persona no lo nota (CA-02). `sendBeacon` llega aunque la página se cierre al abrir otra aplicación.
 */
export function recordEvent(event: PublicEvent): void {
  try {
    const body = JSON.stringify(event);
    const blob = new Blob([body], { type: 'application/json' });
    if (navigator.sendBeacon?.(EVENTS, blob)) return;
    fetch(EVENTS, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Medir nunca impide usar la página.
  }
}

/** De qué página del marketplace viene la visita. Solo el tipo: la dirección no se guarda. */
export function sourceOf(previous: string | null): ViewSource {
  if (previous === null) return 'EXTERNAL';
  if (previous === '/buscar') return 'SEARCH';
  if (previous.startsWith('/negocio/')) return 'BUSINESS';
  if (previous.startsWith('/p/')) return 'LISTING';
  const [section, ...rest] = previous.split('/').filter(Boolean);
  const fixed = ['panel', 'admin', 'cuenta', 'legal', 'invitacion', 'bocetos'];
  return rest.length === 1 && !fixed.includes(section!) ? 'CATEGORY' : 'OTHER';
}

/** Página anterior al cargar una dirección completa: solo si es de este sitio. */
export function previousPath(referrer: string, origin: string): string | null {
  if (!URL.canParse(referrer)) return null;
  const url = new URL(referrer);
  return url.origin === origin ? url.pathname : null;
}
