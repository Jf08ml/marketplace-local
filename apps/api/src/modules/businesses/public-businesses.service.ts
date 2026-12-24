import { Injectable } from '@nestjs/common';
import type { Image, PublicBusiness } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import { Storage } from '../media/index.js';

type Row = Omit<PublicBusiness, 'logo'> & { logo: Image | null };

const link = (table: string) =>
  sql.raw(`json_build_object('name', ${table}.name, 'slug', ${table}.slug)`);

/** `l` es una fila de `pub.business_locations`, que ya excluye las ocultas. */
const location = sql`
  select json_build_object('visibility', l.visibility, 'city', c.name, 'neighborhood', n.name,
    'address', l.address, 'addressNotes', l.address_notes,
    'position', case when l.visibility = 'PUBLIC' then json_build_object(
      'latitude', st_y(l.position::geometry), 'longitude', st_x(l.position::geometry)) end)
  from pub.business_locations l
  join pub.cities c on c.id = l.city_id
  left join pub.neighborhoods n on n.id = l.neighborhood_id
  where l.business_id = b.id`;

/** El negocio como lo ve cualquier visitante. Exige una transacción con acceso público. */
@Injectable()
export class PublicBusinessesService {
  constructor(private readonly storage: Storage) {}

  async find(tx: Transaction, slug: string): Promise<PublicBusiness | null> {
    const { rows } = await tx.execute<Row & Record<string, unknown>>(sql`
      select b.slug, b.name, b.description, b.logo, b.is_verified as "verified",
        b.public_phone as "publicPhone", b.whatsapp_phone as "whatsappPhone",
        (select ${link('c')} from pub.business_cities bc join pub.cities c on c.id = bc.city_id
         where bc.business_id = b.id and c.is_active order by c.name limit 1) as "city",
        (select coalesce(json_agg(${link('c')} order by bc.is_primary desc, c.sort_order, c.name),
           '[]')
         from pub.business_categories bc join pub.categories c on c.id = bc.category_id
         where bc.business_id = b.id) as "categories",
        (select coalesce(json_agg(json_build_object('name', r.name, 'phone', r.phone,
             'whatsappPhone', r.whatsapp_phone, 'openingHours', r.opening_hours, 'location', (${location} and l.branch_id = r.id))
           order by r.is_primary desc, r.name, r.id), '[]')
         from pub.branches r where r.business_id = b.id) as "branches",
        (${location} and l.branch_id is null) as "privateBase",
        (select json_build_object('headline', p.headline, 'bio', p.bio,
           'yearsExperience', p.years_experience, 'providesWarranty', p.provides_warranty,
           'serviceTypes', (select coalesce(json_agg(t.name order by t.sort_order, t.name), '[]')
             from pub.service_profile_types pt join pub.service_types t on t.id = pt.service_type_id
             where pt.business_id = b.id))
         from pub.service_profiles p where p.business_id = b.id) as "serviceProfile",
        (select json_build_object('type', min(a.area_type), 'city', min(c.name), 'neighborhoods',
           coalesce(json_agg(n.name order by n.name) filter (where n.name is not null), '[]'))
         from pub.service_coverage_areas a join pub.cities c on c.id = a.city_id
         left join pub.neighborhoods n on n.id = a.neighborhood_id
         where a.business_id = b.id having count(*) > 0) as "coverage"
      from pub.businesses b where b.slug = ${slug}`);
    const [row] = rows;
    return row ? { ...row, logo: row.logo && this.storage.publicUrls(row.logo) } : null;
  }
}
