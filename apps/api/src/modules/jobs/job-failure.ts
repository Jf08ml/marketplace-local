import { JobError } from './job-registry.js';

export interface JobFailure {
  code: string;
  message: string | null;
  permanent: boolean;
}

/**
 * Lo que se guarda de un error. El mensaje de uno imprevisto se descarta: PostgreSQL o un
 * proveedor pueden incluir en él correos u otros datos personales.
 */
export function describeFailure(error: unknown): JobFailure {
  if (error instanceof JobError) {
    return { code: error.code, message: error.message, permanent: error.permanent };
  }
  const { cause, code, name } = (error ?? {}) as {
    cause?: { code?: unknown };
    code?: unknown;
    name?: unknown;
  };
  const known = [cause?.code, code, name].find(
    (value) => typeof value === 'string' && /^\w{1,60}$/.test(value),
  );
  return { code: (known as string | undefined) ?? 'UNKNOWN', message: null, permanent: false };
}
