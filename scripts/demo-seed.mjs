/**
 * Creates (or reuses) a ready-to-show backup album for the live demo.
 *
 * The live demo creates its own album from the UI. This script is the safety
 * net: it signs in as the seeded owner over the public REST contracts, creates
 * a private wedding album, uploads the three synthetic photos in
 * `docs/demo/photos`, waits for the worker, and creates a seven-day share link.
 *
 *   npm run demo:seed
 *
 * Requires the stack to be running and the database to be seeded.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const AUTH = process.env.AUTH_SERVICE_URL ?? 'http://localhost:4010';
const ALBUM = process.env.ALBUM_SERVICE_URL ?? 'http://localhost:4011';
const UPLOAD = process.env.UPLOAD_SERVICE_URL ?? 'http://localhost:4012';
const REPORT = process.env.REPORT_SERVICE_URL ?? 'http://localhost:4015';

const EMAIL = 'meron@gallery.local';
const PASSWORD = 'Password123!';
const TITLE = 'Live Demo Backup - Wedding';
const PHOTOS = ['01-golden-hour.jpg', '02-candlelit-table.jpg', '03-evening-dance.jpg'];

async function json(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new Error(`${options.method ?? 'GET'} ${url} -> ${response.status} ${JSON.stringify(body)}`);
  }
  return body;
}

const session = await json(`${AUTH}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
const authorization = { authorization: `Bearer ${session.token}` };

const albums = await json(`${ALBUM}/albums`, { headers: authorization });
let album = albums.find((entry) => entry.title === TITLE);

if (!album) {
  album = await json(`${ALBUM}/albums`, {
    method: 'POST',
    headers: { ...authorization, 'content-type': 'application/json' },
    body: JSON.stringify({
      title: TITLE,
      description: 'Synthetic backup album for the SWEG5107 live demo. Three generated photos.',
      purpose: 'WEDDING',
      visibility: 'PRIVATE',
    }),
  });
  console.log(`Created album ${album.id}`);
} else {
  console.log(`Reusing album ${album.id}`);
}

let detail = await json(`${ALBUM}/albums/${album.id}`, { headers: authorization });

if (detail.photos.length === 0) {
  const form = new FormData();
  for (const name of PHOTOS) {
    const bytes = await readFile(join(root, 'docs', 'demo', 'photos', name));
    form.append('files', new Blob([bytes], { type: 'image/jpeg' }), name);
  }
  const created = await json(`${UPLOAD}/albums/${album.id}/photos`, {
    method: 'POST',
    headers: authorization,
    body: form,
  });
  console.log(`Uploaded ${created.length} photos (status ${created.map((photo) => photo.status).join(', ')})`);
} else {
  console.log(`Album already has ${detail.photos.length} photos`);
}

const deadline = Date.now() + 30_000;
for (;;) {
  detail = await json(`${ALBUM}/albums/${album.id}`, { headers: authorization });
  const ready = detail.photos.filter((photo) => photo.status === 'READY').length;
  const failed = detail.photos.filter((photo) => photo.status === 'FAILED');
  if (failed.length > 0) throw new Error(`Worker failed: ${failed.map((photo) => photo.error).join('; ')}`);
  if (ready === detail.photos.length && ready > 0) break;
  if (Date.now() > deadline) throw new Error(`Timed out waiting for the worker (${ready}/${detail.photos.length} ready)`);
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

let share = (detail.shareLinks ?? []).find((link) => link.state === 'ACTIVE');
if (!share) {
  share = await json(`${ALBUM}/albums/${album.id}/share-links`, {
    method: 'POST',
    headers: { ...authorization, 'content-type': 'application/json' },
    body: JSON.stringify({
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      recipientEmail: null,
    }),
  });
  console.log('Created a seven-day share link');
}

// Pre-render one PDF and one Excel export so the demo has a fallback if the
// browser or the export route misbehaves on stage.
const exportDir = join(root, 'docs', 'demo', 'exports');
await mkdir(exportDir, { recursive: true });

for (const format of ['pdf', 'xlsx']) {
  const response = await fetch(`${REPORT}/reports/gallery/export?format=${format}`, {
    headers: authorization,
  });
  if (!response.ok) {
    throw new Error(`GET report export ${format} -> ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const target = join(exportDir, `gallery-report-sample.${format}`);
  await writeFile(target, bytes);
  const info = await stat(target);
  console.log(`Saved ${target} (${Math.round(info.size / 1024)} KB)`);
}

console.log('\nBackup album is ready:');
console.log(`  Owner login   ${EMAIL} / ${PASSWORD}`);
console.log(`  Owner URL     http://localhost:3000/albums/${album.id}`);
console.log(`  Guest URL     ${share.url}`);
console.log(`  Photos        ${detail.photos.length} READY`);
console.log(`  Exports       docs/demo/exports/`);
