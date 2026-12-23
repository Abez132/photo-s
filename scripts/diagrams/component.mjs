import {
  PALETTE,
  addHeader,
  ball,
  box,
  createDiagram,
  hAssembly,
  line,
  routedConnector,
  socket,
  text,
  vAssembly,
} from './lib.mjs';

export function buildComponentDiagram() {
  const d = createDiagram('component-diagram', 'Photo Gallery System — UML component diagram', 1910, 1240);

  // --- web client ---------------------------------------------------------
  box(d, 40, 40, 1830, 72, [
    { text: '«component»  Web Application', size: 14, bold: true },
    { text: 'Next.js browser client · calls each component through its published REST interface · keeps the session JWT in local storage', size: 10.5, color: PALETTE.muted },
  ], { fill: PALETTE.webFill, stroke: PALETTE.webStroke, kicker: [] });

  // --- seven deployable components ---------------------------------------
  const row = [
    { key: 'auth', x: 45, title: 'Auth', sub: 'identity · sessions · roles · tiers', iface: 'IAuth · IUserDir', fill: PALETTE.componentFill },
    { key: 'album', x: 315, title: 'Album & Sharing', sub: 'albums · links · comments · follows', iface: 'IAlbums · IAlbumFacts', fill: PALETTE.albumFill },
    { key: 'upload', x: 585, title: 'Upload & Storage Facade', sub: 'photo metadata · bytes · 500 cap', iface: 'IUploads · IPhotoFacts', fill: PALETTE.componentFill },
    { key: 'worker', x: 855, title: 'Image Worker', sub: 'sharp · thumbnails · retries', iface: 'consumes IPhotoJobs', fill: PALETTE.componentFill },
    { key: 'notification', x: 1125, title: 'Notification', sub: 'in-app inbox · e-mail · followers', iface: 'INotifications', fill: PALETTE.componentFill },
    { key: 'payment', x: 1395, title: 'Payment Adapter', sub: 'Premium subscription · sandbox', iface: 'IPayments', fill: PALETTE.componentFill },
    { key: 'report', x: 1665, title: 'Report Management', sub: 'filters · PDF / XLSX', iface: 'IReports', fill: PALETTE.componentFill },
  ];

  for (const c of row) {
    box(d, c.x, 240, 200, 116, [
      { text: c.title, size: 13.5, bold: true },
      { text: c.sub, size: 10, color: PALETTE.muted },
      { text: c.iface, size: 9.5, bold: true, color: c.fill === PALETTE.albumFill ? PALETTE.albumStroke : PALETTE.componentStroke },
    ], {
      fill: c.fill,
      stroke: c.fill === PALETTE.albumFill ? PALETTE.albumStroke : PALETTE.componentStroke,
      kicker: [{ text: '«component»', size: 9, italic: true, color: PALETTE.muted }],
    });
  }

  // --- browser -> component assemblies -----------------------------------
  const webLinks = [
    [145, 'IAuth'],
    [415, 'IAlbums'],
    [685, 'IUploads'],
    [1225, 'INotifications'],
    [1495, 'IPayments'],
    [1765, 'IReports'],
  ];
  for (const [cx, label] of webLinks) {
    vAssembly(d, cx, 112, 240, label, { labelY: 148, labelSize: 10.5 });
  }

  // --- component-to-component assemblies (adjacent boxes) ----------------
  hAssembly(d, 245, 315, 300, 'IUserDir', { labelSize: 9.5 });
  hAssembly(d, 515, 585, 282, 'IAlbumFacts', { labelSize: 9.5 });
  hAssembly(d, 585, 515, 326, 'IPhotoFacts', { labelSize: 9.5 });
  hAssembly(d, 785, 855, 300, 'IPhotoFacts', { labelSize: 9.5 });

  // --- long-range reads (routed below the row, above the bus) ------------
  routedConnector(d, [[1185, 356], [1185, 392], [470, 392], [470, 356]], { socketDir: 'down', ballDir: 'down' });
  text(d, 827, 382, 'IAlbumFacts', { align: 'center', size: 10, bold: true, color: PALETTE.albumStroke });

  routedConnector(d, [[1725, 356], [1725, 414], [495, 414], [495, 356]], { socketDir: 'down', ballDir: 'down' });
  text(d, 1110, 404, 'IAlbumFacts', { align: 'center', size: 10, bold: true, color: PALETTE.albumStroke });

  routedConnector(d, [[1765, 356], [1765, 436], [735, 436], [735, 356]], { socketDir: 'down', ballDir: 'down' });
  text(d, 1250, 426, 'IPhotoFacts', { align: 'center', size: 10, bold: true, color: PALETTE.componentStroke });

  routedConnector(d, [[1495, 356], [1495, 458], [145, 458], [145, 356]], { socketDir: 'down', ballDir: 'down' });
  text(d, 820, 448, 'IUserDir', { align: 'center', size: 10, bold: true, color: PALETTE.componentStroke });

  routedConnector(d, [[635, 356], [635, 478], [316, 478], [316, 742], [165, 742], [165, 790]], { socketDir: 'down', ballDir: 'up' });
  text(d, 470, 468, 'IObjectStore', { align: 'center', size: 10, bold: true, color: PALETTE.reusedStroke });

  routedConnector(d, [[905, 356], [905, 498], [324, 498], [324, 760], [235, 760], [235, 790]], { socketDir: 'down', ballDir: 'up' });
  text(d, 610, 488, 'IObjectStore', { align: 'center', size: 10, bold: true, color: PALETTE.reusedStroke });

  routedConnector(d, [[1265, 356], [1265, 512], [1610, 512], [1610, 742], [1250, 742], [1250, 790]], { socketDir: 'down', ballDir: 'up' });
  text(d, 1437, 502, 'IEmail', { align: 'center', size: 10, bold: true, color: PALETTE.reusedStroke });

  routedConnector(d, [[1535, 356], [1535, 532], [1640, 532], [1640, 790]], { socketDir: 'down', ballDir: 'up' });
  text(d, 1587, 522, 'IPayProvider', { align: 'center', size: 10, bold: true, color: PALETTE.reusedStroke });

  // --- mediated event bus -------------------------------------------------
  box(d, 330, 560, 1260, 76, [
    { text: '«reused component»  Event Bus — IEventBus', size: 13, bold: true },
    { text: 'Redis 7 + BullMQ · mediated publish/subscribe · per-consumer queues gallery.queue.image / gallery.queue.notification · 3 attempts, exponential backoff', size: 9.5, color: PALETTE.muted },
    { text: 'topics: gallery.photo.uploaded · gallery.photo.processed · gallery.album.shared · gallery.comment.created · gallery.payment.succeeded', size: 9, color: PALETTE.eventStroke },
  ], { fill: PALETTE.eventFill, stroke: PALETTE.eventStroke, rx: 12 });

  for (const cx of [415, 685, 955, 1225, 1495]) {
    vAssembly(d, cx, 356, 560, null, { color: PALETTE.eventStroke });
  }

  // --- reused adapters and storage beneath the bus -----------------------
  box(d, 40, 790, 250, 130, [
    { text: 'Object Storage', size: 13, bold: true },
    { text: 'MinIO · S3 API', size: 10, color: PALETTE.muted },
    { text: 'provides IObjectStore', size: 9.5, bold: true, color: PALETTE.reusedStroke },
    { text: 'originals + WebP variants', size: 9, color: PALETTE.muted },
  ], {
    fill: PALETTE.reusedFill,
    stroke: PALETTE.reusedStroke,
    kicker: [{ text: '«reused component»', size: 9, italic: true, color: PALETTE.reusedStroke }],
  });

  box(d, 1040, 790, 300, 130, [
    { text: 'E-mail Adapter', size: 13, bold: true },
    { text: 'SMTP → MailHog (dev) · console (tests)', size: 10, color: PALETTE.muted },
    { text: 'provides IEmail', size: 9.5, bold: true, color: PALETTE.reusedStroke },
    { text: 'chosen through MAIL_TRANSPORT', size: 9, color: PALETTE.muted },
  ], {
    fill: PALETTE.reusedFill,
    stroke: PALETTE.reusedStroke,
    kicker: [{ text: '«reused component»', size: 9, italic: true, color: PALETTE.reusedStroke }],
  });

  box(d, 1470, 790, 300, 130, [
    { text: 'Payment Provider', size: 13, bold: true },
    { text: 'mock adapter (default) · Chapa sandbox', size: 10, color: PALETTE.muted },
    { text: 'provides IPayProvider', size: 9.5, bold: true, color: PALETTE.reusedStroke },
    { text: 'selected by PAYMENT_PROVIDER', size: 9, color: PALETTE.muted },
  ], {
    fill: PALETTE.reusedFill,
    stroke: PALETTE.reusedStroke,
    kicker: [{ text: '«reused component»', size: 9, italic: true, color: PALETTE.reusedStroke }],
  });

  // --- platform note ------------------------------------------------------
  box(d, 40, 970, 1830, 84, [
    { text: 'Shared platform — PostgreSQL 16 (one instance, exclusive table ownership)', size: 11.5, bold: true },
    { text: 'Auth: User (role, tier, premiumSince) · Album: Album, ShareLink, Comment, AlbumFollow · Upload: Photo · Notification: Notification · Report: ActivityEvent · Payment: Payment', size: 9.5, color: PALETTE.muted },
    { text: 'Not a shared interface: every component connects to its own tables; all cross-component data travels through the interfaces above.', size: 9.5, color: PALETTE.muted },
  ], { fill: '#f8fafc', stroke: PALETTE.faint, dash: '6 4', rx: 8 });

  // --- legend -------------------------------------------------------------
  ball(d, 70, 1120, 8, PALETTE.line);
  text(d, 88, 1120, 'provided interface (ball)', { size: 10.5, color: PALETTE.muted });
  socket(d, 300, 1120, 270, 13, PALETTE.line);
  text(d, 318, 1120, 'required interface (socket)', { size: 10.5, color: PALETTE.muted });
  line(d, [[520, 1120], [566, 1120]], { color: PALETTE.eventStroke, width: 2, dash: '6 4' });
  text(d, 576, 1120, 'asynchronous event flow', { size: 10.5, color: PALETTE.muted });
  text(d, 840, 1120, 'ball-in-socket = one provided/required interface pair; a component may provide several interfaces.', { size: 10.5, color: PALETTE.faint });
  text(d, 1830, 1120, 'SWEG5107 · P11', { align: 'right', size: 10, color: PALETTE.faint });

  addHeader(
    d,
    'Photo Gallery System — UML component diagram',
    'Seven deployable components and four reused components (event bus, object storage, e-mail, payment provider). Ball = provided interface, socket = required interface. Payment reads account/tier and upgrades it through IUserDir; album following lives behind IAlbums and its follower list is read through IAlbumFacts.',
  );
  return d;
}
