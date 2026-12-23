'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ChangeEvent } from 'react';
import type { Listing } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IMAGE_TYPES, imageProblem, uploadImage } from '@/features/businesses/upload-image';
import { api, problemMessage } from '@/lib/api';

/** Igual que `MAX_LISTING_IMAGES` en contracts; se repite para no traer Zod al navegador. */
const MAX_PHOTOS = 8;
// Sin relleno lateral: en 360 px los tres botones caben justo bajo cada foto.
const CONTROL =
  'min-h-11 min-w-11 rounded-xl text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60';

/** Fotos en la ficha. Cada cambio se guarda de inmediato, sin otro botón. */
export function ListingPhotos({
  orgId,
  listing: { id, title, images },
  canEdit,
}: {
  orgId: string;
  listing: Pick<Listing, 'id' | 'title' | 'images'>;
  canEdit: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(images);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const ids = current.map(({ mediaId }) => mediaId);
  const free = MAX_PHOTOS - ids.length;

  async function store(mediaIds: string[]) {
    const path = `v1/orgs/${orgId}/listings/${id}/images`;
    const result = await api<Listing>(path, { mediaIds }, 'PUT');
    if (!result.ok) return setMessage(problemMessage(result.problem));
    setCurrent(result.data.images);
    router.refresh();
  }

  async function change(mediaIds: string[]) {
    setMessage(null);
    setBusy('Guardando…');
    await store(mediaIds);
    setBusy(null);
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    // Permite volver a elegir los mismos archivos tras un error.
    event.target.value = '';
    if (!files.length) return;
    if (files.length > free) {
      return setMessage(
        free === 1 ? 'Solo cabe una foto más.' : `Solo caben ${free} fotos más. Elige menos.`,
      );
    }
    const problem = files.map(imageProblem).find(Boolean);
    if (problem) return setMessage(problem);
    setMessage(null);
    const added: string[] = [];
    // De una en una: así una conexión lenta no las corta todas. Si una falla, quedan las anteriores.
    for (const [index, file] of files.entries()) {
      setBusy(files.length === 1 ? 'Subiendo…' : `Subiendo ${index + 1} de ${files.length}…`);
      const media = await uploadImage(orgId, 'LISTING_IMAGE', file);
      if (!media.ok) {
        setMessage(problemMessage(media.problem));
        break;
      }
      added.push(media.data.id);
    }
    if (added.length) await store([...ids, ...added]);
    setBusy(null);
  }

  function move(index: number, step: -1 | 1) {
    const next = [...ids];
    [next[index], next[index + step]] = [next[index + step]!, next[index]!];
    void change(next);
  }

  return (
    <Card className="grid gap-4">
      <h2 className="font-semibold">Fotos</h2>
      {current.length === 0 && <p className="text-sm text-muted">Aún no tiene fotos.</p>}
      {current.length > 0 && (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {current.map(({ mediaId, image }, index) => {
            const label = `foto ${index + 1}`;
            return (
              <li key={mediaId} className="grid min-w-0 content-start gap-1">
                <div className="relative">
                  {image ? (
                    <Image
                      src={image.medium}
                      alt={`Foto ${index + 1} de ${title}`}
                      width={320}
                      height={320}
                      unoptimized
                      className="aspect-square w-full rounded-xl border border-line object-cover"
                    />
                  ) : (
                    <div className="grid aspect-square place-items-center rounded-xl border border-dashed border-line text-sm text-muted">
                      No disponible
                    </div>
                  )}
                  {index === 0 && (
                    <span className="absolute top-2 left-2 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                      Portada
                    </span>
                  )}
                </div>
                {canEdit && (
                  <div className="flex justify-between">
                    <button
                      type="button"
                      className={CONTROL}
                      aria-label={`Mover antes la ${label}`}
                      disabled={busy !== null || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className={CONTROL}
                      aria-label={`Quitar la ${label}`}
                      disabled={busy !== null}
                      onClick={() => void change(ids.filter((item) => item !== mediaId))}
                    >
                      Quitar
                    </button>
                    <button
                      type="button"
                      className={CONTROL}
                      aria-label={`Mover después la ${label}`}
                      disabled={busy !== null || index === current.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      →
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {canEdit && (
        <>
          <p id="photos-hint" className="text-sm text-muted">
            Hasta {MAX_PHOTOS} fotos JPG, PNG o WebP de máximo 10 MB. La primera es la portada.
          </p>
          <div>
            <Button
              variant="secondary"
              disabled={busy !== null || free === 0}
              aria-describedby="photos-hint"
              onClick={() => input.current?.click()}
            >
              {busy ?? 'Agregar fotos'}
            </Button>
          </div>
          <input
            ref={input}
            type="file"
            multiple
            accept={IMAGE_TYPES.join(',')}
            aria-label="Archivos de las fotos"
            hidden
            onChange={(event) => void choose(event)}
          />
        </>
      )}
      {message && <Alert tone="error">{message}</Alert>}
      <p role="status" className="sr-only">
        {busy}
      </p>
    </Card>
  );
}
