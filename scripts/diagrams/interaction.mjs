import {
  PALETTE,
  addHeader,
  box,
  createDiagram,
  line,
  text,
} from './lib.mjs';

/**
 * Workflow 2 - component interaction for the "upload a photo, get a thumbnail,
 * receive a notification" use case. Rendered as a UML sequence diagram.
 */
export function buildComponentInteraction() {
  const d = createDiagram('workflow-2-component-interaction', 'Workflow 2 — Component interaction (sequence)', 1600, 1420);

  const participants = [
    { key: 'web', x: 110, title: 'Web app', sub: 'browser · JWT', fill: PALETTE.webFill, stroke: PALETTE.webStroke },
    { key: 'album', x: 305, title: 'Album & Sharing', sub: ':4011', fill: PALETTE.albumFill, stroke: PALETTE.albumStroke },
    { key: 'upload', x: 515, title: 'Upload & Storage Facade', sub: ':4012', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke },
    { key: 'storage', x: 725, title: 'Object Storage', sub: 'MinIO · IObjectStore', fill: PALETTE.reusedFill, stroke: PALETTE.reusedStroke },
    { key: 'bus', x: 925, title: 'Event Bus', sub: 'Redis + BullMQ', fill: PALETTE.eventFill, stroke: PALETTE.eventStroke },
    { key: 'worker', x: 1130, title: 'Image Worker', sub: ':4013', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke },
    { key: 'notify', x: 1360, title: 'Notification', sub: ':4014', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke },
  ];
  const X = Object.fromEntries(participants.map((p) => [p.key, p.x]));
  const TOP = 64;
  const BOX_H = 50;
  const BOTTOM = 1360;

  // phase bands first (behind everything)
  const bands = [
    { y: 140, h: 332, fill: '#f8fafc', title: 'A · Synchronous upload request — the response returns before any thumbnail exists' },
    { y: 478, h: 388, fill: '#fcfaff', title: 'B · Asynchronous image processing — gallery.queue.image (Image Worker)' },
    { y: 872, h: 158, fill: '#f6fbf8', title: 'C · Notification fan-out — gallery.queue.notification (owner + album followers)' },
    { y: 1036, h: 296, fill: '#f8fafc', title: 'D · Browser refresh and thumbnail delivery' },
  ];
  for (const band of bands) {
    box(d, 30, band.y, 1540, band.h, [], { fill: band.fill, stroke: '#e2e8f0', strokeWidth: 1, rx: 4, z: 0 });
    text(d, 44, band.y + 16, band.title, { size: 10.2, bold: true, color: PALETTE.muted });
  }

  // participants + lifelines
  for (const p of participants) {
    box(d, p.x - 80, TOP, 160, BOX_H, [
      { text: p.title, size: 11.2, bold: true },
      { text: p.sub, size: 8.8, color: PALETTE.muted },
    ], { fill: p.fill, stroke: p.stroke, rx: 8, kicker: [] });
    line(d, [[p.x, TOP + BOX_H], [p.x, BOTTOM]], { color: '#94a3b8', width: 1.2, dash: '5 5' });
  }

  // activation bars (behind labels, in front of lifelines is not important)
  const active = [
    { p: 'upload', y: 160, h: 310 },
    { p: 'worker', y: 494, h: 380 },
    { p: 'notify', y: 886, h: 126 },
    { p: 'web', y: 1040, h: 262 },
  ];
  for (const a of active) {
    box(d, X[a.p] - 5, a.y, 10, a.h, [], { fill: '#cbd5e1', stroke: 'none', strokeWidth: 0, rx: 0, z: 1, opacity: 0.55 });
  }

  let n = 0;
  const y = {}; // next message row
  const msg = (from, to, kind, label) => {
    n += 1;
    y.row = (y.row ?? 160) + 34;
    const yy = y.row;
    const x1 = X[from];
    const x2 = X[to];
    if (kind === 'self') {
      line(d, [[x1, yy], [x1 + 30, yy], [x1 + 30, yy + 18], [x1 + 3, yy + 18]], {
        color: PALETTE.line, width: 1.6, arrowEnd: 'arrow', dash: '',
      });
      text(d, x1 + 38, yy + 9, `${n}. ${label}`, { size: 8.9, color: PALETTE.ink, bg: true });
      y.row += 18;
      return;
    }
    const dashed = kind === 'return';
    line(d, [[x1, yy], [x2, yy]], {
      color: dashed ? '#64748b' : kind === 'async' ? PALETTE.eventStroke : PALETTE.ink,
      width: 1.5,
      dash: dashed ? '6 4' : '',
      arrowEnd: 'arrow',
    });
    text(d, (x1 + x2) / 2, yy - 9, `${n}. ${label}`, {
      size: 8.9,
      align: 'center',
      color: dashed ? '#475569' : kind === 'async' ? PALETTE.eventStroke : PALETTE.ink,
      bg: true,
    });
  };

  // A ---------------------------------------------------------------
  msg('web', 'upload', 'sync', 'POST /albums/:id/photos · multipart · JWT');
  msg('upload', 'album', 'sync', 'GET /internal/albums/:id · x-internal-key');
  msg('album', 'upload', 'return', '200 { id, ownerId, title }');
  msg('upload', 'storage', 'sync', 'put(originals/<photoId>.<ext>, bytes)');
  msg('storage', 'upload', 'return', 'stored');
  msg('upload', 'upload', 'self', 'INSERT Photo × n · status = PENDING');
  msg('upload', 'bus', 'async', 'publish gallery.photo.uploaded');
  msg('bus', 'upload', 'return', 'enqueued · gallery.queue.image · jobId = eventId::image');
  msg('upload', 'web', 'return', '201 Created · PhotoDto[] PENDING (thumbnailUrl = null)');

  // B ---------------------------------------------------------------
  msg('bus', 'worker', 'async', 'job gallery.photo.uploaded');
  msg('worker', 'upload', 'sync', 'GET /internal/photos/:id');
  msg('upload', 'worker', 'return', '200 Photo · skip when status = READY');
  msg('worker', 'storage', 'sync', 'get(originals/<photoId>.<ext>)');
  msg('storage', 'worker', 'return', 'original bytes');
  msg('worker', 'worker', 'self', 'sharp → 480px thumbnail + 1280px medium (WebP) · read width/height');
  msg('worker', 'storage', 'sync', 'put(variants/<photoId>/thumb.webp + medium.webp)');
  msg('storage', 'worker', 'return', 'stored');
  msg('worker', 'upload', 'sync', 'PATCH /internal/photos/:id · READY + dimensions + keys');
  msg('upload', 'worker', 'return', '200 PhotoDto');
  msg('worker', 'bus', 'async', 'publish gallery.photo.processed');

  // C ---------------------------------------------------------------
  msg('bus', 'notify', 'async', 'job gallery.photo.processed');
  msg('notify', 'album', 'sync', 'GET /internal/albums/:id · title (and /followers when READY)');
  msg('album', 'notify', 'return', '200 { title } · 200 FollowersDto[]');
  msg('notify', 'notify', 'self', 'on READY: INSERT Notification photo.ready (owner) + album.new_photo (followers)');

  // D ---------------------------------------------------------------
  msg('web', 'notify', 'sync', 'GET /notifications/unread-count (poll)');
  msg('notify', 'web', 'return', '200 { count: 1 }');
  msg('web', 'album', 'sync', 'GET /albums/:id (reload while any photo is PENDING)');
  msg('album', 'upload', 'sync', 'GET /internal/photos/summary?albumId=…');
  msg('upload', 'album', 'return', '200 PhotoSummaryDto · latest thumbnails');
  msg('album', 'web', 'return', '200 AlbumDetailDto · READY photos + thumbnailUrl');
  msg('web', 'upload', 'sync', 'GET /files/variants/<photoId>/thumb.webp');
  msg('upload', 'web', 'return', '200 image/webp · capability key');

  // failure note
  box(d, 40, 900, 486, 96, [
    { text: 'Failure path (same contract)', size: 9.8, bold: true, color: PALETTE.danger },
    { text: 'The worker PATCHes status = FAILED with the error and publishes gallery.photo.processed with status = FAILED.', size: 8.4, color: PALETTE.muted },
    { text: 'BullMQ retries 3× with exponential backoff; duplicate events are safe because READY photos are skipped.', size: 8.4, color: PALETTE.muted },
  ], { fill: '#fef2f2', stroke: '#fca5a5', rx: 6, padding: 8 });

  // legend / footer
  line(d, [[44, 1390], [88, 1390]], { color: PALETTE.ink, width: 1.5, arrowEnd: 'arrow' });
  text(d, 96, 1390, 'call', { size: 9, color: PALETTE.muted });
  line(d, [[150, 1390], [196, 1390]], { color: '#64748b', width: 1.5, dash: '6 4', arrowEnd: 'arrow' });
  text(d, 204, 1390, 'return', { size: 9, color: PALETTE.muted });
  line(d, [[270, 1390], [316, 1390]], { color: PALETTE.eventStroke, width: 1.5, dash: '6 4', arrowEnd: 'arrow' });
  text(d, 324, 1390, 'event / queue job', { size: 9, color: PALETTE.muted });
  text(d, 1490, 1390, 'bars = active participant', { size: 9, color: PALETTE.faint, align: 'right' });

  addHeader(
    d,
    'Workflow 2 — Component interaction: upload → thumbnail → notification',
    'UML sequence view of P11 key features 1 and 3. Every response shown here is checked against the OpenAPI contracts by the integration suite; queue names come from the AsyncAPI document.',
  );
  return d;
}
