import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { DatabaseService } from '../src/database/database.service.js';
import { JobError, JobRegistry, JobRunner, type JobHandler } from '../src/modules/jobs/index.js';
import { createJob, createOrganization, createUser, owner } from './isolation/fixtures.js';

let db: DatabaseService;
let org: string;
let type: string;

beforeAll(async () => {
  Logger.overrideLogger(false);
  db = new DatabaseService(loadEnv());
  org = await createOrganization();
});
afterAll(async () => {
  await db?.onApplicationShutdown();
  await owner.end();
});
// Un tipo por prueba: ninguna toma las tareas de otra.
beforeEach(() => {
  type = `test.${randomUUID()}`;
});

const enqueue = async (key: string | null = null): Promise<string> => {
  const { rows } = await owner.query("select app.enqueue_job($1, $2, 'MEDIA', $3, $4, $5) as id", [
    type,
    org,
    randomUUID(),
    { size: 3 },
    key,
  ]);
  return rows[0].id;
};
const find = async (id: string) => {
  const { rows } = await owner.query(
    `select status, attempts, locked_by, round(extract(epoch from run_at - now()) / 60)::int as wait
     from jobs where id = $1`,
    [id],
  );
  return rows[0];
};
const failures = async (id: string) =>
  (
    await owner.query(
      'select attempt, error_code, error_message from job_failures where job_id = $1 order by attempt',
      [id],
    )
  ).rows;
/** Como si ya hubiera pasado la espera. */
const skipWait = (id: string) => owner.query('update jobs set run_at = now() where id = $1', [id]);

function runner(handler: JobHandler) {
  const registry = new JobRegistry();
  registry.register(type, handler);
  return new JobRunner(db, registry);
}
const queue = <T>(statement: SQL) =>
  db.asQueue(async (tx) => (await tx.execute(statement)).rows as T[]);
const claim = async (worker: string) =>
  (
    await queue<{ id: string; attempt: number }>(
      sql`select * from app.claim_job(${worker}, array[${type}])`,
    )
  )[0];
const denied = (work: Promise<unknown>) =>
  expect(work).rejects.toMatchObject({ cause: { code: '42501' } });

describe('procesar tareas', () => {
  it('ejecuta la tarea con su contenido y su alcance, una sola vez', async () => {
    const id = await enqueue();
    const seen: unknown[] = [];
    const worker = runner(async (job) => {
      const [scope] = await db.asJob(
        job.id,
        async (tx) => (await tx.execute(sql`select app.worker_org_id() as org`)).rows,
      );
      seen.push([job.id, job.payload, job.attempt, scope!.org]);
    });
    expect(await worker.runNext()).toBe(true);
    expect(await worker.runNext()).toBe(false);
    expect(seen).toEqual([[id, { size: 3 }, 1, org]]);
    expect(await find(id)).toMatchObject({ status: 'SUCCEEDED', attempts: 1, locked_by: null });
  });

  it('reintenta a 1, 5, 30 y 120 minutos y termina en DEAD', async () => {
    const id = await enqueue();
    const worker = runner(() => Promise.reject(new JobError('EXTERNAL', 'No respondió.')));
    for (const wait of [1, 5, 30, 120]) {
      expect(await worker.runNext()).toBe(true);
      expect(await find(id)).toMatchObject({ status: 'QUEUED', wait });
      expect(await worker.runNext(), 'espera su turno').toBe(false);
      await skipWait(id);
    }
    expect(await worker.runNext()).toBe(true);
    expect(await find(id)).toMatchObject({ status: 'DEAD', attempts: 5 });
    await skipWait(id);
    expect(await worker.runNext()).toBe(false);
    expect(await failures(id)).toEqual(
      [1, 2, 3, 4, 5].map((attempt) => ({
        attempt,
        error_code: 'EXTERNAL',
        error_message: 'No respondió.',
      })),
    );
  });

  it('una tarea fallida se recupera en el siguiente intento', async () => {
    const id = await enqueue();
    const worker = runner((job) =>
      job.attempt === 1 ? Promise.reject(new Error('ana@example.test')) : Promise.resolve(),
    );
    await worker.runNext();
    await skipWait(id);
    await worker.runNext();
    expect(await find(id)).toMatchObject({ status: 'SUCCEEDED', attempts: 2 });
    // El mensaje de un error imprevisto no se guarda: puede traer datos personales.
    expect(await failures(id)).toEqual([{ attempt: 1, error_code: 'Error', error_message: null }]);
  });

  it('un error permanente no se reintenta', async () => {
    const id = await enqueue();
    await runner(() => Promise.reject(new JobError('BAD_FILE', 'Dañado.', true))).runNext();
    expect(await find(id)).toMatchObject({ status: 'DEAD', attempts: 1 });
  });

  it('corta una tarea que no termina, aunque ignore la señal', async () => {
    const id = await enqueue();
    let cancelled = false;
    const worker = runner((_, signal) => {
      signal.addEventListener('abort', () => (cancelled = true));
      return new Promise(() => undefined);
    });
    await worker.runNext(50);
    expect(cancelled).toBe(true);
    expect(await find(id)).toMatchObject({ status: 'QUEUED' });
    expect(await failures(id)).toMatchObject([{ error_code: 'TIMEOUT' }]);
  });

  it('dos workers no toman la misma tarea', async () => {
    const ids = await Promise.all([enqueue(), enqueue(), enqueue(), enqueue()]);
    const claimed = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map(claim));
    const found = claimed.filter((job) => job !== undefined).map((job) => job.id);
    // SKIP LOCKED puede dejar una para después, pero nunca la entrega dos veces.
    expect(new Set(found).size).toBe(found.length);
    for (let job = await claim('g'); job; job = await claim('g')) found.push(job.id);
    expect(found.sort()).toEqual(ids.sort());
  });

  it('no toma tareas de un tipo que no conoce', async () => {
    await enqueue();
    const registry = new JobRegistry();
    registry.register(`${type}.otro`, () => Promise.resolve());
    expect(await new JobRunner(db, registry).runNext()).toBe(false);
    expect(await new JobRunner(db, new JobRegistry()).runNext()).toBe(false);
  });

  it('el ciclo procesa la cola y se detiene al cerrar', async () => {
    const id = await enqueue();
    const worker = runner(() => Promise.resolve());
    worker.start();
    await expect.poll(async () => (await find(id)).status, { timeout: 5_000 }).toBe('SUCCEEDED');
    await worker.beforeApplicationShutdown();
    const later = await enqueue();
    expect(await find(later)).toMatchObject({ status: 'QUEUED', attempts: 0 });
  });

  it('ejecuta los trabajos periódicos al arrancar; si uno falla, la cola sigue', async () => {
    const id = await enqueue();
    const registry = new JobRegistry();
    registry.register(type, () => Promise.resolve());
    let runs = 0;
    registry.registerPeriodic(60_000, () => {
      runs++;
      return Promise.reject(new Error('falla'));
    });
    const worker = new JobRunner(db, registry);
    worker.start();
    await expect.poll(async () => (await find(id)).status, { timeout: 8_000 }).toBe('SUCCEEDED');
    await worker.beforeApplicationShutdown();
    expect(runs).toBe(1);
  }, 10_000);

  it('al cerrar durante una tarea la deja para reintentar', async () => {
    const id = await enqueue();
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const worker = runner(() => {
      started();
      return new Promise(() => undefined);
    });
    worker.start();
    await running;
    await worker.beforeApplicationShutdown();
    expect(await find(id)).toMatchObject({ status: 'QUEUED', attempts: 1 });
    expect(await failures(id)).toMatchObject([{ error_code: 'SHUTDOWN' }]);
  });
});

describe('tareas abandonadas', () => {
  const abandon = (id: string) =>
    owner.query("update jobs set locked_at = now() - interval '11 minutes' where id = $1", [id]);

  it('vuelven a la cola, y el worker anterior ya no puede cerrarlas', async () => {
    const id = await enqueue();
    await claim('caido');
    const worker = runner(() => Promise.resolve());
    await worker.recoverStalled();
    expect(await find(id), 'aún dentro del plazo').toMatchObject({ status: 'RUNNING' });
    await abandon(id);
    await worker.recoverStalled();
    expect(await find(id)).toMatchObject({ status: 'QUEUED', locked_by: null });
    expect(await failures(id)).toMatchObject([{ attempt: 1, error_code: 'STALLED' }]);

    await skipWait(id);
    // El mismo worker la retoma: su primer intento tampoco vale ya.
    expect(await claim('caido')).toMatchObject({ id, attempt: 2 });
    const late = (attempt: number) =>
      queue(sql`select app.complete_job(${id}, 'caido', ${attempt}::smallint) as done`);
    expect(await late(1)).toEqual([{ done: false }]);
    expect(await find(id)).toMatchObject({ status: 'RUNNING' });
    expect(await late(2)).toEqual([{ done: true }]);
  });

  it('terminan en DEAD si ya no quedan intentos', async () => {
    const id = await enqueue();
    await owner.query('update jobs set max_attempts = 1 where id = $1', [id]);
    await claim('caido');
    await abandon(id);
    await runner(() => Promise.resolve()).recoverStalled();
    expect(await find(id)).toMatchObject({ status: 'DEAD' });
  });
});

describe('encolar', () => {
  it('la misma clave no crea dos tareas', async () => {
    const key = randomUUID();
    const ids = await Promise.all([enqueue(key), enqueue(key), enqueue(key)]);
    expect(new Set(ids).size).toBe(1);
    expect(await enqueue()).not.toBe(await enqueue());
  });

  it('ningún rol de la aplicación encola directamente', async () => {
    const call = sql`select app.enqueue_job(${type}, ${org}, null, null, '{}', null)`;
    const user = await createUser();
    await denied(queue(call));
    await denied(db.asPublic((tx) => tx.execute(call)));
    await denied(db.asAccount(user, (tx) => tx.execute(call)));
    await denied(db.asPlatform(user, (tx) => tx.execute(call)));
  });
});

describe('H-1: un worker comprometido', () => {
  it.each(['SUCCEEDED', 'DEAD', 'CANCELLED'])('no reactiva una tarea %s', async (status) => {
    const id = await createJob(org, status);
    await owner.query('update jobs set type = $1 where id = $2', [type, id]);
    await denied(queue(sql`update jobs set status = 'RUNNING' where id = ${id}`));
    expect(await claim('x')).toBeUndefined();
    const [completed] = await queue<{ done: boolean }>(
      sql`select app.complete_job(${id}, 'x', 0::smallint) as done`,
    );
    const [failed] = await queue<{ status: null }>(
      sql`select app.fail_job(${id}, 'x', 0::smallint, 'X', null, false) as status`,
    );
    expect([completed!.done, failed!.status]).toEqual([false, null]);
    await queue(sql`select * from app.recover_stalled_jobs()`);
    expect(await find(id)).toMatchObject({ status });
  });

  it('no lee la cola ni los fallos, ni usa las funciones internas', async () => {
    const id = await createJob(org, 'SUCCEEDED');
    await denied(queue(sql`select 1 from jobs`));
    await denied(queue(sql`select 1 from job_failures`));
    await denied(queue(sql`select app.record_job_failure(${id}, 'X', null, false)`));
  });

  it('nadie más toma tareas, y solo la plataforma lee los fallos', async () => {
    const user = await createUser();
    const take = sql`select * from app.claim_job('x', array[${type}])`;
    await denied(db.asAccount(user, (tx) => tx.execute(take)));
    await denied(db.asPublic((tx) => tx.execute(take)));
    await denied(db.asAccount(user, (tx) => tx.execute(sql`select 1 from job_failures`)));

    await enqueue();
    await runner(() => Promise.reject(new Error())).runNext();
    const read = () =>
      db.asPlatform(user, async (tx) => (await tx.execute(sql`select 1 from job_failures`)).rows);
    expect(await read()).toEqual([]);
    await owner.query('insert into platform_admins (user_id) values ($1)', [user]);
    expect((await read()).length).toBeGreaterThan(0);
  });
});
