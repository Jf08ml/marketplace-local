import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import type { Branch } from '@marketplace/contracts';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { ArchiveBusiness } from '@/features/businesses/archive-business';
import { BusinessLogo } from '@/features/businesses/business-logo';
import { describeDay } from '@/features/businesses/hours';
import { DAYS, STATUS_LABELS, VISIBILITY } from '@/features/businesses/labels';
import {
  loadBusiness,
  loadCategories,
  loadPlaces,
  loadServiceTypes,
} from '@/features/businesses/load-business';
import { missingRequirements } from '@/features/businesses/requirements';
import { ServicesSection } from '@/features/businesses/services-section';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Negocio' };

const ARCHIVABLE = ['DRAFT', 'REJECTED', 'ACTIVE'];

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

function BranchHours({ hours }: { hours: Branch['openingHours'] }) {
  if (!hours) return 'Sin informar';
  return (
    <ul>
      {DAYS.map(({ id, label }) => (
        <li key={id}>
          {label}: {describeDay(hours[id])}
        </li>
      ))}
    </ul>
  );
}

export default async function BusinessPage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const [business, categories, places, serviceTypes] = await Promise.all([
    loadBusiness(panel, businessId),
    loadCategories(),
    loadPlaces(),
    loadServiceTypes(),
  ]);
  if (!business || !categories || !places || !serviceTypes) return <ServiceUnavailable />;

  const { organization } = panel;
  const base = `/panel/${organization.id}/negocios/${business.id}`;
  const canManage =
    organization.permissions.includes('business.manage') && business.status !== 'ARCHIVED';
  // Una categoría retirada del catálogo ya no aparece entre las públicas.
  const categoryName = (id: string) =>
    categories.find((category) => category.id === id)?.name ?? 'Categoría retirada';
  const neighborhoodName = (id: string | null) =>
    places.flatMap((place) => place.neighborhoods).find((item) => item.id === id)?.name;
  const missing = missingRequirements(business);

  return (
    <PanelShell panel={panel} section="negocios" title={business.name}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={business.status === 'ACTIVE' ? 'brand' : 'neutral'}>
          {STATUS_LABELS[business.status]}
        </Badge>
        {business.status === 'DRAFT' && (
          <p className="text-sm text-muted">Todavía no lo ve nadie fuera de tu organización.</p>
        )}
      </div>

      {business.status === 'DRAFT' && missing.length > 0 && (
        <Card className="grid gap-2">
          <h2 className="font-semibold">Para poder publicar falta</h2>
          <ul className="list-disc pl-5">
            {missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}

      <BusinessLogo orgId={organization.id} business={business} canManage={canManage} />

      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Información</h2>
          {canManage && (
            <ButtonLink href={`${base}/editar`} variant="secondary">
              Editar información
            </ButtonLink>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Categoría principal">{categoryName(business.primaryCategoryId)}</Fact>
          <Fact label="Otras categorías">
            {business.otherCategoryIds.map(categoryName).join(', ') || 'Ninguna'}
          </Fact>
          <Fact label="WhatsApp">{business.whatsappPhone ?? 'Sin informar'}</Fact>
          <Fact label="Otro teléfono">{business.publicPhone ?? 'Sin informar'}</Fact>
          <Fact label="Descripción">{business.description ?? 'Sin informar'}</Fact>
        </dl>
      </Card>

      <section className="grid gap-3">
        <h2 className="text-lg font-bold">Dónde atiende</h2>
        {business.branches.length === 0 && !business.privateBase && (
          <p className="text-muted">
            {canManage
              ? '¿Atiendes en un local? Agrega una sucursal. Si trabajas a domicilio, elige «No atiendo en un local» y define tu zona de cobertura.'
              : 'Sin informar.'}
          </p>
        )}
        {business.branches.map((branch) => (
          <Card key={branch.id} className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h3 className="font-semibold break-words">{branch.name}</h3>
                {branch.isPrimary && <Badge tone="brand">Principal</Badge>}
                {branch.status === 'INACTIVE' && <Badge tone="warning">Inactiva</Badge>}
              </div>
              {canManage && (
                <ButtonLink
                  href={`${base}/sucursales/${branch.id}`}
                  variant="secondary"
                  aria-label={`Editar ${branch.name}`}
                >
                  Editar
                </ButtonLink>
              )}
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact label={`Ubicación: ${VISIBILITY[branch.location.visibility].label}`}>
                {[
                  branch.location.address,
                  branch.location.addressNotes,
                  neighborhoodName(branch.location.neighborhoodId),
                ]
                  .filter(Boolean)
                  .join('\n') || VISIBILITY[branch.location.visibility].effect}
              </Fact>
              <Fact label="Horario">
                <BranchHours hours={branch.openingHours} />
              </Fact>
              {branch.phone && <Fact label="Teléfono">{branch.phone}</Fact>}
              {branch.whatsappPhone && <Fact label="WhatsApp">{branch.whatsappPhone}</Fact>}
            </dl>
          </Card>
        ))}
        {business.privateBase && (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Sin local abierto al público</h3>
              <p className="text-sm text-muted">
                {neighborhoodName(business.privateBase.neighborhoodId)
                  ? `Se verá solo el barrio: ${neighborhoodName(business.privateBase.neighborhoodId)}.`
                  : 'No se verá ninguna ubicación.'}
              </p>
            </div>
            {canManage && (
              <ButtonLink
                href={`${base}/sin-local`}
                variant="secondary"
                aria-label="Editar sin local abierto al público"
              >
                Editar
              </ButtonLink>
            )}
          </Card>
        )}
        {canManage && (
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`${base}/sucursales/nueva`}>Agregar sucursal</ButtonLink>
            {!business.privateBase && (
              <ButtonLink href={`${base}/sin-local`} variant="secondary">
                No atiendo en un local
              </ButtonLink>
            )}
          </div>
        )}
      </section>

      <ServicesSection
        business={business}
        base={base}
        canManage={canManage}
        serviceTypes={serviceTypes}
        places={places}
      />

      {organization.permissions.includes('org.manage') && ARCHIVABLE.includes(business.status) && (
        <ArchiveBusiness orgId={organization.id} businessId={business.id} />
      )}
    </PanelShell>
  );
}
