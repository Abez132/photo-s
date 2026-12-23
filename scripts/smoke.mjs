#!/usr/bin/env node
/**
 * End-to-end smoke test across all six HTTP components (the worker is covered
 * indirectly through photo processing) and the event bus.
 *
 *   node scripts/smoke.mjs
 *
 * Requires: docker compose infrastructure up, migrations applied, seed run and
 * every component running (`node scripts/dev.mjs`). Prints one line per step and
 * exits non-zero on the first failure.
 *
 * The Premium subscription and the Free-tier 402 checks run against a fresh
 * temporary OWNER account so the seeded demo accounts stay on the Free tier.
 * The photo-per-album cap (500) is covered by the unit tests and the
 * integration suite; the same 402 PREMIUM_REQUIRED contract is exercised here
 * through the 10-album cap.
 */
import sharp from 'sharp';

const URLS = {
  auth: process.env.AUTH_SERVICE_URL ?? 'http://localhost:4010',
  album: process.env.ALBUM_SERVICE_URL ?? 'http://localhost:4011',
  upload: process.env.UPLOAD_SERVICE_URL ?? 'http://localhost:4012',
  notification: process.env.NOTIFICATION_SERVICE_URL ?? 'http://localhost:4014',
  report: process.env.REPORT_SERVICE_URL ?? 'http://localhost:4015',
  payment: process.env.PAYMENT_SERVICE_URL ?? 'http://localhost:4016',
};

let passed = 0;
const failures = [];
/** Albums this run created; cleaned up even when a later step fails. */
const trackedAlbums = [];

function track(token, albumId) {
  trackedAlbums.push({ token, albumId });
}

function untrack(albumId) {
  const index = trackedAlbums.findIndex((entry) => entry.albumId === albumId);
  if (index >= 0) trackedAlbums.splice(index, 1);
}

function ok(label, extra = '') {
  passed += 1;
  console.log(`  \x1b[32mok\x1b[0m  ${label}${extra ? ` \x1b[90m(${extra})\x1b[0m` : ''}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(`assertion failed: ${message}`);
}

async function call(service, path, { method = 'GET', token, body, form, query } = {}) {
  const url = new URL(path, `${URLS[service]}/`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(url, { method, headers, body: payload });
  const text = await response.text();
  const parsed = text ? tryJson(text) : null;
  return { status: response.status, body: parsed, headers: response.headers, response };
}

function tryJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function raw(service, path, token) {
  const response = await fetch(new URL(path, `${URLS[service]}/`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: response.status, buffer: Buffer.from(await response.arrayBuffer()), headers: response.headers };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForNotification(token, matches, attempts = 40) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await wait(500);
    const list = await call('notification', '/notifications', { token, query: { limit: 200 } });
    const rows = Array.isArray(list.body) ? list.body : [];
    const found = rows.find(matches);
    if (found) return found;
  }
  return null;
}

async function deleteAlbum(token, albumId, { required = true } = {}) {
  const deleted = await call('album', `/albums/${albumId}`, { method: 'DELETE', token });
  if (required) assert(deleted.status === 204, `album ${albumId} delete failed: ${deleted.status}`);
  return deleted;
}

async function cleanup() {
  for (const { token, albumId } of trackedAlbums.splice(0).reverse()) {
    try {
      await deleteAlbum(token, albumId, { required: false });
    } catch {
      /* best-effort cleanup */
    }
  }
}

async function main() {
  console.log('\nPhoto Gallery System - end-to-end smoke test\n');

  // 1. health ---------------------------------------------------------------
  for (const component of Object.keys(URLS)) {
    const health = await call(component, '/health');
    assert(health.status === 200, `${component} health returned ${health.status}`);
  }
  ok('all six HTTP components report /health = 200');

  // 2. auth -----------------------------------------------------------------
  const ownerLogin = await call('auth', '/auth/login', {
    method: 'POST',
    body: { email: 'meron@gallery.local', password: 'Password123!' },
  });
  assert(ownerLogin.status === 200, 'owner login failed');
  const owner = ownerLogin.body;
  ok('owner login', `${owner.user.role} ${owner.user.email} (${owner.user.tier})`);

  const adminLogin = await call('auth', '/auth/login', {
    method: 'POST',
    body: { email: 'admin@gallery.local', password: 'Password123!' },
  });
  assert(adminLogin.status === 200, 'admin login failed');
  const admin = adminLogin.body;
  ok('admin login', admin.user.role);

  const badLogin = await call('auth', '/auth/login', {
    method: 'POST',
    body: { email: 'meron@gallery.local', password: 'wrong-password' },
  });
  assert(badLogin.status === 400, 'wrong password should be rejected');
  ok('wrong password rejected with 400');

  const forbidden = await call('album', '/albums', { token: null });
  assert(forbidden.status === 401, 'album list must require a token');
  ok('album list without token returns 401');

  // 3. album ----------------------------------------------------------------
  const albumList = await call('album', '/albums', { token: owner.token });
  assert(albumList.status === 200 && Array.isArray(albumList.body), 'album list failed');
  ok('owner sees seeded albums', `${albumList.body.length} albums`);

  // Remove leftovers from an interrupted earlier run so repeated smoke runs do
  // not creep toward the Free-tier album limit.
  for (const stale of albumList.body.filter((item) => item.title.startsWith('Smoke test '))) {
    await call('album', `/albums/${stale.id}`, { method: 'DELETE', token: owner.token });
  }

  const usageBefore = await call('album', '/albums/usage', { token: owner.token });
  assert(usageBefore.status === 200, 'album usage failed');

  const created = await call('album', '/albums', {
    method: 'POST',
    token: owner.token,
    body: {
      title: `Smoke test ${new Date().toISOString().slice(11, 19)}.${Math.floor(Math.random() * 1000)}`,
      description: 'Created by scripts/smoke.mjs',
      purpose: 'FRIENDS',
      visibility: 'PRIVATE',
    },
  });
  assert(created.status === 201, `album creation failed: ${created.status} ${JSON.stringify(created.body)}`);
  const album = created.body;
  track(owner.token, album.id);
  ok('album created', album.id);

  const adminSeesAll = await call('album', '/albums', { token: admin.token });
  assert(
    adminSeesAll.body.some((item) => item.id === album.id),
    'admin should see every album',
  );
  ok('admin sees albums of all owners', `${adminSeesAll.body.length} albums`);

  const viewerLogin = await call('auth', '/auth/login', {
    method: 'POST',
    body: { email: 'viewer@gallery.local', password: 'Password123!' },
  });
  assert(viewerLogin.status === 200, 'viewer login failed');
  const viewer = viewerLogin.body;
  const viewerUpload = await call('upload', `/albums/${album.id}/photos`, {
    method: 'POST',
    token: viewer.token,
    form: new FormData(),
  });
  assert([403, 400].includes(viewerUpload.status), `viewer upload should be refused, got ${viewerUpload.status}`);
  ok("viewer cannot upload to someone else's album", `HTTP ${viewerUpload.status}`);

  // 4. upload + worker ------------------------------------------------------
  const form = new FormData();
  for (const [index, colour] of [
    { r: 190, g: 120, b: 90 },
    { r: 70, g: 110, b: 120 },
  ].entries()) {
    const jpeg = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: colour },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
    form.append('files', new Blob([jpeg], { type: 'image/jpeg' }), `smoke-${index}.jpg`);
  }

  const started = Date.now();
  const uploaded = await call('upload', `/albums/${album.id}/photos`, {
    method: 'POST',
    token: owner.token,
    form,
  });
  assert(uploaded.status === 201, `upload failed: ${uploaded.status} ${JSON.stringify(uploaded.body)}`);
  assert(uploaded.body.length === 2, 'expected two photos');
  assert(uploaded.body.every((photo) => photo.status === 'PENDING'), 'new photos must start as PENDING');
  ok('two photos uploaded', 'status PENDING, event published');

  let detail;
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await wait(500);
    detail = await call('album', `/albums/${album.id}`, { token: owner.token });
    ready = detail.body.photos.every((photo) => photo.status === 'READY');
    if (ready) break;
  }
  assert(ready, 'the worker did not finish processing the photos in 20 s');
  const elapsed = Date.now() - started;
  assert(detail.body.photos[0].thumbnailUrl, 'thumbnail URL missing');
  assert(detail.body.photos[0].width === 1200 && detail.body.photos[0].height === 800, 'dimensions not recorded');
  ok('worker generated thumbnails and previews', `${elapsed} ms, album detail shows READY`);

  const thumbnail = await raw('upload', new URL(detail.body.photos[0].thumbnailUrl).pathname);
  assert(thumbnail.status === 200, 'thumbnail fetch failed');
  assert(thumbnail.headers.get('content-type') === 'image/webp', 'thumbnail should be webp');
  // The smoke images are flat colours, so the WebP payload is tiny; the format
  // and dimensions below are the meaningful assertions.
  assert(thumbnail.buffer.length > 20, 'thumbnail looks empty');
  const thumbMeta = await sharp(thumbnail.buffer).metadata();
  assert(thumbMeta.width <= 480, `thumbnail must be <= 480 px wide, got ${thumbMeta.width}`);
  ok('thumbnail bytes served by upload component', `${thumbMeta.width}x${thumbMeta.height}, ${thumbnail.buffer.length} B`);

  const original = await raw('upload', new URL(detail.body.photos[0].fileUrl).pathname);
  assert(original.status === 200 && original.buffer.length > 1000, 'original download failed');
  ok('original served', `${original.buffer.length} B`);

  // 5. sharing --------------------------------------------------------------
  const share = await call('album', `/albums/${album.id}/share-links`, {
    method: 'POST',
    token: owner.token,
    body: { expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
  });
  assert(share.status === 201, `share link creation failed: ${share.status}`);
  assert(share.body.token.length >= 16, 'share token too short');
  assert(share.body.state === 'ACTIVE', 'share link should be active');
  ok('expiring share link created', `expires ${share.body.expiresAt?.slice(0, 10)}`);

  const publicView = await call('album', `/public/share-links/${share.body.token}`);
  assert(publicView.status === 200, `public share view failed: ${publicView.status}`);
  assert(publicView.body.photos.length === 2, 'public view should list both photos');
  ok('share link opens without authentication', `${publicView.body.album.title}`);

  const qr = await raw('album', `/public/share-links/${share.body.token}/qr.png`);
  assert(qr.status === 200 && qr.headers.get('content-type')?.startsWith('image/png'), 'QR generation failed');
  ok('QR code generated', `${qr.buffer.length} B PNG`);

  const comment = await call('album', `/public/share-links/${share.body.token}/comments`, {
    method: 'POST',
    body: { authorName: 'Guest Visitor', body: 'Lovely colours in the second frame.' },
  });
  assert(comment.status === 201, `guest comment failed: ${comment.status}`);
  ok('anonymous visitor commented through the share link');

  const revoked = await call('album', `/share-links/${share.body.id}`, {
    method: 'DELETE',
    token: owner.token,
  });
  assert(revoked.status === 200 && revoked.body.state === 'REVOKED', 'revoke failed');
  const afterRevoke = await call('album', `/public/share-links/${share.body.token}`);
  assert(afterRevoke.status === 410, `revoked link should return 410, got ${afterRevoke.status}`);
  ok('revoked link returns 410 Gone');

  const secondShare = await call('album', `/albums/${album.id}/share-links`, {
    method: 'POST',
    token: owner.token,
    body: {},
  });
  assert(secondShare.status === 201, 'second share link failed');
  ok('non-expiring link created', secondShare.body.state);

  // 5b. following + new-photo notification ----------------------------------
  const privateFollow = await call('album', `/albums/${album.id}/follow`, {
    method: 'POST',
    token: viewer.token,
  });
  assert(privateFollow.status === 403, `private album follow should be 403, got ${privateFollow.status}`);
  ok('private album refuses a direct follow without an invitation');

  const follow = await call('album', `/public/share-links/${secondShare.body.token}/follow`, {
    method: 'POST',
    token: viewer.token,
  });
  assert(follow.status === 201, `follow through invitation failed: ${follow.status}`);
  assert(follow.body.following === true && follow.body.followers === 1, 'follow state unexpected');
  ok('viewer followed the private album through its invitation link');

  const following = await call('album', '/albums/following', { token: viewer.token });
  assert(following.status === 200, 'following list failed');
  const followed = following.body.find((item) => item.id === album.id);
  assert(followed, 'followed album missing from /albums/following');
  assert(followed.viewVia === 'INVITE', `expected viewVia INVITE, got ${followed.viewVia}`);
  assert(followed.viewUrl === secondShare.body.url, 'followed album viewUrl should be the invitation link');
  ok('following list returns the invitation view URL');

  const thirdBytes = await sharp({
    create: { width: 900, height: 600, channels: 3, background: { r: 160, g: 90, b: 120 } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
  const thirdForm = new FormData();
  thirdForm.append('files', new Blob([thirdBytes], { type: 'image/jpeg' }), 'smoke-follower.jpg');
  const thirdUpload = await call('upload', `/albums/${album.id}/photos`, {
    method: 'POST',
    token: owner.token,
    form: thirdForm,
  });
  assert(thirdUpload.status === 201, `third photo upload failed: ${thirdUpload.status}`);
  const thirdId = thirdUpload.body[0].id;

  const followerNotice = await waitForNotification(
    viewer.token,
    (row) => row.type === 'album.new_photo' && row.meta?.photoId === thirdId,
  );
  assert(followerNotice, 'follower did not receive album.new_photo for the new photo');
  assert(followerNotice.meta?.albumId === album.id, 'follower notification has the wrong album');
  assert(followerNotice.meta?.follow === true, 'follower notification missing the follow marker');
  ok('follower received album.new_photo when the photo became READY');

  const ownerInbox = await call('notification', '/notifications', {
    token: owner.token,
    query: { limit: 200 },
  });
  assert(
    Array.isArray(ownerInbox.body) &&
      !ownerInbox.body.some((row) => row.type === 'album.new_photo' && row.meta?.albumId === album.id),
    'the album owner must not receive a follower notification for their own album',
  );
  ok('owner did not receive their own follower notification');

  const unfollow = await call('album', `/albums/${album.id}/follow`, {
    method: 'DELETE',
    token: viewer.token,
  });
  assert(unfollow.status === 204, `unfollow failed: ${unfollow.status}`);
  const followingAfter = await call('album', '/albums/following', { token: viewer.token });
  assert(
    !followingAfter.body.some((item) => item.id === album.id),
    'unfollowed album still listed',
  );
  ok('viewer unfollowed the album');

  // Refresh detail so the report section sees the third (READY) photo.
  let thirdReady = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    detail = await call('album', `/albums/${album.id}`, { token: owner.token });
    thirdReady = detail.body.photos.length === 3 && detail.body.photos.every((photo) => photo.status === 'READY');
    if (thirdReady) break;
    await wait(500);
  }
  assert(thirdReady, 'the third photo was not processed in time');

  // 6. notifications --------------------------------------------------------
  let notifications = null;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await wait(500);
    notifications = await call('notification', '/notifications', { token: owner.token, query: { limit: 200 } });
    const types = new Set(notifications.body.map((item) => item.type));
    if (types.has('photo.ready') && types.has('comment.created') && types.has('album.shared.owner')) break;
  }
  const types = new Set(notifications.body.map((item) => item.type));
  assert(types.has('photo.ready'), 'missing photo.ready notification');
  assert(types.has('comment.created'), 'missing comment.created notification');
  assert(types.has('album.shared.owner'), 'missing album.shared notification');
  ok('event bus delivered owner notifications', [...types].join(', '));

  const unread = await call('notification', '/notifications/unread-count', { token: owner.token });
  assert(unread.body.count > 0, 'unread count should be positive');
  const firstUnread = notifications.body.find((item) => !item.readAt);
  const marked = await call('notification', `/notifications/${firstUnread.id}/read`, {
    method: 'PATCH',
    token: owner.token,
    body: { read: true },
  });
  assert(marked.status === 200 && marked.body.readAt, 'marking as read failed');
  ok('notification marked as read', `unread was ${unread.body.count}`);

  // 7. report ---------------------------------------------------------------
  await call('report', '/events', { method: 'POST', body: { albumId: album.id, type: 'VIEW' } });
  await call('report', '/events', { method: 'POST', body: { albumId: album.id, type: 'VIEW' } });
  await call('report', '/events', {
    method: 'POST',
    body: { albumId: album.id, type: 'DOWNLOAD', photoId: detail.body.photos[0].id },
  });
  await wait(300);

  const report = await call('report', '/reports/gallery', { token: owner.token });
  assert(report.status === 200, 'report failed');
  const row = report.body.byAlbum.find((item) => item.albumId === album.id);
  assert(row, 'album missing from report');
  assert(row.views === 2, `expected 2 views, got ${row.views}`);
  assert(row.downloads === 1, `expected 1 download, got ${row.downloads}`);
  assert(row.photos === 3, `expected 3 photos, got ${row.photos}`);
  assert(row.storageBytes > 0, 'storage bytes should be positive');
  ok('report aggregates views, downloads and storage', `${report.body.totals.albums} albums total`);

  const filtered = await call('report', '/reports/gallery', {
    token: owner.token,
    query: { purpose: 'WEDDING' },
  });
  assert(
    filtered.body.byAlbum.every((item) => item.purpose === 'WEDDING'),
    'purpose filter not applied',
  );
  ok('purpose filter applied', `${filtered.body.byAlbum.length} wedding album(s)`);

  const adminReport = await call('report', '/reports/gallery', { token: admin.token });
  assert(adminReport.body.totals.albums >= report.body.totals.albums, 'admin should see at least as much');
  ok('admin report covers every owner', `${adminReport.body.totals.albums} albums`);

  const pdf = await raw('report', '/reports/gallery/export?format=pdf', owner.token);
  assert(pdf.status === 200, `PDF export failed: ${pdf.status}`);
  assert(pdf.headers.get('content-type') === 'application/pdf', 'wrong PDF content type');
  assert(pdf.buffer.subarray(0, 4).toString() === '%PDF', 'PDF magic bytes missing');
  ok('PDF export', `${Math.round(pdf.buffer.length / 1024)} KB`);

  const xlsx = await raw('report', '/reports/gallery/export?format=xlsx', owner.token);
  assert(xlsx.status === 200, `Excel export failed: ${xlsx.status}`);
  assert(xlsx.buffer.subarray(0, 2).toString() === 'PK', 'XLSX must be a zip container');
  ok('Excel export', `${Math.round(xlsx.buffer.length / 1024)} KB`);

  // 8. Premium subscription + album limit (temporary owner account) ---------
  const plan = await call('payment', '/payments/plan');
  assert(plan.status === 200, `plan endpoint failed: ${plan.status}`);
  assert(plan.body.plan === 'PREMIUM', 'plan should be PREMIUM');
  assert(plan.body.priceCents > 0, 'plan price should be positive');
  assert(plan.body.limits?.freeAlbums === 10, 'free album limit should be 10');
  assert(plan.body.limits?.freePhotosPerAlbum === 500, 'free photo limit should be 500');
  ok(
    'Premium plan and Free-tier limits served',
    `${(plan.body.priceCents / 100).toFixed(2)} ${plan.body.currency}, ${plan.body.limits.freeAlbums} albums / ${plan.body.limits.freePhotosPerAlbum} photos`,
  );

  const runId = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
  const trialEmail = `smoke-premium-${runId}@gallery.test`;
  const registration = await call('auth', '/auth/register', {
    method: 'POST',
    body: { email: trialEmail, name: 'Smoke Trial Owner', password: 'SmokePass123!', role: 'OWNER' },
  });
  assert(registration.status === 201, `trial registration failed: ${registration.status}`);
  const trial = registration.body;
  assert(trial.user.tier === 'FREE', 'a new account must start on the Free tier');
  ok('temporary Free-tier owner registered', trial.user.email);

  for (let index = 0; index < plan.body.limits.freeAlbums; index += 1) {
    const filler = await call('album', '/albums', {
      method: 'POST',
      token: trial.token,
      body: { title: `Smoke limit ${runId} #${index + 1}`, purpose: 'GROUP', visibility: 'PRIVATE' },
    });
    assert(filler.status === 201, `trial album ${index + 1} failed: ${filler.status}`);
    track(trial.token, filler.body.id);
  }

  const overLimit = await call('album', '/albums', {
    method: 'POST',
    token: trial.token,
    body: { title: `Smoke limit ${runId} overflow`, purpose: 'GROUP' },
  });
  assert(overLimit.status === 402, `11th Free album should return 402, got ${overLimit.status}`);
  assert(overLimit.body.error?.code === 'PREMIUM_REQUIRED', '402 should use PREMIUM_REQUIRED');
  assert(overLimit.body.error?.details?.resource === 'ALBUM', '402 details should name the ALBUM resource');
  assert(overLimit.body.error?.details?.upgrade === '/account', '402 details should point at /account');
  ok('Free tier stops the 11th album with 402 PREMIUM_REQUIRED', 'details.upgrade=/account');

  const purchase = await call('payment', '/payments', {
    method: 'POST',
    token: trial.token,
    body: { plan: 'PREMIUM' },
  });
  assert(purchase.status === 201, `payment creation failed: ${purchase.status}`);
  assert(purchase.body.status === 'PENDING', 'new payment must be PENDING');
  assert(purchase.body.plan === 'PREMIUM', 'payment must be for the Premium plan');
  assert(purchase.body.provider === 'mock', 'default provider should be mock');
  assert(purchase.body.amountCents === plan.body.priceCents, 'payment amount should match the plan price');
  assert(purchase.body.currency === plan.body.currency, 'payment currency should match the plan');
  assert(purchase.body.checkoutUrl?.includes(`/checkout/${purchase.body.id}`), 'checkout URL missing');
  ok('Premium checkout created through the mock adapter', `${purchase.body.amountCents} ${purchase.body.currency} cents`);

  const confirmed = await call('payment', `/payments/${purchase.body.id}/confirm`, {
    method: 'POST',
    token: trial.token,
  });
  assert(confirmed.status === 200 && confirmed.body.status === 'SUCCEEDED', 'payment confirmation failed');
  assert(confirmed.body.paidAt, 'paidAt missing');
  ok('sandbox payment confirmed');

  const confirmedAgain = await call('payment', `/payments/${purchase.body.id}/confirm`, {
    method: 'POST',
    token: trial.token,
  });
  assert(
    confirmedAgain.status === 200 &&
      confirmedAgain.body.status === 'SUCCEEDED' &&
      confirmedAgain.body.paidAt === confirmed.body.paidAt,
    'confirm should be idempotent',
  );
  ok('confirmation is idempotent');

  const trialMe = await call('auth', '/auth/me', { token: trial.token });
  assert(trialMe.status === 200 && trialMe.body.tier === 'PREMIUM', 'account tier was not upgraded to PREMIUM');
  assert(trialMe.body.premiumSince, 'premiumSince missing after upgrade');
  ok('payment component upgraded the account tier to PREMIUM', trialMe.body.premiumSince.slice(0, 10));

  const duplicatePurchase = await call('payment', '/payments', {
    method: 'POST',
    token: trial.token,
    body: { plan: 'PREMIUM' },
  });
  assert(duplicatePurchase.status === 409, `already-Premium purchase should be 409, got ${duplicatePurchase.status}`);
  ok('a second Premium purchase is refused with 409');

  const paymentNotice = await waitForNotification(trial.token, (row) => row.type === 'payment.succeeded');
  assert(paymentNotice, 'payment.succeeded notification missing for the upgraded account');
  const expectedAmount = `${(purchase.body.amountCents / 100).toFixed(2)} ${purchase.body.currency}`;
  assert(paymentNotice.body.includes(expectedAmount), 'payment notification does not show the amount');
  ok('payment event reached the notification component', expectedAmount);

  const eleventh = await call('album', '/albums', {
    method: 'POST',
    token: trial.token,
    body: { title: `Smoke limit ${runId} premium`, purpose: 'GROUP' },
  });
  assert(eleventh.status === 201, `Premium album creation should succeed, got ${eleventh.status}`);
  track(trial.token, eleventh.body.id);
  ok('Premium lifts the 10-album cap (11th album created)');

  const trialUsage = await call('album', '/albums/usage', { token: trial.token });
  assert(
    trialUsage.status === 200 && trialUsage.body.albums === plan.body.limits.freeAlbums + 1,
    'usage endpoint should report all 11 albums',
  );
  ok('usage endpoint reports albums and photos', `${trialUsage.body.albums} albums`);

  while (trackedAlbums.some((entry) => entry.token === trial.token)) {
    const entry = trackedAlbums.find((item) => item.token === trial.token);
    await deleteAlbum(entry.token, entry.albumId);
    untrack(entry.albumId);
  }
  ok('temporary trial albums removed');

  // 9. cleanup --------------------------------------------------------------
  await deleteAlbum(owner.token, album.id);
  untrack(album.id);
  const photosAfter = await call('report', '/reports/gallery', {
    token: owner.token,
    query: { albumId: album.id },
  });
  assert(
    photosAfter.status === 200 && !photosAfter.body.byAlbum.some((item) => item.albumId === album.id),
    'deleted album still in report',
  );
  ok('album deleted and photos purged');

  console.log(`\n\x1b[32m${passed} checks passed\x1b[0m\n`);
}

main()
  .then(async () => {
    await cleanup();
    process.exit(0);
  })
  .catch(async (error) => {
    failures.push(error.message);
    console.error(`\n\x1b[31mFAILED:\x1b[0m ${error.message}\n`);
    await cleanup();
    process.exit(1);
  });
