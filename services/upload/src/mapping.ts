import type { Photo } from '@gallery/db';
import type { PhotoDto, PhotoSummaryDto } from '@gallery/contracts';
import { env } from '@gallery/common';

/**
 * Photo DTOs always carry absolute browser URLs. The upload component is the
 * only one that knows where bytes are served from, so it owns this mapping.
 */
export function toPhotoDto(photo: Photo): PhotoDto {
  const base = env.publicUrls.upload;
  return {
    id: photo.id,
    albumId: photo.albumId,
    ownerId: photo.ownerId,
    originalName: photo.originalName,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    width: photo.width,
    height: photo.height,
    status: photo.status,
    error: photo.error,
    thumbnailUrl: photo.thumbnailKey ? `${base}/files/${photo.thumbnailKey}` : null,
    mediumUrl: photo.mediumKey ? `${base}/files/${photo.mediumKey}` : null,
    fileUrl: `${base}/files/${photo.storageKey}`,
    createdAt: photo.createdAt.toISOString(),
    processedAt: photo.processedAt ? photo.processedAt.toISOString() : null,
  };
}

export function summarise(albumId: string, photos: Photo[]): PhotoSummaryDto {
  return {
    albumId,
    photoCount: photos.length,
    totalBytes: photos.reduce((sum, photo) => sum + photo.sizeBytes, 0),
    storageBytes: photos.reduce((sum, photo) => sum + photo.sizeBytes + photo.variantBytes, 0),
    readyCount: photos.filter((photo) => photo.status === 'READY').length,
    pendingCount: photos.filter((photo) => photo.status === 'PENDING').length,
    failedCount: photos.filter((photo) => photo.status === 'FAILED').length,
    latest: photos.slice(0, 4).map((photo) => ({
      id: photo.id,
      thumbnailUrl: photo.thumbnailKey ? `${env.publicUrls.upload}/files/${photo.thumbnailKey}` : null,
    })),
  };
}
