'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BusinessSummary, ImportJob } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';
import { uploadFile } from '@/lib/upload-file';
import { importFileProblem, importType } from './import-file';

export function ImportForm({
  orgId,
  businesses,
}: {
  orgId: string;
  businesses: Pick<BusinessSummary, 'id' | 'name'>[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get('archivo') as File;
    const problem = file.name ? importFileProblem(file) : 'Elige un archivo.';
    setMessage(problem);
    if (problem) return;
    setBusy(true);
    const upload = await uploadFile(
      orgId,
      { purpose: 'IMPORT_FILE', contentType: importType(file.name)! },
      file,
      'No pudimos subir el archivo. Revisa tu internet e intenta de nuevo.',
    );
    const created = upload.ok
      ? await api<ImportJob>(`v1/orgs/${orgId}/imports`, {
          businessId: data.get('negocio') ?? businesses[0]!.id,
          mediaId: upload.data.id,
        })
      : upload;
    if (created.ok) {
      // Sigue ocupado hasta cambiar de página.
      router.push(`/panel/${orgId}/publicaciones/importar/${created.data.id}`);
      return;
    }
    setMessage(problemMessage(created.problem));
    setBusy(false);
  }

  return (
    <Card>
      <form onSubmit={(event) => void submit(event)} className="grid gap-4" noValidate>
        <h2 className="font-semibold">2. Sube el archivo</h2>
        {businesses.length > 1 && (
          <SelectField label="Negocio" name="negocio">
            {businesses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          label="Archivo .xlsx o .csv"
          name="archivo"
          type="file"
          accept=".xlsx,.csv"
          hint="Máximo 5 MB y 2.000 productos. Leemos la primera hoja."
          className="min-w-0"
        />
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Subiendo…' : 'Subir y revisar'}
          </Button>
        </div>
        <p className="text-sm text-muted">
          Primero verás qué cambiaría. Subirlo no modifica tus publicaciones.
        </p>
        {message && <Alert tone="error">{message}</Alert>}
      </form>
    </Card>
  );
}
