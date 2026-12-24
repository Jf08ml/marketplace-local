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
