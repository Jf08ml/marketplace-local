import { useState } from 'react';
import { problemMessage, type ApiResult } from './api';

/** Estado común de un formulario que guarda por la API. */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<string[]>([]);

  async function save<T>(request: Promise<ApiResult<T>>, done: (data: T) => void) {
    setBusy(true);
    setMessage(null);
    setFields([]);
    const result = await request;
    // Si sale bien sigue ocupado hasta cambiar de página: evita guardar dos veces.
    if (result.ok) return done(result.data);
    setBusy(false);
    setFields(result.problem.fields ?? []);
    setMessage(problemMessage(result.problem));
  }

  /** Si el campo, o algo dentro de él, fue rechazado. */
  const rejected = (field: string) =>
    fields.some((item) => item === field || item.startsWith(`${field}.`));
  return { busy, message, save, rejected };
}
