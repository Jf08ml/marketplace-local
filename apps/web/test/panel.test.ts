import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ROLE_PERMISSIONS } from '@marketplace/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startNext } from './next-server';

const OWNED = '01900000-0000-7000-8000-000000000001';
const MANAGED = '01900000-0000-7000-8000-000000000002';
const FOREIGN = '01900000-0000-7000-8000-000000000003';

const WORKED = '01900000-0000-7000-8000-000000000004';
const BUSINESS = '01900000-0000-7000-8000-000000000005';
const BRANCH = '01900000-0000-7000-8000-000000000006';
const LISTING = '01900000-0000-7000-8000-000000000007';

const organization = (id: string, name: string, role: 'OWNER' | 'ADMIN' | 'EMPLOYEE') => ({
  id,
  name,
  role,
  type: 'COMPANY',
  status: 'ACTIVE',
  listingLimit: 200,
  permissions: ROLE_PERMISSIONS[role],
});
const owned = organization(OWNED, 'Organización propia', 'OWNER');
const managed = organization(MANAGED, 'Organización administrada', 'ADMIN');
const worked = organization(WORKED, 'Organización donde trabajo', 'EMPLOYEE');
const business = {
  id: BUSINESS,
  name: 'Negocio de prueba',
  slug: 'negocio-de-prueba',
  logo: null,
  status: 'DRAFT',
  description: null,
  whatsappPhone: null,
  publicPhone: null,
  primaryCategoryId: 'cat1',
  otherCategoryIds: [],
  branches: [
    {
      id: BRANCH,
      name: 'Sede de prueba',
      phone: null,
      whatsappPhone: null,
      openingHours: { mon: [{ open: '08:00', close: '12:00' }] },
      isPrimary: true,
      status: 'ACTIVE',
      location: {
        cityId: OWNED,
        neighborhoodId: 'n1',
        address: null,
        addressNotes: null,
        position: null,
        visibility: 'APPROXIMATE',
      },
    },
  ],
  privateBase: null,
  serviceProfile: {
    headline: null,
    bio: null,
    yearsExperience: 1,
    acceptsRequests: true,
    providesWarranty: null,
    serviceTypeIds: ['s1'],
  },
  coverage: {
    type: 'RADIUS',
    cityId: OWNED,
    center: { latitude: 2.9, longitude: -75.2 },
    radiusM: 2500,
  },
};
const listing = {
  id: LISTING,
  businessId: BUSINESS,
  type: 'PRODUCT',
  title: 'Aspa de prueba',
  slug: 'aspa-de-prueba-1',
  status: 'DRAFT',
  statusReason: null,
  description: null,
  externalRef: 'A-1',
  brand: null,
  modelReference: null,
  categoryId: 'cat1',
  images: [],
  lastConfirmedAt: '2026-12-20T15:00:00.000Z',
  offer: { priceType: 'FROM', priceAmount: 18000, unit: 'UNIT', availability: 'IN_STOCK' },
};
const listings = {
  items: [
    {
      id: LISTING,
      businessId: BUSINESS,
      type: 'PRODUCT',
      title: 'Aspa de prueba',
      status: 'DRAFT',
      cover: null,
      priceType: 'FROM',
      priceAmount: 18000,
      availability: 'IN_STOCK',
    },
  ],
  nextCursor: LISTING,
  used: 7,
};
const member = (id: string, fullName: string, role: string) => ({
  id,
  userId: id,
  fullName,
  email: `${id}@example.test`,
  role,
  status: 'ACTIVE',
});

let api: Server;
let web: Awaited<ReturnType<typeof startNext>>;
let own: unknown[];
let calls: string[];
let received: object[];

beforeAll(async () => {
  // API simulada: solo las lecturas que hace el panel.
  api = createServer((request, response) => {
    const path = request.url!.replace('/api/', '');
    calls.push(path);
    const routes: Record<string, unknown> = {
      'auth/me': {
        id: 'u1',
        email: 'u1@example.test',
        fullName: 'Persona de prueba',
        platformAdmin: false,
        twoFactor: { enabled: false, verified: false },
      },
      'v1/orgs': { items: own },
      'v1/invitations': { items: received },
      [`v1/orgs/${MANAGED}/invitations`]: {
        items: [
          {
            id: 'i1',
            email: 'invitada@example.test',
            role: 'EMPLOYEE',
            expiresAt: '2026-12-30T15:00:00.000Z',
            expired: false,
          },
          {
            id: 'i2',
            email: 'futura-duena@example.test',
            role: 'OWNER',
            expiresAt: '2026-12-20T15:00:00.000Z',
            expired: true,
          },
        ],
      },
      [`v1/orgs/${WORKED}/members`]: { items: [member('u1', 'Persona de prueba', 'EMPLOYEE')] },
      [`v1/orgs/${OWNED}`]: owned,
      [`v1/orgs/${MANAGED}`]: managed,
      [`v1/orgs/${MANAGED}/members`]: {
        items: [member('u1', 'Persona de prueba', 'ADMIN'), member('u2', 'Dueña', 'OWNER')],
      },
      [`v1/orgs/${OWNED}/legal-info`]: {
        legalName: 'Prueba S.A.S.',
        documentType: 'NIT',
        documentNumber: '900000001',
        notificationAddress: 'Dirección de prueba 1',
        notificationCity: { id: OWNED, name: 'Neiva', department: 'Huila' },
        phone: '+573000000000',
      },
      [`v1/orgs/${WORKED}`]: worked,
      [`v1/orgs/${OWNED}/businesses`]: { items: [business] },
      [`v1/orgs/${OWNED}/businesses/${BUSINESS}`]: business,
      [`v1/orgs/${WORKED}/businesses`]: { items: [business] },
      [`v1/orgs/${WORKED}/businesses/${BUSINESS}`]: business,
      ...Object.fromEntries(
        [OWNED, WORKED].flatMap((org) => [
          [`v1/orgs/${org}/listings?`, listings],
          [`v1/orgs/${org}/listings?status=PAUSED`, { ...listings, items: [], nextCursor: null }],
          [`v1/orgs/${org}/listings/${LISTING}`, listing],
        ]),
      ),
      'v1/public/categories': {
        items: [
          {
            id: 'cat1',
            parentId: null,
            name: 'Ferreterías',
            slug: 'f',
            allowedListingTypes: ['PRODUCT'],
          },
        ],
      },
      'v1/public/service-types': {
        items: [{ id: 's1', categoryId: 'cat1', name: 'Servicio de prueba', slug: 's' }],
      },
      'v1/public/cities/neiva/neighborhoods': {
        items: [{ id: 'n1', name: 'Altico', slug: 'altico', zone: 'Comuna 4' }],
      },
      'v1/public/cities': {
        items: [
          { id: OWNED, name: 'Neiva', slug: 'neiva', department: 'Huila', isActive: true },
          { id: MANAGED, name: 'Cali', slug: 'cali', department: 'Valle', isActive: false },
        ],
      },
    };
    const status = !request.headers.cookie?.includes('session=valida')
      ? 401
      : path in routes
        ? 200
        : 404;
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(status === 200 ? routes[path] : { status }));
  });
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  web = await startNext({
    API_INTERNAL_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
  });
});
afterAll(async () => {
  await web?.stop();
  api?.closeAllConnections();
  api?.close();
});
beforeEach(() => {
  own = [owned, managed];
  received = [];
  calls = [];
});

const get = async (path: string, cookie = 'session=valida') => {
  const response = await fetch(web.base + path, { headers: { cookie }, redirect: 'manual' });
  return { response, body: await response.text(), location: response.headers.get('location') };
};

describe('entrada al panel', () => {
  it.each(['/panel', '/panel/nueva', `/panel/${OWNED}`, `/panel/${OWNED}/equipo`])(
    '%s pide iniciar sesión cuando la API rechaza la sesión',
    async (path) => {
      const { response, location } = await get(path, 'session=vencida');
      expect(response.status).toBe(307);
      expect(location).toContain('/ingresar');
    },
  );

  it('lleva a crear, a la única organización o a la lista', async () => {
    own = [];
    expect((await get('/panel')).location).toContain('/panel/nueva');
    own = [managed];
    expect((await get('/panel')).location).toContain(`/panel/${MANAGED}`);
    own = [owned, managed];
    const { body } = await get('/panel');
    expect(body).toContain('Organización propia');
    expect(body).toContain('Organización administrada');
  });

  it('muestra una invitación en vez de saltar a crear o a la única organización', async () => {
    received = [{ id: 'i1', organizationName: 'Ferretería que invita', role: 'EMPLOYEE' }];
    for (const organizations of [[], [managed]]) {
      own = organizations;
      const { response, body } = await get('/panel');
      expect(response.status).toBe(200);
      expect(body).toContain('Aceptar la invitación de Ferretería que invita');
    }
    expect((await get('/cuenta')).body).toContain('Ferretería que invita');
  });

  it('no enlaza una organización suspendida', async () => {
    own = [{ ...owned, status: 'SUSPENDED' }];
    const { response, body } = await get('/panel');
    expect(response.status).toBe(200);
    expect(body).toContain('Suspendida');
    expect(body).not.toContain(`href="/panel/${OWNED}"`);
  });

  it('propone Neiva como ciudad de notificación', async () => {
    const { body } = await get('/panel/nueva');
    expect(body).toMatch(new RegExp(`<option value="${OWNED}" selected="">Neiva`));
  });
});

describe('organización activa', () => {
  it('responde 404 ante una organización ajena y no se guarda en caché', async () => {
    const foreign = await get(`/panel/${FOREIGN}`);
    expect(foreign.response.status).toBe(404);
    expect(foreign.body).toContain('No encontramos la organización');
    const { response, body } = await get(`/panel/${OWNED}`);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(body).toContain('Organización propia');
  });

  it('muestra los datos legales solo a quien tiene el permiso, sin pedirlos a la API', async () => {
    expect((await get(`/panel/${OWNED}/datos`)).body).toContain('900000001');
    calls = [];
    const { body } = await get(`/panel/${MANAGED}/datos`);
    expect(body).toContain('Solo los propietarios');
    expect(calls).not.toContain(`v1/orgs/${MANAGED}/legal-info`);
    expect(body).not.toContain(`href="/panel/${MANAGED}/datos"`);
  });

  it('un administrador no recibe controles sobre un propietario', async () => {
    const { body } = await get(`/panel/${MANAGED}/equipo`);
    expect(body).toContain('Rol de Persona de prueba');
    expect(body).not.toContain('Rol de Dueña');
    expect(body).not.toContain('<option value="OWNER"');
  });

  it('un administrador ve las invitaciones, sin controles sobre la de un propietario', async () => {
    const { body } = await get(`/panel/${MANAGED}/equipo`);
    expect(body).toContain('Enviar invitación');
    expect(body).toContain('Reenviar a invitada@example.test');
    expect(body).toContain('futura-duena@example.test');
    expect(body).toContain('Vencida');
    expect(body).not.toContain('Reenviar a futura-duena@example.test');
  });

  it('un empleado puede salir, pero no invita ni cambia roles', async () => {
    const { body } = await get(`/panel/${WORKED}/equipo`);
    expect(body).toContain('Salir de la organización');
    expect(body).not.toContain('Enviar invitación');
    expect(body).not.toContain('Guardar rol');
    expect(calls).not.toContain(`v1/orgs/${WORKED}/invitations`);
  });
});

describe('negocios', () => {
  const url = (org: string, path = '') => `/panel/${org}/negocios/${BUSINESS}${path}`;

  it('muestra el negocio, su barrio y lo que falta para publicar', async () => {
    expect((await get(`/panel/${OWNED}/negocios`)).body).toContain('Negocio de prueba');
    const { body } = await get(url(OWNED));
    for (const text of ['Ferreterías', 'Altico', 'Lunes', '8:00–12:00', 'El número de WhatsApp']) {
      expect(body).toContain(text);
    }
    expect(body).toContain('Servicio de prueba');
    expect(body).toContain('Hasta 2,5 km');
    expect(body).toContain('Archivar negocio');
    expect(body).toContain('Subir logo');
  });

  it.each([
    '/editar',
    '/sucursales/nueva',
    `/sucursales/${BRANCH}`,
    '/sin-local',
    '/servicios',
    '/cobertura',
  ])('un empleado consulta, pero no puede abrir %s', async (path) => {
    expect((await get(url(OWNED, path))).body).toContain('<form');
    const { body } = await get(url(WORKED, path));
    expect(body).toContain('Solo los propietarios y administradores');
    expect(body).not.toContain('<form');
    const detail = await get(url(WORKED));
    expect(detail.body).toContain('Negocio de prueba');
    expect(detail.body).not.toContain(path);
    expect(detail.body).not.toContain('Archivar negocio');
    expect(detail.body).not.toContain('Subir logo');
  });

  it('responde 404 ante un negocio o una sucursal que no son de la organización', async () => {
    for (const path of [
      `/panel/${OWNED}/negocios/${FOREIGN}`,
      url(OWNED, `/sucursales/${FOREIGN}`),
    ]) {
      const { response, body } = await get(path);
      expect(response.status, path).toBe(404);
      expect(body).toContain('No encontramos lo que buscas');
    }
  });
});

describe('publicaciones', () => {
  const url = (org: string, path = '') => `/panel/${org}/publicaciones${path}`;

  it('lista con precio, estado, cupo usado y página siguiente', async () => {
    const { body } = await get(url(OWNED));
    for (const text of ['Aspa de prueba', 'Desde $ 18.000', 'Borrador', 'Crear publicación']) {
      expect(body, text).toContain(text);
    }
    expect(body.replaceAll('<!-- -->', '')).toContain('Usas 7 de 200');
    expect(body).toContain(`${url(OWNED)}?desde=${LISTING}`);
  });

  it('filtra por estado e ignora un filtro inválido', async () => {
    expect((await get(`${url(OWNED)}?estado=PAUSED`)).body).toContain(
      'No hay publicaciones con ese filtro',
    );
    expect((await get(`${url(OWNED)}?estado=OTRO&negocio=x&desde=x`)).body).toContain(
      'Aspa de prueba',
    );
  });

  it('un empleado edita y sube fotos, pero no publica ni archiva', async () => {
    const own = await get(url(OWNED, `/${LISTING}`));
    expect(own.body).toContain('>Publicar<');
    expect(own.body).toContain('>Archivar<');
    const { body } = await get(url(WORKED, `/${LISTING}`));
    expect(body).toContain('Editar publicación');
    expect(body).toContain('Agregar fotos');
    expect(body).toContain('un propietario o administrador puede publicarla');
    expect(body).not.toContain('>Publicar<');
    expect(body).not.toContain('>Archivar<');
  });

  it('avisa que el precio y la disponibilidad son generales (CA-09)', async () => {
    const { body } = await get(url(OWNED, `/${LISTING}`));
    expect(body).toContain('Información general del negocio');
  });

  it('el formulario de edición trae los datos y no deja cambiar el tipo', async () => {
    const { body } = await get(url(OWNED, `/${LISTING}/editar`));
    expect(body).toContain('value="$ 18.000"');
    expect(body).toContain('value="A-1"');
    expect(body).not.toContain('¿Qué vas a publicar?');
    expect((await get(url(OWNED, '/nueva'))).body).toContain('¿Qué vas a publicar?');
  });

  it('responde 404 ante una publicación ajena', async () => {
    const { response, body } = await get(url(OWNED, `/${FOREIGN}`));
    expect(response.status).toBe(404);
    expect(body).toContain('No encontramos lo que buscas');
  });
});
