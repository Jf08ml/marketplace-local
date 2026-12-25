'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { BusinessSummary, PhotoMatches } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox, SelectField, TextField } from '@/components/ui/field';
import { IMAGE_TYPES, imageProblem } from '@/features/businesses/upload-image';
import { api, problemMessage } from '@/lib/api';
import { MAX_BATCH, planBatch, uploadGroup, type Group, type LeftOut } from './photo-batch';

const photos = (count: number) => (count === 1 ? '1 foto' : `${count} fotos`);
const listings = (count: number) => (count === 1 ? '1 publicación' : `${count} publicaciones`);

interface Review {
  files: File[];
  matches: PhotoMatches;
  unusable: LeftOut[];
}
interface Outcome {
  uploaded: number;
  /** Lo que falta, con el motivo si lo hay. */
  pending: (Group & { message: string | null })[];
  halted: string | null;
}

export function BatchPhotos({
  orgId,
  businesses,
}: {
  orgId: string;
  businesses: Pick<BusinessSummary, 'id' | 'name'>[];
}) {
  const router = useRouter();
  const [review, setReview] = useState<Review | null>(null);
  const [addToExisting, setAddToExisting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [uploading, setUploading] = useState(false);
  const stopRequested = useRef(false);

  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  async function choose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const all = (data.getAll('fotos') as File[]).filter(({ name }) => name);
    setMessage(null);
    if (!all.length) return setMessage('Elige las fotos.');
    if (all.length > MAX_BATCH) {
      return setMessage(`Elegiste ${all.length}. Sube máximo ${MAX_BATCH} fotos cada vez.`);
    }
    const unusable = all.flatMap((file) => {
      const reason = imageProblem(file);
      return reason ? [{ name: file.name, reason }] : [];
    });
    const files = all.filter((file) => !imageProblem(file));
    if (!files.length) return setMessage(unusable[0]!.reason);
    setBusy('Revisando…');
    const result = await api<PhotoMatches>(`v1/orgs/${orgId}/listings/match-photos`, {
      businessId: data.get('negocio') ?? businesses[0]!.id,
      names: files.map(({ name }) => name.slice(-255)),
    });
    setBusy(null);
    if (!result.ok) return setMessage(problemMessage(result.problem));
    setAddToExisting(false);
    setReview({ files, matches: result.data, unusable });
  }

  async function upload(groups: Group[], before = 0) {
    const total = groups.reduce((sum, { files }) => sum + files.length, 0);
    const pending: Outcome['pending'] = [];
    let started = 0;
    let halted: string | null = null;
    stopRequested.current = false;
    setOutcome(null);
    setUploading(true);
    // De una en una, como en la ficha: una conexión lenta no las corta todas.
    for (const group of groups) {
      if (halted || stopRequested.current) {
        pending.push({ ...group, message: null });
        continue;
      }
      const result = await uploadGroup(
        orgId,
        group,
        () => setBusy(`Subiendo ${++started} de ${total}…`),
        () => stopRequested.current,
      );
      if (result.pending.length) {
        pending.push({ listing: group.listing, files: result.pending, message: result.message });
      }
      if (result.stop) halted = result.message;
    }
    const left = pending.reduce((sum, { files }) => sum + files.length, 0);
    setOutcome({ uploaded: before + total - left, pending, halted });
    setUploading(false);
    setBusy(null);
    router.refresh();
  }

  function restart() {
    setReview(null);
    setOutcome(null);
    setMessage(null);
  }

  const status = (
    <p role="status" className="sr-only">
      {busy}
    </p>
  );

  if (!review) {
    return (
      <Card>
        <form onSubmit={(event) => void choose(event)} className="grid gap-4" noValidate>
          <h2 className="font-semibold">2. Elige las fotos</h2>
          {businesses.length > 1 && (
            <SelectField label="Negocio" name="negocio">
              {businesses.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
          )}
          <TextField
            label="Fotos JPG, PNG o WebP"
            name="fotos"
            type="file"
            multiple
            accept={IMAGE_TYPES.join(',')}
            hint={`Hasta ${MAX_BATCH} cada vez, de máximo 10 MB cada una.`}
            className="min-w-0"
          />
          <div>
            <Button type="submit" disabled={busy !== null}>
              {busy ?? 'Revisar'}
            </Button>
          </div>
          <p className="text-sm text-muted">
            Primero verás a qué publicación va cada foto. Todavía no se sube nada.
          </p>
          {message && <Alert tone="error">{message}</Alert>}
          {status}
        </form>
      </Card>
    );
  }

  const plan = planBatch(review.files, review.matches, addToExisting);
  const leftOut = [...plan.leftOut, ...review.unusable];
  const total = plan.groups.reduce((sum, { files }) => sum + files.length, 0);

  if (outcome) {
    const left = outcome.pending.reduce((sum, { files }) => sum + files.length, 0);
    return (
      <Card className="grid gap-4">
        <h2 className="font-semibold">Resultado</h2>
        <Alert tone={left ? 'warning' : 'success'}>
          {outcome.uploaded === 1 ? 'Se subió 1 foto.' : `Se subieron ${photos(outcome.uploaded)}.`}
          {left > 0 && (left === 1 ? ' Falta 1.' : ` Faltan ${left}.`)}
        </Alert>
        {outcome.halted && <Alert tone="error">Nos detuvimos. {outcome.halted}</Alert>}
        {outcome.pending.length > 0 && (
          <ul className="grid gap-3 text-sm">
            {outcome.pending.map(({ listing, files, message: reason }) => (
              <li key={listing.id} className="break-words">
                <Link
                  href={`/panel/${orgId}/publicaciones/${listing.id}`}
                  className="font-semibold text-brand-700 underline"
                >
                  {listing.title}
                </Link>
                : {files.length === 1 ? 'falta' : 'faltan'}{' '}
                {files.map(({ name }) => name).join(', ')}
                {reason && <span className="block text-muted">{reason}</span>}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          {left > 0 && (
            <Button onClick={() => void upload(outcome.pending, outcome.uploaded)}>
              Subir las que faltan
            </Button>
          )}
          <Button variant="secondary" onClick={restart}>
            Elegir otras fotos
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="grid gap-4">
      <h2 className="font-semibold">3. Revisa y sube</h2>
      {plan.withPhotos > 0 && (
        <Checkbox
          label={
            plan.withPhotos === 1
              ? 'Agregar también a la publicación que ya tiene fotos'
              : `Agregar también a las ${plan.withPhotos} publicaciones que ya tienen fotos`
          }
          checked={addToExisting}
          disabled={uploading}
          onChange={(event) => setAddToExisting(event.target.checked)}
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Button disabled={uploading || total === 0} onClick={() => void upload(plan.groups)}>
          {busy ?? `Subir ${photos(total)} a ${listings(plan.groups.length)}`}
        </Button>
        {uploading ? (
          <Button
            variant="secondary"
            onClick={() => {
              stopRequested.current = true;
              setBusy('Deteniendo…');
            }}
          >
            Detener
          </Button>
        ) : (
          <Button variant="secondary" onClick={restart}>
            Elegir otras fotos
          </Button>
        )}
      </div>
      {uploading && <p className="text-sm">No cierres esta página hasta que termine.</p>}
      {status}
      {plan.groups.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Se van a subir</h3>
          <ul className="grid gap-3 text-sm">
            {plan.groups.map(({ listing, files }) => (
              <li key={listing.id} className="break-words">
                <span className="font-semibold">{listing.title}</span>
                {listing.externalRef && (
                  <span className="text-muted"> · Código {listing.externalRef}</span>
                )}
                <span className="block text-muted">{files.map(({ name }) => name).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {leftOut.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">No se suben ({leftOut.length})</h3>
          <ul className="grid gap-2 text-sm">
            {leftOut.map(({ name, reason }, index) => (
              <li key={index} className="break-words">
                {name}
                <span className="block text-muted">{reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Card>
  );
}
