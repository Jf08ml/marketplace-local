import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_PIXELS, MAX_PROGRESSIVE_PIXELS, processImage } from './image.js';

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c03020' } });
const logo = (input: Buffer) => processImage(input, 'BUSINESS_LOGO');

describe('processImage', () => {
  it('genera tres tamaños WebP', async () => {
    const image = await logo(await picture(1200, 600).jpeg().toBuffer());
    expect(image).toMatchObject({ mimeType: 'image/jpeg', width: 1200, height: 600 });
    const { small, medium, large } = image!.variants;
    expect(await sharp(small).metadata()).toMatchObject({ format: 'webp', width: 96, height: 48 });
    expect(await sharp(medium).metadata()).toMatchObject({ width: 256, height: 128 });
    expect(await sharp(large).metadata()).toMatchObject({ width: 512, height: 256 });
  });

  it('no agranda una imagen pequeña y conserva la transparencia', async () => {
    const input = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const image = await logo(input);
    expect(image!.mimeType).toBe('image/png');
    expect(await sharp(image!.variants.large).metadata()).toMatchObject({
      width: 100,
      hasAlpha: true,
    });
  });

  it('elimina los metadatos, incluida la ubicación, y aplica la orientación', async () => {
    const input = await picture(300, 200)
      .withExif({
        IFD0: { Make: 'TELEFONO', Orientation: '6' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '2/1 55/1 38/1' },
      })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif, 'la muestra trae metadatos').toBeDefined();
    const image = await logo(input);
    // Girada: el ancho y el alto se intercambian.
    expect(image).toMatchObject({ width: 200, height: 300 });
    for (const variant of Object.values(image!.variants)) {
      const metadata = await sharp(variant).metadata();
      expect(metadata.height).toBeGreaterThan(metadata.width);
      expect([metadata.exif, metadata.xmp, metadata.iptc]).toEqual([
        undefined,
        undefined,
        undefined,
      ]);
      expect(variant.includes('TELEFONO')).toBe(false);
    }
  });

  it.each([
    ['texto', Buffer.from('esto no es una imagen')],
    ['vacío', Buffer.alloc(0)],
    ['HTML', Buffer.from('<html><script>alert(1)</script></html>')],
    [
      'SVG',
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect/></svg>'),
    ],
    ['GIF', Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64')],
  ])('rechaza %s', async (_, input) => {
    expect(await logo(input)).toBeNull();
  });

  it('rechaza una imagen cortada', async () => {
    const input = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 3,
        background: '#fff',
        noise: { type: 'gaussian', mean: 128, sigma: 40 },
      },
    })
      .jpeg()
      .toBuffer();
    expect(await logo(input)).not.toBeNull();
    expect(await logo(input.subarray(0, input.length / 2))).toBeNull();
  });

  it('rechaza dimensiones enormes aunque el archivo sea pequeño', async () => {
    const side = Math.ceil(Math.sqrt(MAX_IMAGE_PIXELS)) + 1;
    const input = await picture(side, side).png().toBuffer();
    expect(input.length).toBeLessThan(1_000_000);
    expect(await logo(input)).toBeNull();
  });

  it('admite menos píxeles si la imagen es progresiva', async () => {
    const side = Math.ceil(Math.sqrt(MAX_PROGRESSIVE_PIXELS)) + 1;
    expect(await logo(await picture(side, side).jpeg().toBuffer())).not.toBeNull();
    expect(await logo(await picture(side, side).jpeg({ progressive: true }).toBuffer())).toBeNull();
  });
});
