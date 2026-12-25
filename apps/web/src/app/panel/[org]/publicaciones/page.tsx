import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ListingList, ListingStatus } from '@marketplace/contracts';
import { Button, ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { SelectField } from '@/components/ui/field';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import {
  AVAILABILITY_LABELS,
  STATUS_LABELS,
  statusTone,
  TYPE_LABELS,
} from '@/features/listings/labels';
import { loadBusinesses } from '@/features/listings/load-listing';
import { describePrice } from '@/features/listings/price';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Publicaciones' };

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export default async function ListingsPage({
  params,
  searchParams,
}: PageProps<'/panel/[org]/publicaciones'>) {
  const [{ org }, query] = await Promise.all([params, searchParams]);
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;

  // Un filtro inválido se ignora.
  const status =
    typeof query.estado === 'string' && query.estado in STATUS_LABELS
      ? (query.estado as ListingStatus)
      : undefined;
  const businessId = isId(query.negocio) ? query.negocio : undefined;
  const filters = {
    ...(status && { estado: status }),
    ...(businessId && { negocio: businessId }),
  };
  const search = new URLSearchParams({
    ...(status && { status }),
    ...(businessId && { businessId }),
    ...(isId(query.desde) && { cursor: query.desde }),
  });
  const [result, businesses] = await Promise.all([
    serverGet<ListingList>(`v1/orgs/${organization.id}/listings?${search}`),
    loadBusinesses(panel),
  ]);
  const list = dataOrNull(result);
  if (!list || !businesses) return <ServiceUnavailable />;

  const base = `/panel/${organization.id}/publicaciones`;
  const filtered = Boolean(status || businessId || query.desde);
  const businessName = (id: string) => businesses.find((item) => item.id === id)?.name;

  return (
    <PanelShell panel={panel} section="publicaciones" title="Publicaciones">
      <p className="text-sm text-muted">
        Usas {list.used} de {organization.listingLimit}. Cuentan las publicadas, las pausadas y las
        que están en revisión.
      </p>
      {businesses.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`${base}/nueva`}>Crear publicación</ButtonLink>
          {organization.permissions.includes('imports.run') && (
            <ButtonLink href={`${base}/importar`} variant="secondary">
              Importar productos
            </ButtonLink>
          )}
          <ButtonLink href={`${base}/fotos`} variant="secondary">
            Subir fotos en lote
          </ButtonLink>
        </div>
      ) : (
        <p>
          Para publicar, primero crea un negocio en{' '}
          <Link
            href={`/panel/${organization.id}/negocios`}
            className="font-semibold text-brand-700 underline"
          >
            Negocios
          </Link>
          .
        </p>
      )}
      <form method="get" className="flex flex-wrap items-end gap-3">
        <SelectField label="Estado" name="estado" defaultValue={status ?? ''}>
          <option value="">Todas, sin archivadas</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        {businesses.length > 1 && (
          <SelectField
            label="Negocio"
            name="negocio"
            defaultValue={businessId ?? ''}
            className="min-w-0"
          >
            <option value="">Todos</option>
            {businesses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
        )}
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
      </form>
      {list.items.length === 0 && (
        <p className="text-muted">
          {filtered ? 'No hay publicaciones con ese filtro.' : 'Aún no hay publicaciones.'}
        </p>
      )}
      <ul className="grid gap-3">
        {list.items.map((item) => (
          <li key={item.id}>
            <Card className="flex items-start gap-4 p-4">
              {item.cover ? (
                <Image
                  src={item.cover.small}
                  alt=""
                  width={80}
                  height={80}
                  unoptimized
                  className="size-20 shrink-0 rounded-xl border border-line object-cover"
                />
              ) : (
                <div className="grid size-20 shrink-0 place-items-center rounded-xl border border-dashed border-line text-xs text-muted">
                  Sin foto
                </div>
              )}
              <div className="grid min-w-0 gap-1">
                <Link
                  href={`${base}/${item.id}`}
                  className="font-semibold break-words text-brand-700 underline"
                >
                  {item.title}
                </Link>
                <p className="text-sm">{describePrice(item)}</p>
                <p className="text-sm break-words text-muted">
                  {[
                    TYPE_LABELS[item.type],
                    item.availability && AVAILABILITY_LABELS[item.availability],
                    businesses.length > 1 && businessName(item.businessId),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div>
                  <Badge tone={statusTone(item.status)}>{STATUS_LABELS[item.status]}</Badge>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {(list.nextCursor || query.desde) && (
        <div className="flex flex-wrap gap-3">
          {query.desde && (
            <ButtonLink href={{ pathname: base, query: filters }} variant="ghost">
              Volver al inicio de la lista
            </ButtonLink>
          )}
          {list.nextCursor && (
            <ButtonLink
              href={{ pathname: base, query: { ...filters, desde: list.nextCursor } }}
              variant="secondary"
            >
              Ver más
            </ButtonLink>
          )}
        </div>
      )}
    </PanelShell>
  );
}
