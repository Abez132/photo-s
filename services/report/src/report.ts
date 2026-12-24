import type {
  AlbumPurpose,
  AlbumReportRow,
  GalleryReportDto,
  GalleryEventType,
  PhotoSummaryDto,
  ReportFilter,
} from '@gallery/contracts';

export interface AlbumRef {
  id: string;
  ownerId: string;
  title: string;
  purpose: AlbumPurpose;
  customPurpose: string | null;
}

export interface EventRow {
  albumId: string;
  type: GalleryEventType;
  occurredAt: Date;
}

/**
 * Pure report aggregation: everything the report component knows arrives as
 * arguments, so the numbers can be verified in a unit test without a database,
 * an HTTP call or a browser.
 */
export function buildReport(
  albums: AlbumRef[],
  events: EventRow[],
  summaries: Map<string, PhotoSummaryDto>,
  filter: ReportFilter,
): GalleryReportDto {
  const albumIndex = new Map(albums.map((album) => [album.id, album]));
  const relevantAlbums = albums.filter((album) => {
    if (filter.purpose && filter.purpose !== 'ALL' && album.purpose !== filter.purpose) return false;
    if (filter.albumId && album.id !== filter.albumId) return false;
    return true;
  });
  const relevantIds = new Set(relevantAlbums.map((album) => album.id));

  const from = filter.from ? new Date(`${filter.from}T00:00:00.000Z`) : null;
  const to = filter.to ? new Date(`${filter.to}T23:59:59.999Z`) : null;

  const scopedEvents = events.filter((event) => {
    if (!relevantIds.has(event.albumId)) return false;
    if (from && event.occurredAt < from) return false;
    if (to && event.occurredAt > to) return false;
    return true;
  });

  const perAlbum = new Map<string, { views: number; downloads: number }>();
  for (const album of relevantAlbums) perAlbum.set(album.id, { views: 0, downloads: 0 });
  for (const event of scopedEvents) {
    const bucket = perAlbum.get(event.albumId);
    if (!bucket) continue;
    if (event.type === 'VIEW') bucket.views += 1;
    else bucket.downloads += 1;
  }

  const byAlbum: AlbumReportRow[] = relevantAlbums
    .map((album) => {
      const bucket = perAlbum.get(album.id) ?? { views: 0, downloads: 0 };
      const summary = summaries.get(album.id);
      return {
        albumId: album.id,
        title: album.title,
        purpose: album.purpose,
        customPurpose: album.customPurpose,
        views: bucket.views,
        downloads: bucket.downloads,
        photos: summary?.photoCount ?? 0,
        storageBytes: summary?.storageBytes ?? 0,
      };
    })
    .sort((a, b) => b.views + b.downloads - (a.views + a.downloads));

  type PurposeTotals = {
    purpose: AlbumPurpose;
    customPurpose: string | null;
    views: number;
    downloads: number;
    photos: number;
    storageBytes: number;
  };
  const purposeMap = new Map<string, PurposeTotals>();
  for (const row of byAlbum) {
    // Built-in purposes group together; each distinct custom label gets its own row.
    const key = row.purpose === 'CUSTOM' ? `CUSTOM:${row.customPurpose ?? ''}` : row.purpose;
    const current =
      purposeMap.get(key) ??
      { purpose: row.purpose, customPurpose: row.customPurpose, views: 0, downloads: 0, photos: 0, storageBytes: 0 };
    purposeMap.set(key, {
      ...current,
      views: current.views + row.views,
      downloads: current.downloads + row.downloads,
      photos: current.photos + row.photos,
      storageBytes: current.storageBytes + row.storageBytes,
    });
  }

  const dayMap = new Map<string, { views: number; downloads: number }>();
  for (const event of scopedEvents) {
    const key = event.occurredAt.toISOString().slice(0, 10);
    const current = dayMap.get(key) ?? { views: 0, downloads: 0 };
    if (event.type === 'VIEW') current.views += 1;
    else current.downloads += 1;
    dayMap.set(key, current);
  }

  return {
    generatedAt: new Date().toISOString(),
    filter,
    totals: {
      albums: byAlbum.length,
      photos: byAlbum.reduce((sum, row) => sum + row.photos, 0),
      views: byAlbum.reduce((sum, row) => sum + row.views, 0),
      downloads: byAlbum.reduce((sum, row) => sum + row.downloads, 0),
      storageBytes: byAlbum.reduce((sum, row) => sum + row.storageBytes, 0),
    },
    byAlbum,
    byPurpose: [...purposeMap.values()].sort((a, b) => b.views - a.views),
    byDay: [...dayMap.entries()]
      .map(([day, values]) => ({ day, ...values }))
      .sort((a, b) => a.day.localeCompare(b.day)),
  };
}

/** Human formatting used by the exporters and the UI. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}
