import type { Branch, Business, Category, ServiceType } from '@marketplace/contracts';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { Fact } from '@/components/ui/fact';
import { BusinessLogo } from './business-logo';
import { describeDay } from './hours';
import { DAYS, VISIBILITY } from './labels';
import type { Place } from './load-business';
import { ServicesSection } from './services-section';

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

/** Todo lo que guarda un negocio. Con `canManage`, también los enlaces para editarlo. */
export function BusinessDetails({
  orgId,
  business,
  canManage,
  categories,
  places,
  serviceTypes,
}: {
  orgId: string;
  business: Business;
  canManage: boolean;
  categories: Category[];
  places: Place[];
  serviceTypes: ServiceType[];
}) {
  const base = `/panel/${orgId}/negocios/${business.id}`;
  // Una categoría retirada del catálogo ya no aparece entre las públicas.
  const categoryName = (id: string) =>
    categories.find((category) => category.id === id)?.name ?? 'Categoría retirada';
  const neighborhoodName = (id: string | null) =>
    places.flatMap((place) => place.neighborhoods).find((item) => item.id === id)?.name;

  return (
    <>
      <BusinessLogo orgId={orgId} business={business} canManage={canManage} />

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
    </>
  );
}
