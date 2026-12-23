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

/** Workflow 4 — deployment / CI-CD pipeline driven by GitHub Actions. */
export function buildDeploymentCicd() {
  const d = createDiagram('workflow-4-deployment-cicd', 'Workflow 4 — Deployment and CI/CD pipeline', 1900, 1210);

  const card = (x, y, w, h, kicker, title, lines, opts = {}) => {
    const body = [
      { text: title, size: 13.5, bold: true, color: opts.titleColor ?? PALETTE.ink },
      ...lines.map((l) => (typeof l === 'string' ? { text: l, size: 9.6, color: PALETTE.muted } : l)),
    ];
    return box(d, x, y, w, h, body, {
      fill: opts.fill ?? '#ffffff',
      stroke: opts.stroke ?? SLATE,
      strokeWidth: 1.7,
      rx: 11,
      align: 'left',
      padding: 16,
      kicker: [{ text: kicker, size: 9.2, bold: true, color: opts.stroke ?? SLATE }],
    });
  };

  const item = (t, color = PALETTE.muted) => ({ text: `•  ${t}`, size: 9.6, color });
  const code = (t) => ({ text: `•  ${t}`, size: 9.4, color: PALETTE.ink });

  // ------------------------------------------------------------------ row 1
  card(40, 64, 400, 196, 'TRIGGER · GITHUB', 'Push or pull request', [
    item('push to main, any pull request, manual run'),
    item('workflow: .github/workflows/ci.yml'),
    item('concurrency group cancels superseded runs'),
    { text: 'Monorepo under test', size: 9.8, bold: true, color: PALETTE.ink },
    item('packages/* · services/* (7) · apps/web · tests/*'),
  ], { stroke: PURPLE, fill: '#faf7ff' });

  card(560, 64, 560, 196, 'JOB 1 · QUALITY · ubuntu-latest', 'Typecheck, contracts and unit tests', [
    code('actions/checkout@v4 · actions/setup-node@v4 (Node 22, npm cache)'),
    code('npm ci --no-audit --no-fund · prisma generate'),
    code('npm run typecheck — every workspace, strict TypeScript'),
    code('npm run validate:contracts — 6 OpenAPI + 1 AsyncAPI, 252 refs'),
    code('npm test — 8 workspaces, 70 unit tests'),
    code('docker compose config --quiet — compose file is valid'),
  ], { stroke: BLUE, fill: '#f5f9ff' });

  // annotation panel to the right of quality
  box(d, 1250, 64, 610, 196, [
    { text: 'How the pipeline is organised', size: 11.5, bold: true, color: PALETTE.ink },
    { text: '•  quality is the gate: integration and docker both declare needs: quality and then run in parallel.', size: 9.5, color: PALETTE.muted },
    { text: '•  integration proves behaviour against real PostgreSQL 16 and Redis 7 service containers.', size: 9.5, color: PALETTE.muted },
    { text: '•  docker builds one image per deployable component (matrix of 8: seven services + web).', size: 9.5, color: PALETTE.muted },
    { text: '•  A red check blocks the merge; the component log is printed when integration fails.', size: 9.5, color: PALETTE.muted },
    { text: '•  Every job runs on every push and pull request (deliverable 2).', size: 9.5, bold: true, color: PALETTE.ink },
  ], { fill: '#f8fafc', stroke: '#cbd5e1', dash: '6 4', align: 'left', padding: 16, rx: 11 });

  line(d, [[440, 162], [558, 162]], { color: PURPLE, width: 2, arrowEnd: 'arrow' });
  text(d, 499, 146, 'runs', { align: 'center', size: 9.2, bold: true, color: PURPLE });

  // ------------------------------------------------------------------ row 2
  const y2 = 352;
  card(110, y2, 760, 268, 'JOB 2 · INTEGRATION · needs: quality', 'Integration and contract tests on live services', [
    { text: 'Service containers started by GitHub Actions', size: 9.8, bold: true, color: PALETTE.ink },
    item('postgres:16-alpine (pg_isready health check) · redis:7-alpine (redis-cli ping)'),
    { text: 'Steps', size: 9.8, bold: true, color: PALETTE.ink },
    code('npx prisma migrate deploy · npm run db:seed (3 demo accounts, 3 albums)'),
    code('node scripts/dev.mjs auth album upload worker notify report payment &'),
    code('poll GET /health on :4010–:4016 (60 attempts, one second apart)'),
    code('npm run test:integration — 15 tests: end-to-end flows + contract checks'),
    item('each HTTP response is validated against the OpenAPI schema for its route;'),
    item('AsyncAPI channels, consumers and payload types are checked statically'),
    item('on failure: cat /tmp/components.log prints the component output'),
  ], { stroke: TEAL, fill: '#f2fbf8' });

  card(1030, y2, 760, 268, 'JOB 3 · DOCKER · needs: quality · matrix × 8', 'One container image per component', [
    { text: 'Matrix (fail-fast: false — every image is attempted)', size: 9.8, bold: true, color: PALETTE.ink },
    item('auth · album · upload · worker · notification · report · payment → docker/Dockerfile'),
    item('web → apps/web/Dockerfile (next build + next start)'),
    { text: 'Steps', size: 9.8, bold: true, color: PALETTE.ink },
    code('docker/setup-buildx-action@v3'),
    code('docker/build-push-action@v6 with build-arg SERVICE=<name> for services'),
    code('tags gallery-<name>:ci · push: false (packaging is proven, nothing is published)'),
    code('cache-from / cache-to: type=gha, scope=<name> (GitHub Actions cache)'),
    item('the same Dockerfile copies the workspace manifests, runs npm ci, builds the'),
    item('service with tsc and starts node dist/<service>/src/main.js'),
  ], { stroke: AMBER, fill: '#fffaf0' });

  // quality -> integration / docker
  line(d, [[760, 260], [760, 304], [490, 304], [490, y2 - 2]], { color: TEAL, width: 2, arrowEnd: 'arrow' });
  line(d, [[920, 260], [920, 304], [1410, 304], [1410, y2 - 2]], { color: AMBER, width: 2, arrowEnd: 'arrow' });
  text(d, 640, 316, 'needs: quality', { align: 'center', size: 9, bold: true, color: TEAL, bg: true });
  text(d, 1216, 316, 'needs: quality', { align: 'center', size: 9, bold: true, color: AMBER, bg: true });

  // ------------------------------------------------------------------ row 3
  const y3 = 692;
  card(430, y3, 1040, 170, 'RESULT · AFTER BOTH JOBS SUCCEED', 'Green pipeline and deployable artefacts', [
    { text: 'Required status checks green on the commit', size: 9.8, bold: true, color: PALETTE.ink },
    item('15/15 integration tests passed · every response matched its OpenAPI contract'),
    item('8/8 container images built from the same commit (tags gallery-<name>:ci)'),
    item('images can be pushed to a registry (e.g. ghcr.io/<org>/gallery-<name>:<sha>) and pulled by any host'),
    item('the same commit can then be deployed with docker compose up --build (next box)'),
  ], { stroke: PURPLE, fill: '#faf7ff' });

  // integration/docker -> result
  line(d, [[490, y2 + 268], [490, 652], [700, 652], [700, y3 - 2]], { color: TEAL, width: 2, arrowEnd: 'arrow' });
  line(d, [[1410, y2 + 268], [1410, 652], [1200, 652], [1200, y3 - 2]], { color: AMBER, width: 2, arrowEnd: 'arrow' });
  text(d, 595, 664, 'tests passed', { align: 'center', size: 9, bold: true, color: TEAL, bg: true });
  text(d, 1305, 664, 'all images built', { align: 'center', size: 9, bold: true, color: AMBER, bg: true });

  // ------------------------------------------------------------------ row 4: deployment target
  const bandY = 932;
  box(d, 40, bandY, 1820, 212, [], { fill: '#f8fafc', stroke: SLATE, strokeWidth: 1.7, rx: 12, z: 0 });
  text(d, 66, bandY + 24, 'Deployment target — docker compose up --build', { size: 13, bold: true, color: PALETTE.ink });
  text(d, 66, bandY + 44, 'One command builds eight images, runs the migration job once, then starts eight application containers plus four infrastructure containers; health checks gate startup order.', { size: 9.6, color: PALETTE.muted });

  const group = (x, title, chips, chipW, rowsY) => {
    text(d, x, bandY + 74, title, { size: 9.4, bold: true, color: SLATE });
    chips.forEach((c, i) => {
      const perRow = Math.floor(chipW.cols ?? 4);
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const cx = x + col * (chipW.w + chipW.gap);
      const cy = rowsY + row * (chipW.h + chipW.gap);
      box(d, cx, cy, chipW.w, chipW.h, [{ text: c, size: 9.1, bold: true, color: PALETTE.ink }], {
        fill: c.includes(':') ? '#eef4fb' : '#ffffff',
        stroke: chipW.stroke ?? PALETTE.componentStroke,
        strokeWidth: 1.2,
        rx: 7,
        padding: 4,
      });
    });
  };

  group(66, 'Edge and component containers (8 containers)', ['web :3000', 'auth :4010', 'album :4011', 'upload :4012', 'worker :4013', 'notification :4014', 'report :4015', 'payment :4016'], { w: 132, h: 34, gap: 9, cols: 4, stroke: PALETTE.componentStroke }, bandY + 92);

  group(660, 'Infrastructure containers', ['postgres :5432', 'redis :6379', 'minio :9000 / :9001', 'mailhog :1025 / :8025'], { w: 168, h: 34, gap: 9, cols: 2, stroke: SLATE }, bandY + 92);
  text(d, 660, bandY + 188, 'volumes: pgdata (PostgreSQL) · miniodata (MinIO)', { size: 9, color: PALETTE.muted });

  group(1136, 'Post-deploy verification', ['GET /health on every component', 'node scripts/smoke.mjs — 45 checks', 'seed: admin · owner · viewer accounts', 'sign in → upload → share → report'], { w: 168, h: 34, gap: 9, cols: 2, stroke: GREEN }, bandY + 92);
  box(d, 1500, bandY + 70, 330, 122, [
    { text: 'Demo host', size: 10.5, bold: true, color: PALETTE.ink },
    { text: 'Docker Desktop or Docker Engine', size: 9.3, color: PALETTE.muted },
    { text: '+ Compose v2 · 4 GB RAM · 8 GB disk', size: 9.3, color: PALETTE.muted },
    { text: 'browser at http://localhost:3000', size: 9.3, bold: true, color: TEAL },
    { text: 'MailHog inbox at http://localhost:8025', size: 9.3, color: PALETTE.muted },
  ], { fill: '#ffffff', stroke: TEAL, rx: 8, strokeWidth: 1.4, align: 'left', padding: 12 });

  // result -> deployment
  line(d, [[950, y3 + 170], [950, bandY - 2]], { color: PURPLE, width: 2, arrowEnd: 'arrow' });
  text(d, 962, 904, 'deploy from the tested commit', { size: 9, bold: true, color: PURPLE });

  // footer
  text(d, 44, 1172, 'Continuous loop: every push re-runs all three jobs; a failing step blocks the merge and the log shows which component broke.', { size: 9.3, color: PALETTE.faint });
  text(d, 1856, 1172, 'SWEG5107 · P11', { align: 'right', size: 9.3, color: PALETTE.faint });

  addHeader(
    d,
    'Workflow 4 — Deployment and CI/CD pipeline (GitHub Actions → Docker Compose)',
    'Every push to main and every pull request runs three jobs. integration and docker run in parallel once quality is green.',
  );
  return d;
}
