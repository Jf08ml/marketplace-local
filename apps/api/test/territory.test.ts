import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { createUser, owner } from './isolation/fixtures.js';

let app: NestExpressApplication;
let base: string;

const get = async (path: string) => {
  const response = await fetch(`${base}/api/v1/public/${path}`);
  return { status: response.status, headers: response.headers, json: await response.json() };
};

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});

afterAll(async () => {
  await owner.query("delete from neighborhoods where source = 'prueba'");
  await app?.close();
  await owner.end();
});

describe('territorio', () => {
  it('trae los municipios de DIVIPOLA y solo Neiva activa', async () => {
    const { status, headers, json } = await get('cities');
    expect(status).toBe(200);
    expect(headers.get('cache-control')).toBe('public, max-age=300');
    expect(json.items).toHaveLength(1122);
    expect(json.items.filter((city: { isActive: boolean }) => city.isActive)).toMatchObject([
      { name: 'Neiva', slug: 'neiva', department: 'Huila' },
    ]);
    const { rows } = await owner.query(
      `select st_distance(center, st_setsrid(st_makepoint(-75.2819, 2.9273), 4326)::geography) < 3000 as near
       from cities where code = '41001'`,
    );
    expect(rows).toEqual([{ near: true }]);
  });

  it('trae los barrios aprobados de Neiva, con su comuna y su fuente', async () => {
    const { json } = await get('cities/neiva/neighborhoods');
    const items: { name: string; slug: string; zone: string }[] = json.items;
    expect(items).toHaveLength(225);
    expect(new Set(items.map((item) => item.zone)).size).toBe(10);
    // Un nombre repetido se distingue por la comuna.
    expect(items.filter((item) => item.name === 'La Floresta')).toMatchObject([
      { slug: 'la-floresta-comuna-7', zone: 'Comuna 7' },
      { slug: 'la-floresta-comuna-8', zone: 'Comuna 8' },
    ]);
    const { rows } = await owner.query(
      "select count(*)::int as n from neighborhoods where source not like 'Alcaldía de Neiva, datos.gov.co/d/%'",
    );
    expect(rows).toEqual([{ n: 0 }]);
  });

  it('88 barrios tienen centro, todos en Neiva y ninguno repetido', async () => {
    const { rows } = await owner.query(
      `select count(n.center)::int as centers, count(distinct n.center::text)::int as points,
         max(st_distance(n.center, c.center))::int as farthest
       from neighborhoods n join cities c on c.id = n.city_id where c.slug = 'neiva'`,
    );
    expect(rows[0]).toMatchObject({ centers: 88, points: 88 });
    expect(rows[0].farthest).toBeLessThan(8000);
  });

  it('entrega barrios solo de ciudades activas', async () => {
    await owner.query(
      `insert into neighborhoods (city_id, name, slug, zone, source)
       select id, 'Barrio de prueba', 'barrio-de-prueba', 'Comuna 1', 'prueba'
       from cities where slug in ('neiva', 'medellin')`,
    );
    const { json } = await get('cities/neiva/neighborhoods');
    const found = json.items.find((item: { slug: string }) => item.slug === 'barrio-de-prueba');
    expect(found).toEqual({
      id: expect.any(String),
      name: 'Barrio de prueba',
      slug: 'barrio-de-prueba',
      zone: 'Comuna 1',
    });
    expect((await get('cities/medellin/neighborhoods')).status).toBe(404);
    expect((await get('cities/no-existe/neighborhoods')).status).toBe(404);
  });
});

describe('categorías', () => {
  it('publica las tres verticales y oculta las futuras', async () => {
    const { json } = await get('categories');
    const roots = json.items.filter((item: { parentId: string | null }) => !item.parentId);
    expect(roots.map((item: { slug: string }) => item.slug)).toEqual([
      'ferreterias-y-repuestos',
      'servicios-del-hogar',
      'celulares-y-tecnologia',
    ]);
  });

  it('oculta las subcategorías de una categoría inactiva', async () => {
    const hidden = async () =>
      (await get('categories')).json.items.some(
        (item: { slug: string }) => item.slug === 'plomeria',
      );
    expect(await hidden()).toBe(true);
    await owner.query("update categories set is_active = false where slug = 'servicios-del-hogar'");
    try {
      expect(await hidden()).toBe(false);
    } finally {
      await owner.query(
        "update categories set is_active = true where slug = 'servicios-del-hogar'",
      );
    }
  });

  it('no admite un tercer nivel', async () => {
    const insert = `insert into categories (parent_id, name, slug, vertical, allowed_listing_types)
      select id, 'Nieta', 'nieta', 'HARDWARE', '{PRODUCT}' from categories where slug = 'pintura'`;
    await expect(owner.query(insert)).rejects.toMatchObject({ message: 'CATEGORY_DEPTH' });
    const move = `update categories set parent_id = (select id from categories where slug = 'servicios-del-hogar')
      where slug = 'ferreterias-y-repuestos'`;
    await expect(owner.query(move)).rejects.toMatchObject({ message: 'CATEGORY_DEPTH' });
  });
});

describe('acceso a los catálogos', () => {
  it('las vistas públicas exponen solo las columnas aprobadas', async () => {
    const { rows } = await owner.query(
      `select table_name, string_agg(column_name, ',' order by ordinal_position) as columns
       from information_schema.columns where table_schema = 'pub' group by 1 order by 1`,
    );
    expect(rows).toEqual([
      {
        table_name: 'branches',
        columns: 'id,business_id,name,phone,whatsapp_phone,opening_hours,is_primary',
      },
      { table_name: 'business_categories', columns: 'business_id,category_id,is_primary' },
      { table_name: 'business_cities', columns: 'business_id,city_id' },
      {
        table_name: 'business_locations',
        columns:
          'business_id,branch_id,city_id,neighborhood_id,visibility,address,address_notes,position',
      },
      {
        table_name: 'businesses',
        columns: 'id,name,slug,description,whatsapp_phone,public_phone,logo,is_verified',
      },
      {
        table_name: 'categories',
        columns: 'id,parent_id,name,slug,allowed_listing_types,sort_order',
      },
      { table_name: 'cities', columns: 'id,name,slug,department,is_active' },
      { table_name: 'listing_images', columns: 'listing_id,position,variants' },
      {
        table_name: 'listing_search_documents',
        columns:
          'listing_id,business_id,category_id,listing_type,last_confirmed_at,normalized_text,search_vector,quality_score',
      },
      {
        table_name: 'listings',
        columns:
          'id,business_id,category_id,listing_type,slug,title,description,brand,model_reference,last_confirmed_at',
      },
      { table_name: 'neighborhoods', columns: 'id,city_id,name,slug,zone,center' },
      {
        table_name: 'product_offers',
        columns: 'listing_id,price_type,price_amount,unit,availability',
      },
      {
        table_name: 'service_coverage_areas',
        columns: 'business_id,area_type,city_id,neighborhood_id',
      },
      {
        table_name: 'service_offers',
        columns: 'listing_id,service_type_id,pricing_model,price_amount,visit_fee_amount',
      },
      { table_name: 'service_profile_types', columns: 'business_id,service_type_id' },
      {
        table_name: 'service_profiles',
        columns: 'business_id,headline,bio,years_experience,accepts_requests,provides_warranty',
      },
      { table_name: 'service_types', columns: 'id,category_id,name,slug,sort_order' },
    ]);
  });

  it('el público no lee las tablas y ningún rol de ejecución las modifica', async () => {
    const db = app.get(DatabaseService);
    const user = await createUser();
    for (const table of ['countries', 'departments', 'cities', 'neighborhoods', 'categories']) {
      await expect(
        db.asPublic((tx) => tx.execute(sql`select 1 from public.${sql.identifier(table)}`)),
        table,
      ).rejects.toMatchObject({ cause: { code: '42501' } });
      for (const run of [db.asAccount.bind(db), db.asPlatform.bind(db)]) {
        await expect(
          run(user, (tx) => tx.execute(sql`delete from ${sql.identifier(table)}`)),
          table,
        ).rejects.toMatchObject({ cause: { code: '42501' } });
      }
    }
  });
});
