import type { Album, Comment, ShareLink } from '@gallery/db';
import type { AlbumDto, CommentDto, PhotoSummaryDto, ShareLinkDto } from '@gallery/contracts';
import { env } from '@gallery/common';

export type ShareState = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export function shareState(link: Pick<ShareLink, 'revoked' | 'expiresAt'>): ShareState {
  if (link.revoked) return 'REVOKED';
  if (link.expiresAt && link.expiresAt.getTime() <= Date.now()) return 'EXPIRED';
  return 'ACTIVE';
}

export function toShareLinkDto(link: ShareLink): ShareLinkDto {
  return {
    id: link.id,
    albumId: link.albumId,
    token: link.token,
    url: `${env.publicWebUrl}/s/${link.token}`,
    qrUrl: `${env.publicUrls.album}/public/share-links/${link.token}/qr.png`,
    expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
    revoked: link.revoked,
    createdAt: link.createdAt.toISOString(),
    state: shareState(link),
  };
}

export function toCommentDto(comment: Comment): CommentDto {
  return {
    id: comment.id,
    albumId: comment.albumId,
    authorId: comment.authorId,
    authorName: comment.authorName,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
  };
}

const EMPTY_SUMMARY = (albumId: string): PhotoSummaryDto => ({
  albumId,
  photoCount: 0,
  totalBytes: 0,
  storageBytes: 0,
  readyCount: 0,
  pendingCount: 0,
  failedCount: 0,
  latest: [],
});

export function toAlbumDto(
  album: Album,
  summary: PhotoSummaryDto | undefined,
  options: { ownerName?: string; shareLinks?: ShareLink[] } = {},
): AlbumDto {
  const photos = summary ?? EMPTY_SUMMARY(album.id);
  // The owner-selected cover wins; otherwise fall back to the newest photo.
  const cover =
    photos.latest.find((photo) => photo.id === album.coverPhotoId) ?? photos.latest[0] ?? null;

  return {
    id: album.id,
    title: album.title,
    description: album.description,
    purpose: album.purpose,
    customPurpose: album.customPurpose,
    visibility: album.visibility,
    ownerId: album.ownerId,
    ownerName: options.ownerName,
    coverPhotoId: cover?.id ?? null,
    coverThumbnailUrl: cover?.thumbnailUrl ?? null,
    photoCount: photos.photoCount,
    shareLinks: options.shareLinks?.map(toShareLinkDto),
    createdAt: album.createdAt.toISOString(),
    updatedAt: album.updatedAt.toISOString(),
  };
}
