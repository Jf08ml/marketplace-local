import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger, type BeforeApplicationShutdown } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { describeFailure } from './job-failure.js';
import { JobError, JobRegistry, type Job } from './job-registry.js';

const IDLE_MS = 2_000;
const RECOVERY_MS = 60_000;
/** Menor que los 10 minutos tras los que la base da la tarea por abandonada. */
export const JOB_TIMEOUT_MS = 5 * 60_000;
/** Docker espera 10 segundos antes de matar el proceso. */
const SHUTDOWN_MS = 8_000;

/** Procesa las tareas de una en una. La base decide los estados y los reintentos. */
@Injectable()
export class JobRunner implements BeforeApplicationShutdown {
  private readonly logger = new Logger(JobRunner.name);
  private readonly worker = `${hostname()}-${randomUUID()}`;
  private readonly stopping = new AbortController();
  private loop?: Promise<void>;

  constructor(
    private readonly db: DatabaseService,
    private readonly registry: JobRegistry,
  ) {}

  start(): void {
    this.loop ??= this.run();
    this.logger.log(`Worker iniciado. Tipos: ${this.registry.types.join(', ') || 'ninguno'}.`);
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.stopping.abort();
    // Si no alcanza a terminar, la base recupera la tarea a los 10 minutos.
    await Promise.race([this.loop, sleep(SHUTDOWN_MS, undefined, { ref: false })]);
  }

  /** Procesa una tarea si hay alguna lista. Devuelve si la hubo. */
  async runNext(timeoutMs = JOB_TIMEOUT_MS): Promise<boolean> {
    const { types } = this.registry;
    if (!types.length) return false;
    const [job] = await this.query<Job>(
      sql`select * from app.claim_job(${this.worker}, ${sql.param(types)}::text[])`,
    );
    if (!job) return false;
    const label = `${job.type} ${job.id}, intento ${job.attempt}`;
    const owned = sql`${job.id}, ${this.worker}, ${job.attempt}::smallint`;
    try {
      await this.execute(job, timeoutMs);
    } catch (error) {
      const { code, message, permanent } = describeFailure(error);
      const [row] = await this.query<{ status: string | null }>(
        sql`select app.fail_job(${owned}, ${code}, ${message}, ${permanent}) as status`,
      );
      this.report(row?.status ?? null, `${label}: ${code}`);
      return true;
    }
    const [row] = await this.query<{ done: boolean }>(
      sql`select app.complete_job(${owned}) as done`,
    );
    if (row?.done) this.logger.log(`Tarea terminada: ${label}`);
    else this.report(null, label);
    return true;
  }

  /** Devuelve a la cola las tareas de un worker que se cayó. */
  async recoverStalled(): Promise<void> {
    const jobs = await this.query<{ id: string; type: string; status: string }>(
      sql`select * from app.recover_stalled_jobs()`,
    );
    for (const job of jobs) this.report(job.status, `${job.type} ${job.id}: STALLED`);
  }

  private async run(): Promise<void> {
    const { signal } = this.stopping;
    const periodic = [
      { everyMs: RECOVERY_MS, run: () => this.recoverStalled() },
      ...this.registry.periodic,
    ].map((task) => ({ ...task, next: 0 }));
    while (!signal.aborted) {
      let worked = false;
      try {
        for (const task of periodic) {
          if (Date.now() < task.next || signal.aborted) continue;
          // Antes de ejecutarla: si falla, espera su turno y no frena la cola.
          task.next = Date.now() + task.everyMs;
          await task.run();
        }
        worked = await this.runNext();
      } catch (error) {
        // Por ejemplo, la base se reinicia: se espera y se vuelve a intentar.
        this.logger.error(`Fallo del worker: ${describeFailure(error).code}`);
      }
      if (!worked) await sleep(IDLE_MS, undefined, { signal }).catch(() => undefined);
    }
  }

  private async execute(job: Job, timeoutMs: number): Promise<void> {
    const handler = this.registry.get(job.type)!;
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = AbortSignal.any([this.stopping.signal, timeout]);
    signal.throwIfAborted();
    let abort!: () => void;
    const aborted = new Promise<never>((_, reject) => {
      abort = () =>
        reject(
          timeout.aborted
            ? new JobError('TIMEOUT', 'La tarea superó el tiempo máximo.')
            : new JobError('SHUTDOWN', 'El worker se detuvo.'),
        );
    });
    signal.addEventListener('abort', abort, { once: true });
    try {
      // Una tarea que ignora la señal no bloquea la cola.
      await Promise.race([handler(job, signal), aborted]);
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }

  private report(status: string | null, label: string): void {
    // El monitoreo busca «Tarea sin más reintentos» para avisar (documento 03, §14).
    if (status === 'DEAD') this.logger.error(`Tarea sin más reintentos: ${label}`);
    else if (status) this.logger.warn(`Tarea para reintentar: ${label}`);
    else this.logger.warn(`Tarea retomada por otro worker: ${label}`);
  }

  private query<T extends object>(statement: SQL): Promise<T[]> {
    return this.db.asQueue(async (tx) => (await tx.execute(statement)).rows as T[]);
  }
}
