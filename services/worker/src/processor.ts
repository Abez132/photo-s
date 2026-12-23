import sharp from 'sharp';
import { createLogger, getStorage } from '@gallery/common';

const log = createLogger('worker');

export interface VariantSpec {
  name: 'thumbnail' | 'medium';
  width: number;
  quality: number;
  keyPrefix: string;
}

/**
 * The variant plan is data, not code, so it can be unit-tested and changed
 * without touching the pipeline.
 */
export const VARIANT_SPECS: VariantSpec[] = [
  { name: 'thumbnail', width: 480, quality: 72, keyPrefix: 'thumb' },
  { name: 'medium', width: 1600, quality: 80, keyPrefix: 'medium' },
];

export interface ProcessedResult {
  thumbnailKey: string;
  mediumKey: string;
  width: number;
  height: number;
  variantBytes: number;
}

export interface RenderedVariant {
  keyPrefix: string;
  key: string;
  contentType: string;
  buffer: Buffer;
}

export interface RenderedVariants {
  width: number;
  height: number;
  variants: RenderedVariant[];
}

export class ImageDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageDecodeError';
  }
}

/**
 * Pure image transformation: decode, auto-rotate, resize each spec and encode
 * as WebP. Nothing here touches storage or the network, so the unit tests can
 * exercise the real resizing pipeline with an in-memory image.
 */
export async function renderVariants(original: Buffer, photoId: string): Promise<RenderedVariants> {
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(original).metadata();
  } catch {
    throw new ImageDecodeError('File could not be decoded as an image');
  }
  if (!metadata.width || !metadata.height) {
    throw new ImageDecodeError('Image has no dimensions');
  }

  const variants: RenderedVariant[] = [];
  for (const spec of VARIANT_SPECS) {
    // `withoutEnlargement` keeps small photos small instead of upscaling them.
    const buffer = await sharp(original)
      .rotate()
      .resize({ width: spec.width, withoutEnlargement: true })
      .webp({ quality: spec.quality })
      .toBuffer();
    variants.push({
      keyPrefix: spec.keyPrefix,
      key: `variants/${photoId}/${spec.keyPrefix}.webp`,
      contentType: 'image/webp',
      buffer,
    });
  }

  return { width: metadata.width, height: metadata.height, variants };
}

/**
 * Generates every variant for one photo and writes it to object storage.
 * Throws ImageDecodeError when the bytes are not a usable image (permanent
 * failure); storage or network errors bubble up so the job is retried.
 */
export async function processPhoto(photoId: string, storageKey: string): Promise<ProcessedResult> {
  const storage = getStorage();
  const object = await storage.get(storageKey);
  const chunks: Buffer[] = [];
  for await (const chunk of object.stream) {
    chunks.push(Buffer.from(chunk));
  }
  const original = Buffer.concat(chunks);

  const { width, height, variants } = await renderVariants(original, photoId);

  let variantBytes = 0;
  const keys: Record<string, string> = {};
  for (const variant of variants) {
    await storage.put(variant.key, variant.buffer, variant.contentType);
    keys[variant.keyPrefix] = variant.key;
    variantBytes += variant.buffer.byteLength;
  }

  log.info('variants_generated', { photoId, variantBytes, width, height });

  return {
    thumbnailKey: keys.thumb!,
    mediumKey: keys.medium!,
    width,
    height,
    variantBytes,
  };
}
