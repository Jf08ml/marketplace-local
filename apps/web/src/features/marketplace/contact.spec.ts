import { afterEach, describe, expect, it, vi } from 'vitest';
import { directionsLink, whatsappLink } from './contact';
import { recordEvent } from './record-event';

const contact = {
  type: 'CONTACT',
  channel: 'WHATSAPP',
  business: 'negocio',
  listing: 'aspa',
} as const;

afterEach(() => vi.unstubAllGlobals());

describe('contacto', () => {
  it('abre el chat con el nombre de la publicación (CA-02)', () => {
    const url = new URL(whatsappLink('+573001112233', 'Tubo PVC 1/2" & codo 50%'));
    expect(url.origin + url.pathname).toBe('https://wa.me/573001112233');
    expect(url.searchParams.get('text')).toContain('«Tubo PVC 1/2" & codo 50%»');
    expect(whatsappLink('+573001112233')).toContain('su%20negocio');
  });

  it('la ruta lleva primero la latitud', () => {
    const url = new URL(directionsLink({ latitude: 2.92735, longitude: -75.28942 }));
    expect(url.searchParams.get('destination')).toBe('2.92735,-75.28942');
  });

  it('registra el clic sin datos del visitante', async () => {
    const sendBeacon = vi.fn<(url: string, body: Blob) => boolean>(() => true);
    vi.stubGlobal('navigator', { sendBeacon });
    recordEvent(contact);
    const [url, body] = sendBeacon.mock.calls[0]!;
    expect(url).toBe('/api/v1/public/events');
    expect(body.type).toBe('application/json');
    expect(JSON.parse(await body.text())).toEqual(contact);
  });

  it('si el navegador rechaza el envío usa otro, y un fallo no se propaga', async () => {
    const request = vi.fn(() => Promise.reject(new Error('sin red')));
    vi.stubGlobal('navigator', { sendBeacon: () => false });
    vi.stubGlobal('fetch', request);
    expect(() => recordEvent(contact)).not.toThrow();
    expect(request).toHaveBeenCalledOnce();
    vi.stubGlobal('navigator', {
      sendBeacon: () => {
        throw new Error('bloqueado');
      },
    });
    expect(() => recordEvent(contact)).not.toThrow();
  });
});
