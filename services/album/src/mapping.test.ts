import { describe, expect, it } from 'vitest';
import type { Album, ShareLink } from '@gallery/db';
import type { PhotoSummaryDto } from '@gallery/contracts';
import { shareState, toAlbumDto, toShareLinkDto } from './mapping.js';
import { createAlbumSchema, updateAlbumSchema } from './schemas.js';

function album(overrides: Partial<Album> = {}): Album {
  return {
    id: 'a1',
    title: 'Expo',
    description: null,
    purpose: 'EXHIBITION',
    customPurpose: null,
    visibility: 'PRIVATE',
    ownerId: 'u1',
    coverPhotoId: null,
    createdAt: new Date('2026-12-01T08:00:00Z'),
    updatedAt: new Date('2026-12-02T08:00:00Z'),
    ...overrides,
  } as Album;
}

function link(overrides: Partial<ShareLink> = {}): ShareLink {
  return {
    id: 'l1',
    albumId: 'a1',
    token: 'token-1',
    expiresAt: null,
    revoked: false,
    createdById: 'u1',
    createdAt: new Date('2026-12-02T09:00:00Z'),
    ...overrides,
  } as ShareLink;
}

const summary: PhotoSummaryDto = {
  albumId: 'a1',
  photoCount: 3,
  totalBytes: 3000,
  storageBytes: 3600,
  readyCount: 3,
  pendingCount: 0,
  failedCount: 0,
  latest: [
    { id: 'p3', thumbnailUrl: 'thumb-3' },
    { id: 'p2', thumbnailUrl: 'thumb-2' },
    { id: 'p1', thumbnailUrl: 'thumb-1' },
  ],
};

describe('shareState', () => {
  it('is ACTIVE when the link has no expiry and is not revoked', () => {
    expect(shareState(link())).toBe('ACTIVE');
    expect(shareState(link({ expiresAt: new Date(Date.now() + 60_000) }))).toBe('ACTIVE');
  });

  it('is EXPIRED once the expiry time is in the past', () => {
    expect(shareState(link({ expiresAt: new Date(Date.now() - 60_000) }))).toBe('EXPIRED');
  });

  it('is REVOKED regardless of expiry', () => {
    expect(shareState(link({ revoked: true }))).toBe('REVOKED');
    expect(shareState(link({ revoked: true, expiresAt: new Date(Date.now() - 60_000) }))).toBe('REVOKED');
  });
});

describe('toShareLinkDto', () => {
  it('builds the public page URL, QR URL and ISO timestamps', () => {
    const dto = toShareLinkDto(link({ expiresAt: new Date('2099-12-20T10:00:00.000Z') }));
    expect(dto.url).toBe('http://localhost:3000/s/token-1');
    expect(dto.qrUrl).toBe('http://localhost:4011/public/share-links/token-1/qr.png');
    expect(dto.expiresAt).toBe('2099-12-20T10:00:00.000Z');
    expect(dto.createdAt).toBe('2026-12-02T09:00:00.000Z');
    expect(dto.state).toBe('ACTIVE');
  });
});

describe('toAlbumDto', () => {
  it('prefers the owner-selected cover photo', () => {
    const dto = toAlbumDto(album({ coverPhotoId: 'p2' }), summary);
    expect(dto.coverPhotoId).toBe('p2');
    expect(dto.coverThumbnailUrl).toBe('thumb-2');
    expect(dto.photoCount).toBe(3);
    expect(dto.ownerName).toBeUndefined();
    expect(dto.shareLinks).toBeUndefined();
  });

  it('falls back to the newest photo when no cover is set', () => {
    const dto = toAlbumDto(album(), summary);
    expect(dto.coverPhotoId).toBe('p3');
    expect(dto.coverThumbnailUrl).toBe('thumb-3');
  });

  it('falls back to the first photo when the stored cover was deleted', () => {
    const dto = toAlbumDto(album({ coverPhotoId: 'gone' }), summary);
    expect(dto.coverPhotoId).toBe('p3');
  });

  it('returns an empty summary for an album with no photos', () => {
    const dto = toAlbumDto(album(), undefined, { ownerName: 'Meron' });
    expect(dto.coverPhotoId).toBeNull();
    expect(dto.coverThumbnailUrl).toBeNull();
    expect(dto.photoCount).toBe(0);
    expect(dto.ownerName).toBe('Meron');
  });

  it('maps embedded share links', () => {
    const dto = toAlbumDto(album(), summary, { shareLinks: [link(), link({ id: 'l2', revoked: true })] });
    expect(dto.shareLinks).toHaveLength(2);
    expect(dto.shareLinks![0]!.state).toBe('ACTIVE');
    expect(dto.shareLinks![1]!.state).toBe('REVOKED');
  });

  it('exposes the custom label only for CUSTOM albums', () => {
    const custom = toAlbumDto(album({ purpose: 'CUSTOM', customPurpose: 'Graduation Ceremony' }), summary);
    expect(custom.purpose).toBe('CUSTOM');
    expect(custom.customPurpose).toBe('Graduation Ceremony');

    const builtIn = toAlbumDto(album(), summary);
    expect(builtIn.customPurpose).toBeNull();
  });
});

describe('album custom purpose validation', () => {
  it('requires a trimmed custom label when the purpose is CUSTOM', () => {
    const parsed = createAlbumSchema.parse({
      title: 'Custom album',
      purpose: 'CUSTOM',
      customPurpose: '  Graduation Ceremony ',
    });
    expect(parsed.purpose).toBe('CUSTOM');
    expect(parsed.customPurpose).toBe('Graduation Ceremony');
  });

  it('rejects CUSTOM without a label, short or overlong labels, and labels on built-in purposes', () => {
    expect(createAlbumSchema.safeParse({ title: 'No label', purpose: 'CUSTOM' }).success).toBe(false);
    expect(createAlbumSchema.safeParse({ title: 'Too short', purpose: 'CUSTOM', customPurpose: 'x' }).success).toBe(false);
    expect(
      createAlbumSchema.safeParse({ title: 'Too long', purpose: 'CUSTOM', customPurpose: 'x'.repeat(41) }).success,
    ).toBe(false);
    expect(createAlbumSchema.safeParse({ title: 'Mismatch', purpose: 'GROUP', customPurpose: 'Label' }).success).toBe(false);
    expect(createAlbumSchema.parse({ title: 'Plain album', purpose: 'GROUP' }).customPurpose).toBeUndefined();
  });

  it('keeps a custom label valid across updates and clears it when switching to a built-in purpose', () => {
    expect(updateAlbumSchema.parse({ purpose: 'CUSTOM', customPurpose: ' Graduation ' }).customPurpose).toBe('Graduation');
    expect(updateAlbumSchema.safeParse({ purpose: 'CUSTOM', customPurpose: null }).success).toBe(false);
    expect(updateAlbumSchema.parse({ customPurpose: null }).customPurpose).toBeNull();
  });
});
