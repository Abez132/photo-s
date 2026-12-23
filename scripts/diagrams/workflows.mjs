import {
  PALETTE,
  addHeader,
  box,
  createDiagram,
  line,
  text,
} from './lib.mjs';

const BLUE = '#2563eb';
const GREEN = '#15803d';
const SLATE = '#475569';
const AMBER = '#b45309';
const PURPLE = '#6d28d9';

function step(d, cx, y, w, h, title, subs = [], opts = {}) {
  const lines = [
    ...(Array.isArray(title) ? title : [{ text: title, size: opts.titleSize ?? 11.5, bold: true }]),
    ...subs.map((s) => (typeof s === 'string' ? { text: s, size: opts.subSize ?? 9.3, color: opts.subColor ?? PALETTE.muted } : s)),
  ];
  return box(d, cx - w / 2, y, w, h, lines, {
    fill: opts.fill ?? PALETTE.white,
    stroke: opts.stroke ?? SLATE,
    strokeWidth: opts.strokeWidth ?? 1.5,
    rx: opts.rx ?? 9,
    kicker: opts.kicker,
    dash: opts.dash,
    type: opts.type,
  });
}

function arrow(d, pts, opts = {}) {
  return line(d, pts, { color: opts.color ?? PALETTE.line, width: opts.width ?? 1.7, dash: opts.dash ?? '', arrowEnd: 'arrow' });
}

function label(d, x, y, value, opts = {}) {
  const list = (Array.isArray(value) ? value : [value]).map((v) => ({ text: v, size: opts.size ?? 9.2, color: opts.color ?? PALETTE.muted, bold: opts.bold ?? false }));
  return text(d, x, y, list, { align: opts.align ?? 'left' });
}

export function buildBusinessProcess() {
  const d = createDiagram('workflow-1-business-process', 'Workflow 1 — Business process (swimlane)', 1990, 1180);
  const C = { c1: 230, c2: 445, c3: 665, c4: 885, c5: 1105, c6: 1325, c7: 1545, c8: 1765 };

  // --- lanes --------------------------------------------------------------
  const lanes = [
    { lines: ['Owner', '(album owner)'], y: 56, h: 364, fill: '#f4f8ff', labelFill: '#e1ecfc', stroke: '#93b4ef' },
    { lines: ['Gallery system', '(components)'], y: 420, h: 380, fill: '#f8fafc', labelFill: '#e7edf4', stroke: '#a9b7c8' },
    { lines: ['Guest', '(public or link holder)'], y: 800, h: 230, fill: '#f2fbf5', labelFill: '#dff2e5', stroke: '#93cba6' },
    { lines: ['Administrator'], y: 1030, h: 136, fill: '#fdfaf2', labelFill: '#f6ecd6', stroke: '#d8b878' },
  ];
  for (const lane of lanes) {
    box(d, 20, lane.y, 132, lane.h, lane.lines.map((t, i) => ({ text: t, size: i === 0 ? 12.5 : 9.5, bold: i === 0, color: i === 0 ? PALETTE.ink : PALETTE.muted })), {
      fill: lane.labelFill, stroke: lane.stroke, strokeWidth: 1.3, rx: 0, z: 0,
    });
    box(d, 152, lane.y, 1818, lane.h, [], { fill: lane.fill, stroke: lane.stroke, strokeWidth: 1.3, rx: 0, z: 0 });
  }

  // --- OWNER, row A -------------------------------------------------------
  step(d, C.c1, 98, 140, 44, [{ text: 'Start · owner opens Gallery', size: 10.3, bold: true }], [], { rx: 22, fill: '#ffffff', stroke: BLUE, strokeWidth: 2 });
  step(d, C.c2, 82, 190, 66, 'Registers or signs in', ['POST /auth/register · /auth/login', 'receives a 7-day JWT'], { fill: '#ffffff', stroke: BLUE });
  step(d, C.c3, 74, 190, 82, 'Creates an album with a purpose', ['exhibition · wedding · friends', 'individual · group · PUBLIC or PRIVATE'], { fill: '#ffffff', stroke: BLUE });
  step(d, C.c4, 84, 190, 64, 'Selects photos and uploads them', ['multipart/form-data · 10 files max', 'JPEG, PNG, WebP, GIF, AVIF'], { fill: '#ffffff', stroke: BLUE });
  step(d, C.c6, 80, 190, 76, 'Receives a “photos ready” notice', ['in-app inbox · unread badge', 'GET /notifications'], { fill: '#ffffff', stroke: BLUE });

  arrow(d, [[300, 120], [350, 120]], { color: BLUE });
  arrow(d, [[540, 115], [570, 115]], { color: BLUE });
  arrow(d, [[760, 115], [790, 115]], { color: BLUE });

  // Upload (owner) -> upload component (system), routed around the report row
  arrow(d, [[885, 148], [885, 206], [520, 206], [520, 440], [885, 440], [885, 462]], { color: BLUE });
  label(d, 506, 360, ['POST /albums/:id/photos', 'JWT + ownership check'], { size: 9, align: 'right' });

  // --- SYSTEM, band 1: upload -> worker -> notification -------------------
  step(d, C.c4, 462, 190, 104, 'Upload & Storage Facade', [
    'verifies album ownership',
    'stores the original via object storage',
    'saves Photo as PENDING',
    'publishes gallery.photo.uploaded',
  ], { fill: '#eef4fb', stroke: PALETTE.componentStroke });
  step(d, C.c5, 462, 190, 104, 'Image Worker', [
    'consumes gallery.photo.uploaded',
    'sharp: 480px thumb + 1280px medium',
    'PATCH photo → READY + dimensions',
    'publishes gallery.photo.processed',
  ], { fill: '#eef4fb', stroke: PALETTE.componentStroke });
  step(d, C.c6, 462, 190, 104, 'Notification', [
    'consumes gallery.photo.processed',
    'writes the in-app notification',
    'e-mails go through the mail adapter',
  ], { fill: '#eef4fb', stroke: PALETTE.componentStroke });

  arrow(d, [[980, 514], [1010, 514]], { color: SLATE });
  arrow(d, [[1200, 514], [1230, 514]], { color: SLATE });

  // Notification (system) -> owner "photos ready" (routed through the corridor x=1435)
  arrow(d, [[1380, 462], [1380, 442], [1435, 442], [1435, 118], [1420, 118]], { color: SLATE });
  label(d, 1443, 330, ['in-app', 'notification'], { size: 9 });

  // --- OWNER: sharing decision -------------------------------------------
  step(d, C.c7, 66, 196, 108, [{ text: 'How should the album be shared?', size: 10.2, bold: true }], [], {
    fill: '#fff7e6', stroke: AMBER, type: 'diamond', rx: 0, strokeWidth: 1.8,
  });
  arrow(d, [[1420, 120], [1447, 120]], { color: AMBER });

  // private branch straight down
  arrow(d, [[1545, 174], [1545, 624]], { color: AMBER });
  label(d, 1557, 390, 'private visibility', { size: 9, color: AMBER });
  // public branch
  arrow(d, [[1545, 590], [1325, 590], [1325, 624]], { color: AMBER });
  label(d, 1435, 580, 'public visibility', { align: 'center', size: 9, color: AMBER });
  // expiring link branch, through the corridor between c7 and c8
  arrow(d, [[1643, 120], [1655, 120], [1655, 605], [1765, 605], [1765, 624]], { color: AMBER });
  label(d, 1667, 390, 'share link + QR', { size: 9, color: AMBER });

  // --- SYSTEM, band 2: sharing options -----------------------------------
  step(d, C.c6, 624, 190, 96, 'PUBLIC album', ['listed in /public/albums', 'anyone can browse and open it', 'guests may comment'], { fill: '#eef4fb', stroke: PALETTE.componentStroke, subSize: 9.1 });
  step(d, C.c7, 624, 190, 96, 'PRIVATE album', ['visible only to the owner', 'and to administrators', 'no public listing'], { fill: '#eef4fb', stroke: PALETTE.componentStroke, subSize: 9.1 });
  step(d, C.c8, 624, 190, 96, 'Expiring share link', ['token · expiry · revocation', 'QR PNG: /public/share-links/:token/qr.png', 'optional e-mail invitation'], { fill: '#eef4fb', stroke: PALETTE.componentStroke, subSize: 9.1 });

  // --- SYSTEM, band 2: comment + report reaction -------------------------
  step(d, C.c3, 640, 190, 100, 'Report Management', [
    'records VIEW and DOWNLOAD events',
    'POST /events → 202 Accepted',
    'aggregates events + album facts for reports',
  ], { fill: '#eef4fb', stroke: PALETTE.componentStroke });
  step(d, C.c4, 640, 190, 100, 'Album & Sharing', [
    'validates the share link (active, not expired)',
    'stores the guest comment',
    'publishes gallery.comment.created',
  ], { fill: '#eef4fb', stroke: PALETTE.componentStroke });
  step(d, C.c5, 640, 190, 100, 'Notification', [
    'consumes gallery.comment.created',
    'creates an in-app notification for the owner',
    'sends share invitations by e-mail',
  ], { fill: '#eef4fb', stroke: PALETTE.componentStroke });

  arrow(d, [[980, 690], [1010, 690]], { color: SLATE });

  // Notification (comment) -> owner comment notification (corridor x=1215)
  arrow(d, [[1160, 640], [1160, 612], [1215, 612], [1215, 285], [1200, 285]], { color: SLATE });
  label(d, 1226, 362, 'gallery.comment.created', { align: 'left', size: 9, color: PURPLE });

  // --- GUEST --------------------------------------------------------------
  step(d, C.c7, 835, 190, 82, 'Guest opens the album', ['public listing, share link /s/:token', 'or QR scan on a phone'], { fill: '#ffffff', stroke: GREEN });
  step(d, C.c8, 835, 190, 100, 'Views, downloads and comments', ['opening the album → VIEW event', 'download → DOWNLOAD event', 'comment posted as a guest'], { fill: '#ffffff', stroke: GREEN, subSize: 9.1 });

  arrow(d, [[1325, 720], [1325, 875], [1450, 875]], { color: GREEN });
  label(d, 1337, 780, 'opens public album', { size: 9, color: GREEN });
  arrow(d, [[1765, 720], [1765, 752], [1655, 752], [1655, 875], [1640, 875]], { color: GREEN });
  label(d, 1667, 770, 'opens link or QR', { size: 9, color: GREEN });
  arrow(d, [[1640, 875], [1670, 875]], { color: GREEN });

  // guest activity feeds Report and Album
  arrow(d, [[1765, 935], [1765, 975], [885, 975], [885, 740]], { color: GREEN });
  arrow(d, [[885, 975], [665, 975], [665, 740]], { color: GREEN });
  label(d, 1330, 962, 'guest activity: VIEW · DOWNLOAD · comment', { align: 'center', size: 9, color: GREEN });

  // --- OWNER row B: notification -> report -> export (flows right to left) --
  step(d, C.c5, 250, 190, 70, 'Receives a comment notification', ['from the notification inbox'], { fill: '#ffffff', stroke: BLUE });
  step(d, C.c4, 250, 190, 70, 'Opens the report and sets filters', ['date range · purpose · album'], { fill: '#ffffff', stroke: BLUE });
  step(d, C.c3, 250, 190, 70, 'Exports the report as PDF or Excel', ['GET /reports/gallery/export?format=…'], { fill: '#ffffff', stroke: BLUE, subSize: 9 });
  step(d, C.c3, 342, 176, 42, [{ text: 'End · report shared or archived', size: 10, bold: true }], [], { rx: 21, fill: '#ffffff', stroke: BLUE, strokeWidth: 2 });

  arrow(d, [[1010, 285], [980, 285]], { color: BLUE });
  arrow(d, [[790, 285], [760, 285]], { color: BLUE });
  arrow(d, [[665, 320], [665, 342]], { color: BLUE });

  // --- ADMIN lane ---------------------------------------------------------
  step(d, 395, 1062, 330, 62, 'Administrator manages accounts and changes roles', ['PATCH /users/:id — ADMIN only'], { fill: '#ffffff', stroke: AMBER });
  step(d, 815, 1062, 400, 62, 'Administrator reads reports for all owners and manages any album', ['cross-owner access is an explicit ADMIN override'], { fill: '#ffffff', stroke: AMBER });
  line(d, [[560, 1093], [615, 1093]], { color: AMBER, width: 1.6, dash: '5 4', arrowEnd: 'arrow' });
  label(d, 1060, 1093, ['ADMIN capabilities run in parallel with the owner process;', 'the owner flow above does not depend on them.'], { size: 9.2, color: AMBER });

  addHeader(
    d,
    'Workflow 1 — Business process: publish an album, let a guest interact, report the result',
    'Swimlane view of the end-to-end P11 process. Blue = owner actions, grey boxes = component behaviour, green = guest, amber = administrator / sharing choices.',
  );
  return d;
}
