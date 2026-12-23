import { describe, expect, it } from 'vitest';
import type { Photo } from '@gallery/db';
import { toPhotoDto, summarise } from './mapping.js';

function photo(overrides: Partial<Photo> = {}): Photo {
  return {
    id: 'p1',
    albumId: 'a1',
    ownerId: 'u1',
    originalName: 'sunset.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 1000,
    storageKey: 'originals/p1.jpg',
    thumbnailKey: null,
    mediumKey: null,
    variantBytes: 0,
    width: null,
    height: null,
    status: 'PENDING',
    error: null,
    processedAt: null,
    createdAt: new Date('2026-12-14T10:00:00Z'),
    ...overrides,
  } as Photo;
}

describe('toPhotoDto', () => {
  it('turns storage keys into absolute upload URLs', () => {
    const dto = toPhotoDto(
      photo({
        status: 'READY',
        thumbnailKey: 'variants/p1/thumb.webp',
        mediumKey: 'variants/p1/medium.webp',
        variantBytes: 500,
        width: 1200,
        height: 800,
        processedAt: new Date('2026-12-14T10:01:00Z'),
      }),
    );

    expect(dto.fileUrl).toBe('http://localhost:4012/files/originals/p1.jpg');
    expect(dto.thumbnailUrl).toBe('http://localhost:4012/files/variants/p1/thumb.webp');
    expect(dto.mediumUrl).toBe('http://localhost:4012/files/variants/p1/medium.webp');
    expect(dto.width).toBe(1200);
    expect(dto.height).toBe(800);
    expect(dto.processedAt).toBe('2026-12-14T10:01:00.000Z');
  });

  it('returns null variant URLs while processing has not produced them', () => {
    const dto = toPhotoDto(photo());
    expect(dto.thumbnailUrl).toBeNull();
    expect(dto.mediumUrl).toBeNull();
    expect(dto.processedAt).toBeNull();
    expect(dto.status).toBe('PENDING');
  });
});

describe('summarise', () => {
  it('totals originals, variants and statuses', () => {
    const photos = [
      photo({ id: 'p1', sizeBytes: 1000, variantBytes: 200, status: 'READY', thumbnailKey: 't1' }),
      photo({ id: 'p2', sizeBytes: 2000, variantBytes: 300, status: 'READY', thumbnailKey: 't2' }),
      photo({ id: 'p3', sizeBytes: 3000, variantBytes: 0, status: 'PENDING' }),
      photo({ id: 'p4', sizeBytes: 4000, variantBytes: 0, status: 'FAILED', error: 'bad' }),
      photo({ id: 'p5', sizeBytes: 5000, variantBytes: 0, status: 'PENDING' }),
    ];

    const summary = summarise('a1', photos);
    expect(summary.albumId).toBe('a1');
    expect(summary.photoCount).toBe(5);
    expect(summary.totalBytes).toBe(15_000);
    expect(summary.storageBytes).toBe(15_500);
    expect(summary.readyCount).toBe(2);
    expect(summary.pendingCount).toBe(2);
    expect(summary.failedCount).toBe(1);
    expect(summary.latest).toHaveLength(4);
    expect(summary.latest[0]).toEqual({ id: 'p1', thumbnailUrl: 'http://localhost:4012/files/t1' });
    expect(summary.latest[2]).toEqual({ id: 'p3', thumbnailUrl: null });
  });

  it('returns zeroes for an album with no photos', () => {
    expect(summarise('empty', [])).toEqual({
      albumId: 'empty',
      photoCount: 0,
      totalBytes: 0,
      storageBytes: 0,
      readyCount: 0,
      pendingCount: 0,
      failedCount: 0,
      latest: [],
    });
  });
});
