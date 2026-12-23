import { Injectable } from '@nestjs/common';

export interface Job {
  id: string;
  type: string;
  /** Identificadores, nunca datos personales. Cada proceso valida el suyo. */
  payload: unknown;
  attempt: number;
}

/**
 * Procesa una tarea. Puede ejecutarse más de una vez, así que repetirla no debe duplicar nada.
 * Los datos se leen y escriben con `db.asJob(job.id, …)`. Si `signal` se cancela, debe detenerse.
 */
export type JobHandler = (job: Job, signal: AbortSignal) => Promise<void>;

/** Error previsto. El código y el mensaje se guardan: sin datos personales. */
export class JobError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** Reintentar no serviría, por ejemplo con un archivo dañado. */
    readonly permanent = false,
  ) {
    super(message);
  }
}

/** Cada módulo registra aquí, al iniciar, los tipos de tarea que sabe procesar. */
@Injectable()
export class JobRegistry {
  private readonly handlers = new Map<string, JobHandler>();

  register(type: string, handler: JobHandler): void {
    if (this.handlers.has(type)) throw new Error(`Tipo de tarea repetido: ${type}`);
    this.handlers.set(type, handler);
  }

  get types(): string[] {
    return [...this.handlers.keys()];
  }

  get(type: string): JobHandler | undefined {
    return this.handlers.get(type);
  }
}
