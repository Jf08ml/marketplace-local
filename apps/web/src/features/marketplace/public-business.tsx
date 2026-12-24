import type { PublicBusiness } from '@marketplace/contracts';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Fact } from '@/components/ui/fact';
import { describeDay } from '@/features/businesses/hours';
import { DAYS } from '@/features/businesses/labels';
import { directionsLink, whatsappLink } from './contact';
import { ContactLink } from './contact-link';

type Location = NonNullable<PublicBusiness['privateBase']>;
type Hours = PublicBusiness['branches'][number]['openingHours'];

export function describeLocation(location: Location): string {
  const place = [location.neighborhood, location.city].filter(Boolean).join(', ');
  if (location.visibility === 'APPROXIMATE') return `${place} (ubicación aproximada)`;
  return [location.address, location.addressNotes, place].filter(Boolean).join('\n');
}

export function describePublicCoverage({
  type,
  city,
  neighborhoods,
}: NonNullable<PublicBusiness['coverage']>): string {
  if (type === 'CITY') return `Toda la ciudad de ${city}`;
  if (type === 'NEIGHBORHOOD') return `${city}: ${neighborhoods.join(', ')}`;
  return `Una parte de ${city}. Pregunta si llega a tu barrio.`;
}

function WeekHours({ hours }: { hours: NonNullable<Hours> }) {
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

/** La publicación desde la que se contacta, si la hay. */
type Origin = { slug: string; title: string };
type Source = { business: PublicBusiness; listing?: Origin; branch?: string };

const PhoneLink = ({ phone, business, listing, branch }: Source & { phone: string }) => (
  <ContactLink
    href={`tel:${phone}`}
    contact={{ channel: 'PHONE', business: business.slug, listing: listing?.slug, branch }}
    className="inline-block py-1 text-brand-700 underline"
  >
    {phone}
  </ContactLink>
);

/** Botón principal de contacto. Con `branch`, el número propio de esa sede. */
export function WhatsappButton({ business, listing, branch }: Source) {
  const phone = branch
    ? business.branches.find(({ name }) => name === branch)?.whatsappPhone
    : business.whatsappPhone;
  if (!phone) return null;
  return (
    <ContactLink
      href={whatsappLink(phone, listing?.title)}
      contact={{ channel: 'WHATSAPP', business: business.slug, listing: listing?.slug, branch }}
      className={buttonClass(branch ? { variant: 'secondary' } : { size: 'lg', block: true })}
    >
      {branch ? 'WhatsApp de esta sede' : 'Escribir por WhatsApp'}
    </ContactLink>
  );
}

/** Sedes, cobertura y teléfono. Nada aquí dice qué hay en cada sede (CA-09). */
export function WhereItServes({ business, listing }: Omit<Source, 'branch'>) {
  const { branches, privateBase, coverage, publicPhone } = business;
  if (!branches.length && !privateBase && !coverage && !publicPhone) return null;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-bold">Dónde atiende</h2>
      {branches.map(({ name, phone, whatsappPhone, openingHours, location }, index) => (
        <Card key={index} className="grid gap-4">
          <h3 className="font-semibold break-words">{name}</h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label="Ubicación">
              {location ? describeLocation(location) : 'El negocio prefiere no mostrarla.'}
            </Fact>
            {openingHours && (
              <Fact label="Horario">
                <WeekHours hours={openingHours} />
              </Fact>
            )}
            {phone && (
              <Fact label="Teléfono">
                <PhoneLink phone={phone} business={business} listing={listing} branch={name} />
              </Fact>
            )}
          </dl>
          {(location?.position || whatsappPhone) && (
            <div className="flex flex-wrap gap-2">
              {location?.position && (
                <a
                  href={directionsLink(location.position)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Cómo llegar a ${name}`}
                  className={buttonClass({ variant: 'secondary' })}
                >
                  Cómo llegar
                </a>
              )}
              {whatsappPhone && (
                <WhatsappButton business={business} listing={listing} branch={name} />
              )}
            </div>
          )}
        </Card>
      ))}
      {(privateBase || coverage || publicPhone) && (
        <Card>
          <dl className="grid gap-4 sm:grid-cols-2">
            {privateBase && (
              <Fact label="Sin local abierto al público">{describeLocation(privateBase)}</Fact>
            )}
            {coverage && (
              <Fact label="Atiende a domicilio">{describePublicCoverage(coverage)}</Fact>
            )}
            {publicPhone && (
              <Fact label="Teléfono del negocio">
                <PhoneLink phone={publicPhone} business={business} listing={listing} />
              </Fact>
            )}
          </dl>
        </Card>
      )}
    </section>
  );
}

/** Lo que el prestador dice de sí mismo. */
export function ServiceProfile({ business }: { business: PublicBusiness }) {
  const profile = business.serviceProfile;
  if (!profile) return null;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-bold">Servicios</h2>
      <Card className="grid gap-4">
        {profile.headline && <p className="font-semibold break-words">{profile.headline}</p>}
        {profile.bio && <p className="break-words whitespace-pre-line">{profile.bio}</p>}
        <dl className="grid gap-4 sm:grid-cols-2">
          {profile.serviceTypes.length > 0 && (
            <Fact label="Qué hace">{profile.serviceTypes.join(', ')}</Fact>
          )}
          {profile.yearsExperience !== null && (
            <Fact label="Experiencia, según el negocio">
              {profile.yearsExperience === 1 ? '1 año' : `${profile.yearsExperience} años`}
            </Fact>
          )}
          {profile.providesWarranty !== null && (
            <Fact label="Garantía, según el negocio">
              {profile.providesWarranty ? 'Ofrece garantía' : 'No ofrece garantía'}
            </Fact>
          )}
        </dl>
      </Card>
    </section>
  );
}
