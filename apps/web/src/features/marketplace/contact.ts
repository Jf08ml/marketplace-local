import type { PublicEvent } from '@marketplace/contracts';

/** Chat de WhatsApp con el mensaje escrito. `phone` está en formato internacional (+57…). */
export function whatsappLink(phone: string, listingTitle?: string): string {
  const message = listingTitle
    ? `Hola, vi «${listingTitle}» en el marketplace y quiero preguntar por esta publicación.`
    : 'Hola, vi su negocio en el marketplace y quiero hacer una consulta.';
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

/** Ruta en la aplicación de mapas. Google Maps no pide clave para este enlace. */
export const directionsLink = ({ latitude, longitude }: { latitude: number; longitude: number }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${latitude}%2C${longitude}`;

const EVENTS = '/api/v1/public/events';

/**
 * Registra el clic en segundo plano. Nunca lanza ni espera: el contacto se abre aunque falle
 * (CA-02). `sendBeacon` llega aunque la página se cierre al abrir la aplicación.
 */
export function recordContact(contact: Omit<PublicEvent, 'type'>): void {
  try {
    const body = JSON.stringify({ type: 'CONTACT', ...contact } satisfies PublicEvent);
    const blob = new Blob([body], { type: 'application/json' });
    if (navigator.sendBeacon?.(EVENTS, blob)) return;
    fetch(EVENTS, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Medir nunca impide contactar.
  }
}
