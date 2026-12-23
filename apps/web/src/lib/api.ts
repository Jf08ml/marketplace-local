/** Error en formato problem+json, tal como lo devuelve la API. */
export interface Problem {
  status: number;
  detail?: string;
  fields?: string[];
  retryAfter?: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; problem: Problem };

/**
 * Llamada desde el navegador. Pasa por la web (/api/*), así que la cookie de sesión
 * y la cabecera Origin son las del propio sitio.
 */
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = body === undefined ? 'GET' : 'POST',
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (response.ok) return { ok: true, data: data as T };
    return { ok: false, problem: { status: response.status, ...data } };
  } catch {
    return {
      ok: false,
      problem: { status: 0, detail: 'No hay conexión. Revisa tu internet e intenta de nuevo.' },
    };
  }
}

export function problemMessage(
  problem: Problem,
  fallback = 'Algo salió mal. Intenta de nuevo.',
): string {
  if (problem.status === 429) return 'Demasiados intentos. Espera unos minutos.';
  return problem.detail ?? fallback;
}
