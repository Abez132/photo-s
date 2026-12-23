import express from 'express';
import { prisma } from '@gallery/db';
import {
  callService,
  closeEventBus,
  createConsumer,
  createLogger,
  createService,
  getStorage,
  PORTS,
  publishEvent,
  type ServiceDefinition,
} from '@gallery/common';
import { EVENT_CHANNELS, type PhotoDto } from '@gallery/contracts';
import { ImageDecodeError, processPhoto } from './processor.js';

const log = createLogger('worker');

/**
 * Image-processing worker.
 *
 * Not reachable by the browser: it has no user-facing routes, only a health
 * endpoint. It subscribes to the event bus and talks to upload + storage.
 *
 * Provided interface:  consumes `gallery.photo.uploaded`, emits
 *                      `gallery.photo.processed`, GET /health
 * Required interfaces: upload component (PATCH /internal/photos/:id),
 *                      object storage port, event bus
 */
export const definition: ServiceDefinition = {
  name: 'worker',
  port: PORTS.worker,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up', storage: getStorage().driver };
  },
  async onStart() {
    consumer = createConsumer('image', handleEvent, 2);
    log.info('worker_subscribed', { channel: EVENT_CHANNELS.photoUploaded });
  },
  async onStop() {
    await consumer?.close();
    await closeEventBus();
    await prisma.$disconnect();
  },
  register(app: express.Express) {
    // A tiny admin view: what is queued/failed right now. Useful in the demo.
    app.get('/jobs/failed', async (_req, res) => {
      const failed = await prisma.photo.findMany({
        where: { status: 'FAILED' },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, albumId: true, originalName: true, error: true, createdAt: true },
      });
      res.json(failed);
    });
  },
};

let consumer: { close: () => Promise<void> } | null = null;

async function handleEvent(event: { type: string; payload: unknown }): Promise<void> {
  if (event.type !== EVENT_CHANNELS.photoUploaded) return;
  const payload = event.payload as {
    photoId: string;
    albumId: string;
    ownerId: string;
    storageKey: string;
  };

  const current = await callService<PhotoDto>('upload', `/internal/photos/${payload.photoId}`, {
    internal: true,
  });

  // Idempotency: a redelivered event must not redo finished work.
  if (current.status === 'READY') {
    log.info('photo_already_processed', { photoId: payload.photoId });
    return;
  }

  try {
    const result = await processPhoto(payload.photoId, payload.storageKey);
    await callService<PhotoDto>('upload', `/internal/photos/${payload.photoId}`, {
      method: 'PATCH',
      internal: true,
      body: {
        status: 'READY',
        thumbnailKey: result.thumbnailKey,
        mediumKey: result.mediumKey,
        width: result.width,
        height: result.height,
        variantBytes: result.variantBytes,
      },
    });
    await announce(payload, 'READY', result.thumbnailKey, result.mediumKey, {
      width: result.width,
      height: result.height,
      error: null,
    });
  } catch (error) {
    if (error instanceof ImageDecodeError) {
      log.warn('photo_decode_failed', { photoId: payload.photoId, error: error.message });
      await callService<PhotoDto>('upload', `/internal/photos/${payload.photoId}`, {
        method: 'PATCH',
        internal: true,
        body: { status: 'FAILED', error: error.message },
      });
      await announce(payload, 'FAILED', null, null, {
        width: null,
        height: null,
        error: error.message,
      });
      // Permanent failure: return so BullMQ does not retry a corrupt file.
      return;
    }
    // Transient failure (storage/network): rethrow so the job is retried.
    throw error;
  }
}

async function announce(
  payload: { photoId: string; albumId: string; ownerId: string },
  status: 'READY' | 'FAILED',
  thumbnailKey: string | null,
  mediumKey: string | null,
  extra: { width: number | null; height: number | null; error: string | null },
): Promise<void> {
  await publishEvent(
    {
      type: EVENT_CHANNELS.photoProcessed,
      source: 'worker',
      payload: {
        photoId: payload.photoId,
        albumId: payload.albumId,
        ownerId: payload.ownerId,
        status,
        thumbnailKey,
        mediumKey,
        width: extra.width,
        height: extra.height,
        error: extra.error,
      },
    },
    'worker',
  );
}

export function buildApp() {
  return createService(definition).app;
}
