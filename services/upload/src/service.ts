import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Express, Request } from 'express';
import multer from 'multer';
import { prisma, type Photo } from '@gallery/db';
import {
  AppError,
  asyncHandler,
  badRequest,
  buildStorageKey,
  callService,
  canAccess,
  canUploadPhotos,
  createService,
  env,
  forbidden,
  getStorage,
  notFound,
  PORTS,
  premiumRequired,
  publishEvent,
  requireAuth,
  requireService,
  type ServiceDefinition,
} from '@gallery/common';
import { EVENT_CHANNELS, type PhotoDto, type PhotoSummaryDto } from '@gallery/contracts';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_FILES_PER_REQUEST,
  MAX_FILE_BYTES,
  processedPhotoSchema,
  summaryQuerySchema,
} from './schemas.js';
import { summarise, toPhotoDto } from './mapping.js';

/**
 * Upload component.
 *
 * Owns photo metadata and the original bytes; it does not decode images itself
 * (that is the worker's job), which keeps the request path fast and lets the
 * processing pipeline scale independently.
 *
 * Provided interface:  POST /albums/:id/photos, GET /files/:key, DELETE /photos/:id,
 *                      /internal/photos, /internal/albums/:id/photos
 * Required interfaces: album component (ownership check + owner tier),
 *                      object storage port, event bus (gallery.photo.uploaded)
 *
 * Plan rule owned here: the Free tier allows up to 500 photos in any one
 * album; adding a batch that would cross 500 requires PREMIUM (HTTP 402
 * PREMIUM_REQUIRED). The whole batch is rejected before any object is stored.
 */
export const definition: ServiceDefinition = {
  name: 'upload',
  port: PORTS.upload,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up', storage: getStorage().driver };
  },
  register(app: Express) {
    const upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES_PER_REQUEST },
      fileFilter: (_req, file, callback) => {
        if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.mimetype)) {
          return callback(
            new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', `Unsupported image type: ${file.mimetype}`),
          );
        }
        return callback(null, true);
      },
    });

    async function assertAlbumOwnership(albumId: string, user: NonNullable<Request['user']>) {
      const album = await callService<{
        id: string;
        ownerId: string;
        title: string;
        ownerTier: 'FREE' | 'PREMIUM';
      }>('album', `/internal/albums/${albumId}`, { internal: true });
      if (!canAccess({ userId: user.sub, role: user.role }, album.ownerId)) {
        throw forbidden('This album belongs to another account');
      }
      return album;
    }

    // ---------------------------------------------------------------------
    // Upload
    // ---------------------------------------------------------------------

    app.post(
      '/albums/:albumId/photos',
      requireAuth('OWNER', 'ADMIN'),
      upload.array('files', MAX_FILES_PER_REQUEST),
      asyncHandler(async (req, res) => {
        const files = (req.files as Express.Multer.File[] | undefined) ?? [];
        if (files.length === 0) throw badRequest('Attach at least one image in the "files" field');

        const album = await assertAlbumOwnership(req.params.albumId, req.user!);

        const existingPhotos = await prisma.photo.count({ where: { albumId: album.id } });
        if (
          !canUploadPhotos(album.ownerTier, existingPhotos, files.length, {
            freeAlbums: env.plans.freeAlbums,
            freePhotosPerAlbum: env.plans.freePhotosPerAlbum,
          })
        ) {
          throw premiumRequired(
            'PHOTO',
            env.plans.freePhotosPerAlbum,
            existingPhotos >= env.plans.freePhotosPerAlbum
              ? `This album already has ${existingPhotos} photos. The Free plan includes up to ${env.plans.freePhotosPerAlbum} photos per album — upgrade to Premium to add more.`
              : `Adding ${files.length} photo${files.length === 1 ? '' : 's'} would take this album past ${env.plans.freePhotosPerAlbum} photos. The Free plan includes up to ${env.plans.freePhotosPerAlbum} photos per album — upgrade to Premium to add more.`,
          );
        }

        const storage = getStorage();
        const created: Photo[] = [];

        for (const file of files) {
          const objectId = randomUUID();
          const storageKey = buildStorageKey('originals', objectId, file.mimetype);

          await storage.put(storageKey, file.buffer, file.mimetype);

          const photo = await prisma.photo.create({
            data: {
              albumId: album.id,
              ownerId: req.user!.sub,
              originalName: path.basename(file.originalname).slice(0, 200),
              mimeType: file.mimetype,
              sizeBytes: file.size,
              storageKey,
              status: 'PENDING',
            },
          });
          created.push(photo);

          await publishEvent(
            {
              type: EVENT_CHANNELS.photoUploaded,
              source: 'upload',
              payload: {
                photoId: photo.id,
                albumId: photo.albumId,
                ownerId: photo.ownerId,
                storageKey: photo.storageKey,
                originalName: photo.originalName,
                mimeType: photo.mimeType,
                sizeBytes: photo.sizeBytes,
              },
            },
            'upload',
          );
        }

        const body: PhotoDto[] = created.map(toPhotoDto);
        res.status(201).json(body);
      }),
    );

    app.delete(
      '/photos/:id',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const photo = await prisma.photo.findUnique({ where: { id: req.params.id } });
        if (!photo) throw notFound('Photo not found');
        if (!canAccess({ userId: req.user!.sub, role: req.user!.role }, photo.ownerId)) {
          throw forbidden('This photo belongs to another account');
        }
        await deleteObjects(photo);
        await prisma.photo.delete({ where: { id: photo.id } });
        res.status(204).send();
      }),
    );

    // ---------------------------------------------------------------------
    // Byte delivery. Keys are unguessable capability URLs, so public share
    // pages can render images without leaking the album structure.
    // ---------------------------------------------------------------------

    app.get(
      '/files/:key(*)',
      asyncHandler(async (req, res) => {
        const key = String(req.params.key ?? '');
        const object = await getStorage().get(key);
        res.setHeader('Content-Type', object.contentType);
        if (object.contentLength) res.setHeader('Content-Length', String(object.contentLength));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (req.query.download === '1') {
          const name = typeof req.query.name === 'string' ? req.query.name : 'download';
          res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/["\\]/g, '')}"`);
        }
        object.stream.pipe(res);
      }),
    );

    // ---------------------------------------------------------------------
    // Internal interface
    // ---------------------------------------------------------------------

    app.get(
      '/internal/albums/:albumId/photos',
      requireService(),
      asyncHandler(async (req, res) => {
        const photos = await prisma.photo.findMany({
          where: { albumId: req.params.albumId },
          orderBy: { createdAt: 'desc' },
        });
        res.json(photos.map(toPhotoDto));
      }),
    );

    app.get(
      '/internal/photos/summary',
      requireService(),
      asyncHandler(async (req, res) => {
        const { albumIds } = summaryQuerySchema.parse(req.query);
        const ids = albumIds.split(',').map((id) => id.trim()).filter(Boolean);
        const photos = await prisma.photo.findMany({
          where: { albumId: { in: ids } },
          orderBy: { createdAt: 'desc' },
          take: 5000,
        });
        const grouped = new Map<string, Photo[]>();
        for (const id of ids) grouped.set(id, []);
        for (const photo of photos) {
          grouped.get(photo.albumId)?.push(photo);
        }
        const body: PhotoSummaryDto[] = ids.map((id) => summarise(id, grouped.get(id) ?? []));
        res.json(body);
      }),
    );

    app.get(
      '/internal/photos/:id',
      requireService(),
      asyncHandler(async (req, res) => {
        const photo = await prisma.photo.findUnique({ where: { id: req.params.id } });
        if (!photo) throw notFound('Photo not found');
        res.json(toPhotoDto(photo));
      }),
    );

    /** Called by the image worker once variants exist (or processing failed). */
    app.patch(
      '/internal/photos/:id',
      requireService(),
      asyncHandler(async (req, res) => {
        const body = processedPhotoSchema.parse(req.body);
        const photo = await prisma.photo.findUnique({ where: { id: req.params.id } });
        if (!photo) throw notFound('Photo not found');

        const updated = await prisma.photo.update({
          where: { id: photo.id },
          data: {
            status: body.status,
            thumbnailKey: body.thumbnailKey ?? null,
            mediumKey: body.mediumKey ?? null,
            width: body.width ?? null,
            height: body.height ?? null,
            variantBytes: body.variantBytes ?? 0,
            error: body.status === 'FAILED' ? body.error ?? 'Processing failed' : null,
            processedAt: new Date(),
          },
        });
        res.json(toPhotoDto(updated));
      }),
    );

    app.delete(
      '/internal/albums/:albumId/photos',
      requireService(),
      asyncHandler(async (req, res) => {
        const photos = await prisma.photo.findMany({ where: { albumId: req.params.albumId } });
        await Promise.all(photos.map((photo) => deleteObjects(photo)));
        const deleted = await prisma.photo.deleteMany({ where: { albumId: req.params.albumId } });
        res.json({ deleted: deleted.count });
      }),
    );

    // ---------------------------------------------------------------------

    async function deleteObjects(photo: Photo): Promise<void> {
      const storage = getStorage();
      const keys = [photo.storageKey, photo.thumbnailKey, photo.mediumKey].filter(
        (key): key is string => Boolean(key),
      );
      await Promise.all(
        keys.map((key) => storage.delete(key).catch(() => undefined)),
      );
    }
  },
};

export function buildApp() {
  return createService(definition).app;
}
