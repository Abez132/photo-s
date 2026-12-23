import type { Express } from 'express';
import { z } from 'zod';
import { prisma, type Prisma } from '@gallery/db';
import {
  asyncHandler,
  callService,
  createConsumer,
  createLogger,
  createService,
  PORTS,
  requireAuth,
  type ServiceDefinition,
} from '@gallery/common';
import {
  EVENT_CHANNELS,
  type GalleryEvent,
  type NotificationDto,
} from '@gallery/contracts';
import { getEmailAdapter } from './mailer.js';
import {
  albumNewPhotoDraft,
  albumSharedDrafts,
  commentDraft,
  paymentSucceededDraft,
  photoFailedDraft,
  photoReadyDraft,
  type NotificationDraft,
} from './messages.js';

const log = createLogger('notification');

/**
 * Notification component.
 *
 * Subscribes to domain events and turns them into (a) an in-app notification
 * row and, where an address is known, (b) an e-mail through the e-mail adapter.
 * No other component calls it, and it calls no other component except the album
 * component (to resolve an album title for a human-readable message).
 *
 * Provided interface:  GET /notifications, PATCH /notifications/:id/read,
 *                      POST /notifications/read-all
 * Required interfaces: event bus, e-mail adapter, album component
 *                      (/internal/albums/:id, /internal/albums/:id/followers)
 */
export const definition: ServiceDefinition = {
  name: 'notification',
  port: PORTS.notification,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up', mail: getEmailAdapter().driver };
  },
  async onStart() {
    consumer = createConsumer('notification', handleEvent, 2);
    log.info('notification_subscribed', { channels: Object.values(EVENT_CHANNELS) });
  },
  async onStop() {
    await consumer?.close();
  },
  register(app: Express) {
    app.get(
      '/notifications',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
        const rows = await prisma.notification.findMany({
          where: { userId: req.user!.sub },
          orderBy: { createdAt: 'desc' },
          take: limit,
        });
        const body: NotificationDto[] = rows.map(toDto);
        res.json(body);
      }),
    );

    app.get(
      '/notifications/unread-count',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const count = await prisma.notification.count({
          where: { userId: req.user!.sub, readAt: null },
        });
        res.json({ count });
      }),
    );

    app.patch(
      '/notifications/:id/read',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const readAll = z.object({ read: z.boolean().default(true) }).parse(req.body ?? {});
        const existing = await prisma.notification.findFirst({
          where: { id: req.params.id, userId: req.user!.sub },
        });
        if (!existing) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
        const updated = await prisma.notification.update({
          where: { id: existing.id },
          data: { readAt: readAll.read ? new Date() : null },
        });
        res.json(toDto(updated));
      }),
    );

    app.post(
      '/notifications/read-all',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const result = await prisma.notification.updateMany({
          where: { userId: req.user!.sub, readAt: null },
          data: { readAt: new Date() },
        });
        res.json({ updated: result.count });
      }),
    );

    /** The UI polls this to render the badge without loading the whole list. */
    app.get(
      '/notifications/stats',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const userId = req.user!.sub;
        if (!userId) return res.json({ total: 0, unread: 0 });
        const [total, unread] = await Promise.all([
          prisma.notification.count({ where: { userId } }),
          prisma.notification.count({ where: { userId, readAt: null } }),
        ]);
        res.json({ total, unread });
      }),
    );
  },
};

export function buildApp() {
  return createService(definition).app;
}

function toDto(row: {
  id: string;
  userId: string | null;
  email: string | null;
  type: string;
  title: string;
  body: string;
  meta: unknown;
  readAt: Date | null;
  createdAt: Date;
}): NotificationDto {
  return {
    id: row.id,
    userId: row.userId,
    email: row.email,
    type: row.type,
    title: row.title,
    body: row.body,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    meta: (row.meta as Record<string, unknown> | null) ?? null,
  };
}

let consumer: { close: () => Promise<void> } | null = null;

/** Album titles change rarely; a short cache avoids a call per event. */
const albumTitleCache = new Map<string, { title: string; at: number }>();
const CACHE_TTL_MS = 60_000;

async function albumTitle(albumId: string): Promise<string> {
  const cached = albumTitleCache.get(albumId);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.title;
  try {
    const album = await callService<{ title: string }>('album', `/internal/albums/${albumId}`, {
      internal: true,
    });
    albumTitleCache.set(albumId, { title: album.title, at: Date.now() });
    return album.title;
  } catch {
    return 'your album';
  }
}

async function handleEvent(event: GalleryEvent): Promise<void> {
  switch (event.type) {
    case EVENT_CHANNELS.photoProcessed: {
      if (event.payload.status === 'FAILED') {
        await deliver(photoFailedDraft(event, await albumTitle(event.payload.albumId)));
        return;
      }
      await deliverReady(event.payload.ownerId, event.payload.albumId);
      await notifyFollowers(event.payload.ownerId, event.payload.albumId, event.payload.photoId);
      return;
    }
    case EVENT_CHANNELS.albumShared: {
      for (const draft of albumSharedDrafts(event)) await deliver(draft);
      return;
    }
    case EVENT_CHANNELS.commentCreated: {
      await deliver(commentDraft(event));
      return;
    }
    case EVENT_CHANNELS.paymentSucceeded: {
      await deliver(paymentSucceededDraft(event));
      return;
    }
    default:
      return;
  }
}

/**
 * Photos finish one at a time. Instead of one notification per picture, a single
 * unread "photos ready" notification per album is bumped for 15 minutes.
 */
async function deliverReady(ownerId: string, albumId: string): Promise<void> {
  const since = new Date(Date.now() - 15 * 60 * 1000);
  const existing = await prisma.notification.findFirst({
    where: {
      userId: ownerId,
      type: 'photo.ready',
      readAt: null,
      createdAt: { gte: since },
      meta: { path: ['albumId'], equals: albumId },
    },
    orderBy: { createdAt: 'desc' },
  });

  const title = await albumTitle(albumId);

  if (existing) {
    const meta = (existing.meta as Record<string, unknown> | null) ?? {};
    const count = Number(meta.count ?? 1) + 1;
    const draft = photoReadyDraft(ownerId, albumId, title, count);
    await prisma.notification.update({
      where: { id: existing.id },
      data: { title: draft.title, body: draft.body, meta: draft.meta as Prisma.InputJsonValue },
    });
    return;
  }

  await deliver(photoReadyDraft(ownerId, albumId, title, 1));
}

interface FollowerRow {
  userId: string;
  email: string | null;
}

/** Followers are owned by the album component; resolve them through its interface. */
async function albumFollowers(albumId: string): Promise<FollowerRow[]> {
  try {
    const result = await callService<{ followers: FollowerRow[] }>(
      'album',
      `/internal/albums/${albumId}/followers`,
      { internal: true },
    );
    return result.followers ?? [];
  } catch (error) {
    log.warn('album_followers_unavailable', {
      albumId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/** Every follower except the owner gets one in-app notification per READY photo. */
async function notifyFollowers(ownerId: string, albumId: string, photoId: string): Promise<void> {
  const followers = await albumFollowers(albumId);
  if (followers.length === 0) return;
  const title = await albumTitle(albumId);
  for (const follower of followers) {
    if (follower.userId === ownerId) continue;
    await deliver(albumNewPhotoDraft(follower.userId, albumId, title, photoId));
  }
}

async function deliver(draft: NotificationDraft): Promise<void> {
  await prisma.notification.create({
    data: {
      userId: draft.userId,
      email: draft.email,
      type: draft.type,
      title: draft.title,
      body: draft.body,
      meta: draft.meta as Prisma.InputJsonValue,
    },
  });
  log.info('notification_created', { type: draft.type, userId: draft.userId, email: draft.email });

  if (draft.emailMessage) {
    // The in-app row is the durable record. A transient SMTP failure must not
    // fail the job, because the retry would insert a second notification row.
    try {
      await getEmailAdapter().send(draft.emailMessage);
    } catch (error) {
      log.error('email_delivery_failed', {
        to: draft.emailMessage.to,
        subject: draft.emailMessage.subject,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
