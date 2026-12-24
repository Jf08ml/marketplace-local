import { IMAGE_SIZES, type ImageSize, type ImagePurpose } from '@marketplace/contracts';
import sharp from 'sharp';

/** Lado mayor de cada tamaño, en píxeles. No se agranda una imagen pequeña. */
const SIDES: Record<ImagePurpose, Record<ImageSize, number>> = {
  BUSINESS_LOGO: { small: 96, medium: 256, large: 512 },
  LISTING_IMAGE: { small: 320, medium: 800, large: 1600 },
};
const MIME: Record<string, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
/** Un archivo pequeño puede declarar dimensiones enormes y agotar la memoria del servidor. */
export const MAX_IMAGE_PIXELS = 25_000_000;
/**
 * Un JPG progresivo o un PNG entrelazado se decodifica entero en memoria: 25 megapíxeles sumaban
 * unos 150 MB, más de lo que le queda a la API en staging. Con 12,5 son unos 75 MB.
 */
export const MAX_PROGRESSIVE_PIXELS = 12_500_000;

// Solo estos formatos: los demás (SVG, PDF, TIFF…) ni siquiera se intentan leer.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
  operation: ['VipsForeignLoadJpegBuffer', 'VipsForeignLoadPngBuffer', 'VipsForeignLoadWebpBuffer'],
});
// Poca memoria por delante de la velocidad: las tareas van de una en una.
sharp.cache(false);
sharp.concurrency(1);

export interface ProcessedImage {
  mimeType: string;
  width: number;
  height: number;
  variants: Record<ImageSize, Buffer>;
}

/**
 * Vuelve a generar la imagen en tres tamaños WebP. Así desaparecen los metadatos, incluida la
 * ubicación GPS, y cualquier contenido escondido. `null` si no es una imagen admitida.
 */
export async function processImage(
  input: Buffer,
  purpose: ImagePurpose,
): Promise<ProcessedImage | null> {
  const options = { limitInputPixels: MAX_IMAGE_PIXELS, failOn: 'error' } as const;
  const sides = SIDES[purpose];
  try {
    const { format, autoOrient, isProgressive } = await sharp(input, options).metadata();
    const mimeType = MIME[format];
    if (!mimeType) return null;
    if (isProgressive && autoOrient.width * autoOrient.height > MAX_PROGRESSIVE_PIXELS) return null;
    // Se decodifica el original una sola vez; los demás tamaños salen del mayor.
    const { data, info } = await sharp(input, options)
      .autoOrient()
      .resize({ width: sides.large, height: sides.large, fit: 'inside', withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = info;
    const variants = {} as Record<ImageSize, Buffer>;
    for (const size of IMAGE_SIZES) {
      const side = sides[size];
      variants[size] = await sharp(data, { raw: { width, height, channels } })
        .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    }
    return { mimeType, width: autoOrient.width, height: autoOrient.height, variants };
  } catch {
    // sharp no distingue sus errores: con una entrada ya en memoria, es un archivo inválido.
    return null;
  }
}
