'use client';
import { useState } from 'react';
import type { ConfirmImportInput, ImportJob } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { countProducts } from './labels';

export function ConfirmImport({
  orgId,
  job,
  canPublish,
}: {
  orgId: string;
  job: Pick<ImportJob, 'id' | 'toCreate' | 'toUpdate' | 'possibleDuplicates'>;
  canPublish: boolean;
}) {
  const { run, busy, message } = useAction();
  const [publish, setPublish] = useState(false);
  const [createAll, setCreateAll] = useState(false);
  const toCreate = job.toCreate + (createAll ? job.possibleDuplicates : 0);
  const total = toCreate + job.toUpdate;
  const input: ConfirmImportInput = {
    publish: publish && toCreate > 0,
    duplicates: createAll ? 'CREATE_ALL' : 'SKIP_DUPLICATES',
  };

  return (
    <Card className="grid gap-4">
      <h2 className="font-semibold">Confirmar</h2>
      <p className="text-sm">
        Se crearán {toCreate} y se actualizarán {job.toUpdate}. Al actualizar, las celdas vacías no
        borran lo que ya tenías. No se puede deshacer.
      </p>
      {job.possibleDuplicates > 0 && (
        <Checkbox
          label={`Crear también lo que parece repetido (${job.possibleDuplicates})`}
          checked={createAll}
          onChange={(event) => setCreateAll(event.target.checked)}
        />
      )}
      {toCreate > 0 &&
        (canPublish ? (
          <Checkbox
            label="Publicar los nuevos. Si no lo marcas, quedan como borradores."
            checked={publish}
            onChange={(event) => setPublish(event.target.checked)}
          />
        ) : (
          <p className="text-sm text-muted">Los nuevos quedarán como borradores.</p>
        ))}
      <div>
        <Button
          disabled={busy || total === 0}
          onClick={() => void run(api(`v1/orgs/${orgId}/imports/${job.id}/confirm`, input))}
        >
          {busy ? 'Confirmando…' : `Importar ${countProducts(total)}`}
        </Button>
      </div>
      {message && <Alert tone="error">{message}</Alert>}
    </Card>
  );
}
