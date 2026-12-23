'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ChangeEvent } from 'react';
import type { Business } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api, problemMessage, type ApiResult } from '@/lib/api';
import { IMAGE_TYPES, imageProblem, uploadImage } from './upload-image';

/** Logo en la ficha. Se guarda al elegirlo, sin otro botón. */
export function BusinessLogo({
  orgId,
  business: { id, name, logo },
  canManage,
}: {
  orgId: string;
  business: Pick<Business, 'id' | 'name' | 'logo'>;
  canManage: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(logo);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const path = `v1/orgs/${orgId}/businesses/${id}/logo`;

  async function run(action: 'upload' | 'remove', work: () => Promise<ApiResult<Business>>) {
    setBusy(action);
    setMessage(null);
    const result = await work();
    setBusy(null);
    if (!result.ok) return setMessage(problemMessage(result.problem));
    setCurrent(result.data.logo);
    router.refresh();
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Permite volver a elegir el mismo archivo tras un error.
    event.target.value = '';
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return setMessage(problem);
    void run('upload', async () => {
      const media = await uploadImage(orgId, 'BUSINESS_LOGO', file);
      return media.ok ? api<Business>(path, { mediaId: media.data.id }, 'PUT') : media;
    });
  }

  if (!current && !canManage) return null;
  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4">
        {current ? (
          // Ya viene en el tamaño justo: el optimizador de Next no aporta.
          <Image
            src={current.medium}
            alt={`Logo de ${name}`}
            width={96}
            height={96}
            unoptimized
            className="size-24 rounded-xl border border-line object-contain"
          />
        ) : (
          <div
            aria-hidden
            className="grid size-24 place-items-center rounded-xl border border-dashed border-line text-sm text-muted"
          >
            Sin logo
          </div>
        )}
        <div className="grid min-w-0 flex-1 basis-48 gap-3">
          <h2 className="font-semibold">Logo</h2>
          {canManage && (
            <>
              <p id="logo-hint" className="text-sm text-muted">
                JPG, PNG o WebP de hasta 10 MB. Será público cuando se publique el negocio.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  disabled={busy !== null}
                  aria-describedby="logo-hint"
                  onClick={() => input.current?.click()}
                >
                  {busy === 'upload' ? 'Subiendo…' : current ? 'Cambiar logo' : 'Subir logo'}
                </Button>
                {current && (
                  <Button
                    variant="ghost"
                    disabled={busy !== null}
                    onClick={() =>
                      void run('remove', () => api<Business>(path, undefined, 'DELETE'))
                    }
                  >
                    {busy === 'remove' ? 'Quitando…' : 'Quitar logo'}
                  </Button>
                )}
              </div>
              <input
                ref={input}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                aria-label="Archivo del logo"
                hidden
                onChange={choose}
              />
            </>
          )}
        </div>
      </div>
      {message && <Alert tone="error">{message}</Alert>}
      <p role="status" className="sr-only">
        {busy === 'upload' && 'Subiendo el logo…'}
      </p>
    </Card>
  );
}
