import { randomBytes } from 'node:crypto';
import type { Express, Request } from 'express';
import QRCode from 'qrcode';
import { prisma, type Album } from '@gallery/db';
import {
  asyncHandler,
  badRequest,
  callService,
  canAccess,
  canCreateAlbum,
  createLogger,
  createService,
  env,
  forbidden,
  gone,
  notFound,
  optionalAuth,
  PORTS,
  premiumRequired,
  publishEvent,
  requireAuth,
  requireService,
  type ServiceDefinition,
} from '@gallery/common';
import {
  EVENT_CHANNELS,
  type AlbumDetailDto,
  type AlbumDto,
  type AlbumUsageDto,
  type CommentDto,
  type FollowedAlbumDto,
  type FollowStateDto,
  type PhotoDto,
  type PhotoSummaryDto,
  type PublicUser,
  type PublicAlbumDto,
  type SharedAlbumDto,
} from '@gallery/contracts';
import {
  createAlbumSchema,
  createCommentSchema,
  createShareLinkSchema,
  listAlbumsQuerySchema,
  setCoverSchema,
  updateAlbumSchema,
} from './schemas.js';
import { shareState, toAlbumDto, toCommentDto, toShareLinkDto } from './mapping.js';

const log = createLogger('album');

/**
 * Album and Sharing component.
 *
 * Owns albums, share links, comments and album follows.
 *
 * Provided interface:  /albums, /albums/:id/follow, /albums/following,
 *                      /albums/usage, /share-links, /public/share-links,
 *                      /internal/albums
 * Required interfaces: upload component  (/internal/photos/summary,
 *                                        /internal/albums/:id/photos,
 *                                        DELETE /internal/albums/:id/photos)
 *                      auth component    (/internal/users, /internal/users/:id)
 *                      event bus         (gallery.album.shared,
 *                                         gallery.comment.created)
 *
 * Plan rule owned here: the Free tier allows 10 albums per owner; creating an
 * 11th album requires PREMIUM (HTTP 402 PREMIUM_REQUIRED). Photo-count limits
 * are enforced by the upload component, using the owner tier exposed by
 * `/internal/albums/:id`.
 *
 * Composition: hierarchical for reads (this component orchestrates calls to
 * upload and auth) and event-driven for side effects (sharing and comments are
 * announced as events; it never calls the notification component directly).
 */
export const definition: ServiceDefinition = {
  name: 'album',
  port: PORTS.album,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up', upload: env.services.upload };
  },
  register(app: Express) {
    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    async function loadAlbum(id: string): Promise<Album> {
      const album = await prisma.album.findUnique({ where: { id } });
      if (!album) throw notFound('Album not found');
      return album;
    }

    async function loadAlbumFor(
      id: string,
      user: NonNullable<Request['user']>,
      mode: 'read' | 'write',
    ): Promise<Album> {
      const album = await loadAlbum(id);
      if (!canAccess({ userId: user.sub, role: user.role }, album.ownerId)) {
        throw forbidden(
          mode === 'read' ? 'This album belongs to another account' : 'Only the owner can change this album',
        );
      }
      return album;
    }

    async function photoSummaries(
      albumIds: string[],
      required: boolean,
    ): Promise<Map<string, PhotoSummaryDto>> {
      if (albumIds.length === 0) return new Map();
      try {
        const summaries = await callService<PhotoSummaryDto[]>('upload', '/internal/photos/summary', {
          internal: true,
          query: { albumIds: albumIds.join(',') },
        });
        return new Map(summaries.map((summary) => [summary.albumId, summary]));
      } catch (error) {
        if (required) throw error;
        log.warn('photo_summary_unavailable', {
          error: error instanceof Error ? error.message : String(error),
        });
        return new Map();
      }
    }

    async function photosOf(albumId: string): Promise<PhotoDto[]> {
      return callService<PhotoDto[]>('upload', `/internal/albums/${albumId}/photos`, {
        internal: true,
      });
    }

    async function ownerNames(ownerIds: string[]): Promise<Map<string, string>> {
      const unique = [...new Set(ownerIds)];
      if (unique.length === 0) return new Map();
      try {
        const users = await callService<PublicUser[]>('auth', '/internal/users', {
          internal: true,
          query: { ids: unique.join(',') },
        });
        return new Map(users.map((user) => [user.id, user.name]));
      } catch {
        return new Map();
      }
    }

    /**
     * The notification component needs the owner address to send an e-mail.
     * Auth is the only owner of users, so the album asks its user-directory
     * interface instead of reading the User table. A failure does not block the
     * comment; the in-app notification still has the owner id.
     */
    async function ownerEmail(ownerId: string): Promise<string | null> {
      try {
        const user = await callService<PublicUser>('auth', `/internal/users/${ownerId}`, {
          internal: true,
        });
        return user.email;
      } catch {
        return null;
      }
    }

    async function userById(userId: string): Promise<PublicUser | null> {
      try {
        return await callService<PublicUser>('auth', `/internal/users/${userId}`, {
          internal: true,
        });
      } catch {
        return null;
      }
    }

    async function followState(albumId: string, userId: string): Promise<FollowStateDto> {
      const [follow, followers] = await Promise.all([
        prisma.albumFollow.findUnique({ where: { albumId_userId: { albumId, userId } } }),
        prisma.albumFollow.count({ where: { albumId } }),
      ]);
      return { albumId, following: Boolean(follow), followers };
    }

    /** Resolves an unexpired, non-revoked share token or fails with 404/410. */
    async function resolveShare(token: string) {
      const link = await prisma.shareLink.findUnique({ where: { token } });
      if (!link) throw notFound('Share link not found');
      const state = shareState(link);
      if (state === 'REVOKED') throw gone('This share link has been withdrawn');
      if (state === 'EXPIRED') throw gone('This share link has expired');
      const album = await loadAlbum(link.albumId);
      return { link, album };
    }

    async function loadAlbumBundle(album: Album) {
      const [photos, comments, names] = await Promise.all([
        photosOf(album.id),
        prisma.comment.findMany({ where: { albumId: album.id }, orderBy: { createdAt: 'desc' }, take: 100 }),
        ownerNames([album.ownerId]),
      ]);
      const summary: PhotoSummaryDto = {
        albumId: album.id,
        photoCount: photos.length,
        totalBytes: photos.reduce((sum, photo) => sum + photo.sizeBytes, 0),
        storageBytes: photos.reduce((sum, photo) => sum + photo.sizeBytes, 0),
        readyCount: photos.filter((photo) => photo.status === 'READY').length,
        pendingCount: photos.filter((photo) => photo.status === 'PENDING').length,
        failedCount: photos.filter((photo) => photo.status === 'FAILED').length,
        latest: photos.slice(0, 4).map((photo) => ({ id: photo.id, thumbnailUrl: photo.thumbnailUrl })),
      };
      return {
        album: toAlbumDto(album, summary, { ownerName: names.get(album.ownerId) }),
        photos,
        comments: comments.map(toCommentDto),
      };
    }

    async function buildSharedAlbum(
      album: Album,
      link: { token: string; expiresAt: Date | null },
    ): Promise<SharedAlbumDto> {
      const bundle = await loadAlbumBundle(album);
      return {
        ...bundle,
        share: {
          token: link.token,
          expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
          qrUrl: `${env.publicUrls.album}/public/share-links/${link.token}/qr.png`,
        },
      };
    }

    function shareUrl(token: string): string {
      return `${env.publicWebUrl}/s/${token}`;
    }

    // ---------------------------------------------------------------------
    // Albums (authenticated)
    // ---------------------------------------------------------------------

    app.get(
      '/albums',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const query = listAlbumsQuerySchema.parse(req.query);
        const where = {
          ...(req.user!.role === 'ADMIN' ? {} : { ownerId: req.user!.sub }),
          ...(query.purpose ? { purpose: query.purpose } : {}),
          ...(query.visibility ? { visibility: query.visibility } : {}),
          ...(query.q ? { title: { contains: query.q, mode: 'insensitive' as const } } : {}),
        };

        const albums = await prisma.album.findMany({
          where,
          orderBy: { updatedAt: 'desc' },
          take: query.limit ?? 60,
        });

        const [summaries, names] = await Promise.all([
          photoSummaries(albums.map((album) => album.id), false),
          ownerNames(albums.map((album) => album.ownerId)),
        ]);

        const body: AlbumDto[] = albums.map((album) =>
          toAlbumDto(album, summaries.get(album.id), { ownerName: names.get(album.ownerId) }),
        );
        res.json(body);
      }),
    );

    app.post(
      '/albums',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const body = createAlbumSchema.parse(req.body);
        const owner = await callService<PublicUser>('auth', `/internal/users/${req.user!.sub}`, {
          internal: true,
        });
        if (!canCreateAlbum(owner.tier, await prisma.album.count({ where: { ownerId: req.user!.sub } }), {
          freeAlbums: env.plans.freeAlbums,
          freePhotosPerAlbum: env.plans.freePhotosPerAlbum,
        })) {
          throw premiumRequired('ALBUM', env.plans.freeAlbums);
        }
        const album = await prisma.album.create({
          data: {
            title: body.title,
            description: body.description ?? null,
            purpose: body.purpose,
            customPurpose: body.purpose === 'CUSTOM' ? (body.customPurpose ?? null) : null,
            visibility: body.visibility ?? 'PRIVATE',
            ownerId: req.user!.sub,
          },
        });
        res.status(201).json(toAlbumDto(album, undefined));
      }),
    );

    // ---------------------------------------------------------------------
    // Following and usage (authenticated). Declared before `/albums/:id` so
    // the literal paths are never captured as an album id.
    // ---------------------------------------------------------------------

    app.get(
      '/albums/following',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const follows = await prisma.albumFollow.findMany({
          where: { userId: req.user!.sub },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
        if (follows.length === 0) return res.json([] as FollowedAlbumDto[]);
        const albums = await prisma.album.findMany({
          where: { id: { in: follows.map((follow) => follow.albumId) } },
        });
        const byId = new Map(albums.map((album) => [album.id, album]));
        const ordered = follows
          .map((follow) => ({ follow, album: byId.get(follow.albumId) }))
          .filter((entry): entry is { follow: (typeof follows)[number]; album: Album } => Boolean(entry.album));

        const [summaries, names] = await Promise.all([
          photoSummaries(ordered.map((entry) => entry.album.id), false),
          ownerNames(ordered.map((entry) => entry.album.ownerId)),
        ]);

        const body: FollowedAlbumDto[] = ordered.map(({ follow, album }) => {
          const viewVia: FollowedAlbumDto['viewVia'] =
            album.visibility === 'PUBLIC' ? 'PUBLIC' : follow.shareToken ? 'INVITE' : 'NONE';
          const viewUrl =
            viewVia === 'PUBLIC'
              ? `${env.publicWebUrl}/albums/${album.id}`
              : viewVia === 'INVITE' && follow.shareToken
                ? shareUrl(follow.shareToken)
                : null;
          return {
            ...toAlbumDto(album, summaries.get(album.id), { ownerName: names.get(album.ownerId) }),
            followingSince: follow.createdAt.toISOString(),
            viewUrl,
            viewVia,
          };
        });
        res.json(body);
      }),
    );

    app.get(
      '/albums/usage',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const albums = await prisma.album.findMany({
          where: { ownerId: req.user!.sub },
          select: { id: true, title: true },
        });
        const summaries = await photoSummaries(albums.map((album) => album.id), false);
        let photoTotal = 0;
        let largestAlbumPhotos = 0;
        let largestAlbumTitle: string | null = null;
        for (const album of albums) {
          const count = summaries.get(album.id)?.photoCount ?? 0;
          photoTotal += count;
          if (count > largestAlbumPhotos) {
            largestAlbumPhotos = count;
            largestAlbumTitle = album.title;
          }
        }
        const body: AlbumUsageDto = {
          albums: albums.length,
          photoTotal,
          largestAlbumPhotos,
          largestAlbumTitle,
        };
        res.json(body);
      }),
    );

    app.get(
      '/albums/:id/follow',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbum(req.params.id);
        res.json(await followState(album.id, req.user!.sub));
      }),
    );

    app.post(
      '/albums/:id/follow',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbum(req.params.id);
        if (album.ownerId === req.user!.sub) {
          throw badRequest('You own this album, so you already receive its updates');
        }
        if (album.visibility !== 'PUBLIC') {
          throw forbidden('This album is private. Follow it through the invitation link you received.');
        }
        const existing = await prisma.albumFollow.findUnique({
          where: { albumId_userId: { albumId: album.id, userId: req.user!.sub } },
        });
        if (!existing) {
          await prisma.albumFollow.create({ data: { albumId: album.id, userId: req.user!.sub } });
        }
        res.status(201).json({ ...(await followState(album.id, req.user!.sub)), following: true });
      }),
    );

    app.delete(
      '/albums/:id/follow',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbum(req.params.id);
        await prisma.albumFollow.deleteMany({
          where: { albumId: album.id, userId: req.user!.sub },
        });
        res.status(204).send();
      }),
    );

    app.get(
      '/albums/:id',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'read');
        const [photos, comments, links, names] = await Promise.all([
          photosOf(album.id),
          prisma.comment.findMany({ where: { albumId: album.id }, orderBy: { createdAt: 'desc' } }),
          prisma.shareLink.findMany({ where: { albumId: album.id }, orderBy: { createdAt: 'desc' } }),
          ownerNames([album.ownerId]),
        ]);

        const summary: PhotoSummaryDto = {
          albumId: album.id,
          photoCount: photos.length,
          totalBytes: photos.reduce((sum, photo) => sum + photo.sizeBytes, 0),
          storageBytes: photos.reduce((sum, photo) => sum + photo.sizeBytes, 0),
          readyCount: photos.filter((photo) => photo.status === 'READY').length,
          pendingCount: photos.filter((photo) => photo.status === 'PENDING').length,
          failedCount: photos.filter((photo) => photo.status === 'FAILED').length,
          latest: photos.slice(0, 4).map((photo) => ({ id: photo.id, thumbnailUrl: photo.thumbnailUrl })),
        };

        const detail: AlbumDetailDto = {
          ...toAlbumDto(album, summary, {
            ownerName: names.get(album.ownerId),
            shareLinks: links,
          }),
          photos,
          comments: comments.map(toCommentDto),
        };
        res.json(detail);
      }),
    );

    app.patch(
      '/albums/:id',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'write');
        const body = updateAlbumSchema.parse(req.body);
        const nextPurpose = body.purpose ?? album.purpose;
        let nextCustomPurpose: string | null;
        if (nextPurpose === 'CUSTOM') {
          const candidate = body.customPurpose === undefined ? album.customPurpose : body.customPurpose;
          if (!candidate) throw badRequest('Custom purpose is required when purpose is CUSTOM');
          nextCustomPurpose = candidate;
        } else {
          if (body.purpose === undefined && body.customPurpose) {
            throw badRequest('Custom purpose is only allowed when purpose is CUSTOM');
          }
          nextCustomPurpose = null;
        }
        const updated = await prisma.album.update({
          where: { id: album.id },
          data: {
            ...(body.title === undefined ? {} : { title: body.title }),
            ...(body.description === undefined ? {} : { description: body.description }),
            ...(body.purpose === undefined ? {} : { purpose: body.purpose }),
            customPurpose: nextCustomPurpose,
            ...(body.visibility === undefined ? {} : { visibility: body.visibility }),
          },
        });
        const summaries = await photoSummaries([updated.id], false);
        res.json(toAlbumDto(updated, summaries.get(updated.id)));
      }),
    );

    app.patch(
      '/albums/:id/cover',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'write');
        const body = setCoverSchema.parse(req.body);
        if (body.photoId) {
          const photos = await photosOf(album.id);
          if (!photos.some((photo) => photo.id === body.photoId)) {
            throw badRequest('That photo is not part of this album');
          }
        }
        const updated = await prisma.album.update({
          where: { id: album.id },
          data: { coverPhotoId: body.photoId },
        });
        const summaries = await photoSummaries([updated.id], false);
        res.json(toAlbumDto(updated, summaries.get(updated.id)));
      }),
    );

    app.delete(
      '/albums/:id',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'write');
        // Photos and objects belong to the upload component: ask it to purge.
        try {
          await callService('upload', `/internal/albums/${album.id}/photos`, {
            method: 'DELETE',
            internal: true,
          });
        } catch (error) {
          log.warn('photo_purge_failed', {
            albumId: album.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
        await prisma.album.delete({ where: { id: album.id } });
        res.status(204).send();
      }),
    );

    // ---------------------------------------------------------------------
    // Sharing
    // ---------------------------------------------------------------------

    app.post(
      '/albums/:id/share-links',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'write');
        const body = createShareLinkSchema.parse(req.body);

        const link = await prisma.shareLink.create({
          data: {
            albumId: album.id,
            token: randomBytes(16).toString('base64url'),
            expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
            createdById: req.user!.sub,
          },
        });

        const owner =
          req.user!.role === 'OWNER'
            ? { email: req.user!.email }
            : await callService<PublicUser>('auth', `/internal/users/${album.ownerId}`, {
                internal: true,
              }).catch(() => ({ email: null as string | null }));

        await publishEvent(
          {
            type: EVENT_CHANNELS.albumShared,
            source: 'album',
            payload: {
              albumId: album.id,
              albumTitle: album.title,
              ownerId: album.ownerId,
              ownerEmail: owner?.email ?? null,
              recipientEmail: body.recipientEmail ?? null,
              shareUrl: shareUrl(link.token),
              expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
            },
          },
          'album',
        );

        res.status(201).json(toShareLinkDto(link));
      }),
    );

    app.get(
      '/albums/:id/share-links',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'read');
        const links = await prisma.shareLink.findMany({
          where: { albumId: album.id },
          orderBy: { createdAt: 'desc' },
        });
        res.json(links.map(toShareLinkDto));
      }),
    );

    app.delete(
      '/share-links/:id',
      requireAuth('OWNER', 'ADMIN'),
      asyncHandler(async (req, res) => {
        const link = await prisma.shareLink.findUnique({ where: { id: req.params.id } });
        if (!link) throw notFound('Share link not found');
        await loadAlbumFor(link.albumId, req.user!, 'write');
        const revoked = await prisma.shareLink.update({
          where: { id: link.id },
          data: { revoked: true },
        });
        res.json(toShareLinkDto(revoked));
      }),
    );

    // ---------------------------------------------------------------------
    // Public interface (share links). Never requires a login.
    // ---------------------------------------------------------------------

    app.get(
      '/public/albums',
      asyncHandler(async (_req, res) => {
        const albums = await prisma.album.findMany({
          where: { visibility: 'PUBLIC' },
          orderBy: { updatedAt: 'desc' },
          take: 12,
        });
        const [summaries, names] = await Promise.all([
          photoSummaries(albums.map((album) => album.id), false),
          ownerNames(albums.map((album) => album.ownerId)),
        ]);
        res.json(
          albums.map((album) =>
            toAlbumDto(album, summaries.get(album.id), { ownerName: names.get(album.ownerId) }),
          ),
        );
      }),
    );

    app.get(
      '/public/albums/:id',
      asyncHandler(async (req, res) => {
        const album = await loadAlbum(req.params.id);
        if (album.visibility !== 'PUBLIC') {
          throw forbidden('This album is private. Ask the owner for a share link.');
        }
        const bundle = await loadAlbumBundle(album);
        const body: PublicAlbumDto = bundle;
        res.json(body);
      }),
    );

    app.get(
      '/public/share-links/:token',
      asyncHandler(async (req, res) => {
        const { album, link } = await resolveShare(req.params.token);
        res.json(await buildSharedAlbum(album, link));
      }),
    );

    /** Follow a shared album (public or private) through its invitation link. */
    app.post(
      '/public/share-links/:token/follow',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const { album, link } = await resolveShare(req.params.token);
        if (album.ownerId === req.user!.sub) {
          throw badRequest('You own this album, so you already receive its updates');
        }
        await prisma.albumFollow.upsert({
          where: { albumId_userId: { albumId: album.id, userId: req.user!.sub } },
          create: { albumId: album.id, userId: req.user!.sub, shareToken: link.token },
          update: { shareToken: link.token },
        });
        res.status(201).json({ ...(await followState(album.id, req.user!.sub)), following: true });
      }),
    );

    app.get(
      '/public/share-links/:token/qr.png',
      asyncHandler(async (req, res) => {
        const { link } = await resolveShare(req.params.token);
        const png = await QRCode.toBuffer(shareUrl(link.token), {
          type: 'png',
          width: 384,
          margin: 1,
          color: { dark: '#171321ff', light: '#ffffffff' },
        });
        res.type('png').setHeader('Cache-Control', 'public, max-age=300').send(png);
      }),
    );

    app.post(
      '/public/share-links/:token/comments',
      asyncHandler(async (req, res) => {
        const { album, link } = await resolveShare(req.params.token);
        const body = createCommentSchema.parse(req.body);
        const comment = await prisma.comment.create({
          data: {
            albumId: album.id,
            authorId: null,
            authorName: body.authorName?.trim() || 'Guest',
            body: body.body,
          },
        });
        await publishEvent(
          {
            type: EVENT_CHANNELS.commentCreated,
            source: 'album',
            payload: {
              commentId: comment.id,
              albumId: album.id,
              albumTitle: album.title,
              ownerId: album.ownerId,
              ownerEmail: await ownerEmail(album.ownerId),
              authorName: comment.authorName,
              body: comment.body,
            },
          },
          'album',
        );
        res.status(201).json({ comment: toCommentDto(comment), share: { token: link.token } });
      }),
    );

    // ---------------------------------------------------------------------
    // Comments (authenticated)
    // ---------------------------------------------------------------------

    app.get(
      '/albums/:id/comments',
      optionalAuth(),
      asyncHandler(async (req, res) => {
        const comments = await prisma.comment.findMany({
          where: { albumId: req.params.id },
          orderBy: { createdAt: 'desc' },
          take: 200,
        });
        const body: CommentDto[] = comments.map(toCommentDto);
        res.json(body);
      }),
    );

    app.post(
      '/albums/:id/comments',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbumFor(req.params.id, req.user!, 'read');
        const body = createCommentSchema.parse(req.body);
        const comment = await prisma.comment.create({
          data: {
            albumId: album.id,
            authorId: req.user!.sub,
            authorName: req.user!.name,
            body: body.body,
          },
        });
        await publishEvent(
          {
            type: EVENT_CHANNELS.commentCreated,
            source: 'album',
            payload: {
              commentId: comment.id,
              albumId: album.id,
              albumTitle: album.title,
              ownerId: album.ownerId,
              ownerEmail: await ownerEmail(album.ownerId),
              authorName: comment.authorName,
              body: comment.body,
            },
          },
          'album',
        );
        res.status(201).json(toCommentDto(comment));
      }),
    );

    // ---------------------------------------------------------------------
    // Internal interface (other components only)
    // ---------------------------------------------------------------------

    app.get(
      '/internal/albums/ownership',
      requireService(),
      asyncHandler(async (req, res) => {
        const ids = String(req.query.ids ?? '')
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean);
        const albums = await prisma.album.findMany({
          where: ids.length > 0 ? { id: { in: ids } } : {},
          select: {
            id: true,
            ownerId: true,
            title: true,
            purpose: true,
            customPurpose: true,
            visibility: true,
          },
        });
        res.json(albums);
      }),
    );

    app.get(
      '/internal/albums/:id',
      requireService(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbum(req.params.id);
        // Upload enforces the per-album photo limit against the owner's tier.
        const owner = await userById(album.ownerId);
        res.json({
          id: album.id,
          ownerId: album.ownerId,
          title: album.title,
          purpose: album.purpose,
          customPurpose: album.customPurpose,
          visibility: album.visibility,
          ownerTier: owner?.tier ?? 'FREE',
        });
      }),
    );

    /**
     * Followers of an album, with e-mail addresses resolved through the auth
     * user directory. Used by the notification component when a photo is ready.
     */
    app.get(
      '/internal/albums/:id/followers',
      requireService(),
      asyncHandler(async (req, res) => {
        const album = await loadAlbum(req.params.id);
        const follows = await prisma.albumFollow.findMany({
          where: { albumId: album.id },
          select: { userId: true },
        });
        if (follows.length === 0) return res.json({ followers: [] });
        let users: PublicUser[] = [];
        try {
          users = await callService<PublicUser[]>('auth', '/internal/users', {
            internal: true,
            query: { ids: follows.map((follow) => follow.userId).join(',') },
          });
        } catch (error) {
          log.warn('follower_directory_unavailable', {
            albumId: album.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
        const emailById = new Map(users.map((user) => [user.id, user.email]));
        res.json({
          followers: follows.map((follow) => ({
            userId: follow.userId,
            email: emailById.get(follow.userId) ?? null,
          })),
        });
      }),
    );
  },
};

export function buildApp() {
  return createService(definition).app;
}
