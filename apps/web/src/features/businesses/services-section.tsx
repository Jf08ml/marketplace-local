import type { Business, ServiceType } from '@marketplace/contracts';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatKilometers } from './coverage';
import type { Place } from './load-business';

const WARRANTY = { true: 'Sí', false: 'No', null: 'Sin informar' };

function describeCoverage(coverage: NonNullable<Business['coverage']>, places: Place[]) {
  const place = places.find((item) => item.id === coverage.cityId);
  switch (coverage.type) {
    case 'CITY':
      return `Toda la ciudad de ${place?.name ?? ''}.`;
    case 'NEIGHBORHOOD':
      return coverage.neighborhoodIds
        .map((id) => place?.neighborhoods.find((item) => item.id === id)?.name)
        .filter(Boolean)
        .join(', ');
    case 'RADIUS':
      return `Hasta ${formatKilometers(coverage.radiusM)} km de tu punto de partida, en ${place?.name ?? ''}. El público no ve el punto ni la distancia.`;
  }
}

/** Servicios y cobertura en la ficha del negocio. */
export function ServicesSection({
  business: { serviceProfile: profile, coverage },
  base,
  canManage,
  serviceTypes,
  places,
}: {
  business: Business;
  base: string;
  canManage: boolean;
  serviceTypes: ServiceType[];
  places: Place[];
}) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-bold">Servicios a domicilio o por encargo</h2>
      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Servicios</h3>
          {canManage && (
            <ButtonLink href={`${base}/servicios`} variant="secondary">
              {profile ? 'Editar servicios' : 'Agregar servicios'}
            </ButtonLink>
          )}
        </div>
        {profile ? (
          <>
            {profile.headline && <p className="break-words">{profile.headline}</p>}
            <ul className="list-disc pl-5">
              {profile.serviceTypeIds.map((id) => (
                <li key={id}>
                  {serviceTypes.find((type) => type.id === id)?.name ?? 'Servicio retirado'}
                </li>
              ))}
            </ul>
            {profile.bio && <p className="break-words whitespace-pre-line">{profile.bio}</p>}
            <dl className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-sm text-muted">Experiencia declarada</dt>
                <dd>
                  {profile.yearsExperience === null
                    ? 'Sin informar'
                    : `${profile.yearsExperience} ${profile.yearsExperience === 1 ? 'año' : 'años'}`}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Garantía</dt>
                <dd>{WARRANTY[`${profile.providesWarranty}`]}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Solicitudes de cotización</dt>
                <dd>{profile.acceptsRequests ? 'Quiere recibirlas' : 'No quiere recibirlas'}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="text-sm text-muted">Si solo vendes productos, no necesitas llenar esto.</p>
        )}
      </Card>
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Zona de cobertura</h3>
          {canManage && (
            <ButtonLink href={`${base}/cobertura`} variant="secondary">
              {coverage ? 'Editar cobertura' : 'Definir cobertura'}
            </ButtonLink>
          )}
        </div>
        <p className={coverage ? 'break-words' : 'text-sm text-muted'}>
          {coverage ? describeCoverage(coverage, places) : 'Sin informar.'}
        </p>
      </Card>
    </section>
  );
}
