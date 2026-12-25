import type { Metadata } from 'next';
import Link from 'next/link';
import type { ImportJob, ImportRowList } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { buttonClass, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { ConfirmImport } from '@/features/imports/confirm-import';
import { DiscardImport } from '@/features/imports/discard-import';
import { ImportProgress } from '@/features/imports/import-progress';
import { ImportRows } from '@/features/imports/import-rows';
import {
  countProducts,
  FAILURE_MESSAGES,
  GROUPS,
  IMPORT_STATUS_LABELS,
} from '@/features/imports/labels';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';
import { cx } from '@/lib/cx';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Importación' };

export default async function ImportPreviewPage({
  params,
  searchParams,
}: PageProps<'/panel/[org]/publicaciones/importar/[import]'>) {
  const [{ org, import: importId }, query] = await Promise.all([params, searchParams]);
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  if (!organization.permissions.includes('imports.run')) {
    return (
      <PanelShell panel={panel} section="publicaciones" title="Importar productos">
        <Alert>Solo los propietarios y administradores pueden importar archivos.</Alert>
      </PanelShell>
    );
  }
  const path = `v1/orgs/${organization.id}/imports/${encodeURIComponent(importId)}`;
  const job = dataOrNull(await serverGet<ImportJob>(path));
  if (!job) return <ServiceUnavailable />;

  const base = `/panel/${organization.id}/publicaciones/importar`;
  const here = `${base}/${job.id}`;
  const back = (
    <p>
      <Link href={base} className="inline-block py-1 text-sm text-brand-700 underline">
        Volver a importar productos
      </Link>
    </p>
  );
  if (['UPLOADED', 'VALIDATING', 'IMPORTING'].includes(job.status)) {
    return (
      <PanelShell panel={panel} section="publicaciones" title={job.fileName}>
        <ImportProgress
          key={job.status === 'IMPORTING' ? 'importing' : 'checking'}
          orgId={organization.id}
          importId={job.id}
          importing={job.status === 'IMPORTING'}
        />
        {back}
      </PanelShell>
    );
  }

  // Un filtro inválido se ignora.
  const group = GROUPS.find(({ slug }) => slug === query.filas);
  const cursor =
    typeof query.desde === 'string' && /^[1-9]\d{0,6}$/.test(query.desde) ? query.desde : undefined;
  const search = new URLSearchParams({
    ...(group && { group: group.id }),
    ...(cursor && { cursor }),
  });
  const list = job.totalRows
    ? dataOrNull(await serverGet<ImportRowList>(`${path}/rows?${search}`))
    : { items: [], nextCursor: null };
  if (!list) return <ServiceUnavailable />;

  const counts = {
    CREATE: job.toCreate,
    UPDATE: job.toUpdate,
    SKIP: job.toSkip,
    INVALID: job.invalidRows + job.failedRows,
  };
  const finished = job.status === 'COMPLETED' || job.status === 'COMPLETED_WITH_ERRORS';
  const filters = [
    { slug: undefined, label: 'Todas', count: job.totalRows },
    ...GROUPS.map(({ id, slug, label, done }) => ({
      slug,
      label: finished ? done : label,
      count: counts[id],
    })),
  ];
  const filas = group && { filas: group.slug };

  return (
    <PanelShell panel={panel} section="publicaciones" title={job.fileName}>
      {job.failureCode ? (
        <Alert tone="error" title={IMPORT_STATUS_LABELS[job.status]}>
          {FAILURE_MESSAGES[job.failureCode]}
          {job.importedRows > 0 &&
            ` Antes de detenerse alcanzó a guardar ${countProducts(job.importedRows)}, que se conservan.`}
        </Alert>
      ) : (
        job.status === 'READY' && (
          <Alert title="Vista previa">
            Nada ha cambiado en tus publicaciones. Revisa las filas antes de confirmar.
          </Alert>
        )
      )}
      {finished && (
        <Alert tone="success" title={IMPORT_STATUS_LABELS[job.status]}>
          Importamos {countProducts(job.importedRows)}.{' '}
          {counts.INVALID > 0 &&
            'Las filas con errores no se importaron: corrígelas y vuelve a subirlas. '}
          <Link href={`/panel/${organization.id}/publicaciones/fotos`} className="underline">
            Subir sus fotos en lote
          </Link>
        </Alert>
      )}
      {job.notPublished > 0 && (
        <Alert tone="warning">
          {countProducts(job.notPublished)} sin publicar: quedaron como borradores. El motivo
          aparece en cada fila.
        </Alert>
      )}
      {job.status === 'CANCELLED' && <Alert>Esta vista previa se descartó.</Alert>}
      {job.status === 'READY' && job.repeatedFile && (
        <Alert tone="warning">Ya importaste antes un archivo idéntico en este negocio.</Alert>
      )}
      {job.notices.length > 0 && (
        <Alert tone="warning">
          <ul className="grid gap-1 break-words">
            {job.notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </Alert>
      )}
      {job.columns.length > 0 && (
        <Card className="grid gap-2 text-sm">
          <h2 className="text-base font-semibold">Columnas</h2>
          <p className="break-words">
            Reconocidas:{' '}
            {job.columns
              .map(({ column, header }) =>
                header.toLowerCase() === column ? column : `${column} («${header}»)`,
              )
              .join(', ')}
            .
          </p>
          {job.ignoredColumns.length > 0 && (
            <p className="break-words text-muted">
              No se usan ni se guardan: {job.ignoredColumns.join(', ')}.
            </p>
          )}
        </Card>
      )}
      {counts.INVALID > 0 && (
        <div>
          {/* Descarga de la API, no una página. */}
          <a
            href={`/api/${path}/errors.csv`}
            download
            className={buttonClass({ variant: 'secondary' })}
          >
            Descargar errores
          </a>
        </div>
      )}
      {job.status === 'READY' && (
        <>
          <ConfirmImport
            orgId={organization.id}
            job={job}
            canPublish={
              organization.ownerAccepted && organization.permissions.includes('listings.publish')
            }
          />
          <DiscardImport orgId={organization.id} importId={job.id} />
        </>
      )}
      {job.totalRows > 0 && (
        <>
          <nav aria-label="Filtrar filas">
            <ul className="flex flex-wrap gap-2">
              {filters
                .filter(({ count, slug }) => count > 0 || slug === group?.slug)
                .map(({ slug, label, count }) => (
                  <li key={label}>
                    <Link
                      href={{ pathname: here, query: slug && { filas: slug } }}
                      aria-current={slug === group?.slug ? 'true' : undefined}
                      className={cx(
                        'flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold',
                        slug === group?.slug
                          ? 'border-brand-700 bg-brand-50 text-brand-800'
                          : 'border-line bg-white hover:bg-brand-50',
                      )}
                    >
                      {label}: {count}
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
          {list.items.length > 0 ? (
            <ImportRows
              orgId={organization.id}
              rows={list.items}
              stopped={job.status === 'FAILED' || job.status === 'CANCELLED'}
            />
          ) : (
            <p className="text-muted">No hay filas para mostrar.</p>
          )}
          {(cursor || list.nextCursor) && (
            <div className="flex flex-wrap gap-3">
              {cursor && (
                <ButtonLink href={{ pathname: here, query: filas }} variant="ghost">
                  Volver al inicio de la lista
                </ButtonLink>
              )}
              {list.nextCursor && (
                <ButtonLink
                  href={{ pathname: here, query: { ...filas, desde: list.nextCursor } }}
                  variant="secondary"
                >
                  Ver más
                </ButtonLink>
              )}
            </div>
          )}
        </>
      )}
      {back}
    </PanelShell>
  );
}
