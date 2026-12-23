import type {
  AlbumSharedEvent,
  CommentCreatedEvent,
  PaymentSucceededEvent,
  PhotoProcessedEvent,
} from '@gallery/contracts';
import { env } from '@gallery/common';

export interface NotificationDraft {
  type: string;
  title: string;
  body: string;
  /** In-app recipient (album owner or buyer). */
  userId: string | null;
  /** External recipient, used when only an address is known. */
  email: string | null;
  meta: Record<string, unknown>;
  emailMessage?: { to: string; subject: string; text: string };
}

/**
 * Message templates are pure functions: the same event always produces the same
 * text, which is what the unit tests assert. They know nothing about Express or
 * Prisma, so they can be tested without a database.
 */
export function photoReadyDraft(
  ownerId: string,
  albumId: string,
  albumTitle: string,
  count: number,
): NotificationDraft & { userId: string } {
  return {
    type: 'photo.ready',
    title: count > 1 ? `${count} photos are ready` : 'A photo is ready',
    body: `${
      count > 1 ? `${count} new photos have` : 'A new photo has'
    } been processed and added to "${albumTitle}".`,
    userId: ownerId,
    email: null,
    meta: { albumId, albumTitle, count },
  };
}

export function photoFailedDraft(
  event: PhotoProcessedEvent,
  albumTitle: string,
): NotificationDraft & { userId: string } {
  return {
    type: 'photo.failed',
    title: 'A photo could not be processed',
    body: `One upload in "${albumTitle}" failed: ${event.payload.error ?? 'unknown error'}`,
    userId: event.payload.ownerId,
    email: null,
    meta: { albumId: event.payload.albumId, photoId: event.payload.photoId, albumTitle },
  };
}

export function albumSharedDrafts(event: AlbumSharedEvent): NotificationDraft[] {
  const owner = event.payload.ownerEmail;
  const drafts: NotificationDraft[] = [
    {
      type: 'album.shared.owner',
      title: 'Share link created',
      body: `A share link for "${event.payload.albumTitle}" is ready${
        event.payload.expiresAt
          ? ` and expires on ${new Date(event.payload.expiresAt).toUTCString()}`
          : ''
      }.`,
      userId: event.payload.ownerId,
      email: owner,
      meta: { albumId: event.payload.albumId, shareUrl: event.payload.shareUrl },
    },
  ];

  if (event.payload.recipientEmail) {
    drafts.push({
      type: 'album.shared.recipient',
      title: 'An album was shared with you',
      body: `"${event.payload.albumTitle}" was shared with you. Open the link to view it.`,
      userId: null,
      email: event.payload.recipientEmail,
      meta: { albumId: event.payload.albumId, shareUrl: event.payload.shareUrl },
      emailMessage: {
        to: event.payload.recipientEmail,
        subject: `"${event.payload.albumTitle}" shared with you`,
        text: [
          `You have been invited to view "${event.payload.albumTitle}".`,
          '',
          `Open the album: ${event.payload.shareUrl}`,
          event.payload.expiresAt
            ? `This link expires on ${new Date(event.payload.expiresAt).toUTCString()}.`
            : 'This link does not expire.',
          '',
          env.mail.from,
        ].join('\n'),
      },
    });
  }

  return drafts;
}

export function commentDraft(event: CommentCreatedEvent): NotificationDraft & { userId: string } {
  const preview =
    event.payload.body.length > 120 ? `${event.payload.body.slice(0, 117)}...` : event.payload.body;
  const email = event.payload.ownerEmail;
  return {
    type: 'comment.created',
    title: `New comment on "${event.payload.albumTitle}"`,
    body: `${event.payload.authorName}: ${preview}`,
    userId: event.payload.ownerId,
    email,
    meta: {
      albumId: event.payload.albumId,
      commentId: event.payload.commentId,
      authorName: event.payload.authorName,
    },
    ...(email
      ? {
          emailMessage: {
            to: email,
            subject: `New comment on "${event.payload.albumTitle}"`,
            text: [
              `${event.payload.authorName} commented on "${event.payload.albumTitle}":`,
              '',
              event.payload.body,
              '',
              `Open the album: ${env.publicWebUrl}/albums/${event.payload.albumId}`,
              '',
              env.mail.from,
            ].join('\n'),
          },
        }
      : {}),
  };
}

export function paymentSucceededDraft(
  event: PaymentSucceededEvent,
): NotificationDraft & { userId: string } {
  const amount = `${(event.payload.amountCents / 100).toFixed(2)} ${event.payload.currency}`;
  return {
    type: 'payment.succeeded',
    title: 'Premium plan active',
    body: `Your ${event.payload.plan} subscription payment of ${amount} was received. Album and photo limits are now removed on your account.`,
    userId: event.payload.userId,
    email: null,
    meta: {
      paymentId: event.payload.paymentId,
      plan: event.payload.plan,
      amountCents: event.payload.amountCents,
      currency: event.payload.currency,
    },
  };
}

/** In-app notification for a follower when a new photo becomes READY. */
export function albumNewPhotoDraft(
  followerId: string,
  albumId: string,
  albumTitle: string,
  photoId: string,
): NotificationDraft & { userId: string } {
  return {
    type: 'album.new_photo',
    title: `New photo in "${albumTitle}"`,
    body: `A new photo was processed and added to "${albumTitle}", an album you follow.`,
    userId: followerId,
    email: null,
    meta: { albumId, albumTitle, photoId, follow: true },
  };
}
