import 'server-only';

const TIMEOUT_MS = 5_000;

/**
 * Lectura pública desde el servidor de la web. Nunca lleva la cookie del visitante, así que solo
 * puede traer lo que ve cualquiera. `null` es 404; cualquier otro fallo se lanza, para que la
 * página responda 500 y un buscador no guarde un error como si fuera contenido.
 *
 * `revalidate` son segundos de caché: solo para catálogos. Publicaciones y negocios se piden en
 * cada visita, porque al pausarlos o suspenderlos deben dejar de verse (CA-01).
 */
export const publicGet = <T>(path: string, revalidate = 0) =>
  read<T>(path, revalidate ? { next: { revalidate } } : { cache: 'no-store' });

/** Lectura con datos que no deben ir en la dirección, como la ubicación de la persona. */
export const publicPost = <T>(path: string, body: object) =>
  read<T>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

async function read<T>(path: string, init: RequestInit): Promise<T | null> {
  const response = await fetch(`${process.env.API_INTERNAL_URL}/api/v1/public/${path}`, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) return null;
  // Sin parámetros: lo que alguien busca no debe quedar en los registros.
  if (!response.ok) {
    throw new Error(`La API respondió ${response.status} en ${path.split('?')[0]}.`);
  }
  return (await response.json()) as T;
}
