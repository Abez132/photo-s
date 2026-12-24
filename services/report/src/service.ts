import type { Express, Request } from 'express';
import { prisma } from '@gallery/db';
import {
  asyncHandler,
  badRequest,
  callService,
  createService,
  notFound,
  optionalAuth,
  PORTS,
  requireAuth,
  type ServiceDefinition,
} from '@gallery/common';
import type { GalleryReportDto, PhotoSummaryDto, ReportFilter } from '@gallery/contracts';
import { buildReport, type AlbumRef, type EventRow } from './report.js';
import { renderPdf, renderXlsx } from './export.js';
import { exportQuerySchema, galleryEventSchema, reportFilterSchema } from './schemas.js';

/**
 * Report management component.
 *
 * Owns the activity log (views/downloads) and produces the gallery report with
 * filters plus PDF/Excel exports. It never reads the album or photo tables
 * directly: album metadata comes from the album component and photo/storage
 * numbers from the upload component.
 *
 * Provided interface:  POST /events, GET /reports/gallery,
 *                      GET /reports/gallery/export
 * Required interfaces: album component (/internal/albums/ownership),
 *                      upload component (/internal/photos/summary)
 */
export const definition: ServiceDefinition = {
  name: 'report',
  port: PORTS.report,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up' };
  },
  register(app: Express) {
    async function ownedAlbums(user: NonNullable<Request['user']>): Promise<AlbumRef[]> {
      const albums = await callService<AlbumRef[]>('album', '/internal/albums/ownership', {
        internal: true,
      });
      return user.role === 'ADMIN' ? albums : albums.filter((album) => album.ownerId === user.sub);
    }

    async function collectData(user: NonNullable<Request['user']>, filter: ReportFilter) {
      const albums = await ownedAlbums(user);
      const ids = albums.map((album) => album.id);
      if (ids.length === 0) {
        return { report: buildReport([], [], new Map(), filter) };
      }

      const [events, summaries] = await Promise.all([
        prisma.galleryEvent.findMany({
          where: { albumId: { in: ids } },
          select: { albumId: true, type: true, occurredAt: true },
          orderBy: { occurredAt: 'asc' },
          take: 50_000,
        }),
        callService<PhotoSummaryDto[]>('upload', '/internal/photos/summary', {
          internal: true,
          query: { albumIds: ids.join(',') },
        }).catch(() => [] as PhotoSummaryDto[]),
      ]);

      const summaryMap = new Map(summaries.map((summary) => [summary.albumId, summary]));
      const rows: EventRow[] = events.map((event) => ({
        albumId: event.albumId,
        type: event.type,
        occurredAt: event.occurredAt,
      }));
      return { report: buildReport(albums, rows, summaryMap, filter) };
    }

    // ---------------------------------------------------------------------
    // Activity ingestion. Called by the public album page (anonymous) and by
    // the authenticated album page.
    // ---------------------------------------------------------------------

    app.post(
      '/events',
      optionalAuth(),
      asyncHandler(async (req, res) => {
        const body = galleryEventSchema.parse(req.body);
        // Verify the album exists so a typo cannot inflate the report.
        const album = await callService<{ id: string }>('album', `/internal/albums/${body.albumId}`, {
          internal: true,
        }).catch(() => null);
        if (!album) throw notFound('Album not found');

        await prisma.galleryEvent.create({
          data: { albumId: body.albumId, photoId: body.photoId ?? null, type: body.type },
        });
        res.status(202).json({ recorded: true });
      }),
    );

    // ---------------------------------------------------------------------
    // Report
    // ---------------------------------------------------------------------

    app.get(
      '/reports/gallery',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const filter = reportFilterSchema.parse(req.query);
        const { report } = await collectData(req.user!, withRange(filter));
        res.json(report);
      }),
    );

    app.get(
      '/reports/gallery/export',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const query = exportQuerySchema.parse(req.query);
        const { report } = await collectData(req.user!, withRange(query));
        const meta = {
          scopeLabel: req.user!.role === 'ADMIN' ? 'All albums (administrator)' : `Albums of ${req.user!.name}`,
          generatedBy: req.user!.email,
        };
        const stamp = new Date().toISOString().slice(0, 10);

        if (query.format === 'xlsx') {
          const buffer = await renderXlsx(report, meta);
          res
            .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            .setHeader('Content-Disposition', `attachment; filename="gallery-report-${stamp}.xlsx"`)
            .send(buffer);
          return;
        }

        const buffer = await renderPdf(report, meta);
        res
          .type('application/pdf')
          .setHeader('Content-Disposition', `attachment; filename="gallery-report-${stamp}.pdf"`)
          .send(buffer);
      }),
    );

    /** Convenience endpoint used by the report page header. */
    app.get(
      '/reports/gallery/options',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const albums = await ownedAlbums(req.user!);
        res.json({
          albums: albums.map(({ id, title, purpose, customPurpose }) => ({ id, title, purpose, customPurpose })),
        });
      }),
    );
  },
};

function withRange(filter: ReportFilter): ReportFilter {
  if (filter.from && filter.to && filter.from > filter.to) {
    throw badRequest('"from" must be before "to"');
  }
  return {
    ...(filter.from ? { from: filter.from } : {}),
    ...(filter.to ? { to: filter.to } : {}),
    ...(filter.purpose ? { purpose: filter.purpose } : {}),
    ...(filter.albumId ? { albumId: filter.albumId } : {}),
  };
}

export function buildApp() {
  return createService(definition).app;
}

export type { GalleryReportDto };
