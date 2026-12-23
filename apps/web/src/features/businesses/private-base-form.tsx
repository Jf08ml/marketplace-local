'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BusinessLocation } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import type { Place } from './load-business';
import { toDraft, toLocation } from './location';
import { LocationFields } from './location-fields';

/** Base de quien trabaja a domicilio. Nunca es pública. */
export function PrivateBaseForm({
  orgId,
  businessId,
  privateBase,
  places,
}: {
  orgId: string;
  businessId: string;
  privateBase: BusinessLocation | null;
  places: Place[];
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const [location, setLocation] = useState(() =>
    toDraft(privateBase, { visibility: 'HIDDEN', cityId: places[0]?.id ?? '' }),
  );
  const back = `/panel/${orgId}/negocios/${businessId}`;
  const path = `v1/orgs/${orgId}/businesses/${businessId}/private-base`;
  const done = () => router.push(back);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(api(path, toLocation(location), 'PUT'), done);
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-6">
      <LocationFields
        draft={location}
        onChange={setLocation}
        options={['HIDDEN', 'APPROXIMATE']}
        places={places}
        rejected={rejected}
      />
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </Button>
        {privateBase && (
          <Button
            size="lg"
            variant="secondary"
            disabled={busy}
            onClick={() => void save(api(path, undefined, 'DELETE'), done)}
          >
            Quitar esta opción
          </Button>
        )}
        <ButtonLink href={back} size="lg" variant="ghost">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}
