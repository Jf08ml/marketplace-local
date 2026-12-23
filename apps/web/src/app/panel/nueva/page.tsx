import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { CreateOrganizationForm } from '@/features/panel/create-organization-form';
import { loadCityOptions } from '@/features/panel/load-cities';
import { getSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Crear organización' };

export default async function NewOrganizationPage() {
  const [session, cities] = await Promise.all([getSession(), loadCityOptions()]);
  if (session.status === 'signed-out') redirect('/ingresar');
  if (session.status === 'unavailable' || !cities) return <ServiceUnavailable />;

  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold">Crear organización</h1>
        <p className="mt-2 text-muted">
          La organización agrupa tus negocios y a tu equipo. Quedarás como propietario.
        </p>
      </div>
      <CreateOrganizationForm {...cities} />
    </div>
  );
}
