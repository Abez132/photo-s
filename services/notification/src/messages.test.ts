import { describe, expect, it } from 'vitest';
import type {
  AlbumSharedEvent,
  CommentCreatedEvent,
  PaymentSucceededEvent,
  PhotoProcessedEvent,
} from '@gallery/contracts';
import {
  albumNewPhotoDraft,
  albumSharedDrafts,
  commentDraft,
  paymentSucceededDraft,
  photoFailedDraft,
  photoReadyDraft,
} from './messages.js';

const base = {
  version: 1 as const,
  occurredAt: '2026-12-14T10:00:00.000Z',
  id: 'event-1',
};

function processedEvent(overrides: Partial<PhotoProcessedEvent['payload']> = {}): PhotoProcessedEvent {
  return {
    ...base,
    type: 'gallery.photo.processed',
    source: 'worker',
    payload: {
      photoId: 'p1',
      albumId: 'a1',
      ownerId: 'u1',
      status: 'READY',
      thumbnailKey: 'variants/p1/thumb.webp',
      mediumKey: 'variants/p1/medium.webp',
      width: 1200,
      height: 800,
      error: null,
      ...overrides,
    },
  };
}

describe('photoReadyDraft', () => {
  it('uses the singular wording for one photo', () => {
    const draft = photoReadyDraft('u1', 'a1', 'Expo', 1);
    expect(draft).toMatchObject({
      type: 'photo.ready',
      title: 'A photo is ready',
      body: 'A new photo has been processed and added to "Expo".',
      userId: 'u1',
      email: null,
    });
    expect(draft.meta).toEqual({ albumId: 'a1', albumTitle: 'Expo', count: 1 });
  });

  it('counts photos when a batch is delivered', () => {
    const draft = photoReadyDraft('u1', 'a1', 'Expo', 7);
    expect(draft.title).toBe('7 photos are ready');
    expect(draft.body).toContain('7 new photos');
    expect(draft.meta.count).toBe(7);
  });
});

describe('photoFailedDraft', () => {
  it('includes the decode error and links the album', () => {
    const draft = photoFailedDraft(
      processedEvent({ status: 'FAILED', error: 'File could not be decoded as an image' }),
      'Expo',
    );
    expect(draft.type).toBe('photo.failed');
    expect(draft.body).toContain('File could not be decoded as an image');
    expect(draft.body).toContain('Expo');
    expect(draft.userId).toBe('u1');
    expect(draft.meta).toMatchObject({ albumId: 'a1', photoId: 'p1' });
  });

  it('falls back to a generic message when no error text is present', () => {
    const draft = photoFailedDraft(processedEvent({ status: 'FAILED', error: null }), 'Expo');
    expect(draft.body).toContain('unknown error');
  });
});

describe('albumSharedDrafts', () => {
  function sharedEvent(recipientEmail: string | null, expiresAt: string | null): AlbumSharedEvent {
    return {
      ...base,
      type: 'gallery.album.shared',
      source: 'album',
      payload: {
        albumId: 'a1',
        albumTitle: 'Selam & Dawit',
        ownerId: 'u1',
        ownerEmail: 'owner@example.com',
        recipientEmail,
        shareUrl: 'http://localhost:3000/s/token-1',
        expiresAt,
      },
    };
  }

  it('creates only the owner notification when no recipient is given', () => {
    const drafts = albumSharedDrafts(sharedEvent(null, null));
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      type: 'album.shared.owner',
      userId: 'u1',
      email: 'owner@example.com',
    });
    expect(drafts[0]!.body).toContain('is ready');
    expect(drafts[0]!.body).not.toContain('expires on');
  });

  it('adds a recipient e-mail with the share URL when a recipient is given', () => {
    const drafts = albumSharedDrafts(sharedEvent('guest@example.com', '2026-12-20T00:00:00.000Z'));
    expect(drafts).toHaveLength(2);
    const recipient = drafts[1]!;
    expect(recipient.type).toBe('album.shared.recipient');
    expect(recipient.userId).toBeNull();
    expect(recipient.emailMessage?.to).toBe('guest@example.com');
    expect(recipient.emailMessage?.text).toContain('http://localhost:3000/s/token-1');
    expect(recipient.emailMessage?.text).toContain('expires on');
    expect(drafts[0]!.body).toContain('expires on');
  });
});

describe('commentDraft', () => {
  function commentEvent(body: string, ownerEmail: string | null = 'owner@example.com'): CommentCreatedEvent {
    return {
      ...base,
      type: 'gallery.comment.created',
      source: 'album',
      payload: {
        commentId: 'c1',
        albumId: 'a1',
        albumTitle: 'Expo',
        ownerId: 'u1',
        ownerEmail,
        authorName: 'Hanna',
        body,
      },
    };
  }

  it('keeps a short comment intact', () => {
    const draft = commentDraft(commentEvent('Beautiful light!'));
    expect(draft.type).toBe('comment.created');
    expect(draft.body).toBe('Hanna: Beautiful light!');
    expect(draft.userId).toBe('u1');
  });

  it('addresses the owner e-mail when the event carries one', () => {
    const draft = commentDraft(commentEvent('Beautiful light!'));
    expect(draft.email).toBe('owner@example.com');
    expect(draft.emailMessage?.to).toBe('owner@example.com');
    expect(draft.emailMessage?.subject).toContain('New comment on "Expo"');
    expect(draft.emailMessage?.text).toContain('Open the album:');
  });

  it('stays in-app only when the owner address is unknown', () => {
    const draft = commentDraft(commentEvent('Beautiful light!', null));
    expect(draft.email).toBeNull();
    expect(draft.emailMessage).toBeUndefined();
  });

  it('truncates a long comment to 120 characters including the ellipsis', () => {
    const draft = commentDraft(commentEvent('x'.repeat(200)));
    expect(draft.body).toHaveLength('Hanna: '.length + 120);
    expect(draft.body.endsWith('...')).toBe(true);
  });
});

describe('paymentSucceededDraft', () => {
  it('announces the Premium plan with the formatted subscription amount', () => {
    const event: PaymentSucceededEvent = {
      ...base,
      type: 'gallery.payment.succeeded',
      source: 'payment',
      payload: {
        paymentId: 'pay-1',
        userId: 'u1',
        plan: 'PREMIUM',
        amountCents: 25_000,
        currency: 'ETB',
      },
    };
    const draft = paymentSucceededDraft(event);
    expect(draft.type).toBe('payment.succeeded');
    expect(draft.title).toBe('Premium plan active');
    expect(draft.body).toContain('PREMIUM');
    expect(draft.body).toContain('250.00 ETB');
    expect(draft.body).toContain('limits are now removed');
    expect(draft.meta).toEqual({
      paymentId: 'pay-1',
      plan: 'PREMIUM',
      amountCents: 25_000,
      currency: 'ETB',
    });
  });
});

describe('albumNewPhotoDraft', () => {
  it('addresses a follower with the album title and photo id', () => {
    const draft = albumNewPhotoDraft('f1', 'a1', 'Selam & Dawit', 'p9');
    expect(draft).toMatchObject({
      type: 'album.new_photo',
      title: 'New photo in "Selam & Dawit"',
      userId: 'f1',
      email: null,
    });
    expect(draft.body).toContain('an album you follow');
    expect(draft.meta).toEqual({
      albumId: 'a1',
      albumTitle: 'Selam & Dawit',
      photoId: 'p9',
      follow: true,
    });
  });
});
