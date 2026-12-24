import { describe, expect, it } from 'vitest';
import type { PhotoSummaryDto, ReportFilter } from '@gallery/contracts';
import { buildReport, formatBytes, type AlbumRef, type EventRow } from './report.js';

const albums: AlbumRef[] = [
  { id: 'a1', ownerId: 'u1', title: 'Graduation Expo', purpose: 'EXHIBITION', customPurpose: null },
  { id: 'a2', ownerId: 'u1', title: 'Selam & Dawit Wedding', purpose: 'WEDDING', customPurpose: null },
  { id: 'a3', ownerId: 'u2', title: 'Hikers Group', purpose: 'GROUP', customPurpose: null },
];

function summary(albumId: string, photoCount: number, storageBytes: number): PhotoSummaryDto {
  return {
    albumId,
    photoCount,
    totalBytes: storageBytes,
    storageBytes,
    readyCount: photoCount,
    pendingCount: 0,
    failedCount: 0,
    latest: [],
  };
}

const summaries = new Map<string, PhotoSummaryDto>([
  ['a1', summary('a1', 4, 1_000_000)],
  ['a2', summary('a2', 2, 500_000)],
  ['a3', summary('a3', 10, 3_000_000)],
]);

const events: EventRow[] = [
  { albumId: 'a1', type: 'VIEW', occurredAt: new Date('2026-12-01T10:00:00Z') },
  { albumId: 'a1', type: 'VIEW', occurredAt: new Date('2026-12-01T12:00:00Z') },
  { albumId: 'a1', type: 'DOWNLOAD', occurredAt: new Date('2026-12-02T09:00:00Z') },
  { albumId: 'a2', type: 'VIEW', occurredAt: new Date('2026-12-02T15:00:00Z') },
  { albumId: 'a3', type: 'VIEW', occurredAt: new Date('2026-12-03T08:00:00Z') },
  { albumId: 'a3', type: 'DOWNLOAD', occurredAt: new Date('2026-12-03T09:00:00Z') },
  { albumId: 'a3', type: 'DOWNLOAD', occurredAt: new Date('2026-12-03T10:00:00Z') },
];

describe('buildReport', () => {
  it('aggregates totals across every album when no filter is applied', () => {
    const report = buildReport(albums, events, summaries, {});
    expect(report.totals).toEqual({
      albums: 3,
      photos: 16,
      views: 4,
      downloads: 3,
      storageBytes: 4_500_000,
    });
    expect(report.filter).toEqual({});
    expect(Number.isNaN(Date.parse(report.generatedAt))).toBe(false);
  });

  it('sorts albums by total activity and keeps inactive albums at the bottom', () => {
    const quiet: AlbumRef = { id: 'a4', ownerId: 'u2', title: 'Quiet Album', purpose: 'INDIVIDUAL', customPurpose: null };
    const report = buildReport([...albums, quiet], events, summaries, {});
    expect(report.byAlbum.map((row) => row.albumId)).toEqual(['a1', 'a3', 'a2', 'a4']);
    expect(report.byAlbum.find((row) => row.albumId === 'a4')).toMatchObject({
      views: 0,
      downloads: 0,
      photos: 0,
      storageBytes: 0,
    });
  });

  it('filters by purpose and recomputes every aggregate', () => {
    const filter: ReportFilter = { purpose: 'WEDDING' };
    const report = buildReport(albums, events, summaries, filter);
    expect(report.totals).toEqual({
      albums: 1,
      photos: 2,
      views: 1,
      downloads: 0,
      storageBytes: 500_000,
    });
    expect(report.byPurpose).toEqual([
      { purpose: 'WEDDING', customPurpose: null, views: 1, downloads: 0, photos: 2, storageBytes: 500_000 },
    ]);
    expect(report.filter).toEqual(filter);
  });

  it('treats purpose ALL as no purpose filter', () => {
    const report = buildReport(albums, events, summaries, { purpose: 'ALL' });
    expect(report.totals.albums).toBe(3);
  });

  it('filters by album', () => {
    const report = buildReport(albums, events, summaries, { albumId: 'a2' });
    expect(report.byAlbum.map((row) => row.albumId)).toEqual(['a2']);
    expect(report.totals.views).toBe(1);
    expect(report.totals.downloads).toBe(0);
  });

  it('filters by date range with inclusive start and end days (UTC)', () => {
    const report = buildReport(albums, events, summaries, { from: '2026-12-02', to: '2026-12-02' });
    expect(report.totals.views).toBe(1);
    expect(report.totals.downloads).toBe(1);
    expect(report.byDay).toEqual([{ day: '2026-12-02', views: 1, downloads: 1 }]);
    const outside = report.byAlbum.find((row) => row.albumId === 'a3')!;
    expect(outside.views).toBe(0);
    expect(outside.downloads).toBe(0);
  });

  it('counts storage and photos from summaries independently of the date filter', () => {
    const report = buildReport(albums, events, summaries, { from: '2026-12-03', to: '2026-12-03' });
    expect(report.totals.storageBytes).toBe(4_500_000);
    expect(report.totals.photos).toBe(16);
    expect(report.totals.views).toBe(1);
    expect(report.totals.downloads).toBe(2);
  });

  it('builds byDay buckets ordered by day', () => {
    const report = buildReport(albums, events, summaries, {});
    expect(report.byDay).toEqual([
      { day: '2026-12-01', views: 2, downloads: 0 },
      { day: '2026-12-02', views: 1, downloads: 1 },
      { day: '2026-12-03', views: 1, downloads: 2 },
    ]);
  });

  it('groups by purpose and sorts the purpose rows by views', () => {
    const report = buildReport(albums, events, summaries, {});
    expect(report.byPurpose).toEqual([
      { purpose: 'EXHIBITION', customPurpose: null, views: 2, downloads: 1, photos: 4, storageBytes: 1_000_000 },
      { purpose: 'GROUP', customPurpose: null, views: 1, downloads: 2, photos: 10, storageBytes: 3_000_000 },
      { purpose: 'WEDDING', customPurpose: null, views: 1, downloads: 0, photos: 2, storageBytes: 500_000 },
    ]);
  });

  it('gives every CUSTOM label its own purpose row', () => {
    const customAlbums: AlbumRef[] = [
      { id: 'c1', ownerId: 'u1', title: 'Market Day', purpose: 'CUSTOM', customPurpose: 'Market Day' },
      { id: 'c2', ownerId: 'u1', title: 'Recital', purpose: 'CUSTOM', customPurpose: 'Recital' },
      { id: 'c3', ownerId: 'u2', title: 'Unlabelled', purpose: 'CUSTOM', customPurpose: null },
    ];
    const customSummaries = new Map<string, PhotoSummaryDto>([
      ['c1', summary('c1', 1, 100)],
      ['c2', summary('c2', 1, 100)],
      ['c3', summary('c3', 1, 100)],
    ]);
    const customEvents: EventRow[] = [
      { albumId: 'c1', type: 'VIEW', occurredAt: new Date('2026-12-01T10:00:00Z') },
      { albumId: 'c2', type: 'VIEW', occurredAt: new Date('2026-12-02T10:00:00Z') },
    ];
    const report = buildReport(customAlbums, customEvents, customSummaries, {});
    expect(report.byAlbum.map((row) => row.customPurpose)).toEqual(['Market Day', 'Recital', null]);
    expect(report.byPurpose).toEqual([
      { purpose: 'CUSTOM', customPurpose: 'Market Day', views: 1, downloads: 0, photos: 1, storageBytes: 100 },
      { purpose: 'CUSTOM', customPurpose: 'Recital', views: 1, downloads: 0, photos: 1, storageBytes: 100 },
      { purpose: 'CUSTOM', customPurpose: null, views: 0, downloads: 0, photos: 1, storageBytes: 100 },
    ]);
  });

  it('ignores events for albums outside the caller scope', () => {
    const report = buildReport(albums.slice(0, 2), events, summaries, {});
    expect(report.totals.views).toBe(3);
    expect(report.totals.downloads).toBe(1);
    expect(report.byAlbum.map((row) => row.albumId)).toEqual(['a1', 'a2']);
  });

  it('returns an empty but well-formed report when the caller owns nothing', () => {
    const report = buildReport([], events, summaries, {});
    expect(report.totals).toEqual({ albums: 0, photos: 0, views: 0, downloads: 0, storageBytes: 0 });
    expect(report.byAlbum).toEqual([]);
    expect(report.byPurpose).toEqual([]);
    expect(report.byDay).toEqual([]);
  });
});

describe('formatBytes', () => {
  it('formats bytes, kilobytes, megabytes and gigabytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024)).toBe('10 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe('2.5 GB');
  });
});
