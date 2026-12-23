import { randomBytes, randomUUID } from 'node:crypto';
import type { Invitation, InvitationPreview, ReceivedInvitation } from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/index.js';
import { Mailer, type MailMessage } from '../src/modules/mail/index.js';
import { addMember, createOrganization, createUser, owner } from './isolation/fixtures.js';

interface Person {
  id: string;
  email: string;
  cookie: string;
}

class Inbox extends Mailer {
  messages: MailMessage[] = [];
  failing = false;
  send(message: MailMessage) {
    if (this.failing) return Promise.reject(new Error('sin conexión'));
    this.messages.push(message);
    return Promise.resolve();
  }
}

const inbox = new Inbox();
let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let orgId: string;
let boss: Person;
let admin: Person;
let employee: Person;

async function person(): Promise<Person> {
  const id = await createUser();
  const token = randomBytes(32).toString('base64url');
  await owner.query(
    "insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')",
    [id, hashToken(token)],
  );
  return { id, email: `${id}@example.test`, cookie: `session=${token}` };
}
async function member(role: string, org = orgId) {
  const who = await person();
  await addMember(org, who.id, role);
  return who;
}

async function api<T = { detail?: string }>(
  who: Person | null,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await fetch(`${base}/api/v1/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      ...(who && { cookie: who.cookie }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: (text ? JSON.parse(text) : null) as T };
}

const invite = (who: Person, email: string, role = 'EMPLOYEE', org = orgId) =>
  api(who, 'POST', `orgs/${org}/invitations`, { email, role });
const pending = async (who = boss) =>
  (await api<{ items: Invitation[] }>(who, 'GET', `orgs/${orgId}/invitations`)).json.items;
const received = async (who: Person) =>
  (await api<{ items: ReceivedInvitation[] }>(who, 'GET', 'invitations')).json.items;
const accept = (who: Person | null, id: string) =>
  api<{ organizationId: string }>(who, 'POST', `invitations/${id}/accept`);
const lastToken = () => /#token=([\w-]{43})/.exec(inbox.messages.at(-1)!.text)![1]!;
const preview = (token: string) =>
  api<InvitationPreview>(null, 'POST', 'invitations/preview', { token });
const membership = async (who: Person) =>
  (
    await owner.query(
      `select r.code as role, m.status from memberships m join roles r on r.id = m.role_id
       where m.organization_id = $1 and m.user_id = $2`,
      [orgId, who.id],
    )
  ).rows[0];
/** Invita y devuelve el identificador que ve la persona invitada. */
async function invited(guest: Person, role = 'EMPLOYEE', by = boss): Promise<string> {
  expect((await invite(by, guest.email, role)).status).toBe(204);
  return (await received(guest))[0]!.id;
}

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Mailer)
    .useValue(inbox)
    .compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
});
beforeEach(async () => {
  inbox.messages = [];
  inbox.failing = false;
  orgId = await createOrganization();
  [boss, admin, employee] = [
    await member('OWNER'),
    await member('ADMIN'),
    await member('EMPLOYEE'),
  ];
});
afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('invitar y aceptar', () => {
  it('envía el enlace, lo muestra sin sesión y une a la persona con su rol', async () => {
    const guest = await person();
    // Mayúsculas y espacios no crean otra dirección.
    expect((await invite(boss, ` ${guest.email.toUpperCase()} `, 'ADMIN')).status).toBe(204);
    expect(inbox.messages).toHaveLength(1);
    expect(inbox.messages[0]).toMatchObject({ to: guest.email });
    expect(inbox.messages[0]!.text).toContain('«Prueba»');
    expect(await pending()).toMatchObject([{ email: guest.email, role: 'ADMIN', expired: false }]);

    const { status, json } = await preview(lastToken());
    expect(status).toBe(200);
    expect(json).toMatchObject({ organizationName: 'Prueba', role: 'ADMIN', email: guest.email });
    expect(await received(guest)).toEqual([
      { id: json.id, organizationName: 'Prueba', role: 'ADMIN' },
    ]);
    expect((await accept(guest, json.id)).json).toEqual({ organizationId: orgId });
    expect(await membership(guest)).toEqual({ role: 'ADMIN', status: 'ACTIVE' });

    // Un solo uso.
    expect((await accept(guest, json.id)).status).toBe(404);
    expect((await preview(lastToken())).status).toBe(404);
    expect(await pending()).toEqual([]);
  });

  it('guarda solo la huella del enlace y no deja el correo en la auditoría', async () => {
    const guest = await person();
    const id = await invited(guest);
    await accept(guest, id);
    const { rows } = await owner.query('select * from membership_invitations where id = $1', [id]);
    expect(rows[0].token_hash).toBe(hashToken(lastToken()));
    expect(JSON.stringify(rows)).not.toContain(lastToken());
    const audit = await owner.query(
      'select action, changes from audit_logs where organization_id = $1 order by created_at, id',
      [orgId],
    );
    expect(audit.rows.map((row) => row.action)).toEqual(['member.invited', 'member.joined']);
    expect(JSON.stringify(audit.rows)).not.toContain('@');
  });

  it('solo la acepta la cuenta con ese correo', async () => {
    const guest = await person();
    const other = await person();
    const id = await invited(guest);
    expect(await received(other)).toEqual([]);
    expect((await accept(other, id)).status).toBe(404);
    expect((await accept(null, id)).status).toBe(401);
    expect(await membership(other)).toBeUndefined();
  });

  it('volver a invitar cambia el rol e invalida el enlace anterior', async () => {
    const guest = await person();
    const id = await invited(guest, 'ADMIN');
    const old = lastToken();
    await invite(boss, guest.email, 'EMPLOYEE');
    expect((await preview(old)).status).toBe(404);
    expect((await accept(guest, id)).status).toBe(404);
    expect((await preview(lastToken())).json.role).toBe('EMPLOYEE');
    expect(await pending()).toHaveLength(1);
  });

  it('una invitación vencida no sirve, se muestra como vencida y se puede reenviar', async () => {
    const guest = await person();
    const id = await invited(guest);
    await owner.query('update membership_invitations set expires_at = now() where id = $1', [id]);
    expect((await preview(lastToken())).status).toBe(404);
    expect(await received(guest)).toEqual([]);
    expect((await accept(guest, id)).status).toBe(404);
    expect(await pending()).toMatchObject([{ id, expired: true }]);
    await invite(boss, guest.email);
    expect(await pending()).toMatchObject([{ expired: false }]);
    const { rows } = await owner.query('select status from membership_invitations where id = $1', [
      id,
    ]);
    expect(rows[0].status).toBe('EXPIRED');
  });

  it('quien fue retirado puede volver con el rol nuevo', async () => {
    const { rows } = await owner.query('select id from memberships where user_id = $1', [admin.id]);
    await api(boss, 'POST', `orgs/${orgId}/members/${rows[0].id}/revoke`);
    const id = await invited(admin, 'EMPLOYEE');
    expect((await accept(admin, id)).status).toBe(200);
    expect(await membership(admin)).toEqual({ role: 'EMPLOYEE', status: 'ACTIVE' });
  });

  it('avisa si el correo no salió y conserva la invitación para reenviarla', async () => {
    inbox.failing = true;
    const { status, json } = await invite(boss, 'nadie@example.test');
    expect(status).toBe(503);
    expect(json.detail).toContain('Reenvíala');
    expect(await pending()).toHaveLength(1);
  });

  it('valida los datos y limita los envíos a un mismo correo', async () => {
    expect((await invite(boss, 'no-es-correo')).status).toBe(400);
    expect((await invite(boss, 'x@example.test', 'JEFE')).status).toBe(400);
    expect((await preview('corto')).status).toBe(400);
    const email = `${randomUUID()}@example.test`;
    for (let count = 0; count < 5; count++) expect((await invite(boss, email)).status).toBe(204);
    expect((await invite(admin, email)).status).toBe(429);
  });
});

describe('permisos', () => {
  it('no invita a quien ya está en el equipo', async () => {
    expect((await invite(boss, employee.email)).status).toBe(409);
  });

  it('un empleado no ve, crea ni anula invitaciones', async () => {
    const id = await invited(await person());
    expect((await api(employee, 'GET', `orgs/${orgId}/invitations`)).status).toBe(403);
    expect((await invite(employee, 'x@example.test')).status).toBe(403);
    const revoke = `orgs/${orgId}/invitations/${id}/revoke`;
    expect((await api(employee, 'POST', revoke)).status).toBe(403);
    // Tampoco en la base, sin pasar por la API.
    const direct = (statement: ReturnType<typeof sql>) =>
      db.asOrganization(employee.id, orgId, async (tx) => (await tx.execute(statement)).rows);
    expect(await direct(sql`select id from membership_invitations`)).toEqual([]);
    for (const call of [
      sql`select app.invite_member('x@example.test', 'EMPLOYEE', 'x')`,
      sql`select app.revoke_invitation(${id})`,
    ]) {
      await expect(direct(call)).rejects.toMatchObject({ cause: { code: 'MP403' } });
    }
  });

  it('un administrador no invita propietarios ni anula esa invitación', async () => {
    expect((await invite(admin, 'x@example.test', 'OWNER')).status).toBe(403);
    const id = await invited(await person(), 'OWNER');
    expect((await api(admin, 'POST', `orgs/${orgId}/invitations/${id}/revoke`)).status).toBe(403);
    expect((await api(boss, 'POST', `orgs/${orgId}/invitations/${id}/revoke`)).status).toBe(204);
  });

  it('otra organización no ve ni anula las invitaciones', async () => {
    const guest = await person();
    const id = await invited(guest);
    const foreignOrg = await createOrganization();
    const foreigner = await member('OWNER', foreignOrg);
    const path = `orgs/${foreignOrg}/invitations`;
    expect((await api<{ items: [] }>(foreigner, 'GET', path)).json.items).toEqual([]);
    expect((await api(foreigner, 'POST', `${path}/${id}/revoke`)).status).toBe(404);
    expect((await api(foreigner, 'GET', `orgs/${orgId}/invitations`)).status).toBe(404);
    expect((await accept(guest, id)).status).toBe(200);
  });

  it('anulada, suspendida la organización o retirado quien invitó, deja de valer', async () => {
    const [a, b, c, d] = [await person(), await person(), await person(), await person()];
    const revoked = await invited(a);
    await api(boss, 'POST', `orgs/${orgId}/invitations/${revoked}/revoke`);
    expect((await accept(a, revoked)).status).toBe(404);

    const { rows } = await owner.query('select id from memberships where user_id = $1', [admin.id]);
    const fromAdmin = await invited(b, 'ADMIN', admin);
    const fromBoss = await invited(c);
    await api(boss, 'PATCH', `orgs/${orgId}/members/${rows[0].id}`, { role: 'EMPLOYEE' });
    expect((await accept(b, fromAdmin)).status).toBe(404);
    expect((await accept(c, fromBoss)).status).toBe(200);

    const suspended = await invited(d);
    await owner.query("update organizations set status = 'SUSPENDED' where id = $1", [orgId]);
    expect((await accept(d, suspended)).status).toBe(404);
  });

  it('la huella del enlace y las funciones internas no están al alcance de la aplicación', async () => {
    const denied = (work: Promise<unknown>) =>
      expect(work).rejects.toMatchObject({ cause: { code: '42501' } });
    const asBoss = (statement: ReturnType<typeof sql>) =>
      denied(db.asOrganization(boss.id, orgId, (tx) => tx.execute(statement)));
    await asBoss(sql`select token_hash from membership_invitations`);
    await asBoss(sql`update membership_invitations set role_id = role_id`);
    await asBoss(sql`select * from app.open_invitations()`);
    await denied(db.asPublic((tx) => tx.execute(sql`select 1 from membership_invitations`)));
  });

  it('aceptar dos veces a la vez crea una sola membresía', async () => {
    const guest = await person();
    const id = await invited(guest);
    const results = await Promise.all([accept(guest, id), accept(guest, id)]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 404]);
    expect(await membership(guest)).toEqual({ role: 'EMPLOYEE', status: 'ACTIVE' });
  });
});

describe('salir de la organización', () => {
  const leave = (who: Person) => api(who, 'POST', `orgs/${orgId}/leave`);

  it('un empleado sale por su cuenta y pierde el acceso', async () => {
    expect((await leave(employee)).status).toBe(204);
    expect(await membership(employee)).toMatchObject({ status: 'REVOKED' });
    expect((await api(employee, 'GET', `orgs/${orgId}`)).status).toBe(404);
    expect((await leave(employee)).status).toBe(404);
    const { rows } = await owner.query('select action from audit_logs where organization_id = $1', [
      orgId,
    ]);
    expect(rows).toEqual([{ action: 'member.left' }]);
  });

  it('el último propietario no puede salir; con otro propietario, sí', async () => {
    expect((await leave(boss)).status).toBe(409);
    expect(await membership(boss)).toMatchObject({ status: 'ACTIVE' });
    const second = await member('OWNER');
    // Los dos a la vez: siempre queda uno.
    const results = await Promise.all([leave(boss), leave(second)]);
    expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
  });
});
