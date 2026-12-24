import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  EVENT_CHANNELS,
  type AlbumDetailDto,
  type AlbumDto,
  type AlbumUsageDto,
  type AuthSession,
  type FollowedAlbumDto,
  type FollowStateDto,
  type GalleryReportDto,
  type NotificationDto,
  type PaymentDto,
  type PhotoDto,
  type PremiumPlanDto,
  type PublicUser,
  type ShareLinkDto,
  type SharedAlbumDto,
} from '@gallery/contracts';
import { call, loadAsyncApi } from './contract.js';

/**
 * One end-to-end journey through every component, with each HTTP response
 * validated against the published OpenAPI contract. The suite expects the
 * seven services and the infrastructure to be running (see README):
 *
 *   docker compose up -d postgres redis minio mailhog
 *   npm run db:migrate && npm run db:seed
 *   npm run dev            # in another terminal
 *   npm run test:integration
 */

const run = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const ownerEmail = `owner-${run}@gallery.test`;
const viewerEmail = `viewer-${run}@gallery.test`;
const otherEmail = `other-${run}@gallery.test`;
const password = 'TestPass123!';

let owner: AuthSession;
let viewer: AuthSession;
let other: AuthSession;
let album: AlbumDto;
let photos: PhotoDto[] = [];
let share: ShareLinkDto;
let payment: PaymentDto;
/** Extra albums created by the limit and follow tests, removed in afterAll. */
const extraAlbums: Array<{ id: string; token: string }> = [];

async function waitFor<T>(label: string, fn: () => Promise<T>, done: (value: T) => boolean, timeoutMs = 40_000): Promise<T> {
  const started = Date.now();
  let last: T | undefined;
  while (Date.now() - started < timeoutMs) {
    last = await fn();
    if (done(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Timed out waiting for ${label}. Last value: ${JSON.stringify(last)}`);
}

function setCookieHeaders(): Record<string, string> {
  return { 'x-test-run': run };
}

describe('Photo Gallery System end-to-end contracts', () => {
  beforeAll(async () => {
    const register = async (email: string, name: string, role?: 'OWNER' | 'VIEWER') => {
      const result = await call<AuthSession>('auth', 'POST', '/auth/register', {
        body: { email, name, password, ...(role ? { role } : {}) },
        headers: setCookieHeaders(),
      });
      expect(result.status).toBe(201);
      return result.body;
    };

    [owner, viewer, other] = await Promise.all([
      register(ownerEmail, 'Integration Owner'),
      register(viewerEmail, 'Integration Viewer', 'VIEWER'),
      register(otherEmail, 'Other Owner'),
    ]);
    expect(owner.user.role).toBe('OWNER');
    expect(viewer.user.role).toBe('VIEWER');
  });

  afterAll(async () => {
    for (const { id, token } of extraAlbums.reverse()) {
      await call('album', 'DELETE', `/albums/${id}`, { token, validate: false }).catch(() => undefined);
    }
    if (album?.id) {
      await call('album', 'DELETE', `/albums/${album.id}`, { token: owner.token, validate: false }).catch(() => undefined);
    }
  }, 180_000);

  it('serves a documented /health probe from all seven components', async () => {
    const services = ['auth', 'album', 'upload', 'worker', 'notification', 'report', 'payment'] as const;
    const results = await Promise.all(services.map((service) => call(service, 'GET', '/health')));
    for (const [index, result] of results.entries()) {
      expect(result.status, services[index]).toBe(200);
      expect(result.body.status).toBe('ok');
      expect(result.body.component).toBe(services[index]);
    }
  });

  it('rejects anonymous and forged tokens on protected routes', async () => {
    const anonymous = await call('album', 'GET', '/albums');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBeTruthy();

    const forged = await call('auth', 'GET', '/auth/me', { token: 'not.a.jwt' });
    expect(forged.status).toBe(401);

    const viewerCreate = await call('album', 'POST', '/albums', {
      token: viewer.token,
      body: { title: 'Viewer cannot create', purpose: 'FRIENDS' },
    });
    expect(viewerCreate.status).toBe(403);
  });

  it('creates an album and lists it for its owner', async () => {
    const created = await call<AlbumDto>('album', 'POST', '/albums', {
      token: owner.token,
      body: {
        title: `Integration Exhibition ${run}`,
        description: 'Synthetic album created by the contract test',
        purpose: 'EXHIBITION',
        visibility: 'PRIVATE',
      },
    });
    expect(created.status).toBe(201);
    album = created.body;
    expect(album.ownerId).toBe(owner.user.id);
    expect(album.purpose).toBe('EXHIBITION');
    expect(album.customPurpose).toBeNull();
    expect(album.photoCount).toBe(0);

    const list = await call<AlbumDto[]>('album', 'GET', '/albums', { token: owner.token });
    expect(list.status).toBe(200);
    expect(list.body.map((entry) => entry.id)).toContain(album.id);
    expect(list.body.some((entry) => entry.title === `Integration Exhibition ${run}`)).toBe(true);
  });

  it('creates an album with a CUSTOM purpose and validates the custom label', async () => {
    const missingLabel = await call('album', 'POST', '/albums', {
      token: owner.token,
      body: { title: `Custom missing ${run}`, purpose: 'CUSTOM' },
    });
    expect(missingLabel.status).toBe(422);

    const labelOnBuiltIn = await call('album', 'POST', '/albums', {
      token: owner.token,
      body: { title: `Custom mismatch ${run}`, purpose: 'WEDDING', customPurpose: 'Ceremony' },
    });
    expect(labelOnBuiltIn.status).toBe(422);

    const created = await call<AlbumDto>('album', 'POST', '/albums', {
      token: owner.token,
      body: {
        title: `Integration Custom ${run}`,
        purpose: 'CUSTOM',
        customPurpose: `  Graduation ${run} `,
        visibility: 'PRIVATE',
      },
    });
    expect(created.status).toBe(201);
    expect(created.body.purpose).toBe('CUSTOM');
    expect(created.body.customPurpose).toBe(`Graduation ${run}`);

    const detail = await call<AlbumDetailDto>('album', 'GET', `/albums/${created.body.id}`, {
      token: owner.token,
    });
    expect(detail.status).toBe(200);
    expect(detail.body.customPurpose).toBe(`Graduation ${run}`);

    const removed = await call('album', 'DELETE', `/albums/${created.body.id}`, {
      token: owner.token,
    });
    expect(removed.status).toBe(204);
  });

  it('uploads synthetic photos and lets the worker generate WebP variants', async () => {
    const large = await sharp({
      create: { width: 1800, height: 1200, channels: 3, background: { r: 47, g: 111, b: 106 } },
    })
      .png()
      .toBuffer();
    const small = await sharp({
      create: { width: 300, height: 220, channels: 3, background: { r: 169, g: 123, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    const form = new FormData();
    form.append('files', new Blob([large], { type: 'image/png' }), 'synthetic-large.png');
    form.append('files', new Blob([small], { type: 'image/jpeg' }), 'synthetic-small.jpg');

    const uploaded = await call<PhotoDto[]>('upload', 'POST', `/albums/${album.id}/photos`, {
      token: owner.token,
      form,
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body).toHaveLength(2);
    for (const photo of uploaded.body) {
      expect(photo.status).toBe('PENDING');
      expect(photo.albumId).toBe(album.id);
      expect(photo.thumbnailUrl).toBeNull();
    }

    const detail = await waitFor<AlbumDetailDto>(
      'both photos to be processed',
      async () => {
        const response = await call<AlbumDetailDto>('album', 'GET', `/albums/${album.id}`, { token: owner.token });
        expect(response.status).toBe(200);
        return response.body;
      },
      (body) => body.photos.every((photo) => photo.status !== 'PENDING'),
    );

    photos = detail.photos;
    expect(photos).toHaveLength(2);
    for (const photo of photos) {
      expect(photo.status).toBe('READY');
      expect(photo.thumbnailUrl).toBeTruthy();
      expect(photo.mediumUrl).toBeTruthy();
      expect(photo.width).toBeGreaterThan(0);
      expect(photo.height).toBeGreaterThan(0);
      expect(photo.error).toBeNull();
    }

    const largePhoto = photos.find((photo) => photo.originalName === 'synthetic-large.png')!;
    expect(largePhoto.width).toBe(1800);
    expect(largePhoto.height).toBe(1200);

    // The variant URL is the capability key; the upload component serves it.
    const thumb = await call('upload', 'GET', new URL(largePhoto.thumbnailUrl!).pathname);
    expect(thumb.status).toBe(200);
    expect(thumb.contentType).toContain('image/webp');
    // A flat synthetic image compresses to a few hundred bytes, so check the RIFF/WEBP signature instead of a size floor.
    expect(thumb.bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(thumb.bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    expect(thumb.bytes.byteLength).toBeGreaterThan(100);
    const thumbMeta = await sharp(thumb.bytes).metadata();
    expect(thumbMeta.format).toBe('webp');
    expect(thumbMeta.width).toBeLessThanOrEqual(480);

    const original = await call('upload', 'GET', new URL(largePhoto.fileUrl).pathname, {
      query: { download: '1', name: 'original.png' },
    });
    expect(original.status).toBe(200);
    expect(original.headers.get('content-disposition')).toContain('attachment');
  });

  it('creates a share link, serves its QR code and accepts guest comments', async () => {
    const created = await call<ShareLinkDto>('album', 'POST', `/albums/${album.id}/share-links`, {
      token: owner.token,
      body: {
        expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        recipientEmail: `guest-${run}@gallery.test`,
      },
    });
    expect(created.status).toBe(201);
    share = created.body;
    expect(share.state).toBe('ACTIVE');
    expect(share.url).toContain(`/s/${share.token}`);

    const shared = await call<SharedAlbumDto>('album', 'GET', `/public/share-links/${share.token}`);
    expect(shared.status).toBe(200);
    expect(shared.body.album.id).toBe(album.id);
    expect(shared.body.photos).toHaveLength(2);
    expect(shared.body.share.qrUrl).toContain(share.token);

    const qr = await call('album', 'GET', `/public/share-links/${share.token}/qr.png`);
    expect(qr.status).toBe(200);
    expect(qr.contentType).toContain('image/png');
    expect(qr.bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    const comment = await call<{ comment: { id: string; authorName: string; body: string } }>(
      'album',
      'POST',
      `/public/share-links/${share.token}/comments`,
      { body: { authorName: 'Guest ' + run, body: 'Synthetic guest comment for the contract test.' } },
    );
    expect(comment.status).toBe(201);
    expect(comment.body.comment.authorName).toContain('Guest');
    expect(comment.body.comment.body).toContain('Synthetic guest comment');
  });

  it('turns photo, share and comment events into notifications', async () => {
    const notifications = await waitFor<NotificationDto[]>(
      'photo/share/comment notifications',
      async () => {
        const response = await call<NotificationDto[]>('notification', 'GET', '/notifications', {
          token: owner.token,
          query: { limit: 200 },
        });
        expect(response.status).toBe(200);
        return response.body;
      },
      (rows) => {
        const types = new Set(rows.map((row) => row.type));
        return types.has('photo.ready') && types.has('album.shared.owner') && types.has('comment.created');
      },
    );

    const ready = notifications.find((row) => row.type === 'photo.ready')!;
    expect(ready.userId).toBe(owner.user.id);
    expect(ready.meta?.albumId).toBe(album.id);

    const shared = notifications.find((row) => row.type === 'album.shared.owner')!;
    expect(shared.meta?.shareUrl).toBe(share.url);

    const comment = notifications.find((row) => row.type === 'comment.created')!;
    expect(comment.body).toContain('Synthetic guest comment');

    const stats = await call<{ total: number; unread: number }>('notification', 'GET', '/notifications/stats', {
      token: owner.token,
    });
    expect(stats.status).toBe(200);
    expect(stats.body.total).toBeGreaterThanOrEqual(notifications.length);
    expect(stats.body.unread).toBeGreaterThan(0);

    const unread = await call<{ count: number }>('notification', 'GET', '/notifications/unread-count', {
      token: owner.token,
    });
    expect(unread.body.count).toBe(stats.body.unread);

    const marked = await call<NotificationDto>('notification', 'PATCH', `/notifications/${ready.id}/read`, {
      token: owner.token,
      body: { read: true },
    });
    expect(marked.status).toBe(200);
    expect(marked.body.readAt).toBeTruthy();

    const readAll = await call<{ updated: number }>('notification', 'POST', '/notifications/read-all', {
      token: owner.token,
    });
    expect(readAll.status).toBe(200);
    expect(readAll.body.updated).toBeGreaterThanOrEqual(0);
  });

  it('aggregates views, downloads and storage into the filtered report', async () => {
    const view = await call<{ recorded: boolean }>('report', 'POST', '/events', {
      body: { albumId: album.id, type: 'VIEW' },
    });
    expect(view.status).toBe(202);
    expect(view.body.recorded).toBe(true);

    const download = await call<{ recorded: boolean }>('report', 'POST', '/events', {
      token: owner.token,
      body: { albumId: album.id, type: 'DOWNLOAD', photoId: photos[0]!.id },
    });
    expect(download.status).toBe(202);

    const report = await call<GalleryReportDto>('report', 'GET', '/reports/gallery', { token: owner.token });
    expect(report.status).toBe(200);
    expect(report.body.totals.albums).toBe(1);
    expect(report.body.totals.photos).toBe(2);
    expect(report.body.totals.views).toBe(1);
    expect(report.body.totals.downloads).toBe(1);
    expect(report.body.totals.storageBytes).toBeGreaterThan(0);
    expect(report.body.byAlbum[0]).toMatchObject({
      albumId: album.id,
      title: album.title,
      purpose: 'EXHIBITION',
      photos: 2,
      views: 1,
      downloads: 1,
    });
    expect(report.body.byDay.some((row) => row.views === 1 && row.downloads === 1)).toBe(true);

    const options = await call<{
      albums: Array<{ id: string; title: string; purpose: string; customPurpose: string | null }>;
    }>('report', 'GET', '/reports/gallery/options', { token: owner.token });
    expect(options.status).toBe(200);
    expect(options.body.albums).toContainEqual({
      id: album.id,
      title: album.title,
      purpose: 'EXHIBITION',
      customPurpose: null,
    });

    const wrongRange = await call('report', 'GET', '/reports/gallery', {
      token: owner.token,
      query: { from: '2026-12-31', to: '2026-12-01' },
      validate: false,
    });
    expect(wrongRange.status).toBe(400);

    const pdf = await call('report', 'GET', '/reports/gallery/export', {
      token: owner.token,
      query: { format: 'pdf', purpose: 'EXHIBITION' },
      headers: { Accept: 'application/pdf' },
    });
    expect(pdf.status).toBe(200);
    expect(pdf.contentType).toContain('application/pdf');
    expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');

    const xlsx = await call('report', 'GET', '/reports/gallery/export', {
      token: owner.token,
      query: { format: 'xlsx' },
      headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    });
    expect(xlsx.status).toBe(200);
    expect(xlsx.contentType).toContain('spreadsheetml');
    expect(xlsx.bytes.subarray(0, 2).toString()).toBe('PK');
  });

  it('lets a viewer follow through an invitation link, notifies on new photos, and unfollows', async () => {
    // Private albums can only be followed through a valid invitation link.
    const direct = await call('album', 'POST', `/albums/${album.id}/follow`, { token: viewer.token });
    expect(direct.status).toBe(403);

    const ownerFollow = await call('album', 'POST', `/public/share-links/${share.token}/follow`, {
      token: owner.token,
    });
    expect(ownerFollow.status).toBe(400);

    const followed = await call<FollowStateDto>('album', 'POST', `/public/share-links/${share.token}/follow`, {
      token: viewer.token,
    });
    expect(followed.status).toBe(201);
    expect(followed.body).toEqual({ albumId: album.id, following: true, followers: 1 });

    const state = await call<FollowStateDto>('album', 'GET', `/albums/${album.id}/follow`, {
      token: viewer.token,
    });
    expect(state.status).toBe(200);
    expect(state.body).toEqual({ albumId: album.id, following: true, followers: 1 });

    const following = await call<FollowedAlbumDto[]>('album', 'GET', '/albums/following', {
      token: viewer.token,
    });
    expect(following.status).toBe(200);
    const entry = following.body.find((row) => row.id === album.id);
    expect(entry).toBeTruthy();
    expect(entry!.viewVia).toBe('INVITE');
    // The stored invitation token makes the private album reachable again.
    expect(entry!.viewUrl).toBe(share.url);
    expect(entry!.followingSince).toBeTruthy();

    const viewerUsage = await call<AlbumUsageDto>('album', 'GET', '/albums/usage', { token: viewer.token });
    expect(viewerUsage.status).toBe(200);
    expect(viewerUsage.body).toMatchObject({
      albums: 0,
      photoTotal: 0,
      largestAlbumPhotos: 0,
      largestAlbumTitle: null,
    });

    const trigger = await sharp({
      create: { width: 640, height: 480, channels: 3, background: { r: 120, g: 80, b: 160 } },
    })
      .jpeg()
      .toBuffer();
    const form = new FormData();
    form.append('files', new Blob([trigger], { type: 'image/jpeg' }), 'follower-trigger.jpg');
    const uploaded = await call<PhotoDto[]>('upload', 'POST', `/albums/${album.id}/photos`, {
      token: owner.token,
      form,
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body).toHaveLength(1);
    const triggerId = uploaded.body[0]!.id;

    const viewerInbox = await waitFor<NotificationDto[]>(
      'follower notification for the new photo',
      async () => {
        const response = await call<NotificationDto[]>('notification', 'GET', '/notifications', {
          token: viewer.token,
          query: { limit: 200 },
        });
        expect(response.status).toBe(200);
        return response.body;
      },
      (rows) => rows.some((row) => row.type === 'album.new_photo' && row.meta?.photoId === triggerId),
    );
    const notice = viewerInbox.find(
      (row) => row.type === 'album.new_photo' && row.meta?.photoId === triggerId,
    )!;
    expect(notice.userId).toBe(viewer.user.id);
    expect(notice.email).toBeNull();
    expect(notice.title).toContain(album.title);
    expect(notice.meta).toMatchObject({
      albumId: album.id,
      albumTitle: album.title,
      photoId: triggerId,
      follow: true,
    });

    const ownerInbox = await call<NotificationDto[]>('notification', 'GET', '/notifications', {
      token: owner.token,
      query: { limit: 200 },
    });
    expect(ownerInbox.status).toBe(200);
    expect(
      ownerInbox.body.some((row) => row.type === 'album.new_photo' && row.meta?.albumId === album.id),
    ).toBe(false);

    const unfollowed = await call('album', 'DELETE', `/albums/${album.id}/follow`, { token: viewer.token });
    expect(unfollowed.status).toBe(204);
    const after = await call<FollowStateDto>('album', 'GET', `/albums/${album.id}/follow`, {
      token: viewer.token,
    });
    expect(after.body).toEqual({ albumId: album.id, following: false, followers: 0 });
    const empty = await call<FollowedAlbumDto[]>('album', 'GET', '/albums/following', {
      token: viewer.token,
    });
    expect(empty.body.some((row) => row.id === album.id)).toBe(false);
  }, 90_000);

  it('sells the Premium plan, upgrades the account tier, and enforces the 10-album Free cap', async () => {
    const plan = await call<PremiumPlanDto>('payment', 'GET', '/payments/plan');
    expect(plan.status).toBe(200);
    expect(plan.body.plan).toBe('PREMIUM');
    expect(plan.body.priceCents).toBe(25_000);
    expect(plan.body.currency).toBe('ETB');
    expect(plan.body.limits).toEqual({ freeAlbums: 10, freePhotosPerAlbum: 500 });

    // The owner already has one album; nine more fill the Free allowance.
    for (let index = 0; index < 9; index += 1) {
      const extra = await call<AlbumDto>('album', 'POST', '/albums', {
        token: owner.token,
        body: { title: `Limit filler ${run} #${index + 1}`, purpose: 'GROUP', visibility: 'PRIVATE' },
      });
      expect(extra.status, `filler album ${index + 1}`).toBe(201);
      extraAlbums.push({ id: extra.body.id, token: owner.token });
    }

    const usage = await call<AlbumUsageDto>('album', 'GET', '/albums/usage', { token: owner.token });
    expect(usage.status).toBe(200);
    expect(usage.body.albums).toBe(10);
    expect(usage.body.photoTotal).toBeGreaterThanOrEqual(2);
    expect(usage.body.largestAlbumTitle).toBe(album.title);

    const blocked = await call('album', 'POST', '/albums', {
      token: owner.token,
      body: { title: `Over the limit ${run}`, purpose: 'GROUP' },
    });
    expect(blocked.status).toBe(402);
    expect(blocked.body.error.code).toBe('PREMIUM_REQUIRED');
    expect(blocked.body.error.message).toContain('10 albums');
    expect(blocked.body.error.details).toMatchObject({
      resource: 'ALBUM',
      limit: 10,
      tier: 'FREE',
      upgrade: '/account',
    });

    const purchase = await call<PaymentDto>('payment', 'POST', '/payments', {
      token: owner.token,
      body: { plan: 'PREMIUM' },
    });
    expect(purchase.status).toBe(201);
    payment = purchase.body;
    expect(payment.status).toBe('PENDING');
    expect(payment.plan).toBe('PREMIUM');
    expect(payment.provider).toBe('mock');
    expect(payment.amountCents).toBe(plan.body.priceCents);
    expect(payment.currency).toBe(plan.body.currency);
    expect(payment.checkoutUrl).toContain(`/checkout/${payment.id}`);

    const confirmed = await call<PaymentDto>('payment', 'POST', `/payments/${payment.id}/confirm`, {
      token: owner.token,
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.status).toBe('SUCCEEDED');
    expect(confirmed.body.paidAt).toBeTruthy();

    const again = await call<PaymentDto>('payment', 'POST', `/payments/${payment.id}/confirm`, {
      token: owner.token,
    });
    expect(again.status).toBe(200);
    expect(again.body.status).toBe('SUCCEEDED');
    expect(again.body.paidAt).toBe(confirmed.body.paidAt);
    expect(again.body.amountCents).toBe(payment.amountCents);

    // The payment component upgraded the tier through the auth internal route.
    const me = await call<PublicUser>('auth', 'GET', '/auth/me', { token: owner.token });
    expect(me.status).toBe(200);
    expect(me.body.tier).toBe('PREMIUM');
    expect(me.body.premiumSince).toBeTruthy();

    const list = await call<PaymentDto[]>('payment', 'GET', '/payments', { token: owner.token });
    expect(list.status).toBe(200);
    expect(list.body.map((entry) => entry.id)).toContain(payment.id);

    const single = await call<PaymentDto>('payment', 'GET', `/payments/${payment.id}`, { token: owner.token });
    expect(single.status).toBe(200);
    expect(single.body.status).toBe('SUCCEEDED');

    const receipt = await waitFor<NotificationDto[]>(
      'payment notification',
      async () => {
        const response = await call<NotificationDto[]>('notification', 'GET', '/notifications', {
          token: owner.token,
          query: { limit: 200 },
        });
        expect(response.status).toBe(200);
        return response.body;
      },
      (rows) => rows.some((row) => row.type === 'payment.succeeded'),
    );
    const receiptRow = receipt.find((row) => row.type === 'payment.succeeded')!;
    expect(receiptRow.userId).toBe(owner.user.id);
    expect(receiptRow.body).toContain(`${(payment.amountCents / 100).toFixed(2)} ${payment.currency}`);
    expect(receiptRow.meta).toMatchObject({ paymentId: payment.id, plan: 'PREMIUM' });

    const duplicate = await call('payment', 'POST', '/payments', {
      token: owner.token,
      body: { plan: 'PREMIUM' },
    });
    expect(duplicate.status).toBe(409);

    const otherRead = await call('payment', 'GET', `/payments/${payment.id}`, {
      token: other.token,
      validate: false,
    });
    expect(otherRead.status).toBe(403);

    // The 11th album is allowed once the account is PREMIUM.
    const eleventh = await call<AlbumDto>('album', 'POST', '/albums', {
      token: owner.token,
      body: { title: `Premium album ${run}`, purpose: 'GROUP' },
    });
    expect(eleventh.status).toBe(201);
    extraAlbums.push({ id: eleventh.body.id, token: owner.token });

    const afterUpgrade = await call<AlbumUsageDto>('album', 'GET', '/albums/usage', { token: owner.token });
    expect(afterUpgrade.status).toBe(200);
    expect(afterUpgrade.body.albums).toBe(11);
  });

  it('enforces the 500-photo Free cap per album and lifts it after Premium', async () => {
    const created = await call<AlbumDto>('album', 'POST', '/albums', {
      token: other.token,
      body: { title: `Photo cap ${run}`, purpose: 'INDIVIDUAL', visibility: 'PRIVATE' },
    });
    expect(created.status).toBe(201);
    const capped = created.body;
    extraAlbums.push({ id: capped.id, token: other.token });

    // A 4x4 PNG keeps the 500-photo setup small; the worker processes them in
    // the background while the Free allowance fills up.
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 90, g: 140, b: 130 } },
    })
      .png()
      .toBuffer();

    const batchForm = () => {
      const form = new FormData();
      for (let index = 0; index < 10; index += 1) {
        form.append('files', new Blob([png], { type: 'image/png' }), `cap-${index}.png`);
      }
      return form;
    };

    // The first 45 batches are safe to send together: even in the worst case a
    // batch can see at most 440 rows, so 440 + 10 stays within the 500 cap. The
    // last five batches run one at a time so the album lands on exactly 500.
    for (let wave = 0; wave < 5; wave += 1) {
      const responses = await Promise.all(
        Array.from({ length: 9 }, () =>
          call<PhotoDto[]>('upload', 'POST', `/albums/${capped.id}/photos`, {
            token: other.token,
            form: batchForm(),
          }),
        ),
      );
      for (const [index, uploaded] of responses.entries()) {
        expect(uploaded.status, `photo batch ${wave * 9 + index + 1}`).toBe(201);
        expect(uploaded.body).toHaveLength(10);
      }
    }
    for (let round = 45; round < 50; round += 1) {
      const uploaded = await call<PhotoDto[]>('upload', 'POST', `/albums/${capped.id}/photos`, {
        token: other.token,
        form: batchForm(),
      });
      expect(uploaded.status, `photo batch ${round + 1}`).toBe(201);
      expect(uploaded.body).toHaveLength(10);
    }

    const over = new FormData();
    over.append('files', new Blob([png], { type: 'image/png' }), 'cap-501.png');
    const rejected = await call('upload', 'POST', `/albums/${capped.id}/photos`, {
      token: other.token,
      form: over,
    });
    expect(rejected.status).toBe(402);
    expect(rejected.body.error.code).toBe('PREMIUM_REQUIRED');
    expect(rejected.body.error.message).toContain('500 photos');
    expect(rejected.body.error.details).toMatchObject({
      resource: 'PHOTO',
      limit: 500,
      tier: 'FREE',
      upgrade: '/account',
    });

    // The whole batch is refused before anything is stored.
    const stillCapped = await call<AlbumDetailDto>('album', 'GET', `/albums/${capped.id}`, {
      token: other.token,
    });
    expect(stillCapped.status).toBe(200);
    expect(stillCapped.body.photoCount).toBe(500);
    expect(stillCapped.body.photos).toHaveLength(500);

    // Empty body uses the default PREMIUM plan.
    const purchase = await call<PaymentDto>('payment', 'POST', '/payments', {
      token: other.token,
      body: {},
    });
    expect(purchase.status).toBe(201);
    expect(purchase.body.plan).toBe('PREMIUM');
    const confirmed = await call<PaymentDto>('payment', 'POST', `/payments/${purchase.body.id}/confirm`, {
      token: other.token,
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.status).toBe('SUCCEEDED');

    const extra = new FormData();
    extra.append('files', new Blob([png], { type: 'image/png' }), 'cap-501-premium.png');
    const allowed = await call<PhotoDto[]>('upload', 'POST', `/albums/${capped.id}/photos`, {
      token: other.token,
      form: extra,
    });
    expect(allowed.status).toBe(201);
    expect(allowed.body).toHaveLength(1);

    const usage = await call<AlbumUsageDto>('album', 'GET', '/albums/usage', { token: other.token });
    expect(usage.status).toBe(200);
    expect(usage.body).toEqual({
      albums: 1,
      photoTotal: 501,
      largestAlbumPhotos: 501,
      largestAlbumTitle: capped.title,
    });
  }, 240_000);

  it('publishes a public album and enforces private visibility', async () => {
    const publicList = await call<AlbumDto[]>('album', 'GET', '/public/albums');
    expect(publicList.status).toBe(200);
    expect(publicList.body.every((entry) => entry.visibility === 'PUBLIC')).toBe(true);

    const updated = await call<AlbumDto>('album', 'PATCH', `/albums/${album.id}`, {
      token: owner.token,
      body: { visibility: 'PUBLIC' },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.visibility).toBe('PUBLIC');
    expect(updated.body.customPurpose).toBeNull();

    const publicDetail = await call('album', 'GET', `/public/albums/${album.id}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.album.id).toBe(album.id);
    expect(publicDetail.body.photos).toHaveLength(3);

    // A PUBLIC album can be followed directly, without an invitation token.
    const followed = await call<FollowStateDto>('album', 'POST', `/albums/${album.id}/follow`, {
      token: viewer.token,
    });
    expect(followed.status).toBe(201);
    expect(followed.body).toEqual({ albumId: album.id, following: true, followers: 1 });

    const publicFollowing = await call<FollowedAlbumDto[]>('album', 'GET', '/albums/following', {
      token: viewer.token,
    });
    expect(publicFollowing.status).toBe(200);
    const publicEntry = publicFollowing.body.find((row) => row.id === album.id);
    expect(publicEntry).toBeTruthy();
    expect(publicEntry!.viewVia).toBe('PUBLIC');
    expect(publicEntry!.viewUrl).toMatch(new RegExp(`/albums/${album.id}$`));

    const unfollowed = await call('album', 'DELETE', `/albums/${album.id}/follow`, { token: viewer.token });
    expect(unfollowed.status).toBe(204);

    const setPrivate = await call<AlbumDto>('album', 'PATCH', `/albums/${album.id}`, {
      token: owner.token,
      body: { visibility: 'PRIVATE' },
    });
    expect(setPrivate.body.visibility).toBe('PRIVATE');

    const forbidden = await call('album', 'GET', `/public/albums/${album.id}`);
    expect(forbidden.status).toBe(403);
  });

  it('rejects unsupported uploads and another owner’s album', async () => {
    const text = new FormData();
    text.append('files', new Blob([Buffer.from('plain text')], { type: 'text/plain' }), 'notes.txt');
    const unsupported = await call('upload', 'POST', `/albums/${album.id}/photos`, {
      token: owner.token,
      form: text,
    });
    expect(unsupported.status).toBe(415);

    const foreignPhoto = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .png()
      .toBuffer();
    const foreignForm = new FormData();
    foreignForm.append('files', new Blob([foreignPhoto], { type: 'image/png' }), 'foreign.png');
    const foreign = await call('upload', 'POST', `/albums/${album.id}/photos`, {
      token: other.token,
      form: foreignForm,
    });
    expect(foreign.status).toBe(403);

    const badEvent = await call('report', 'POST', '/events', {
      body: { albumId: 'does-not-exist', type: 'VIEW' },
      validate: false,
    });
    expect(badEvent.status).toBe(404);
  });

  it('revokes a share link and deletes the album with its photos', async () => {
    const revoked = await call<ShareLinkDto>('album', 'DELETE', `/share-links/${share.id}`, { token: owner.token });
    expect(revoked.status).toBe(200);
    expect(revoked.body.revoked).toBe(true);
    expect(revoked.body.state).toBe('REVOKED');

    const gone = await call('album', 'GET', `/public/share-links/${share.token}`);
    expect(gone.status).toBe(410);

    const removed = await call('album', 'DELETE', `/albums/${album.id}`, { token: owner.token });
    expect(removed.status).toBe(204);

    const missing = await call('album', 'GET', `/albums/${album.id}`, { token: owner.token });
    expect(missing.status).toBe(404);

    const missingPhoto = await call('upload', 'GET', new URL(photos[0]!.thumbnailUrl!).pathname, {
      validate: false,
    });
    expect(missingPhoto.status).toBe(404);
  });
});

describe('contract documents', () => {
  it('declares one AsyncAPI channel per event the code can publish', () => {
    const asyncapi = loadAsyncApi();
    const documented = Object.keys(asyncapi.channels).sort();
    const implemented = Object.values(EVENT_CHANNELS).sort();
    expect(documented).toEqual(implemented);
  });

  it('gives every AsyncAPI message a payload and a queue binding', () => {
    const asyncapi = loadAsyncApi();
    for (const [name, channel] of Object.entries<any>(asyncapi.channels)) {
      const message = channel.publish?.message;
      expect(message, name).toBeTruthy();
      expect(message.$ref ?? message.payload, name).toBeTruthy();
    }
    for (const [name, message] of Object.entries<any>(asyncapi.components.messages)) {
      expect(message.payload, name).toBeTruthy();
      expect(message.bindings?.redis?.channel, name).toMatch(/^gallery\.queue\./);
    }
  });
});
