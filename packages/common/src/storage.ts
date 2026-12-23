import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from './env.js';
import { createLogger } from './logger.js';
import { notFound, upstream } from './errors.js';

const log = createLogger('storage');

/**
 * Object-storage port (provided interface of the "object storage" component).
 *
 * Two interchangeable adapters implement it:
 *   - S3ObjectStorage  -> MinIO / AWS S3, the reused third-party component
 *   - LocalObjectStorage -> filesystem fallback so the demo runs without Docker
 *
 * Upload, worker and the file route only depend on this interface, so swapping
 * the adapter is a configuration change (`STORAGE_DRIVER`), not a code change.
 */
export interface StorageObject {
  stream: Readable;
  contentType: string;
  contentLength?: number;
}

export interface StoragePort {
  readonly driver: 'local' | 's3';
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StorageObject>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function contentTypeForKey(key: string): string {
  return CONTENT_TYPES[path.extname(key).toLowerCase()] ?? 'application/octet-stream';
}

export function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/gif':
      return '.gif';
    case 'image/avif':
      return '.avif';
    default:
      return '';
  }
}

function assertSafeKey(key: string): string {
  const normalised = path.posix.normalize(key).replace(/^\/+/, '');
  if (normalised.includes('..') || normalised.startsWith('.')) {
    throw notFound('Invalid object key');
  }
  return normalised;
}

class LocalObjectStorage implements StoragePort {
  readonly driver = 'local' as const;
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(key: string): string {
    return path.join(this.root, assertSafeKey(key));
  }

  async put(key: string, body: Buffer): Promise<void> {
    const target = this.resolve(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, body);
  }

  async get(key: string): Promise<StorageObject> {
    const target = this.resolve(key);
    try {
      const stat = await fs.stat(target);
      return {
        stream: createReadStream(target),
        contentType: contentTypeForKey(key),
        contentLength: stat.size,
      };
    } catch {
      throw notFound('Object not found in storage');
    }
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.resolve(key), { force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await fs.access(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }
}

class S3ObjectStorage implements StoragePort {
  readonly driver = 's3' as const;
  private readonly client: S3Client;
  private readonly bucket: string;
  private bucketReady: Promise<void> | null = null;

  constructor() {
    const { endpoint, region, bucket, accessKeyId, secretAccessKey, forcePathStyle } = env.storage.s3;
    this.bucket = bucket;
    this.client = new S3Client({
      endpoint,
      region,
      forcePathStyle,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  /** MinIO needs the bucket to exist; create it once per process. */
  private ensureBucket(): Promise<void> {
    this.bucketReady ??= (async () => {
      try {
        await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      } catch {
        try {
          await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
          log.info('bucket_created', { bucket: this.bucket });
        } catch (error) {
          log.error('bucket_create_failed', {
            bucket: this.bucket,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();
    return this.bucketReady;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.ensureBucket();
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: assertSafeKey(key),
          Body: body,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    } catch (error) {
      throw upstream('object-storage', error instanceof Error ? error.message : 'put failed');
    }
  }

  async get(key: string): Promise<StorageObject> {
    await this.ensureBucket();
    try {
      const result = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: assertSafeKey(key) }),
      );
      if (!result.Body) throw new Error('empty body');
      return {
        stream: result.Body as Readable,
        contentType: result.ContentType ?? contentTypeForKey(key),
        contentLength: result.ContentLength,
      };
    } catch (error) {
      if (error instanceof Error && /NoSuchKey|NotFound/.test(error.name)) {
        throw notFound('Object not found in storage');
      }
      throw upstream('object-storage', error instanceof Error ? error.message : 'get failed');
    }
  }

  async delete(key: string): Promise<void> {
    await this.ensureBucket();
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: assertSafeKey(key) }));
  }

  async exists(key: string): Promise<boolean> {
    await this.ensureBucket();
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: assertSafeKey(key) }));
      return true;
    } catch {
      return false;
    }
  }
}

let singleton: StoragePort | null = null;

export function getStorage(): StoragePort {
  if (singleton) return singleton;
  singleton =
    env.storage.driver === 's3'
      ? new S3ObjectStorage()
      : new LocalObjectStorage(env.storage.localDir);
  log.info('storage_ready', { driver: singleton.driver });
  return singleton;
}

export function buildStorageKey(prefix: string, id: string, mime: string): string {
  return `${prefix}/${id}${extensionForMime(mime)}`;
}
