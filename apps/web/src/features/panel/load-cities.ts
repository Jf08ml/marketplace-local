import 'server-only';
import type { City } from '@marketplace/contracts';
import { serverGet } from '@/lib/server-api';
import type { CityOptions, DepartmentCities } from './legal-info-fields';

/** Municipios por departamento. `null` si la API no responde. */
export async function loadCityOptions(): Promise<CityOptions | null> {
  const cities = await serverGet<{ items: City[] }>('v1/public/cities');
  if (cities.status !== 'ok') return null;
  const byDepartment = new Map<string, DepartmentCities>();
  for (const { id, name, department } of cities.data.items) {
    const group = byDepartment.get(department) ?? { name: department, cities: [] };
    group.cities.push({ id, name });
    byDepartment.set(department, group);
  }
  const departments = [...byDepartment.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  // Por defecto, la ciudad donde opera el marketplace; la de notificaciones puede ser otra.
  const main = cities.data.items.find((city) => city.isActive);
  return {
    departments,
    place: { department: main?.department ?? departments[0]?.name ?? '', cityId: main?.id ?? '' },
  };
}
