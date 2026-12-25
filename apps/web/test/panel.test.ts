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
const ASSISTED = '01900000-0000-7000-8000-000000000008';
const VERIFICATION = '01900000-0000-7000-8000-000000000009';
const REPORT = '01900000-0000-7000-8000-000000000010';
const IMPORT = '01900000-0000-7000-8000-000000000011';

const organization = (id: string, name: string, role: 'OWNER' | 'ADMIN' | 'EMPLOYEE') => ({
  id,
  name,
  role,
  type: 'COMPANY',
  status: 'ACTIVE',
  listingLimit: 200,
  ownerAccepted: true,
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
  statusReason: null,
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
  verifiedAt: null,
  verification: null,
};
const complete = { ...business, whatsappPhone: '+573000000000' };
const needsInfo = {
  ...complete,
  status: 'PENDING_VERIFICATION',
  verification: { status: 'NEEDS_INFO', message: 'El WhatsApp no responde.' },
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

const report = {
  id: REPORT,
  status: 'IN_REVIEW',
  reason: 'FRAUD',
  createdAt: '2026-12-20T15:00:00.000Z',
  listing: { id: LISTING, title: 'Aspa de prueba', slug: 'aspa-de-prueba-1', status: 'PUBLISHED' },
  business: { ...business, status: 'ACTIVE' },
  organization: owned,
};
const history = {
  items: [
    {
      id: REPORT,
      action: 'SUSPEND',
      target: { type: 'LISTING', name: 'Aspa de prueba' },
      reason: 'La foto no corresponde.',
      createdAt: '2026-12-20T15:00:00.000Z',
      own: false,
    },
  ],
};

const importJob = {
  id: IMPORT,
  businessId: BUSINESS,
  fileName: 'listado-de-prueba.csv',
  format: 'CSV',
  status: 'READY',
  totalRows: 3,
  validRows: 2,
  invalidRows: 1,
  importedRows: 0,
  failedRows: 0,
  possibleDuplicates: 1,
  notPublished: 0,
  createdAt: '2026-12-20T15:00:00.000Z',
  failureCode: null,
  columns: [
    { column: 'nombre', header: 'Producto' },
    { column: 'precio', header: 'precio' },
  ],
  ignoredColumns: ['costo'],
  toCreate: 1,
  toUpdate: 0,
  toSkip: 1,
  notices: ['Aviso de prueba.'],
  repeatedFile: false,
};
const importRow = {
  rowNumber: 2,
  status: 'VALID',
  operation: 'CREATE',
  skipReason: null,
  listingId: null,
  values: { nombre: 'Codo de prueba', precio: '900' },
  errors: [],
};
const invalidRow = {
  ...importRow,
  rowNumber: 3,
  status: 'INVALID',
  operation: null,
  values: { nombre: 'Tubo <malo>' },
  errors: [{ column: 'precio', message: 'No es claro.', receivedValue: '1,5' }],
};

let api: Server;
let web: Awaited<ReturnType<typeof startNext>>;
let own: unknown[];
let calls: string[];
let received: object[];
let assistedRole: string | null;
let shown: object;
let shownListing: object;
let shownImport: object;
let reviewed: object;
let me: { platformAdmin: boolean; twoFactor: { enabled: boolean; verified: boolean } };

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
        ...me,
      },
      [`v1/orgs/${ASSISTED}`]: {
        ...organization(ASSISTED, 'Organización asistida', 'OWNER'),
        ownerAccepted: false,
        role: assistedRole,
        ...(!assistedRole && { permissions: ['business.manage', 'listings.edit'] }),
      },
      [`v1/orgs/${ASSISTED}/businesses/${BUSINESS}`]: complete,
      'v1/admin/verifications': {
        items: [
          {
            id: VERIFICATION,
            status: 'IN_REVIEW',
            submittedAt: '2026-12-20T15:00:00.000Z',
            business,
            organization: owned,
          },
        ],
      },
      [`v1/admin/verifications/${VERIFICATION}`]: {
        id: VERIFICATION,
        status: 'IN_REVIEW',
        submittedAt: '2026-12-20T15:00:00.000Z',
        message: null,
        business: { ...complete, status: 'PENDING_VERIFICATION' },
        organization: owned,
      },
      'v1/admin/listings': {
        items: [{ ...listing, business }],
        suspended: [{ ...listing, title: 'Hélice retirada', business }],
      },
      [`v1/admin/listings/${LISTING}/moderation`]: history,
      [`v1/admin/organizations/${OWNED}/moderation`]: history,
      [`v1/admin/organizations/${ASSISTED}/moderation`]: { items: [] },
      'v1/admin/reports': { items: [report] },
      [`v1/admin/reports/${REPORT}`]: {
        ...report,
        details: 'Pide el pago <antes>.',
        others: [
          { ...report, id: LISTING, status: 'DISMISSED', reason: 'DUPLICATE', details: null },
        ],
      },
      [`v1/admin/listings/${LISTING}`]: {
        listing: reviewed,
        business: { ...business, status: 'ACTIVE' },
      },
      'v1/admin/synonyms': {
        items: [{ id: LISTING, term: 'cuchilla', expansion: 'aspa', twoWay: true }],
      },
      'v1/admin/search-terms?reviewed=false': {
        items: [
          {
            term: 'taladro percutor',
            example: 'Taladro <percutor>',
            searches: 3,
            lastSearchedAt: '2026-12-20T15:00:00.000Z',
            classification: null,
            notes: null,
          },
        ],
        pendingRepeated: 1,
      },
      'v1/admin/organizations?q=asis': {
        items: [{ ...owned, id: ASSISTED, name: 'Organización asistida', ownerAccepted: false }],
      },
      [`v1/admin/organizations/${ASSISTED}`]: {
        ...owned,
        id: ASSISTED,
        name: 'Organización asistida',
        ownerAccepted: false,
        hasOwner: false,
        businesses: [{ ...business, status: 'ACTIVE' }],
        ownerInvitation: null,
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
      [`v1/orgs/${OWNED}/businesses/${BUSINESS}`]: shown,
      [`v1/orgs/${WORKED}/businesses`]: { items: [business] },
      [`v1/orgs/${WORKED}/businesses/${BUSINESS}`]: business,
      ...Object.fromEntries(
        [OWNED, WORKED].flatMap((org) => [
          [`v1/orgs/${org}/listings?`, listings],
          [`v1/orgs/${org}/listings?status=PAUSED`, { ...listings, items: [], nextCursor: null }],
          [`v1/orgs/${org}/listings/${LISTING}`, shownListing],
        ]),
      ),
      [`v1/orgs/${OWNED}/imports`]: { items: [importJob] },
      [`v1/orgs/${OWNED}/imports/${IMPORT}`]: shownImport,
      [`v1/orgs/${OWNED}/imports/${IMPORT}/rows?`]: {
        items: [importRow, { ...importRow, rowNumber: 4, skipReason: 'POSSIBLE_DUPLICATE' }],
        nextCursor: 4,
      },
      [`v1/orgs/${OWNED}/imports/${IMPORT}/rows?group=INVALID`]: {
        items: [invalidRow],
        nextCursor: null,
      },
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
  assistedRole = null;
  shown = business;
  shownListing = listing;
  shownImport = importJob;
  reviewed = { ...listing, status: 'PENDING_REVIEW' };
  me = { platformAdmin: false, twoFactor: { enabled: false, verified: false } };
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

describe('importación', () => {
  const page = (org: string, path = '') => `/panel/${org}/publicaciones/importar${path}`;

  it('ofrece la plantilla, las categorías y las importaciones recientes', async () => {
    expect((await get(`/panel/${OWNED}/publicaciones`)).body).toContain(page(OWNED));
    const { body } = await get(page(OWNED));
    expect(body).toContain(`/api/v1/orgs/${OWNED}/imports/template.xlsx`);
    expect(body).toContain('Ferreterías');
    expect(body).toContain('listado-de-prueba.csv');
    expect(body).toContain('type="file"');
  });

  it('muestra qué cambiaría, los avisos y las filas con errores', async () => {
    const { body } = await get(page(OWNED, `/${IMPORT}`));
    for (const text of ['Codo de prueba', 'Parece repetido', 'Aviso de prueba.', 'costo']) {
      expect(body).toContain(text);
    }
    expect(body).toContain('nombre («Producto»)');
    expect(body).toContain('desde=4');
    expect(body).toContain('Descartar');
    expect(body).toContain('Importar 1 producto');
    expect(body).toContain('lo que parece repetido');
    expect(body).toContain(`/api/v1/orgs/${OWNED}/imports/${IMPORT}/errors.csv`);
    const errors = await get(page(OWNED, `/${IMPORT}?filas=errores`));
    expect(errors.body).toContain('Tubo &lt;malo&gt;');
    expect(errors.body).toContain('1,5');
    // Un filtro o una posición inventados se ignoran.
    expect((await get(page(OWNED, `/${IMPORT}?filas=x&desde=-1`))).body).toContain(
      'Codo de prueba',
    );
  });

  it('mientras se revisa no pide las filas, y explica por qué falló', async () => {
    shownImport = { ...importJob, status: 'VALIDATING', totalRows: 0 };
    expect((await get(page(OWNED, `/${IMPORT}`))).body).toContain('Revisando el archivo');
    expect(calls.filter((path) => path.includes('/rows'))).toEqual([]);
    shownImport = { ...importJob, status: 'IMPORTING' };
    expect((await get(page(OWNED, `/${IMPORT}`))).body).toContain('Importando…');
    expect(calls.filter((path) => path.includes('/rows'))).toEqual([]);
    shownImport = { ...importJob, status: 'FAILED', failureCode: 'OLD_EXCEL', totalRows: 0 };
    const { body } = await get(page(OWNED, `/${IMPORT}`));
    expect(body).toContain('Excel antiguo');
    expect(body).not.toContain('Descartar');
  });

  it('al terminar muestra el resultado y ya no deja confirmar', async () => {
    shownImport = {
      ...importJob,
      status: 'COMPLETED_WITH_ERRORS',
      importedRows: 2,
      notPublished: 1,
    };
    const { body } = await get(page(OWNED, `/${IMPORT}`));
    for (const text of ['2 productos', 'Creadas', 'Descargar errores', 'sin publicar']) {
      expect(body).toContain(text);
    }
    expect(body).not.toContain('Descartar');
    expect(body).not.toContain('Importar 1 producto');
  });

  it('un empleado no puede importar', async () => {
    expect((await get(`/panel/${WORKED}/publicaciones`)).body).not.toContain(page(WORKED));
    for (const path of ['', `/${IMPORT}`]) {
      const { body } = await get(page(WORKED, path));
      expect(body).toContain('Solo los propietarios y administradores');
      expect(body).not.toContain('type="file"');
    }
    expect(calls.filter((path) => path.includes('/imports'))).toEqual([]);
    expect((await get(page(OWNED, `/${FOREIGN}`))).response.status).toBe(404);
  });
});

describe('fotos en lote', () => {
  it('la usan también los empleados, y explica cómo nombrar los archivos', async () => {
    for (const org of [OWNED, WORKED]) {
      const path = `/panel/${org}/publicaciones/fotos`;
      expect((await get(`/panel/${org}/publicaciones`)).body).toContain(path);
      const { body } = await get(path);
      expect(body).toContain('A100-2.jpg');
      expect(body).toContain('type="file"');
      expect(body).toContain('multiple=""');
    }
    expect((await get(`/panel/${FOREIGN}/publicaciones/fotos`)).response.status).toBe(404);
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

describe('verificación del negocio', () => {
  const url = (org: string) => `/panel/${org}/negocios/${BUSINESS}`;

  it('ofrece enviarlo solo cuando está completo', async () => {
    expect((await get(url(OWNED))).body).not.toContain('Enviar a verificación<');
    shown = complete;
    expect((await get(url(OWNED))).body).toContain('Enviar a verificación<');
  });

  it('muestra qué pidió la plataforma y deja reenviar', async () => {
    shown = needsInfo;
    const { body } = await get(url(OWNED));
    expect(body).toContain('El WhatsApp no responde.');
    expect(body).toContain('Enviar de nuevo');
  });

  it('informa que se revisa y cuándo se verificó', async () => {
    shown = { ...needsInfo, verification: { status: 'SUBMITTED', message: null } };
    const reviewing = await get(url(OWNED));
    expect(reviewing.body).toContain('Estamos verificando los datos');
    expect(reviewing.body).not.toContain('Enviar de nuevo');
    shown = {
      ...complete,
      status: 'ACTIVE',
      verifiedAt: '2026-12-21T15:00:00.000Z',
      verification: { status: 'APPROVED', message: null },
    };
    expect((await get(url(OWNED))).body.replaceAll('<!-- -->', '')).toContain(
      'Datos verificados el 21 de diciembre de 2026',
    );
  });
});

describe('organización sin aceptar (CA-07)', () => {
  it('lleva al propietario a confirmar los datos legales', async () => {
    assistedRole = 'OWNER';
    expect((await get(`/panel/${ASSISTED}`)).body).toContain('Falta confirmar los datos legales');
    expect((await get(`/panel/${ASSISTED}/datos`)).location).toBe(
      `/panel/${ASSISTED}/datos/editar`,
    );
    const { body } = await get(`/panel/${ASSISTED}/datos/editar`);
    expect(body).toContain('Confirmar y aceptar');
    expect(body).toContain('términos de uso');
    expect(calls).not.toContain(`v1/orgs/${ASSISTED}/legal-info`);
  });

  it('la plataforma carga datos, sin equipo, datos legales ni envío a verificación', async () => {
    const { body } = await get(`/panel/${ASSISTED}/negocios/${BUSINESS}`);
    expect(body).toContain('Carga asistida');
    expect(body.replaceAll('<!-- -->', '')).toContain('Tu rol: Plataforma');
    expect(body).toContain('Editar información');
    expect(body).toContain('Que un propietario confirme los datos legales.');
    for (const path of ['equipo', 'datos']) {
      expect(body).not.toContain(`href="/panel/${ASSISTED}/${path}"`);
    }
    expect((await get(`/panel/${ASSISTED}/datos/editar`)).response.status).toBe(404);
  });

  it('el propietario edita los datos ya confirmados', async () => {
    const { body } = await get(`/panel/${OWNED}/datos/editar`);
    expect(body).toContain('value="900000001"');
    expect(body).toContain('volveremos a verificar');
    expect(body).not.toContain('Confirmar y aceptar');
  });
});

describe('administración de la plataforma', () => {
  const PATHS = [
    'verificaciones',
    `verificaciones/${VERIFICATION}`,
    'publicaciones',
    `publicaciones/${LISTING}`,
    'organizaciones?buscar=asis',
    `organizaciones/${ASSISTED}`,
    'sinonimos',
    'busquedas',
    'reportes',
    `reportes/${REPORT}`,
  ];

  it('no existe para quien no administra, ni se consulta la API', async () => {
    for (const path of PATHS) {
      const { response, body } = await get(`/admin/${path}`);
      expect(response.status, path).toBe(404);
      expect(body).toContain('No encontramos la página');
    }
    expect(calls.filter((path) => path.startsWith('v1/admin'))).toEqual([]);
    expect((await get('/admin/verificaciones', '')).location).toBe('/ingresar');
  });

  it('exige el segundo factor en cada página', async () => {
    me = { platformAdmin: true, twoFactor: { enabled: true, verified: false } };
    for (const path of PATHS) {
      expect((await get(`/admin/${path}`)).location, path).toBe('/admin/segundo-factor');
    }
    expect(calls.filter((path) => path.startsWith('v1/admin'))).toEqual([]);
  });

  it('muestra las bandejas y las organizaciones', async () => {
    me = { platformAdmin: true, twoFactor: { enabled: true, verified: true } };
    const expected = [
      ['Negocio de prueba', 'En revisión'],
      ['Guardar decisión', 'Ver datos legales', 'Altico'],
      ['Aspa de prueba', 'Suspendidas', 'Hélice retirada'],
      [
        'Aprobar y publicar',
        'Desde $ 18.000',
        'La foto no corresponde.',
        'Otra persona del equipo',
      ],
      ['Organización asistida', 'Sin aceptar', 'Crear organización'],
      [
        'Invitar al propietario',
        'Cargar datos en su panel',
        'Cambiar límite',
        'Suspender Negocio de prueba',
        'Suspender Organización asistida',
      ],
      ['En ambos sentidos', 'Quitar cuchilla y aspa', 'También al revés'],
      ['Taladro &lt;percutor&gt;', '1 búsqueda repetida por clasificar', 'Falta oferta'],
      ['Aspa de prueba', 'Posible engaño o estafa', 'En revisión'],
      [
        'Pide el pago &lt;antes&gt;.',
        'Desestimar: no hay problema',
        'Suspender todo el negocio',
        'Otros reportes de lo mismo',
        'Está repetido',
        'Ver página pública',
      ],
    ];
    for (const [index, path] of PATHS.entries()) {
      const { response, body } = await get(`/admin/${path}`);
      expect(response.status, path).toBe(200);
      for (const text of expected[index]!) expect(body, path).toContain(text);
      // Revisar no es editar (CA-10).
      for (const text of ['Editar información', 'Subir logo', 'Agregar fotos', '900000001']) {
        expect(body, path).not.toContain(text);
      }
    }
  });
});

describe('suspensión', () => {
  const REASON = 'La foto no corresponde.';

  it('la administración restaura lo suspendido y suspende lo visible', async () => {
    me = { platformAdmin: true, twoFactor: { enabled: true, verified: true } };
    const url = `/admin/publicaciones/${LISTING}`;
    expect((await get(url)).body).not.toContain('Suspender Aspa');
    reviewed = { ...listing, status: 'PUBLISHED' };
    expect((await get(url)).body).toContain('Suspender Aspa de prueba');
    reviewed = { ...listing, status: 'SUSPENDED', statusReason: REASON };
    const { body } = await get(url);
    expect(body).toContain('Restaurar Aspa de prueba');
    expect(body).toContain('Motivo de la suspensión');
  });

  it('el negocio ve por qué lo suspendieron y no puede archivarlo ni enviarlo', async () => {
    shown = { ...complete, status: 'SUSPENDED', statusReason: REASON };
    const { body } = await get(`/panel/${OWNED}/negocios/${BUSINESS}`);
    expect(body).toContain('La plataforma suspendió este negocio');
    expect(body).toContain(REASON);
    for (const text of ['Archivar negocio', 'Enviar a verificación<', 'Ver página pública']) {
      expect(body).not.toContain(text);
    }
  });

  it('una publicación suspendida se corrige, pero no se publica ni archiva', async () => {
    shownListing = { ...listing, status: 'SUSPENDED', statusReason: REASON };
    const { body } = await get(`/panel/${OWNED}/publicaciones/${LISTING}`);
    expect(body).toContain('Motivo de la suspensión');
    expect(body).toContain(REASON);
    expect(body).toContain('Editar publicación');
    for (const text of ['>Publicar<', '>Pausar<', '>Archivar<']) expect(body).not.toContain(text);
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
