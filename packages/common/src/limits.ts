import type { Tier } from '@gallery/contracts';

export interface FreeLimits {
  freeAlbums: number;
  freePhotosPerAlbum: number;
}

/**
 * Plan rules shared by the album and upload components:
 * - FREE: at most `freeAlbums` albums and at most `freePhotosPerAlbum` photos
 *   in any one album.
 * - PREMIUM: no album or per-album photo cap.
 */
export function canCreateAlbum(tier: Tier, ownedAlbums: number, limits: FreeLimits): boolean {
  return tier === 'PREMIUM' || ownedAlbums < limits.freeAlbums;
}

export function canUploadPhotos(
  tier: Tier,
  existingPhotos: number,
  incomingPhotos: number,
  limits: FreeLimits,
): boolean {
  if (incomingPhotos <= 0) return false;
  return tier === 'PREMIUM' || existingPhotos + incomingPhotos <= limits.freePhotosPerAlbum;
}

/** Photos still available in one album; null means unlimited (Premium). */
export function remainingPhotoSlots(
  tier: Tier,
  existingPhotos: number,
  limits: FreeLimits,
): number | null {
  if (tier === 'PREMIUM') return null;
  return Math.max(0, limits.freePhotosPerAlbum - existingPhotos);
}
