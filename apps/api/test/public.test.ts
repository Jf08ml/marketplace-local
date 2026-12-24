import { randomBytes, randomUUID } from 'node:crypto';
import {
  LISTING_STATUSES,
  publicBusinessSchema,
  publicListingListSchema,
  publicListingSchema,
  publicPagesSchema,
  type PublicBusiness,
  type PublicListing,
  type PublicListingList,
  type PublicPages,
} from '@marketplace/contracts';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { createOrganization, createUser, owner } from './isolation/fixtures.js';

let app: NestExpressApplication;
let base: string;
let ids: Record<'neiva' | 'altico' | 'serviceType' | 'home', string>;
/** Una categoría con una hija, propias de esta prueba. */
let parent: { id: string; slug: string };
let child: { id: string; slug: string };
let org: string;
let business: { id: string; slug: string };

const SECRET = 'Dirección reservada 123';
const INTERNAL = 'COD-INTERNO-77';
const POINT = 'st_setsrid(st_makepoint(-75.28942, 2.92735), 4326)::geography';
const unique = () => randomBytes(6).toString('hex');

async function one(query: string, values: unknown[] = []) {
  return (await owner.query(query, values)).rows[0];
}
async function get<T>(path: string, headers: Record<string, string> = {}) {
  const response = await fetch(`${base}/api/v1/public/${path}`, { headers });
  const text = await response.text();
  return { status: response.status, text, json: JSON.parse(text) as T, headers: response.headers };
}

async function category(parentId: string | null = null) {
  const slug = `categoria-${unique()}`;
  const { id } = await one(
    `insert into categories (parent_id, name, slug, vertical, allowed_listing_types, is_active)
     values ($1, 'Categoría de prueba', $2, 'HARDWARE', '{PRODUCT,SERVICE}', true) returning id`,
    [parentId, slug],
  );
  return { id: id as string, slug };
}
async function createBusiness(orgId = org) {
  const slug = `negocio-${unique()}`;
  const { id } = await one(
    `insert into businesses (organization_id, name, slug, status, whatsapp_phone, public_phone)
     values ($1, 'Negocio de prueba', $2, 'ACTIVE', '+573001112233', '+576088000000') returning id`,
    [orgId, slug],
  );
  return { id: id as string, slug };
}
async function branch(visibility: string, name = 'Sede') {
  const { id } = await one(
    `insert into branches (organization_id, business_id, name) values ($1, $2, $3) returning id`,
    [org, business.id, name],
  );
  await owner.query(
    `insert into business_locations (organization_id, business_id, branch_id, city_id,
       neighborhood_id, address, address_notes, position, visibility)
     values ($1, $2, $3, $4, $5, $6, 'Nota reservada', ${POINT}, $7)`,
    [org, business.id, id, ids.neiva, ids.altico, SECRET, visibility],
  );
  return id as string;
}
async function listing(
  options: { type?: 'PRODUCT' | 'SERVICE'; categoryId?: string; businessId?: string } = {},
) {
  const type = options.type ?? 'PRODUCT';
  const slug = `publicacion-${unique()}`;
  const { id } = await one(
    `insert into listings (organization_id, business_id, listing_type, category_id, title, slug,
       external_ref, status, status_reason, brand)
     values ($1, $2, $3, $4, 'Aspa de prueba', $5, $6, 'PUBLISHED',
       'Motivo interno', $7) returning id`,
    [
      org,
      options.businessId ?? business.id,
      type,
      options.categoryId ?? child.id,
      slug,
      `${INTERNAL}-${slug}`,
      type === 'PRODUCT' ? 'Samurai' : null,
    ],
  );
  await owner.query(
    type === 'PRODUCT'
      ? `insert into product_offers (organization_id, listing_id, price_type, price_amount, unit, availability)
         values ($1, $2, 'FIXED', 18000, 'UNIT', 'IN_STOCK')`
      : `insert into service_offers (organization_id, listing_id, service_type_id, pricing_model, visit_fee_amount)
         values ($1, $2, '${ids.serviceType}', 'QUOTE', 0)`,
    [org, id],
  );
  return { id: id as string, slug };
}
async function image(status = 'READY', purpose = 'LISTING_IMAGE') {
  const id = randomUUID();
  await owner.query(
    `insert into media_assets (id, organization_id, owner_user_id, purpose, status, storage_key,
       original_filename, mime_type, size_bytes, variants, visibility)
     values ($1, $2, $3, $4, $5, $6, 'nombre-privado.jpg', 'image/jpeg', 1, $7, 'PUBLIC')`,
    [
      id,
      org,
      await createUser(),
      purpose,
      status,
      `uploads/${id}`,
      JSON.stringify({ small: `${id}/s`, medium: `${id}/m`, large: `${id}/l` }),
    ],
  );
  return id;
}
const addImage = (listingId: string, mediaId: string, position: number) =>
  owner.query(
    `insert into listing_images (organization_id, listing_id, media_id, position)
     values ($1, $2, $3, $4)`,
    [org, listingId, mediaId, position],
  );

/** Todas las lecturas donde podría aparecer una publicación. */
async function whereVisible(slug: string) {
  const [detail, ofBusiness, ofCategory, pages] = await Promise.all([
    get<PublicListing>(`listings/${slug}`),
    get<PublicListingList>(`listings?business=${business.slug}`),
    get<PublicListingList>(`listings?city=neiva&category=${child.slug}`),
    get<PublicPages>('pages'),
  ]);
  return {
    detail: detail.status,
    business: ofBusiness.json.items.some((item) => item.slug === slug),
    category: ofCategory.json.items.some((item) => item.slug === slug),
    pages: pages.json.listings.includes(slug),
  };
}
const VISIBLE = { detail: 200, business: true, category: true, pages: true };
const HIDDEN = { detail: 404, business: false, category: false, pages: false };

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  const id = async (table: string, slug: string) =>
    (await one(`select id from ${table} where slug = $1 order by id limit 1`, [slug])).id as string;
  ids = {
    neiva: await id('cities', 'neiva'),
    altico: (
      await one(
        "select n.id from neighborhoods n join cities c on c.id = n.city_id where c.slug = 'neiva' and n.slug = 'altico'",
      )
    ).id,
    serviceType: await id('service_types', 'destape-de-canerias'),
    home: await id('categories', 'servicios-del-hogar'),
  };
  parent = await category();
  child = await category(parent.id);
});
beforeEach(async () => {
  org = await createOrganization();
  business = await createBusiness();
});
afterAll(async () => {
  // Las demás pruebas comparan el catálogo completo: las de aquí se retiran.
  await owner.query('update categories set is_active = false where id = any($1)', [
    [child.id, parent.id],
  ]);
  await app?.close();
  await owner.end();
});

describe('una publicación', () => {
  it('muestra un producto sin ningún dato interno', async () => {
    await branch('PUBLIC');
    const saved = await listing();
    const pending = await image('PROCESSING');
    const [second, cover] = [await image(), await image()];
    await addImage(saved.id, second, 1);
    await addImage(saved.id, cover, 0);
    await addImage(saved.id, pending, 2);

    const { status, json, text, headers } = await get<PublicListing>(`listings/${saved.slug}`);
    expect(status, text).toBe(200);
    expect(headers.get('cache-control')).toBe('no-store');
    expect(publicListingSchema.safeParse(json).error).toBeUndefined();
    expect(json).toMatchObject({
      type: 'PRODUCT',
      title: 'Aspa de prueba',
      brand: 'Samurai',
      category: { slug: child.slug },
      offer: { priceType: 'FIXED', priceAmount: 18_000, unit: 'UNIT', availability: 'IN_STOCK' },
      business: { slug: business.slug, publicPhone: '+576088000000', verified: false },
    });
    expect(json.images.map(({ small }) => small.split('/').at(-2))).toEqual([cover, second]);
    for (const secret of [
      INTERNAL,
      'Motivo interno',
      'nombre-privado',
      org,
      business.id,
      saved.id,
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('muestra un servicio con su tipo', async () => {
    const saved = await listing({ type: 'SERVICE', categoryId: ids.home });
    const { json } = await get<PublicListing>(`listings/${saved.slug}`);
    expect(publicListingSchema.safeParse(json).error).toBeUndefined();
    expect(json).toMatchObject({
      type: 'SERVICE',
      serviceType: 'Destape de cañerías',
      offer: { pricingModel: 'QUOTE', priceAmount: null, visitFeeAmount: 0 },
    });
  });

  it('solo se ve publicada, sin esperar a ninguna caché (CA-01)', async () => {
    await branch('PUBLIC');
    const saved = await listing();
    expect(await whereVisible(saved.slug)).toEqual(VISIBLE);
    for (const status of LISTING_STATUSES.filter((item) => item !== 'PUBLISHED')) {
      await owner.query('update listings set status = $2 where id = $1', [saved.id, status]);
      expect(await whereVisible(saved.slug), status).toEqual(HIDDEN);
    }
  });

  it('desaparece con su negocio, su organización o su categoría', async () => {
    await branch('PUBLIC');
    const saved = await listing();
    for (const [table, id, off, on] of [
      ['businesses', business.id, "status = 'SUSPENDED'", "status = 'ACTIVE'"],
      ['organizations', org, "status = 'SUSPENDED'", "status = 'ACTIVE'"],
      ['categories', child.id, 'is_active = false', 'is_active = true'],
      ['categories', parent.id, 'is_active = false', 'is_active = true'],
    ]) {
      await owner.query(`update ${table} set ${off} where id = $1`, [id]);
      try {
        expect(await whereVisible(saved.slug), `${table} ${off}`).toEqual(HIDDEN);
      } finally {
        await owner.query(`update ${table} set ${on} where id = $1`, [id]);
      }
    }
    expect(await whereVisible(saved.slug)).toEqual(VISIBLE);
  });

  it('con dos sedes tiene un solo precio y una sola disponibilidad (CA-09)', async () => {
    await branch('PUBLIC', 'Sede centro');
    await branch('PUBLIC', 'Sede sur');
    const saved = await listing();
    const { json, text } = await get<PublicListing>(`listings/${saved.slug}`);
    expect(json.business.branches.map(({ name }) => name)).toEqual(['Sede centro', 'Sede sur']);
    expect(text.match(/"availability"/g)).toHaveLength(1);
    expect(text.match(/"priceAmount"/g)).toHaveLength(1);
  });
});

describe('un negocio', () => {
  it('entrega el logo, los datos verificados y la dirección de una sede pública', async () => {
    await branch('PUBLIC');
    await owner.query(
      'update businesses set logo_media_id = $2, verified_at = now() where id = $1',
      [business.id, await image('READY', 'BUSINESS_LOGO')],
    );
    const { json } = await get<PublicBusiness>(`businesses/${business.slug}`);
    expect(publicBusinessSchema.safeParse(json).error).toBeUndefined();
    expect(json).toMatchObject({
      verified: true,
      logo: { small: expect.stringContaining('http') },
      city: { slug: 'neiva' },
      privateBase: null,
      serviceProfile: null,
      coverage: null,
    });
    expect(json.branches[0]!.location).toEqual({
      visibility: 'PUBLIC',
      city: 'Neiva',
      neighborhood: 'Altico',
      address: SECRET,
      addressNotes: 'Nota reservada',
      position: { latitude: 2.92735, longitude: -75.28942 },
    });
    expect(json).toMatchObject({ whatsappPhone: '+573001112233' });
    expect(json.branches[0]!.whatsappPhone).toBeNull();
  });

  it('una sede aproximada da solo el barrio y una oculta, nada (CA-08)', async () => {
    await branch('APPROXIMATE', 'Cerca');
    await branch('HIDDEN', 'Oculta');
    const saved = await listing();
    for (const path of [`businesses/${business.slug}`, `listings/${saved.slug}`]) {
      const { text } = await get(path);
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain('Nota reservada');
      expect(text).not.toContain('-75.28');
    }
    const { json } = await get<PublicBusiness>(`businesses/${business.slug}`);
    expect(json.branches).toMatchObject([
      {
        name: 'Cerca',
        location: { neighborhood: 'Altico', address: null, addressNotes: null, position: null },
      },
      { name: 'Oculta', location: null },
    ]);
  });

  it('con la ubicación oculta sigue en las páginas de su ciudad', async () => {
    await branch('HIDDEN');
    const saved = await listing();
    expect(await whereVisible(saved.slug)).toEqual(VISIBLE);
  });

  it('de un radio de cobertura no dice el centro ni la distancia', async () => {
    await owner.query(
      `insert into service_profiles (organization_id, business_id, years_experience, accepts_requests)
       values ($1, $2, 5, true)`,
      [org, business.id],
    );
    await owner.query(
      `insert into service_coverage_areas (organization_id, business_id, area_type, city_id, center, radius_m)
       values ($1, $2, 'RADIUS', $3, ${POINT}, 4321)`,
      [org, business.id, ids.neiva],
    );
    const { json, text } = await get<PublicBusiness>(`businesses/${business.slug}`);
    expect(json.coverage).toEqual({ type: 'RADIUS', city: 'Neiva', neighborhoods: [] });
    expect(json.serviceProfile).toMatchObject({ yearsExperience: 5, serviceTypes: [] });
    expect(text).not.toContain('4321');
    expect(text).not.toContain('-75.28');
  });

  it.each(['DRAFT', 'PENDING_VERIFICATION', 'REJECTED', 'SUSPENDED', 'ARCHIVED'])(
    'en estado %s no existe para el público',
    async (status) => {
      await owner.query('update businesses set status = $2 where id = $1', [business.id, status]);
      expect((await get(`businesses/${business.slug}`)).status).toBe(404);
      expect((await get<PublicPages>('pages')).json.businesses).not.toContain(business.slug);
    },
  );
});

describe('las listas', () => {
  it('una categoría incluye las de sus hijas, no las de otra ciudad', async () => {
    await branch('PUBLIC');
    const saved = await listing();
    const slugs = async (city: string, slug: string) =>
      (await get<PublicListingList>(`listings?city=${city}&category=${slug}`)).json.items.map(
        (item) => item.slug,
      );
    expect(await slugs('neiva', parent.slug)).toContain(saved.slug);
    expect(await slugs('neiva', child.slug)).toContain(saved.slug);
    expect(await slugs('neiva', 'pintura')).not.toContain(saved.slug);
    // Una ciudad donde el marketplace no opera, aunque el negocio esté allí.
    const other = await one("select id, slug from cities where slug like 'medellin%' limit 1");
    await owner.query(
      'update business_locations set city_id = $2, neighborhood_id = null where business_id = $1',
      [business.id, other.id],
    );
    expect(await slugs(other.slug, child.slug)).toEqual([]);
    expect(await slugs('neiva', child.slug)).not.toContain(saved.slug);
  });

  it('pagina de a 24, sin repetir ni omitir', async () => {
    const saved: string[] = [];
    for (let index = 0; index < 26; index++) saved.push((await listing()).slug);
    const path = `listings?business=${business.slug}`;
    const first = await get<PublicListingList>(path);
    expect(publicListingListSchema.safeParse(first.json).error).toBeUndefined();
    const next = await get<PublicListingList>(`${path}&cursor=${first.json.nextCursor}`);
    expect(first.json.items).toHaveLength(24);
    expect(next.json.nextCursor).toBeNull();
    expect([...first.json.items, ...next.json.items].map(({ slug }) => slug)).toEqual(
      saved.reverse(),
    );
  });

  it('el mapa del sitio trae solo categorías con publicaciones', async () => {
    const mine = async () =>
      (await get<PublicPages>('pages')).json.categories
        .filter((item) => [parent.slug, child.slug].includes(item.category))
        .map(({ city, category: slug }) => `${city}/${slug}`)
        .sort();
    await owner.query("update listings set status = 'PAUSED' where category_id = $1", [child.id]);
    expect(await mine()).toEqual([]);
    await branch('PUBLIC');
    await listing();
    expect(await mine()).toEqual([`neiva/${parent.slug}`, `neiva/${child.slug}`].sort());
    expect(publicPagesSchema.safeParse((await get('pages')).json).error).toBeUndefined();
  });

  it.each([
    '',
    '?city=neiva',
    '?category=pintura',
    '?business=x&city=neiva',
    '?business=x&cursor=1',
  ])('rechaza filtros incompletos o mezclados: «%s»', async (query) => {
    expect((await get(`listings${query}`)).status).toBe(400);
  });

  it('responde lo mismo con una sesión: nunca usa la cookie', async () => {
    const saved = await listing();
    const plain = await get(`listings/${saved.slug}`);
    const signed = await get(`listings/${saved.slug}`, { cookie: 'session=cualquiera' });
    expect(signed.text).toBe(plain.text);
  });
});
