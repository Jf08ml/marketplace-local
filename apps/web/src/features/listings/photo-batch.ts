import type { Listing, PhotoMatches } from '@marketplace/contracts';
import { uploadImage } from '@/features/businesses/upload-image';
import { api, problemMessage } from '@/lib/api';

/** Iguales que en contracts; se repiten para no traer Zod al navegador. */
export const MAX_PHOTOS = 8;
export const MAX_BATCH = 200;

export type BatchListing = PhotoMatches['listings'][number];
export interface Group {
  listing: BatchListing;
  files: File[];
}
export interface LeftOut {
  name: string;
  reason: string;
}

/** Reparte los archivos. Nada se deja por fuera sin decir por qué. */
export function planBatch(
  files: File[],
  { files: matches, listings }: PhotoMatches,
  addToExisting: boolean,
): { groups: Group[]; leftOut: LeftOut[]; withPhotos: number } {
  const leftOut: LeftOut[] = [];
  const chosen = new Map<string, { file: File; position: number }[]>();
  for (const [index, { listingId, position, problem }] of matches.entries()) {
    const file = files[index]!;
    if (listingId) {
      chosen.set(listingId, [...(chosen.get(listingId) ?? []), { file, position }]);
    } else {
      leftOut.push({
        name: file.name,
        reason:
          problem === 'AMBIGUOUS'
            ? 'Sirve para más de una publicación. Usa el código.'
            : 'Ninguna publicación tiene ese código o título.',
      });
    }
  }
  const groups: Group[] = [];
  let withPhotos = 0;
  for (const listing of listings) {
    const found = (chosen.get(listing.id) ?? [])
      .sort((a, b) => a.position - b.position || a.file.name.localeCompare(b.file.name, 'es'))
      .map(({ file }) => file);
    if (listing.photos > 0) withPhotos++;
    const free = listing.photos > 0 && !addToExisting ? 0 : MAX_PHOTOS - listing.photos;
    if (free > 0 && found.length) groups.push({ listing, files: found.slice(0, free) });
    for (const { name } of found.slice(Math.max(free, 0))) {
      leftOut.push({
        name,
        reason:
          listing.photos > 0 && !addToExisting
            ? `«${listing.title}» ya tiene fotos.`
            : `En «${listing.title}» solo caben ${MAX_PHOTOS} fotos.`,
      });
    }
  }
  return { groups, leftOut, withPhotos };
}

export interface GroupResult {
  /** Las que no se subieron, para intentarlo de nuevo. */
  pending: File[];
  message: string | null;
  /** Seguir con las demás fallaría igual: sin sesión, sin permiso o demasiados intentos. */
  stop: boolean;
}

const STOPS = [401, 403, 429, 503];

/**
 * Sube las fotos de una publicación y las agrega al final. Las que alcanzaron a subir se guardan
 * aunque otra falle. Lee la publicación justo antes, para no quitar fotos agregadas mientras tanto.
 */
export async function uploadGroup(
  orgId: string,
  { listing, files }: Group,
  onFile: () => void,
  stopped: () => boolean,
): Promise<GroupResult> {
  const uploaded: { id: string; file: File }[] = [];
  const pending: File[] = [];
  let message: string | null = null;
  let stop = false;
  for (const file of files) {
    if (stop || stopped()) {
      pending.push(file);
      continue;
    }
    onFile();
    const media = await uploadImage(orgId, 'LISTING_IMAGE', file);
    if (media.ok) {
      uploaded.push({ id: media.data.id, file });
      continue;
    }
    pending.push(file);
    message = `${file.name}: ${problemMessage(media.problem)}`;
    stop = STOPS.includes(media.problem.status);
  }
  if (!uploaded.length) return { pending, message, stop };

  const path = `v1/orgs/${orgId}/listings/${listing.id}`;
  const current = await api<Listing>(path);
  const saved = current.ok
    ? await api<Listing>(
        `${path}/images`,
        {
          mediaIds: [
            ...current.data.images.map(({ mediaId }) => mediaId),
            ...uploaded.map(({ id }) => id),
          ],
        },
        'PUT',
      )
    : current;
  if (saved.ok) return { pending, message, stop };
  return {
    pending: files,
    message: problemMessage(saved.problem),
    stop: stop || STOPS.includes(saved.problem.status),
  };
}
