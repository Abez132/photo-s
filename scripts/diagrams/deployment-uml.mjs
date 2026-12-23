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
const AMBER = '#b45309';
const PURPLE = '#6d28d9';
const SLATE = '#475569';
const TEAL = '#0f766e';

/** UML deployment diagram: nodes, execution environments, artefacts and volumes. */
export function buildDeploymentDiagram() {
  const d = createDiagram('deployment-diagram', 'Photo Gallery System — UML deployment diagram', 1900, 1140);

  const device = (x, y, w, h, kicker, title, stroke, fill = '#fcfdff') => {
    box(d, x, y, w, h, [], { fill, stroke, strokeWidth: 1.8, rx: 12, z: 1 });
    text(d, x + 16, y + 18, kicker, { size: 9.2, bold: true, color: stroke });
    text(d, x + 16, y + 38, title, { size: 12.5, bold: true, color: PALETTE.ink });
  };

  const artefact = (x, y, w, h, value, opts = {}) =>
    box(d, x, y, w, h, [{ text: value, size: opts.size ?? 9.3, bold: opts.bold ?? false, color: opts.color ?? PALETTE.ink }], {
      fill: opts.fill ?? '#ffffff',
      stroke: opts.stroke ?? '#94a3b8',
      strokeWidth: 1.2,
      rx: 6,
      padding: 6,
      align: 'left',
    });

  // --------------------------------------------------------------- top row
  device(40, 64, 400, 236, '«device»', 'Developer workstation', SLATE);
  artefact(58, 126, 364, 36, '«artifact»  source checkout (npm workspaces)');
  artefact(58, 170, 364, 36, '«artifact»  scripts/dev.mjs — seven services locally');
  artefact(58, 214, 364, 36, '«artifact»  Docker Desktop — infrastructure containers');
  text(d, 58, 272, 'Windows 11 · Node.js 22 · npm 11', { size: 8.8, color: PALETTE.muted });

  device(480, 64, 440, 236, '«device»', 'GitHub — repository and Actions', PURPLE, '#fbf8ff');
  artefact(498, 126, 404, 36, '«artifact»  git repository — main branch, pull requests');
  artefact(498, 170, 404, 36, '«artifact»  .github/workflows/ci.yml');
  artefact(498, 214, 404, 36, '«artifact»  branch protection: CI must be green');
  text(d, 498, 272, 'triggers: push · pull_request · workflow_dispatch', { size: 8.8, color: PALETTE.muted });

  device(960, 64, 420, 236, '«device»', 'GitHub-hosted runner', BLUE, '#f7fbff');
  artefact(978, 118, 384, 32, '«artifact»  job quality — Node 22, tests, contracts');
  artefact(978, 156, 384, 32, '«artifact»  job integration — Postgres + Redis');
  artefact(978, 194, 384, 32, '«artifact»  job docker — matrix of 8 images');
  artefact(978, 232, 384, 32, '«artifact»  logs and test evidence');
  text(d, 978, 280, 'ubuntu-latest · ephemeral · actions cache', { size: 8.8, color: PALETTE.muted });

  device(1420, 64, 440, 236, '«node»', 'Image registry (optional)', AMBER, '#fffaf2');
  artefact(1438, 118, 404, 36, '«artifact»  gallery-<name>:<sha>  × 8');
  text(d, 1438, 178, 'CI builds with push: false, so packaging is proven', { size: 8.9, color: PALETTE.muted });
  text(d, 1438, 194, 'without publishing. The same tags can be pushed to', { size: 8.9, color: PALETTE.muted });
  text(d, 1438, 210, 'ghcr.io/<org>/gallery-<name> and pulled by a host.', { size: 8.9, color: PALETTE.muted });
  text(d, 1438, 226, 'Images are interchangeable: one Dockerfile, ARG SERVICE.', { size: 8.9, color: PALETTE.faint });

  // arrows between top nodes
  line(d, [[440, 182], [478, 182]], { color: PURPLE, width: 1.9, arrowEnd: 'arrow' });
  text(d, 459, 166, 'git push', { align: 'center', size: 8.7, bold: true, color: PURPLE });
  line(d, [[920, 182], [958, 182]], { color: BLUE, width: 1.9, arrowEnd: 'arrow' });
  text(d, 939, 166, 'runs', { align: 'center', size: 8.7, bold: true, color: BLUE });
  line(d, [[1380, 182], [1418, 182]], { color: AMBER, width: 1.9, arrowEnd: 'arrow' });
  text(d, 1399, 166, 'publish', { align: 'center', size: 8.7, bold: true, color: AMBER });

  // ------------------------------------------------------------ deployment host
  const hostY = 400;
  const hostH = 490;
  box(d, 40, hostY, 1820, hostH, [], { fill: '#f5f8fc', stroke: PALETTE.ink, strokeWidth: 2, rx: 14, z: 1 });
  text(d, 62, hostY + 22, '«device»  Demo host — Docker Engine 27 + Compose v2', { size: 13, bold: true, color: PALETTE.ink });
  text(d, 62, hostY + 42, 'Linux VM or laptop · 4 GB RAM · 8 GB free disk · one published port per public container', { size: 9.2, color: PALETTE.muted });

  // network
  const netY = hostY + 60;
  box(d, 62, netY, 1776, 300, [], { fill: '#ffffff', stroke: '#94a3b8', strokeWidth: 1.4, rx: 10, dash: '7 5', z: 0 });
  text(d, 80, netY + 18, '«execution environment»  gallery-net — user-defined bridge network', { size: 9.8, bold: true, color: SLATE });
  text(d, 80, netY + 34, 'container-to-container traffic uses service names (auth:4010, postgres:5432); only the ports below are published to the host', { size: 8.8, color: PALETTE.muted });

  const containers = [
    { name: 'web', title: 'Next.js web', port: ':3000 → host', fill: PALETTE.webFill, stroke: PALETTE.webStroke, note: 'image: gallery-web' },
    { name: 'auth', title: 'Auth', port: ':4010 → host', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke, note: 'JWT · roles' },
    { name: 'album', title: 'Album & Sharing', port: ':4011 → host', fill: PALETTE.albumFill, stroke: PALETTE.albumStroke, note: 'albums · links' },
    { name: 'upload', title: 'Upload', port: ':4012 → host', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke, note: 'photos · files' },
    { name: 'worker', title: 'Image Worker', port: ':4013 → host', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke, note: 'no inbound calls' },
    { name: 'notification', title: 'Notification', port: ':4014 → host', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke, note: 'inbox · mail' },
    { name: 'report', title: 'Report', port: ':4015 → host', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke, note: 'PDF · XLSX' },
    { name: 'payment', title: 'Payment', port: ':4016 → host', fill: PALETTE.componentFill, stroke: PALETTE.componentStroke, note: 'mock · Chapa' },
  ];

  const rowY = netY + 64;
  containers.forEach((c, i) => {
    const x = 84 + i * 218;
    box(d, x, rowY, 200, 126, [
      { text: `«container» ${c.name}`, size: 9, bold: true, color: c.stroke },
      { text: c.title, size: 11.4, bold: true, color: PALETTE.ink },
      { text: '«artifact» main.js', size: 8.8, color: PALETTE.muted },
      { text: c.note, size: 8.6, color: PALETTE.muted },
      { text: c.port, size: 9, bold: true, color: c.stroke },
    ], { fill: c.fill, stroke: c.stroke, strokeWidth: 1.4, rx: 8, padding: 6 });
  });

  const infra = [
    { name: 'postgres:16-alpine', title: 'PostgreSQL', port: ':5432 → host', fill: PALETTE.storeFill, stroke: PALETTE.storeStroke, note: 'schema gallery · one owner per table' },
    { name: 'redis:7-alpine', title: 'Redis + BullMQ', port: ':6379 → host', fill: PALETTE.eventFill, stroke: PALETTE.eventStroke, note: 'queues: image · notification' },
    { name: 'bitnamilegacy/minio', title: 'MinIO (S3)', port: ':9000 / :9001 → host', fill: PALETTE.reusedFill, stroke: PALETTE.reusedStroke, note: 'bucket gallery · originals + variants' },
    { name: 'mailhog/mailhog', title: 'MailHog', port: ':1025 / :8025 → host', fill: '#f1f5f9', stroke: SLATE, note: 'SMTP sink · web inbox for the demo' },
  ];
  const infraY = rowY + 158;
  infra.forEach((c, i) => {
    const x = 260 + i * 360;
    box(d, x, infraY, 300, 88, [
      { text: `«container» ${c.name}`, size: 8.8, bold: true, color: c.stroke },
      { text: c.title, size: 11, bold: true, color: PALETTE.ink },
      { text: c.note, size: 8.5, color: PALETTE.muted },
      { text: c.port, size: 8.8, bold: true, color: c.stroke },
    ], { fill: c.fill, stroke: c.stroke, strokeWidth: 1.4, rx: 8, padding: 6 });
  });

  // queue arrow between upload and worker (asynchronous)
  const workerX = 84 + 4 * 218;
  line(d, [[84 + 3 * 218 + 200, rowY + 63], [workerX, rowY + 63]], { color: PALETTE.eventStroke, width: 1.8, dash: '6 4', arrowEnd: 'arrow' });

  // volumes
  const volY = infraY + 108;
  box(d, 260, volY, 300, 44, [{ text: '«volume»  pgdata', size: 9.4, bold: true, color: PALETTE.storeStroke }], {
    type: 'db', fill: '#ffffff', stroke: PALETTE.storeStroke, strokeWidth: 1.4,
  });
  box(d, 980, volY, 300, 44, [{ text: '«volume»  miniodata', size: 9.4, bold: true, color: PALETTE.reusedStroke }], {
    type: 'db', fill: '#ffffff', stroke: PALETTE.reusedStroke, strokeWidth: 1.4,
  });
  line(d, [[410, volY - 2], [410, infraY + 90]], { color: PALETTE.storeStroke, width: 1.5, arrowEnd: 'arrow' });
  line(d, [[1130, volY - 2], [1130, infraY + 90]], { color: PALETTE.reusedStroke, width: 1.5, arrowEnd: 'arrow' });
  text(d, 572, volY + 14, 'mounted at /var/lib/postgresql/data', { size: 8.6, color: PALETTE.muted });
  text(d, 572, volY + 28, 'survives docker compose down (data is kept)', { size: 8.6, color: PALETTE.faint });
  text(d, 1292, volY + 14, 'mounted at /data', { size: 8.6, color: PALETTE.muted });
  text(d, 1292, volY + 28, 'uploads survive container rebuilds', { size: 8.6, color: PALETTE.faint });

  // registry -> host
  line(d, [[1640, 300], [1640, 398]], { color: AMBER, width: 1.9, dash: '6 4', arrowEnd: 'arrow' });
  text(d, 1652, 350, 'docker compose pull', { size: 8.8, bold: true, color: AMBER });
  text(d, 1652, 364, '(optional — compose can build locally)', { size: 8.4, color: PALETTE.muted });

  // developer -> host
  line(d, [[240, 300], [240, 398]], { color: TEAL, width: 2, arrowEnd: 'arrow' });
  text(d, 252, 342, 'docker compose up --build', { size: 8.9, bold: true, color: TEAL });
  text(d, 252, 356, 'builds all eight images, runs migrate once', { size: 8.4, color: PALETTE.muted });

  // ---------------------------------------------------------------- clients
  const clientY = 946;
  box(d, 84, clientY, 470, 82, [
    { text: '«device»  Owner or administrator browser', size: 9, bold: true, color: BLUE },
    { text: 'Chrome or Edge → http://localhost:3000', size: 9.4, color: PALETTE.ink },
    { text: 'session JWT in localStorage · admin shares the same UI', size: 8.7, color: PALETTE.muted },
  ], { fill: PALETTE.webFill, stroke: BLUE, strokeWidth: 1.4, rx: 9, padding: 10, align: 'center' });

  box(d, 584, clientY, 470, 82, [
    { text: '«device»  Guest phone or laptop', size: 9, bold: true, color: GREEN },
    { text: 'opens /s/<token> from a share link or QR code', size: 9.4, color: PALETTE.ink },
    { text: 'public gallery · no account required · views are counted', size: 8.7, color: PALETTE.muted },
  ], { fill: '#f2fbf5', stroke: GREEN, strokeWidth: 1.4, rx: 9, padding: 10, align: 'center' });

  line(d, [[314, clientY - 4], [314, hostY + hostH + 2]], { color: BLUE, width: 1.8, arrowEnd: 'arrow' });
  line(d, [[804, clientY - 4], [804, hostY + hostH + 2]], { color: GREEN, width: 1.8, arrowEnd: 'arrow' });
  text(d, 326, clientY - 22, 'HTTP :3000', { size: 8.7, bold: true, color: BLUE });
  text(d, 816, clientY - 22, 'HTTP :3000 (share link)', { size: 8.7, bold: true, color: GREEN });

  text(d, 1090, clientY + 22, 'Ports are published for the demo: 3000 web · 4010–4016 components ·', { size: 8.8, color: PALETTE.muted });
  text(d, 1090, clientY + 38, '5432 postgres · 6379 redis · 9000/9001 minio · 1025/8025 mailhog.', { size: 8.8, color: PALETTE.muted });
  text(d, 1090, clientY + 58, 'In production only the web reverse proxy and the APIs would be exposed.', { size: 8.8, color: PALETTE.faint });

  addHeader(
    d,
    'Photo Gallery System — UML deployment diagram',
    'UML nodes, execution environments, artefacts, container ports and volumes. The demo host runs every component as one container.',
  );
  return d;
}
