import type { Media, MediaPurpose, Upload } from '@marketplace/contracts';
import { api, type ApiResult } from '@/lib/api';

/** Lo admitido por la API (`contracts/media`). Se repite para no traer Zod al navegador. */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const UNUSABLE =
  'No pudimos usar esta imagen: puede estar dañada o tener demasiada resolución. Prueba con otra.';
const POLL_MS = 1_000;
const POLLS = 45;

/** Aviso inmediato; la comprobación que cuenta es la del servidor. */
export function imageProblem(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Elige una imagen JPG, PNG o WebP.';
  if (file.size > MAX_IMAGE_BYTES) return 'La imagen pesa más de 10 MB. Elige una más liviana.';
  if (file.size === 0) return UNUSABLE;
  return null;
}

const failed = (detail: string): ApiResult<never> => ({
  ok: false,
  problem: { status: 0, detail },
});

/** Sube el archivo directamente al almacenamiento y espera a que esté procesado. */
export async function uploadImage(
  orgId: string,
  purpose: MediaPurpose,
  file: File,
  wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<ApiResult<Media>> {
  const path = `v1/orgs/${orgId}/media`;
  const upload = await api<Upload>(`${path}/uploads`, {
    purpose,
    filename: file.name.slice(-255),
    contentType: file.type,
    sizeBytes: file.size,
  });
  if (!upload.ok) return upload;
  try {
    const sent = await fetch(upload.data.url, {
      method: 'PUT',
      body: file,
      headers: { 'content-type': file.type },
    });
    if (!sent.ok) throw new Error(`Almacenamiento: ${sent.status}`);
  } catch (error) {
    console.error('No se pudo subir la imagen.', error);
    return failed('No pudimos subir la imagen. Revisa tu internet e intenta de nuevo.');
  }
  let media = await api<Media>(`${path}/${upload.data.id}/complete`, {});
  for (let poll = 0; poll < POLLS && media.ok && media.data.status === 'PROCESSING'; poll++) {
    await wait(POLL_MS);
    media = await api<Media>(`${path}/${upload.data.id}`);
  }
  if (!media.ok || media.data.status === 'READY') return media;
  return failed(
    media.data.status === 'REJECTED'
      ? UNUSABLE
      : 'La imagen está tardando más de lo normal. Intenta de nuevo en unos minutos.',
  );
}
