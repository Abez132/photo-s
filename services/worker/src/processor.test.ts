import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { ImageDecodeError, VARIANT_SPECS, renderVariants } from './processor.js';

async function solidImage(width: number, height: number, format: 'png' | 'jpeg' = 'png'): Promise<Buffer> {
  const raw = sharp({
    create: { width, height, channels: 3, background: { r: 47, g: 111, b: 106 } },
  });
  return format === 'jpeg' ? raw.jpeg().toBuffer() : raw.png().toBuffer();
}

describe('VARIANT_SPECS', () => {
  it('defines a small thumbnail and a larger preview, in that order', () => {
    expect(VARIANT_SPECS.map((spec) => spec.name)).toEqual(['thumbnail', 'medium']);
    const [thumbnail, medium] = VARIANT_SPECS;
    expect(thumbnail!.width).toBeLessThan(medium!.width);
    expect(thumbnail!.keyPrefix).not.toBe(medium!.keyPrefix);
    for (const spec of VARIANT_SPECS) {
      expect(spec.width).toBeGreaterThan(0);
      expect(spec.quality).toBeGreaterThanOrEqual(50);
      expect(spec.quality).toBeLessThanOrEqual(95);
    }
  });
});

describe('renderVariants', () => {
  it('downscales a large photo to the thumbnail width and keeps the aspect ratio', async () => {
    const original = await solidImage(2400, 1200);
    const result = await renderVariants(original, 'photo-1');

    expect(result.width).toBe(2400);
    expect(result.height).toBe(1200);
    expect(result.variants).toHaveLength(2);

    const thumb = result.variants.find((variant) => variant.keyPrefix === 'thumb')!;
    const thumbMeta = await sharp(thumb.buffer).metadata();
    expect(thumb.key).toBe('variants/photo-1/thumb.webp');
    expect(thumb.contentType).toBe('image/webp');
    expect(thumbMeta.format).toBe('webp');
    expect(thumbMeta.width).toBe(480);
    expect(thumbMeta.height).toBe(240);

    const medium = result.variants.find((variant) => variant.keyPrefix === 'medium')!;
    const mediumMeta = await sharp(medium.buffer).metadata();
    expect(mediumMeta.width).toBe(1600);
    expect(mediumMeta.height).toBe(800);
  });

  it('never enlarges a photo that is narrower than a variant', async () => {
    const original = await solidImage(320, 200, 'jpeg');
    const result = await renderVariants(original, 'photo-2');
    const thumb = result.variants.find((variant) => variant.keyPrefix === 'thumb')!;
    const medium = result.variants.find((variant) => variant.keyPrefix === 'medium')!;

    expect((await sharp(thumb.buffer).metadata()).width).toBe(320);
    expect((await sharp(medium.buffer).metadata()).width).toBe(320);
    expect(medium.key).toBe('variants/photo-2/medium.webp');
    expect(medium.buffer.byteLength).toBeGreaterThan(0);
  });

  it('applies the EXIF orientation before resizing', async () => {
    // A 600x200 image stored with orientation 6 (rotate 90°) is displayed as 200x600.
    const rotated = await sharp({
      create: { width: 600, height: 200, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

    const result = await renderVariants(rotated, 'photo-3');
    const medium = result.variants.find((variant) => variant.keyPrefix === 'medium')!;
    const meta = await sharp(medium.buffer).metadata();
    expect(meta.width).toBe(200);
    expect(meta.height).toBe(600);
  });

  it('rejects bytes that are not an image with a permanent decode error', async () => {
    await expect(renderVariants(Buffer.from('not really an image'), 'photo-4')).rejects.toBeInstanceOf(
      ImageDecodeError,
    );
  });
});
