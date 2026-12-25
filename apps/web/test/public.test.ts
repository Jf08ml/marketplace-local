import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type {
  NearbyResults,
  PublicBusiness,
  PublicListing,
  PublicListingCard,
  SearchResults,
  SearchSites,
} from '@marketplace/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startNext } from './next-server';

const SITE = 'https://ejemplo.test';
const CURSOR = '01900000-0000-7000-8000-000000000001';
const NOTICE =
  'Información general del negocio. Confirma precio y disponibilidad en la sede antes de ir.';

const photo = (name: string) => ({
  small: `https://fotos.test/${name}-s.webp`,
  medium: `https://fotos.test/${name}-m.webp`,
  large: `https://fotos.test/${name}-l.webp`,
});
const business: PublicBusiness = {
  slug: 'negocio-de-prueba',
  name: 'Negocio de prueba',
  description: 'Repuestos <b>para</b> ventiladores.',
  logo: photo('logo'),
  verified: true,
  publicPhone: '+576088000000',
  whatsappPhone: '+573001112233',
  city: { name: 'Neiva', slug: 'neiva' },
  categories: [{ name: 'Ferretería', slug: 'ferreteria' }],
  branches: [
    {
      name: 'Sede centro',
      phone: null,
      whatsappPhone: '+573004445566',
      openingHours: { mon: [{ open: '08:00', close: '12:00' }] },
      location: {
        visibility: 'PUBLIC',
        city: 'Neiva',
        neighborhood: 'Altico',
        address: 'Calle de prueba 1',
        addressNotes: null,
        position: { latitude: 2.92735, longitude: -75.28942 },
      },
    },
    {
      name: 'Sede sur',
      phone: null,
      whatsappPhone: null,
      openingHours: null,
      location: {
        visibility: 'APPROXIMATE',
        city: 'Neiva',
        neighborhood: 'Canaima',
        address: null,
        addressNotes: null,
        position: null,
      },
    },
    {
      name: 'Sede reservada',
      phone: null,
      whatsappPhone: null,
      openingHours: null,
      location: null,
    },
  ],
  privateBase: null,
  serviceProfile: null,
  coverage: { type: 'RADIUS', city: 'Neiva', neighborhoods: [] },
};
const product: PublicListing = {
  type: 'PRODUCT',
  slug: 'aspa-de-prueba',
  title: 'Aspa de prueba',
  description: 'Aspa plástica.',
  category: { name: 'Pintura', slug: 'pintura' },
  images: [photo('uno'), photo('dos')],
  lastConfirmedAt: '2026-12-20T15:00:00.000Z',
  business,
  brand: 'Samurai',
  modelReference: null,
  offer: { priceType: 'FIXED', priceAmount: 18_000, unit: 'UNIT', availability: 'IN_STOCK' },
};
const service: PublicListing = {
  type: 'SERVICE',
  slug: 'destape-de-prueba',
  title: 'Destape de prueba',
  description: null,
  category: { name: 'Plomería', slug: 'plomeria' },
  images: [],
  lastConfirmedAt: '2026-12-20T15:00:00.000Z',
  business: { ...business, verified: false },
  serviceType: 'Destape de cañerías',
  offer: { pricingModel: 'QUOTE', priceAmount: null, visitFeeAmount: 0 },
};
const card: PublicListingCard = {
  slug: product.slug,
  type: 'PRODUCT',
  title: product.title,
  cover: null,
  priceType: 'FIXED',
  priceAmount: 18_000,
  availability: 'IN_STOCK',
  business: { name: business.name, slug: business.slug, verified: true },
};
const category = (id: string, slug: string, name: string, parentId: string | null = null) => ({
  id,
  parentId,
  name,
  slug,
  allowedListingTypes: ['PRODUCT'],
});
const catalogs: Record<string, unknown> = {
  cities: {
    items: [
      { id: 'c1', name: 'Neiva', slug: 'neiva', department: 'Huila', isActive: true },
      { id: 'c2', name: 'Pitalito', slug: 'pitalito', department: 'Huila', isActive: false },
    ],
  },
  categories: {
    items: [
      category('1', 'ferreteria', 'Ferretería'),
      category('2', 'pintura', 'Pintura', '1'),
      category('3', 'vacia', 'Categoría vacía'),
    ],
  },
  'cities/neiva/neighborhoods': {
    items: [
      { id: 'n1', name: 'Altico', slug: 'altico', zone: 'Comuna 3' },
      { id: 'n2', name: 'El Dorado', slug: 'el-dorado-comuna-8', zone: 'Comuna 8' },
      { id: 'n3', name: 'El Dorado', slug: 'el-dorado-comuna-9', zone: 'Comuna 9' },
    ],
  },
  pages: {
    businesses: [business.slug],
    listings: [product.slug],
    categories: [
      { city: 'neiva', category: 'ferreteria' },
      { city: 'neiva', category: 'pintura' },
    ],
  },
};

let api: Server;
let server: Awaited<ReturnType<typeof startNext>>;
let closed: Awaited<ReturnType<typeof startNext>>;
let down = false;
/** Publicaciones y negocios retirados después de la primera visita. */
let removed: string[] = [];
let cookies: (string | undefined)[] = [];
let searches: Record<string, string>[] = [];
/** Direcciones y cuerpos recibidos por la API. */
let urls: string[] = [];
let posts: { path: string; body: Record<string, unknown> }[] = [];
let hasDistances = true;
const SEARCH_CURSOR = `1.500000_${CURSOR}`;

const near: NearbyResults['items'][number]['near'][] = [
  { distanceM: 1200, approximate: false, coverage: null },
  { distanceM: 2000, approximate: true, coverage: 'COVERED' },
  { distanceM: null, approximate: false, coverage: 'ASK' },
];
const byPost = (path: string, body: Record<string, unknown>): unknown => {
  posts.push({ path, body });
  if (path === 'search/nearby') {
    return {
      items: near
        .slice(0, body.q === 'aspa' ? 3 : 1)
        .map((value, index) => ({ ...card, slug: `aspa-${index}`, near: value })),
      nextCursor: body.q === 'aspa' && !body.cursor ? SEARCH_CURSOR : null,
      hasDistances,
    } satisfies NearbyResults;
  }
  if (path === 'search/sites') {
    const site = {
      business: { name: business.name, slug: business.slug },
      listings: [{ title: product.title, slug: product.slug }],
      total: 5,
    };
    return {
      sites: [
        {
          ...site,
          branch: 'Sede centro',
          position: { latitude: 2.92, longitude: -75.28 },
          approximate: false,
        },
        {
          ...site,
          branch: 'Sede sur',
          position: { latitude: 2.9, longitude: -75.27 },
          approximate: true,
        },
      ],
      withoutSite: 2,
    } satisfies SearchSites;
  }
  return null;
};

const byPath = (path: string, query: URLSearchParams): unknown => {
  if (path in catalogs) return catalogs[path];
  if (removed.some((slug) => path.endsWith(slug))) return null;
  if (path === `businesses/${business.slug}`) return business;
  if (path === `listings/${product.slug}`) return product;
  if (path === `listings/${service.slug}`) return service;
  if (path === 'search') {
    searches.push(Object.fromEntries(query));
    const found = query.get('q') === 'aspa' && !removed.includes(product.slug);
    return {
      items: found ? [card] : [],
      nextCursor: found && !query.get('cursor') ? SEARCH_CURSOR : null,
    } satisfies SearchResults;
  }
  if (path === 'listings') {
    if (query.get('category') === 'vacia') return { items: [], nextCursor: null };
    return { items: [card], nextCursor: query.get('cursor') ? null : CURSOR };
  }
  return null;
};

beforeAll(async () => {
  api = createServer(async (request, response) => {
    const url = new URL(request.url!, 'http://api.test');
    urls.push(request.url!);
    let sent = '';
    for await (const chunk of request) sent += chunk;
    cookies.push(request.headers.cookie);
    if (url.pathname === '/api/auth/me') {
      const status = down ? 503 : request.headers.cookie?.includes('session=valida') ? 200 : 401;
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end('{}');
      return;
    }
    const path = url.pathname.replace('/api/v1/public/', '');
    const body =
      request.method === 'POST' ? byPost(path, JSON.parse(sent)) : byPath(path, url.searchParams);
    response.writeHead(down ? 503 : body ? 200 : 404, { 'content-type': 'application/json' });
    response.end(JSON.stringify(down ? {} : body));
  });
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  const env = {
    API_INTERNAL_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
    HIDE_SKETCHES: 'true',
  };
  [server, closed] = await Promise.all([
    startNext({ ...env, SITE_URL: SITE }),
    startNext({ ...env, SITE_URL: '' }),
  ]);
});
beforeEach(() => {
  down = false;
  removed = [];
  cookies = [];
  searches = [];
  urls = [];
  posts = [];
  hasDistances = true;
});
afterAll(async () => {
  await Promise.all([server?.stop(), closed?.stop()]);
  api?.closeAllConnections();
  api?.close();
});

async function get(path: string, { base = server.base, headers = {} } = {}) {
  const response = await fetch(base + path, { headers, redirect: 'manual' });
  return { status: response.status, body: await response.text() };
}
const robotsOf = (body: string) => /<meta name="robots" content="([^"]*)"/.exec(body)?.[1];
const canonicalOf = (body: string) => /<link rel="canonical" href="([^"]*)"/.exec(body)?.[1];
/** Texto visible: sin etiquetas, guiones ni los datos que React incluye para el navegador. */
const textOf = (body: string) =>
  body
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

const PAGES = [
  '/',
  '/neiva/pintura',
  `/negocio/${business.slug}`,
  `/p/${product.slug}`,
  `/p/${service.slug}`,
];

describe('páginas indexables', () => {
  it.each(PAGES)('%s se indexa con su dirección canónica', async (path) => {
    const { status, body } = await get(path);
    expect(status).toBe(200);
    expect(robotsOf(body)).toBe('index, follow');
    expect(canonicalOf(body)?.replace(/\/$/, '')).toBe((SITE + path).replace(/\/$/, ''));
    expect(body.match(/<h1/g)).toHaveLength(1);
  });

  it.each(PAGES)('%s no se indexa sin SITE_URL', async (path) => {
    const { body } = await get(path, { base: closed.base });
    expect(robotsOf(body)).toBe('noindex, nofollow');
    expect(canonicalOf(body)).toBeUndefined();
  });

  it.each([
    '/neiva/vacia',
    `/neiva/pintura?desde=${CURSOR}`,
    '/ingresar',
    '/legal/fuentes',
    '/buscar',
    '/buscar?q=aspa',
    `/reportar?publicacion=${product.slug}`,
  ])('%s no se indexa nunca', async (path) => {
    const { status, body } = await get(path);
    expect(status).toBe(200);
    expect(robotsOf(body)).toContain('noindex');
  });

  it.each([
    '/neiva/inventada',
    '/inventada/pintura',
    '/pitalito/pintura',
    '/negocio/inventado',
    '/p/inventada',
    '/p/%00',
    `/negocio/${'a'.repeat(300)}`,
    '/inventada',
    '/reportar',
    '/reportar?publicacion=inventada',
    '/reportar?negocio=//otro.test',
  ])('%s responde 404 en español', async (path) => {
    const { status, body } = await get(path);
    expect(status).toBe(404);
    expect(textOf(body)).toContain('No encontramos esta página');
  });

  it('robots.txt y sitemap.xml', async () => {
    const robots = await get('/robots.txt');
    expect(robots.body).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robots.body).toContain('Disallow: /panel');
    const { body } = await get('/sitemap.xml');
    expect([...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])).toEqual([
      `${SITE}/`,
      `${SITE}/neiva/ferreteria`,
      `${SITE}/neiva/pintura`,
      `${SITE}/negocio/${business.slug}`,
      `${SITE}/p/${product.slug}`,
    ]);
    // Antes del lanzamiento.
    expect((await get('/robots.txt', { base: closed.base })).body).not.toContain('Sitemap');
    expect((await get('/sitemap.xml', { base: closed.base })).body).not.toContain('<loc>');
  });
});

describe('reportar', () => {
  const url = `/reportar?publicacion=${product.slug}`;

  it('se ofrece en la publicación y en el negocio, sin que lo sigan los buscadores', async () => {
    for (const [path, target] of [
      [`/p/${product.slug}`, `publicacion=${product.slug}`],
      [`/negocio/${business.slug}`, `negocio=${business.slug}`],
    ]) {
      const { body } = await get(path!);
      const link = /<a[^>]*href="\/reportar\?([^"]*)"[^>]*>/.exec(body);
      expect(link?.[1]).toBe(target);
      expect(link?.[0]).toContain('rel="nofollow"');
    }
  });

  it('sin cuenta pide ingresar y vuelve al reporte', async () => {
    const { body } = await get(url);
    expect(body).toContain(product.title);
    expect(body).toContain(`href="/ingresar?volver=${encodeURIComponent(url)}"`);
    expect(body).not.toContain('<form');
  });

  it('con cuenta muestra el formulario', async () => {
    const { body } = await get(url, { headers: { cookie: 'session=valida' } });
    expect(body).toContain('Posible engaño o estafa');
    expect(body).toContain('Enviar reporte');
  });
});

describe('contenido', () => {
  it('un producto muestra un precio, el aviso y todas las sedes (CA-09)', async () => {
    const { body } = await get(`/p/${product.slug}`);
    const text = textOf(body);
    expect(text).toContain('$ 18.000 por unidad');
    expect(text.split(NOTICE)).toHaveLength(2);
    expect(text.match(/Disponible/g)).toHaveLength(1);
    expect(text).toContain('Sede centro');
    expect(text).toContain('Canaima, Neiva (ubicación aproximada)');
    expect(text).toContain('El negocio prefiere no mostrarla.');
    expect(text).toContain('No certifica calidad ni garantía.');
    expect(body).toContain('Aspa de prueba, foto 2 de 2');
  });

  it('un servicio no habla de disponibilidad', async () => {
    const text = textOf((await get(`/p/${service.slug}`)).body);
    expect(text).toContain('Según cotización');
    expect(text).toContain('Gratis');
    expect(text).not.toContain(NOTICE);
    expect(text).not.toContain('Datos verificados');
  });

  it('un negocio escapa el texto y no precisa el radio que cubre', async () => {
    const { body } = await get(`/negocio/${business.slug}`);
    expect(body).not.toContain('<b>para</b>');
    expect(textOf(body)).toContain('Una parte de Neiva. Pregunta si llega a tu barrio.');
    expect(body).toContain('href="tel:+576088000000"');
  });

  it('el contacto funciona sin JavaScript y lleva el nombre de la publicación (CA-02)', async () => {
    const listing = await get(`/p/${product.slug}`);
    const links = [...listing.body.matchAll(/href="(https:\/\/wa\.me[^"]+)"/g)].map(
      ([, href]) => new URL(href!.replaceAll('&amp;', '&')),
    );
    expect(links.map(({ pathname }) => pathname)).toEqual(['/573001112233', '/573004445566']);
    for (const link of links) expect(link.searchParams.get('text')).toContain(product.title);
    // Solo la sede pública tiene ruta.
    expect(listing.body.match(/maps\/dir\/[^"]*destination=2\.92735%2C-75\.28942"/g)).toHaveLength(
      1,
    );
    expect((await get(`/negocio/${business.slug}`)).body).toContain('https://wa.me/573001112233');
  });

  it('la categoría enlaza a la siguiente página y a sus hijas', async () => {
    const { body } = await get('/neiva/ferreteria');
    expect(body).toContain(`href="/neiva/ferreteria?desde=${CURSOR}"`);
    expect(body).toContain('href="/neiva/pintura"');
    expect(textOf(body)).toContain(NOTICE);
  });

  it('la portada enlaza a las categorías principales', async () => {
    const { body } = await get('/');
    expect(body).toContain('href="/neiva/ferreteria"');
    expect(body).not.toContain('href="/neiva/pintura"');
    expect(body).not.toContain('pitalito');
    expect(body).toContain('href="/legal/fuentes"');
  });

  it('las fuentes de datos tienen autor, licencia y cambios', async () => {
    const { body } = await get('/legal/fuentes');
    for (const expected of [
      'DANE',
      'Alcaldía de Neiva',
      'by-sa/4.0',
      'gdxc-w37w',
      'fip2-3q6w',
      '8thx-84fi',
      'openstreetmap.org/copyright',
      'odbl/1-0',
      'Cambios',
    ]) {
      expect(body).toContain(expected);
    }
  });
});

describe('buscar', () => {
  it('desde la portada, sin JavaScript', async () => {
    const { body } = await get('/');
    expect(body).toContain('<form role="search" action="/buscar">');
    expect(body).toContain('name="q"');
  });

  it('muestra resultados con el aviso general y la página siguiente (CA-09)', async () => {
    const { status, body } = await get('/buscar?q=aspa&categoria=pintura&maximo=20.000&tipo=');
    expect(status).toBe(200);
    expect(searches).toEqual([
      { q: 'aspa', city: 'neiva', category: 'pintura', maxPrice: '20000' },
    ]);
    const text = textOf(body);
    expect(text).toContain('Resultados para «aspa»');
    expect(text).toContain('Aspa de prueba');
    expect(text.split(NOTICE)).toHaveLength(2);
    expect(text).toContain('Es general del negocio, no de una sede.');
    expect(text).toContain('Filtros (2)');
    expect(body).toContain(
      `href="/buscar?q=aspa&amp;categoria=pintura&amp;maximo=20000&amp;desde=${SEARCH_CURSOR}"`,
    );
    // Cada filtro se quita por separado.
    expect(body).toContain('href="/buscar?q=aspa&amp;maximo=20000"');
    expect(body).toContain('Quitar filtro: Pintura');
  });

  it('conserva lo elegido en el formulario', async () => {
    const { body } = await get('/buscar?q=aspa&barrio=altico');
    expect(body).toContain('<option value="altico" selected="">');
    expect(body).toMatch(/name="q"[^>]*value="aspa"|value="aspa"[^>]*name="q"/);
  });

  it('distingue los barrios con el mismo nombre', async () => {
    const { body } = await get('/buscar?q=aspa&barrio=el-dorado-comuna-8');
    expect(body).toContain('Quitar filtro: El Dorado (Comuna 8)');
    expect(body).toContain('>El Dorado (Comuna 9)</option>');
    expect(body).toContain('>Altico</option>');
  });

  it('sin texto o con un precio mal escrito no busca', async () => {
    expect(textOf((await get('/buscar')).body)).toContain('Buscar en Neiva');
    expect(textOf((await get('/buscar?q=aspa&minimo=mil')).body)).toContain('solo con números');
    expect(searches).toEqual([]);
  });

  it('sin resultados propone qué hacer', async () => {
    expect(textOf((await get('/buscar?q=nada')).body)).toContain('Prueba con menos palabras');
    expect(textOf((await get('/buscar?q=nada&barrio=altico')).body)).toContain(
      'Quitar los filtros',
    );
    expect(textOf((await get(`/buscar?q=nada&desde=${SEARCH_CURSOR}`)).body)).toContain(
      'Ver desde el principio',
    );
  });

  it('sin resultados sugiere categorías con publicaciones (RF-BUS-08)', async () => {
    const { body } = await get('/buscar?q=nada');
    expect(textOf(body)).toContain('Explora por categoría');
    expect(body).toContain('href="/neiva/ferreteria"');
    expect(body).not.toContain('href="/neiva/vacia"');
    expect((await get('/buscar?q=nada&categoria=vacia&barrio=altico')).body).toContain(
      'href="/neiva/ferreteria"',
    );
    // Con resultados, en las páginas siguientes o sin buscar no estorba.
    for (const query of ['?q=aspa', `?q=nada&desde=${SEARCH_CURSOR}`, '']) {
      expect(textOf((await get(`/buscar${query}`)).body), query).not.toContain('Explora por');
    }
  });

  it('escapa lo que la persona escribió', async () => {
    const { body } = await get(`/buscar?q=${encodeURIComponent('<img src=x onerror=1>"')}`);
    expect(body).not.toContain('<img src=x');
  });

  it('lo retirado deja de aparecer en la siguiente búsqueda (CA-01)', async () => {
    expect((await get('/buscar?q=aspa')).body).toContain('/p/aspa-de-prueba');
    removed = [product.slug];
    expect((await get('/buscar?q=aspa')).body).not.toContain('/p/aspa-de-prueba');
  });

  it('avisa si la búsqueda no responde', async () => {
    down = true;
    expect((await get('/buscar?q=aspa')).status).toBe(500);
  });
});

describe('buscar cerca', () => {
  const here = { headers: { cookie: 'session=secreta; ubicacion=2.927_-75.289' } };

  it('usa la ubicación de la cookie, y no la pone en ninguna dirección', async () => {
    const { status, body } = await get('/buscar?q=aspa&cerca=aqui&maximo=20000', here);
    expect(status).toBe(200);
    expect(posts).toEqual([
      {
        path: 'search/nearby',
        body: {
          q: 'aspa',
          city: 'neiva',
          maxPrice: '20000',
          near: { latitude: 2.927, longitude: -75.289 },
          radiusKm: 5,
          order: 'RELEVANCE',
        },
      },
    ]);
    expect(cookies.every((cookie) => cookie === undefined)).toBe(true);
    expect(urls.join()).not.toMatch(/2\.92|75\.28/);
    // Ni en los enlaces ni en lo que se registra: en la lista no hace falta en el navegador.
    expect(body).not.toMatch(/2\.927|75\.289/);
    const text = textOf(body);
    expect(text).toContain('Sede a 1,2 km');
    expect(text).toContain('Sede a unos 2 km (aproximada) · Atiende esta zona');
    expect(text).toContain('Pregunta si llega hasta tu zona');
    expect(text.split(NOTICE)).toHaveLength(2);
    expect(body).toContain('Quitar filtro: Cerca de tu ubicación');
    expect(body).toContain('nearby');
  });

  it('elegir un barrio no necesita permiso ni JavaScript (RF-BUS-07)', async () => {
    const path = '/buscar?q=aspa&cerca=altico&radio=10&orden=distancia';
    const { body } = await get(path);
    expect(posts[0]!.body).toMatchObject({
      near: { neighborhood: 'altico' },
      radiusKm: 10,
      order: 'DISTANCE',
    });
    const links = body.replaceAll('&amp;', '&');
    expect(links).toContain(`href="${path}&desde=${SEARCH_CURSOR}"`);
    expect(links).toContain(`href="${path}&vista=mapa"`);
    // Quitar la cercanía quita también el radio y el orden.
    expect(links).toContain('href="/buscar?q=aspa"');
  });

  it('avisa si el barrio no tiene centro, y no inventa distancias', async () => {
    hasDistances = false;
    const text = textOf((await get('/buscar?q=poco&cerca=altico')).body);
    expect(text).toContain('Todavía no tenemos el punto central de ese barrio');
    expect(text).not.toContain('Buscar hasta');
  });

  it('con pocos resultados propone ampliar el radio, sin hacerlo sola', async () => {
    const { body } = await get('/buscar?q=poco&cerca=altico');
    expect(posts).toHaveLength(1);
    expect(textOf(body)).toContain('Buscar hasta 10 km');
    expect(textOf((await get('/buscar?q=poco&cerca=altico&radio=20')).body)).not.toContain(
      'Buscar hasta',
    );
  });

  it.each(['', 'ubicacion=falsa', 'ubicacion=48.850_2.350'])(
    'sin una ubicación válida («%s») avisa y busca en toda la ciudad',
    async (cookie) => {
      const { body } = await get('/buscar?q=aspa&cerca=aqui', { headers: { cookie } });
      expect(textOf(body)).toContain('Ya no tenemos tu ubicación');
      expect(posts).toEqual([]);
      expect(searches).toHaveLength(1);
    },
  );

  it('el mapa solo se pide al abrirlo, con la misma información en una lista (RF-BUS-06)', async () => {
    await get('/buscar?q=aspa');
    expect(posts).toEqual([]);
    const { body } = await get('/buscar?q=aspa&categoria=pintura&vista=mapa');
    expect(posts).toEqual([
      { path: 'search/sites', body: { q: 'aspa', city: 'neiva', category: 'pintura' } },
    ]);
    const text = textOf(body);
    expect(text).toContain('Sede centro');
    expect(text).toContain('Zona aproximada: centro del barrio');
    expect(text).toContain('El negocio publica:');
    expect(text).toContain('y 4 más de tu búsqueda');
    expect(text).toContain('2 publicaciones no están en el mapa');
    // Ningún punto dice que allí haya existencias (CA-09).
    expect(text.split(NOTICE)).toHaveLength(2);
    expect(text.split('Ver la lista')[1]).not.toContain('Disponible');
  });
});

describe('frescura y privacidad', () => {
  it.each([`/p/${product.slug}`, `/negocio/${business.slug}`])(
    '%s deja de verse en cuanto se retira (CA-01)',
    async (path) => {
      expect((await get(path)).status).toBe(200);
      removed = [product.slug, business.slug];
      const { status, body } = await get(path);
      expect(status).toBe(404);
      expect(body).not.toContain('Calle de prueba 1');
    },
  );

  it('nunca envía la cookie del visitante a la API', async () => {
    for (const path of PAGES) await get(path, { headers: { cookie: 'session=secreta' } });
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.every((cookie) => cookie === undefined)).toBe(true);
  });

  it.each([`/p/${product.slug}`, `/negocio/${business.slug}`])(
    '%s responde 500 si la API falla, no una página indexable',
    async (path) => {
      down = true;
      expect((await get(path)).status).toBe(500);
    },
  );
});
