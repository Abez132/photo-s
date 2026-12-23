import {
  PALETTE,
  addHeader,
  box,
  createDiagram,
  line,
  text,
} from './lib.mjs';

const AMBER = '#b45309';
const GREEN = '#15803d';

/** Workflow 3 - data flow from sources through components and stores into reports and analysis. */
export function buildDataFlow() {
  const d = createDiagram('workflow-3-data-flow', 'Workflow 3 — Data flow', 1840, 940);

  const COL = {
    source: { x: 40, w: 240, c: 160 },
    component: { x: 350, w: 260, c: 480 },
    store: { x: 670, w: 460, c: 900 },
    output: { x: 1200, w: 600, c: 1500 },
  };

  const kinds = {
    source: { fill: '#f8fafc', stroke: '#64748b' },
    event: { fill: PALETTE.eventFill, stroke: PALETTE.eventStroke },
    component: { fill: PALETTE.componentFill, stroke: PALETTE.componentStroke },
    album: { fill: PALETTE.albumFill, stroke: PALETTE.albumStroke },
    store: { fill: PALETTE.storeFill, stroke: PALETTE.storeStroke },
    output: { fill: '#eff6ff', stroke: '#3b82f6' },
    analytics: { fill: '#fff8ea', stroke: AMBER },
    process: { fill: '#ffffff', stroke: AMBER },
  };

  const colTitle = (x, title, sub) => {
    text(d, x, 24, title, { align: 'center', size: 11.5, bold: true, color: PALETTE.ink });
    text(d, x, 40, sub, { align: 'center', size: 8.8, color: PALETTE.muted });
  };
  colTitle(COL.source.c, 'Data sources', 'who or what produces the data');
  colTitle(COL.component.c, 'Components (processing)', 'validate, transform, publish');
  colTitle(COL.store.c, 'Data stores', 'exclusive ownership per component');
  colTitle(COL.output.c, 'Data products & analysis', 'what leaves the system or is analysed');

  const rows = [
    {
      id: 'auth', y: 64, h: 84,
      source: { kind: 'source', title: 'Owner / administrator', subs: ['email + password (sign in / register)', 'role changes: ADMIN only'] },
      component: { kind: 'component', title: 'Auth', subs: ['hash + verify password (bcryptjs)', 'issue JWT (7 days) · enforce roles'] },
      store: { kind: 'store', title: 'PostgreSQL · User', subs: ['email · passwordHash · role (ADMIN | OWNER | VIEWER)', 'createdAt · one row per account (seeded demo users)'] },
      output: { note: true, lines: ['Session JWT { sub, email, role, exp }', 'Verified locally by every component with the shared', 'secret; /internal/* calls also send x-internal-key.'] },
    },
    {
      id: 'album', y: 168, h: 84,
      source: { kind: 'source', title: 'Owner · guest', subs: ['album title, purpose, visibility', 'share link rules + expiry, guest comment'] },
      component: { kind: 'album', title: 'Album & Sharing', subs: ['checks role + ownership', 'share state: ACTIVE | EXPIRED | REVOKED', 'publishes album.shared / comment.created'] },
      store: { kind: 'store', title: 'PostgreSQL · Album · ShareLink · Comment', subs: ['Album(title, purpose, visibility, ownerId, coverPhotoId)', 'ShareLink(token, expiresAt, revoked) · Comment(authorName, body)'] },
      output: { kind: 'output', title: 'Public album page · share URL · QR code', subs: ['/s/<token> and /public/albums · QR PNG at /public/share-links/<token>/qr.png'] },
    },
    {
      id: 'upload', y: 272, h: 84,
      source: { kind: 'source', title: 'Owner browser (multipart)', subs: ['image bytes + albumId + JWT', '≤ 10 files per request · ≤ 15 MB each'] },
      component: { kind: 'component', title: 'Upload & Storage Facade', subs: ['verifies album ownership (IAlbumFacts)', 'does not decode images itself', 'publishes gallery.photo.uploaded'] },
      store: { kind: 'store', title: 'PostgreSQL · Photo  +  MinIO · originals/', subs: ['Photo(albumId, originalName, mimeType, sizeBytes, status)', 'originals/<photoId>.<ext> · status PENDING until processed'] },
      output: { kind: 'output', title: 'PhotoDto[] with status PENDING', subs: ['+ event gallery.photo.uploaded → Redis queue gallery.queue.image'] },
    },
    {
      id: 'worker', y: 376, h: 84,
      source: { kind: 'event', title: 'Event Bus — Redis + BullMQ', subs: ['job gallery.photo.uploaded', 'queue gallery.queue.image · 3 retries'] },
      component: { kind: 'component', title: 'Image Worker', subs: ['sharp/libvips: 480px thumbnail + 1280px medium (WebP)', 'reads width/height · skips READY photos (idempotent)'] },
      store: { kind: 'store', title: 'MinIO · variants/  +  PostgreSQL · Photo', subs: ['variants/<photoId>/thumb.webp + medium.webp', 'Photo → READY, width, height, thumbnailKey, mediumKey, processedAt'] },
      output: { kind: 'output', title: 'Automatic thumbnails and medium images', subs: ['served by GET /files/<key> (capability key) with long-lived cache headers'] },
    },
    {
      id: 'payment', y: 480, h: 84,
      source: { kind: 'source', title: 'Owner on the Free tier', subs: ['GET /payments/plan · POST /payments', 'confirm checkout on /checkout/<paymentId>'] },
      component: { kind: 'component', title: 'Payment Adapter', subs: ['plan PREMIUM · price set server-side (env)', 'provider: mock (default) | Chapa sandbox', 'upgrades tier via IUserDir · publishes payment.succeeded'] },
      store: { kind: 'store', title: 'PostgreSQL · Payment  +  provider sandbox', subs: ['plan, amountCents, currency (ETB), status PENDING → SUCCEEDED', 'provider, providerRef, checkoutUrl, paidAt'] },
      output: { kind: 'output', title: 'Checkout /checkout/<paymentId> · Premium receipt + tier', subs: ['+ event gallery.payment.succeeded → "Premium plan active" notification'] },
    },
    {
      id: 'notification', y: 584, h: 84,
      source: { kind: 'event', title: 'Event Bus — Redis + BullMQ', subs: ['photo.processed · album.shared', 'comment.created · payment.succeeded'] },
      component: { kind: 'component', title: 'Notification', subs: ['pure templates → in-app row (+ e-mail if address known)', 'reads album title + followers via IAlbumFacts', 'READY → photo.ready (owner) + album.new_photo (followers)'] },
      store: { kind: 'store', title: 'PostgreSQL · Notification', subs: ['userId?, email?, type, title, body, meta (JSON)', 'follower alerts are in-app only (email = null)'] },
      output: { kind: 'output', title: 'In-app inbox + unread badge · e-mail invitations', subs: ['follower album.new_photo → /following · SMTP → MailHog (dev)'] },
    },
    {
      id: 'report', y: 688, h: 84,
      source: { kind: 'source', title: 'Guest activity · owner filters', subs: ['VIEW / DOWNLOAD events (POST /events)', 'filters: from, to, purpose, albumId'] },
      component: { kind: 'component', title: 'Report Management', subs: ['reads ActivityEvent + facts via IAlbumFacts + IPhotoFacts', 'never queries another component\'s tables', 'builds totals, by album, by purpose, by day'] },
      store: { kind: 'store', title: 'PostgreSQL · ActivityEvent', subs: ['albumId, type (VIEW | DOWNLOAD), photoId?, userId?, createdAt', 'aggregated with live photo counts + storage bytes from Upload'] },
      output: { kind: 'output', title: 'Gallery report (JSON) · PDF and Excel exports', subs: ['GET /reports/gallery · /reports/gallery/export?format=pdf|xlsx'] },
    },
    {
      id: 'analytics', y: 800, h: 96,
      source: { kind: 'analytics', title: 'Synthetic data generator', subs: ['tools/colab/generate_dataset.mjs', 'seed 42 · no real personal data'] },
      component: { kind: 'process', title: 'CSV dataset (3 files)', subs: ['albums.csv · photos.csv · events.csv', 'columns mirror the live schema and events'] },
      store: { kind: 'analytics', title: 'Google Colab notebook — Python 3', subs: ['pandas: load, clean, join, groupby, pivot', 'NumPy: means, percentiles · matplotlib charts'] },
      output: { kind: 'output', title: 'Charts and findings for the report', subs: ['views and downloads by day · activity by album purpose · storage by purpose'] },
    },
  ];

  rows.forEach((row, index) => {
    const midY = row.y + row.h / 2;
    // source -> component -> store -> output
    const addBox = (col, spec) => {
      if (!spec) return;
      if (spec.note) {
        text(d, COL.output.x + 24, midY, spec.lines.map((t, i) => ({ text: t, size: i === 0 ? 10 : 8.7, bold: i === 0, italic: i === 0, color: i === 0 ? PALETTE.muted : PALETTE.faint })), { align: 'left' });
        return;
      }
      box(d, col.x, row.y, col.w, row.h, [
        { text: spec.title, size: 11.2, bold: true },
        ...spec.subs.map((s) => ({ text: s, size: 8.6, color: PALETTE.muted })),
      ], { fill: kinds[spec.kind].fill, stroke: kinds[spec.kind].stroke, strokeWidth: 1.5, rx: 8, padding: 8 });
    };
    addBox(COL.source, row.source);
    addBox(COL.component, row.component);
    addBox(COL.store, row.store);
    addBox(COL.output, row.output);

    const arrowColor = row.source.kind === 'event' ? PALETTE.eventStroke : row.id === 'analytics' ? AMBER : PALETTE.line;
    line(d, [[COL.source.x + COL.source.w + 2, midY], [COL.component.x - 2, midY]], { color: arrowColor, width: 1.8, arrowEnd: 'arrow' });
    line(d, [[COL.component.x + COL.component.w + 2, midY], [COL.store.x - 2, midY]], { color: row.id === 'analytics' ? AMBER : PALETTE.line, width: 1.8, arrowEnd: 'arrow' });
    if (row.output.kind) {
      line(d, [[COL.store.x + COL.store.w + 2, midY], [COL.output.x - 2, midY]], { color: PALETTE.line, width: 1.8, arrowEnd: 'arrow' });
    }
  });

  // synthetic data mirrors the live schema
  line(d, [[900, 772], [900, 786], [160, 786], [160, 798]], { color: AMBER, width: 1.5, dash: '6 4', arrowEnd: 'arrow' });
  text(d, 530, 779, 'schema and event shapes mirrored for synthetic data (no live rows are copied)', { align: 'center', size: 8.5, color: AMBER, bg: true });

  // footer legend
  text(d, 44, 922, 'Arrow = direction of data. Green boxes are data stores owned by exactly one component; purple sources are asynchronous events delivered through the mediated event bus.', { size: 8.8, color: PALETTE.faint });
  text(d, 1796, 922, 'SWEG5107 · P11', { align: 'right', size: 8.8, color: PALETTE.faint });

  addHeader(
    d,
    'Workflow 3 — Data flow: from owner and guest actions to reports and analysis',
    'Each row is one flow of data: source → processing component → store → data product. The bottom row shows the synthetic analytics pipeline used for the Colab notebook.',
  );
  return d;
}
