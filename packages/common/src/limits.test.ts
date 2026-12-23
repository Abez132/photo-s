import { describe, expect, it } from 'vitest';
import { canCreateAlbum, canUploadPhotos, remainingPhotoSlots } from './limits.js';

const LIMITS = { freeAlbums: 10, freePhotosPerAlbum: 500 };

describe('canCreateAlbum', () => {
  it('allows a Free user to create up to ten albums', () => {
    expect(canCreateAlbum('FREE', 0, LIMITS)).toBe(true);
    expect(canCreateAlbum('FREE', 9, LIMITS)).toBe(true);
  });

  it('blocks the eleventh album on the Free plan', () => {
    expect(canCreateAlbum('FREE', 10, LIMITS)).toBe(false);
    expect(canCreateAlbum('FREE', 11, LIMITS)).toBe(false);
  });

  it('never caps a Premium user', () => {
    expect(canCreateAlbum('PREMIUM', 10, LIMITS)).toBe(true);
    expect(canCreateAlbum('PREMIUM', 10_000, LIMITS)).toBe(true);
  });
});

describe('canUploadPhotos', () => {
  it('allows a Free user to reach exactly 500 photos in one album', () => {
    expect(canUploadPhotos('FREE', 0, 500, LIMITS)).toBe(true);
    expect(canUploadPhotos('FREE', 499, 1, LIMITS)).toBe(true);
    expect(canUploadPhotos('FREE', 495, 5, LIMITS)).toBe(true);
  });

  it('rejects the whole batch when it would cross 500 photos', () => {
    expect(canUploadPhotos('FREE', 500, 1, LIMITS)).toBe(false);
    expect(canUploadPhotos('FREE', 499, 2, LIMITS)).toBe(false);
    expect(canUploadPhotos('FREE', 0, 501, LIMITS)).toBe(false);
  });

  it('allows a Premium user to exceed 500 photos in one album', () => {
    expect(canUploadPhotos('PREMIUM', 500, 1, LIMITS)).toBe(true);
    expect(canUploadPhotos('PREMIUM', 100_000, 10, LIMITS)).toBe(true);
  });

  it('rejects empty batches even for Premium', () => {
    expect(canUploadPhotos('FREE', 0, 0, LIMITS)).toBe(false);
    expect(canUploadPhotos('PREMIUM', 0, 0, LIMITS)).toBe(false);
  });
});

describe('remainingPhotoSlots', () => {
  it('reports the remaining free slots and never goes below zero', () => {
    expect(remainingPhotoSlots('FREE', 120, LIMITS)).toBe(380);
    expect(remainingPhotoSlots('FREE', 500, LIMITS)).toBe(0);
    expect(remainingPhotoSlots('FREE', 800, LIMITS)).toBe(0);
  });

  it('returns null for Premium (unlimited)', () => {
    expect(remainingPhotoSlots('PREMIUM', 800, LIMITS)).toBeNull();
  });
});
