import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { City } from '@marketplace/contracts';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import {
  CreateOrganizationForm,
  type DepartmentCities,
} from '@/features/panel/create-organization-form';
import { serverGet } from '@/lib/server-api';
import { getSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Crear organización' };

export default async function NewOrganizationPage() {
  const [session, cities] = await Promise.all([
    getSession(),
    serverGet<{ items: City[] }>('v1/public/cities'),
  ]);
  if (session.status === 'signed-out') redirect('/ingresar');
  if (session.status === 'unavailable' || cities.status !== 'ok') return <ServiceUnavailable />;

  const byDepartment = new Map<string, DepartmentCities>();
  for (const { id, name, department } of cities.data.items) {
    const group = byDepartment.get(department) ?? { name: department, cities: [] };
    group.cities.push({ id, name });
    byDepartment.set(department, group);
  }
  const departments = [...byDepartment.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  // Por defecto, la ciudad donde opera el marketplace; la de notificaciones puede ser otra.
  const main = cities.data.items.find((city) => city.isActive);
  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold">Crear organización</h1>
        <p className="mt-2 text-muted">
          La organización agrupa tus negocios y a tu equipo. Quedarás como propietario.
        </p>
      </div>
      <CreateOrganizationForm
        departments={departments}
        defaultDepartment={main?.department ?? departments[0]?.name ?? ''}
        defaultCityId={main?.id ?? ''}
      />
    </div>
  );
}
