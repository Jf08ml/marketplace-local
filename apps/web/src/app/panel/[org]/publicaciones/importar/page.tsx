import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ImportList } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { buttonClass } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadCategories } from '@/features/businesses/load-business';
import { ImportForm } from '@/features/imports/import-form';
import { IMPORT_STATUS_LABELS } from '@/features/imports/labels';
import { loadBusinesses } from '@/features/listings/load-listing';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Importar productos' };

const date = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

export default async function ImportPage({
  params,
}: PageProps<'/panel/[org]/publicaciones/importar'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  const base = `/panel/${organization.id}/publicaciones`;
  if (!organization.permissions.includes('imports.run')) {
    return (
      <PanelShell panel={panel} section="publicaciones" title="Importar productos">
        <Alert>Solo los propietarios y administradores pueden importar archivos.</Alert>
      </PanelShell>
    );
  }
  const [businesses, categories, result] = await Promise.all([
    loadBusinesses(panel),
    loadCategories(),
    serverGet<ImportList>(`v1/orgs/${organization.id}/imports`),
  ]);
  const imports = dataOrNull(result);
  if (!businesses || !categories || !imports) return <ServiceUnavailable />;
  // La lista explica que primero hace falta un negocio.
  if (!businesses.length) redirect(base);

  const template = `/api/v1/orgs/${organization.id}/imports/template`;
  const names = categories
    .filter((category) => category.allowedListingTypes.includes('PRODUCT'))
    .map((category) => category.name);
  return (
    <PanelShell panel={panel} section="publicaciones" title="Importar productos">
      <p className="text-muted">
        Carga muchos productos desde un archivo de Excel o CSV. Los servicios se crean uno por uno.
      </p>
      <Card className="grid gap-4">
        <h2 className="font-semibold">1. Prepara el archivo</h2>
        <p className="text-sm">
          Cada fila es un producto. Los nuevos necesitan nombre y categoría; lo demás es opcional.
          Si usas código, volver a subir el archivo actualiza el producto en vez de repetirlo.
        </p>
        <div className="flex flex-wrap gap-3">
          {/* Descargas de la API, no páginas. */}
          <a href={`${template}.xlsx`} download className={buttonClass({ variant: 'secondary' })}>
            Plantilla de Excel
          </a>
          <a href={`${template}.csv`} download className={buttonClass({ variant: 'ghost' })}>
            Plantilla CSV
          </a>
        </div>
        <details className="text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand-700">
            Categorías que puedes usar
          </summary>
          <ul className="grid list-disc gap-1 pl-5">
            {names.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </details>
      </Card>
      <ImportForm orgId={organization.id} businesses={businesses} />
      {imports.items.length > 0 && (
        <section className="grid gap-3">
          <h2 className="font-semibold">Importaciones recientes</h2>
          <ul className="grid gap-3">
            {imports.items.map((item) => (
              <li key={item.id}>
                <Card className="grid gap-1 p-4">
                  <Link
                    href={`${base}/importar/${item.id}`}
                    className="font-semibold break-words text-brand-700 underline"
                  >
                    {item.fileName}
                  </Link>
                  <p className="text-sm break-words text-muted">
                    {[
                      date.format(new Date(item.createdAt)),
                      businesses.length > 1 &&
                        businesses.find(({ id }) => id === item.businessId)?.name,
                      item.totalRows > 0 && `${item.totalRows} filas`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <div>
                    <Badge tone={item.status === 'FAILED' ? 'warning' : 'neutral'}>
                      {IMPORT_STATUS_LABELS[item.status]}
                    </Badge>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PanelShell>
  );
}
