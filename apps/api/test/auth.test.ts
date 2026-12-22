import { randomUUID } from 'node:crypto';
import { Controller, Get, Module } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { LEGAL_DOCUMENTS } from '@marketplace/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { base32Decode, currentStep, hashToken, totpCode } from '../src/modules/auth/auth-crypto.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { Authenticated } from '../src/modules/auth/session.guard.js';
import { Mailer, type MailMessage } from '../src/modules/mail/mailer.js';
import { owner } from './isolation/fixtures.js';

/** Ruta solo para pruebas: representa cualquier pantalla de /admin. */
@Controller('test-platform')
class PlatformProbe {
  @Get()
  @Authenticated('platform')
  get() {
    return { ok: true };
  }
}

@Module({ imports: [AuthModule], controllers: [PlatformProbe] })
class PlatformProbeModule {}

const inbox: MailMessage[] = [];
const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'clave-segura-de-prueba';
const PROXY_SECRET = 'secreto-compartido-de-prueba-0123456789';
let app: NestExpressApplication;
let base: string;

interface Call {
  body?: unknown;
  cookie?: string;
  origin?: string | null;
  ip?: string;
  method?: string;
  headers?: Record<string, string>;
}

async function api(
  path: string,
  { body, cookie, origin = ORIGIN, ip, method, headers: extra }: Call = {},
) {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...extra };
  if (origin) headers.origin = origin;
  if (cookie) headers.cookie = cookie;
  // Cada llamada simula una IP distinta salvo que la prueba fije una.
  headers['x-forwarded-for'] =
    ip ?? `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.1`;
  const response = await fetch(`${base}/api/auth/${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    json: text ? JSON.parse(text) : null,
    setCookie: response.headers.get('set-cookie') ?? '',
    headers: response.headers,
  };
}

const lastMailTo = (to: string) => inbox.filter((mail) => mail.to === to).at(-1);
const tokenIn = (mail?: MailMessage) => mail?.text.match(/#token=([A-Za-z0-9_-]{43})/)?.[1];
const cookieOf = (setCookie: string) => setCookie.split(';')[0]!;
const newEmail = () => `persona-${randomUUID()}@example.test`;

async function registerAndVerify(email = newEmail()) {
  await api('register', {
    body: {
      fullName: 'Persona Prueba',
      email,
      password: PASSWORD,
      acceptTerms: true,
      acceptPrivacy: true,
    },
  });
  expect((await api('verify-email', { body: { token: tokenIn(lastMailTo(email)) } })).status).toBe(
    204,
  );
  return email;
}

async function login(email: string, password = PASSWORD) {
  const response = await api('login', { body: { email, password } });
  expect(response.status, JSON.stringify(response.json)).toBe(200);
  return { cookie: cookieOf(response.setCookie), twoFactor: response.json.twoFactor as string };
}

beforeAll(async () => {
  process.env.TRUST_PROXY_HOPS = '1';
  process.env.PROXY_SHARED_SECRET = PROXY_SECRET;
  const module = await Test.createTestingModule({
    imports: [AppModule, PlatformProbeModule],
  })
    .overrideProvider(Mailer)
    .useValue({ send: async (message: MailMessage) => void inbox.push(message) })
    .compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});

afterAll(async () => {
  delete process.env.PROXY_SHARED_SECRET;
  await app?.close();
  await owner.end();
});

beforeEach(() => {
  inbox.length = 0;
});

describe('registro', () => {
  it('crea la cuenta pendiente, guarda el consentimiento y activa con el enlace', async () => {
    const email = newEmail();
    const response = await api('register', {
      body: {
        fullName: 'Ana Pérez',
        email,
        password: PASSWORD,
        acceptTerms: true,
        acceptPrivacy: true,
      },
    });
    expect(response.status).toBe(202);
    const token = tokenIn(lastMailTo(email));
    expect(token).toBeDefined();

    expect((await api('login', { body: { email, password: PASSWORD } })).status).toBe(403);
    expect((await api('verify-email', { body: { token } })).status).toBe(204);
    expect((await api('verify-email', { body: { token } })).status).toBe(400);

    const { cookie } = await login(email);
    const me = await api('me', { cookie });
    expect(me.json).toMatchObject({ email, fullName: 'Ana Pérez', platformAdmin: false });

    const { rows } = await owner.query(
      `select c.document_type, c.document_version from user_consents c
       join users u on u.id = c.user_id where u.email = $1 order by 1`,
      [email],
    );
    expect(rows).toEqual([
      { document_type: 'PRIVACY', document_version: LEGAL_DOCUMENTS.PRIVACY },
      { document_type: 'TERMS', document_version: LEGAL_DOCUMENTS.TERMS },
    ]);
  });

  it('exige aceptar términos y tratamiento de datos', async () => {
    const response = await api('register', {
      body: {
        fullName: 'Ana',
        email: newEmail(),
        password: PASSWORD,
        acceptTerms: true,
        acceptPrivacy: false,
      },
    });
    expect(response.status).toBe(400);
    expect(response.json.fields).toEqual(['acceptPrivacy']);
    expect(JSON.stringify(response.json)).not.toContain(PASSWORD);
  });

  it('responde igual si el correo ya existe y avisa solo a su dueño', async () => {
    const email = await registerAndVerify();
    inbox.length = 0;
    const again = await api('register', {
      body: {
        fullName: 'Otra',
        email: email.toUpperCase(),
        password: 'otra-clave-larga',
        acceptTerms: true,
        acceptPrivacy: true,
      },
    });
    expect(again.status).toBe(202);
    expect(lastMailTo(email)?.subject).toBe('Intento de registro con tu correo');
    expect(tokenIn(lastMailTo(email))).toBeUndefined();
    const { rows } = await owner.query(
      'select count(*)::int as n from users where lower(email) = $1',
      [email],
    );
    expect(rows[0].n).toBe(1);
  });

  it('el reenvío invalida el enlace anterior', async () => {
    const email = newEmail();
    await api('register', {
      body: { fullName: 'Ana', email, password: PASSWORD, acceptTerms: true, acceptPrivacy: true },
    });
    const first = tokenIn(lastMailTo(email));
    expect((await api('resend-verification', { body: { email } })).status).toBe(202);
    const second = tokenIn(lastMailTo(email));
    expect(second).not.toBe(first);
    expect((await api('verify-email', { body: { token: first } })).status).toBe(400);
    expect((await api('verify-email', { body: { token: second } })).status).toBe(204);
  });
});

describe('sesión', () => {
  it('usa una cookie HttpOnly y guarda solo el hash del token', async () => {
    const email = await registerAndVerify();
    const response = await api('login', { body: { email, password: PASSWORD } });
    expect(response.setCookie).toMatch(/HttpOnly/i);
    expect(response.setCookie).toMatch(/SameSite=Lax/i);
    const token = cookieOf(response.setCookie).split('=')[1]!;
    const { rows } = await owner.query(
      'select token_hash from sessions s join users u on u.id = s.user_id where u.email = $1',
      [email],
    );
    expect(rows).toEqual([{ token_hash: hashToken(token) }]);
  });

  it('da el mismo error con contraseña incorrecta o cuenta inexistente', async () => {
    const email = await registerAndVerify();
    const wrong = await api('login', { body: { email, password: 'no-es-la-clave' } });
    const missing = await api('login', { body: { email: newEmail(), password: 'no-es-la-clave' } });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.json.detail).toBe(missing.json.detail);
  });

  it('limita los intentos por correo', async () => {
    const email = await registerAndVerify();
    const attempts = [];
    for (let i = 0; i < 11; i++)
      attempts.push(await api('login', { body: { email, password: 'mal-clave-xx' } }));
    expect(attempts.at(-2)?.status).toBe(401);
    expect(attempts.at(-1)?.status).toBe(429);
    expect(Number(attempts.at(-1)?.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('cierra la sesión actual y las de otros dispositivos', async () => {
    const email = await registerAndVerify();
    const phone = await login(email);
    const laptop = await login(email);
    const tablet = await login(email);
    expect((await api('logout-others', { cookie: laptop.cookie, body: {} })).json).toEqual({
      closed: 2,
    });
    expect((await api('me', { cookie: phone.cookie })).status).toBe(401);
    expect((await api('me', { cookie: tablet.cookie })).status).toBe(401);
    expect((await api('me', { cookie: laptop.cookie })).status).toBe(200);

    const logout = await api('logout', { cookie: laptop.cookie, body: {} });
    expect(logout.status).toBe(204);
    expect(logout.setCookie).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await api('me', { cookie: laptop.cookie })).status).toBe(401);
  });

  it('deja de valer al suspender la cuenta', async () => {
    const email = await registerAndVerify();
    const { cookie } = await login(email);
    await owner.query("update users set status = 'SUSPENDED' where email = $1", [email]);
    expect((await api('me', { cookie })).status).toBe(401);
  });

  it('rechaza cambios desde otro origen o sin origen con cookie', async () => {
    const email = await registerAndVerify();
    const { cookie } = await login(email);
    const foreign = await api('logout-others', {
      cookie,
      body: {},
      origin: 'https://otro.example',
    });
    expect(foreign.status).toBe(403);
    expect((await api('logout-others', { cookie, body: {}, origin: null })).status).toBe(403);
    expect((await api('me', { cookie })).status).toBe(200);
  });
});

describe('recuperación de contraseña', () => {
  it('cambia la contraseña, cierra las sesiones y no reutiliza el enlace', async () => {
    const email = await registerAndVerify();
    const old = await login(email);
    inbox.length = 0;

    expect((await api('password/forgot', { body: { email: newEmail() } })).status).toBe(202);
    expect(inbox).toHaveLength(0);
    expect((await api('password/forgot', { body: { email } })).status).toBe(202);
    const token = tokenIn(lastMailTo(email));

    const newPassword = 'otra-clave-mas-segura';
    expect((await api('password/reset', { body: { token, password: newPassword } })).status).toBe(
      204,
    );
    expect(lastMailTo(email)?.subject).toBe('Tu contraseña cambió');
    expect((await api('me', { cookie: old.cookie })).status).toBe(401);
    expect((await api('login', { body: { email, password: PASSWORD } })).status).toBe(401);
    await login(email, newPassword);
    expect(
      (await api('password/reset', { body: { token, password: 'tercera-clave-x' } })).status,
    ).toBe(400);

    const { rows } = await owner.query(
      'select count(*)::int as n from verification_tokens where token_hash = $1',
      [token],
    );
    expect(rows[0].n).toBe(0);
  });
});

describe('segundo factor de plataforma', () => {
  it('se configura, se exige para /admin y no acepta códigos repetidos', async () => {
    const email = await registerAndVerify();
    await owner.query(
      'insert into platform_admins (user_id) select id from users where email = $1',
      [email],
    );

    const first = await login(email);
    expect(first.twoFactor).toBe('SETUP_REQUIRED');
    expect((await api('../test-platform', { cookie: first.cookie })).status).toBe(403);

    const setup = await api('two-factor/setup', { cookie: first.cookie, body: {} });
    expect(setup.json.uri).toMatch(/^otpauth:\/\/totp\//);
    const secret: string = setup.json.secret;
    expect(base32Decode(secret)).toHaveLength(20);
    const { rows } = await owner.query(
      'select secret_encrypted from two_factor_credentials t join users u on u.id = t.user_id where u.email = $1',
      [email],
    );
    expect(rows[0].secret_encrypted).not.toContain(secret);

    expect(
      (await api('two-factor/enable', { cookie: first.cookie, body: { code: '000000' } })).status,
    ).toBe(400);
    const step = currentStep();
    const enabled = await api('two-factor/enable', {
      cookie: first.cookie,
      body: { code: totpCode(secret, step) },
    });
    expect(enabled.status).toBe(200);
    const codes: string[] = enabled.json.backupCodes;
    expect(codes).toHaveLength(10);
    expect((await api('../test-platform', { cookie: first.cookie })).status).toBe(200);

    const second = await login(email);
    expect(second.twoFactor).toBe('REQUIRED');
    expect((await api('../test-platform', { cookie: second.cookie })).status).toBe(403);
    const replay = await api('two-factor/verify', {
      cookie: second.cookie,
      body: { code: totpCode(secret, step) },
    });
    expect(replay.status).toBe(400);
    const next = await api('two-factor/verify', {
      cookie: second.cookie,
      body: { code: totpCode(secret, step + 1) },
    });
    expect(next.status).toBe(204);
    expect((await api('../test-platform', { cookie: second.cookie })).status).toBe(200);

    const third = await login(email);
    expect(
      (await api('two-factor/verify', { cookie: third.cookie, body: { backupCode: codes[0] } }))
        .status,
    ).toBe(204);
    const fourth = await login(email);
    expect(
      (await api('two-factor/verify', { cookie: fourth.cookie, body: { backupCode: codes[0] } }))
        .status,
    ).toBe(400);
  });

  it('bloquea tras cinco códigos fallidos', async () => {
    const email = await registerAndVerify();
    await owner.query(
      'insert into platform_admins (user_id) select id from users where email = $1',
      [email],
    );
    const { cookie } = await login(email);
    const { secret } = (await api('two-factor/setup', { cookie, body: {} })).json;
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await api('two-factor/enable', { cookie, body: { code: '000000' } })).status);
    }
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
    const valid = await api('two-factor/enable', {
      cookie,
      body: { code: totpCode(secret, currentStep()) },
    });
    expect(valid.status).toBe(429);
  });

  it('no permite configurarlo a cuentas que no son de plataforma', async () => {
    const { cookie } = await login(await registerAndVerify());
    expect((await api('two-factor/setup', { cookie, body: {} })).status).toBe(403);
    expect((await api('../test-platform', { cookie })).status).toBe(403);
  });

  it('pierde el acceso de plataforma al revocar el administrador', async () => {
    const email = await registerAndVerify();
    await owner.query(
      'insert into platform_admins (user_id) select id from users where email = $1',
      [email],
    );
    const { cookie } = await login(email);
    const { secret } = (await api('two-factor/setup', { cookie, body: {} })).json;
    await api('two-factor/enable', { cookie, body: { code: totpCode(secret, currentStep()) } });
    expect((await api('../test-platform', { cookie })).status).toBe(200);
    await owner.query(
      'update platform_admins set revoked_at = now() where user_id = (select id from users where email = $1)',
      [email],
    );
    expect((await api('../test-platform', { cookie })).status).toBe(403);
  });
});

describe('IP del visitante a través de la web', () => {
  // La web (en Vercel) llega siempre desde la misma IP; el límite debe aplicarse por visitante.
  const forgot = (connection: string, visitor: string, secret: string) =>
    api('password/forgot', {
      body: { email: newEmail() },
      ip: connection,
      headers: { 'x-client-ip': visitor, 'x-proxy-secret': secret },
    });

  it('con el secreto correcto, limita por la IP de cada visitante', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 11; i++)
      statuses.push((await forgot('10.250.1.1', `203.0.113.${i}`, PROXY_SECRET)).status);
    expect(statuses.every((status) => status === 202)).toBe(true);
  });

  it('sin el secreto correcto, ignora la IP indicada y limita por la conexión', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 11; i++)
      statuses.push(
        (await forgot('10.250.2.2', `198.51.100.${i}`, 'otro-secreto-que-no-coincide-0123456789'))
          .status,
      );
    expect(statuses.slice(0, 10).every((status) => status === 202)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});
