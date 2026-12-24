'use client';

import { useRouter } from 'next/navigation';
import { useState, type MouseEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { NEIVA_VIEW } from '@/components/map/neiva';
import { HERE, isInCity, POSITION_COOKIE, POSITION_MINUTES, writePosition } from './near';

const CHOOSE = 'Elige un barrio en «Cercanía».';

/** Va dentro del formulario de búsqueda: conserva lo que ya se escribió y eligió. */
export function NearMe() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function locate(event: MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form?.reportValidity()) return;
    setMessage(null);
    if (!navigator.geolocation) {
      setMessage(`Tu navegador no permite usar la ubicación. ${CHOOSE}`);
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        if (!isInCity(coords, NEIVA_VIEW.center)) {
          setMessage(`Parece que no estás en Neiva. ${CHOOSE}`);
          return;
        }
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${POSITION_COOKIE}=${writePosition(coords)}; Path=/buscar; Max-Age=${POSITION_MINUTES * 60}; SameSite=Strict${secure}`;
        const search = new URLSearchParams();
        for (const [name, value] of new FormData(form)) {
          if (name !== 'cerca' && typeof value === 'string' && value) search.append(name, value);
        }
        search.append('cerca', HERE);
        router.push(`/buscar?${search}`);
        // La dirección puede ser la misma con otra ubicación.
        router.refresh();
      },
      (error) => {
        setBusy(false);
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? `No tenemos permiso para usar tu ubicación. ${CHOOSE}`
            : `No pudimos encontrar tu ubicación. ${CHOOSE}`,
        );
      },
      // Basta la red: es más rápida que el GPS y se redondea a 100 m.
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  }

  return (
    <div className="grid justify-items-start gap-2">
      <Button variant="secondary" disabled={busy} onClick={locate}>
        {busy ? 'Buscando tu ubicación…' : 'Cerca de mí'}
      </Button>
      {message && <Alert tone="warning">{message}</Alert>}
    </div>
  );
}
