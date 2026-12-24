import type { CreateUploadInput, Upload } from '@marketplace/contracts';
import { api, type ApiResult } from './api';

type Kind = Pick<CreateUploadInput, 'purpose' | 'contentType'>;

/** Pide la URL y sube el archivo directamente al almacenamiento, sin pasar por la API. */
export async function uploadFile(
  orgId: string,
  { purpose, contentType }: Kind,
  file: File,
  failure: string,
): Promise<ApiResult<Upload>> {
  const upload = await api<Upload>(`v1/orgs/${orgId}/media/uploads`, {
    purpose,
    filename: file.name.slice(-255),
    contentType,
    sizeBytes: file.size,
  });
  if (!upload.ok) return upload;
  try {
    const sent = await fetch(upload.data.url, {
      method: 'PUT',
      body: file,
      headers: { 'content-type': contentType },
    });
    if (!sent.ok) throw new Error(`Almacenamiento: ${sent.status}`);
  } catch (error) {
    console.error('No se pudo subir el archivo.', error);
    return { ok: false, problem: { status: 0, detail: failure } };
  }
  return upload;
}
