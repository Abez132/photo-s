/**
 * @gallery/contracts
 *
 * The single source of truth for the data that crosses a component boundary.
 * Every service and the web client import these types, so a change in a
 * component contract shows up as a compile error at the call site.
 *
 * The normative, language-neutral versions of these contracts live next to
 * this file:
 *   openapi/<component>.openapi.yaml  - synchronous REST interfaces
 *   asyncapi/gallery-events.asyncapi.yaml - asynchronous event interface
 */

// ---------------------------------------------------------------------------
// Domain enums
// ---------------------------------------------------------------------------

export type Role = 'ADMIN' | 'OWNER' | 'VIEWER';

/**
 * Subscription tier owned by the auth component.
 * FREE: up to 10 albums and up to 500 photos per album.
 * PREMIUM: no album or per-album photo cap.
 */
export type Tier = 'FREE' | 'PREMIUM';

export type PremiumPlan = 'PREMIUM';

export type AlbumPurpose =
  | 'EXHIBITION'
  | 'WEDDING'
  | 'FRIENDS'
  | 'INDIVIDUAL'
  | 'GROUP'
  | 'CUSTOM';

export type AlbumVisibility = 'PUBLIC' | 'PRIVATE';

export type PhotoStatus = 'PENDING' | 'READY' | 'FAILED';

export type GalleryEventType = 'VIEW' | 'DOWNLOAD';

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

// ---------------------------------------------------------------------------
// Shared value objects
// ---------------------------------------------------------------------------

/** Authenticated principal, as returned by the auth component. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  tier: Tier;
  premiumSince: string | null;
  avatarUrl?: string | null;
  createdAt: string;
}

/** Error payload every component returns for a non-2xx response. */
export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

// ---------------------------------------------------------------------------
// Auth component
// ---------------------------------------------------------------------------

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthSession {
  token: string;
  user: PublicUser;
}

export interface DecodedToken {
  sub: string;
  email: string;
  role: Role;
  name: string;
  iat?: number;
  exp?: number;
}

// ---------------------------------------------------------------------------
// Album and sharing component
// ---------------------------------------------------------------------------

export interface ShareLinkDto {
  id: string;
  albumId: string;
  token: string;
  /** Ready-to-share absolute URL pointing at the public web app. */
  url: string;
  qrUrl: string;
  expiresAt: string | null;
  revoked: boolean;
  createdAt: string;
  /** Computed server-side so the UI does not repeat the expiry logic. */
  state: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

export interface CommentDto {
  id: string;
  albumId: string;
  authorId: string | null;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface AlbumDto {
  id: string;
  title: string;
  description: string | null;
  purpose: AlbumPurpose;
  /** Owner-entered label when purpose is CUSTOM; otherwise null. */
  customPurpose: string | null;
  visibility: AlbumVisibility;
  ownerId: string;
  ownerName?: string;
  coverPhotoId: string | null;
  coverThumbnailUrl: string | null;
  photoCount: number;
  shareLinks?: ShareLinkDto[];
  createdAt: string;
  updatedAt: string;
}

/** Album detail as served to the owner/admin: album + its photos. */
export interface AlbumDetailDto extends AlbumDto {
  photos: PhotoDto[];
  comments: CommentDto[];
}

/** Album as served through a share link (no share links, no owner email). */
export interface SharedAlbumDto {
  album: AlbumDto;
  photos: PhotoDto[];
  comments: CommentDto[];
  share: {
    token: string;
    expiresAt: string | null;
    qrUrl: string;
  };
}

/** An album whose visibility is PUBLIC, viewable without logging in. */
export interface PublicAlbumDto {
  album: AlbumDto;
  photos: PhotoDto[];
  comments: CommentDto[];
}

export interface CreateAlbumInput {
  title: string;
  description?: string;
  purpose: AlbumPurpose;
  /** Required when purpose is CUSTOM; trimmed, 2-40 characters. */
  customPurpose?: string;
  visibility?: AlbumVisibility;
}

export interface UpdateAlbumInput {
  title?: string;
  description?: string | null;
  purpose?: AlbumPurpose;
  /** Required while the resulting purpose is CUSTOM; null clears it when switching to a built-in purpose. */
  customPurpose?: string | null;
  visibility?: AlbumVisibility;
}

export interface CreateShareLinkInput {
  /** ISO timestamp. Omit for a link that never expires. */
  expiresAt?: string | null;
  /** Optional e-mail address notified when the link is created. */
  recipientEmail?: string | null;
}

export interface CreateCommentInput {
  body: string;
  /** Used when an anonymous visitor comments through a share link. */
  authorName?: string;
}

/** Follow state of one album for the signed-in caller. */
export interface FollowStateDto {
  albumId: string;
  following: boolean;
  followers: number;
}

/** A followed album with the best URL the follower can use to open it. */
export interface FollowedAlbumDto extends AlbumDto {
  followingSince: string;
  /** Public album URL, or the invitation link used to follow a private album. */
  viewUrl: string | null;
  viewVia: 'PUBLIC' | 'INVITE' | 'NONE';
}

/** Album/photo usage of the signed-in owner, used by the account page. */
export interface AlbumUsageDto {
  albums: number;
  photoTotal: number;
  largestAlbumPhotos: number;
  largestAlbumTitle: string | null;
}

// ---------------------------------------------------------------------------
// Upload and image-processing components
// ---------------------------------------------------------------------------

export interface PhotoDto {
  id: string;
  albumId: string;
  ownerId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  status: PhotoStatus;
  error: string | null;
  /** Absolute path on the upload component; null until the worker is done. */
  thumbnailUrl: string | null;
  mediumUrl: string | null;
  fileUrl: string;
  createdAt: string;
  processedAt: string | null;
}

export interface PhotoSummaryDto {
  albumId: string;
  photoCount: number;
  totalBytes: number;
  /** Bytes used by originals + generated variants. */
  storageBytes: number;
  readyCount: number;
  pendingCount: number;
  failedCount: number;
  /** Up to four most recent photos, used for cover selection and previews. */
  latest: Array<{ id: string; thumbnailUrl: string | null }>;
}

// ---------------------------------------------------------------------------
// Notification component
// ---------------------------------------------------------------------------

export interface NotificationDto {
  id: string;
  userId: string | null;
  email: string | null;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  meta?: Record<string, unknown> | null;
}

// ---------------------------------------------------------------------------
// Report component
// ---------------------------------------------------------------------------

export interface ReportFilter {
  from?: string;
  to?: string;
  purpose?: AlbumPurpose | 'ALL';
  albumId?: string;
}

export interface AlbumReportRow {
  albumId: string;
  title: string;
  purpose: AlbumPurpose;
  /** Distinct custom label for CUSTOM rows; null for built-in purposes. */
  customPurpose: string | null;
  views: number;
  downloads: number;
  photos: number;
  storageBytes: number;
}

export interface GalleryReportDto {
  generatedAt: string;
  filter: ReportFilter;
  totals: {
    albums: number;
    photos: number;
    views: number;
    downloads: number;
    storageBytes: number;
  };
  byAlbum: AlbumReportRow[];
  byPurpose: Array<{
    purpose: AlbumPurpose;
    /** Distinct custom label when purpose is CUSTOM; otherwise null. */
    customPurpose: string | null;
    views: number;
    downloads: number;
    photos: number;
    storageBytes: number;
  }>;
  byDay: Array<{ day: string; views: number; downloads: number }>;
}

// ---------------------------------------------------------------------------
// Subscription payment component
// ---------------------------------------------------------------------------

/** Server-side description of the Premium plan and the free-tier limits. */
export interface PremiumPlanDto {
  plan: PremiumPlan;
  priceCents: number;
  currency: string;
  limits: {
    freeAlbums: number;
    freePhotosPerAlbum: number;
  };
}

export interface PaymentDto {
  id: string;
  userId: string;
  plan: PremiumPlan;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  provider: string;
  providerRef: string | null;
  /** Local sandbox checkout page for the mock adapter, or the provider URL. */
  checkoutUrl: string | null;
  createdAt: string;
  paidAt: string | null;
}

// ---------------------------------------------------------------------------
// Asynchronous event contract (AsyncAPI: gallery-events.asyncapi.yaml)
// ---------------------------------------------------------------------------

export const EVENT_CHANNELS = {
  photoUploaded: 'gallery.photo.uploaded',
  photoProcessed: 'gallery.photo.processed',
  albumShared: 'gallery.album.shared',
  commentCreated: 'gallery.comment.created',
  paymentSucceeded: 'gallery.payment.succeeded',
} as const;

export type EventChannel = (typeof EVENT_CHANNELS)[keyof typeof EVENT_CHANNELS];

interface EventEnvelope<T extends string, P> {
  /** Unique message id, used for de-duplication by consumers. */
  id: string;
  type: T;
  version: 1;
  occurredAt: string;
  /** Component that published the event. */
  source: string;
  payload: P;
}

export type PhotoUploadedEvent = EventEnvelope<
  'gallery.photo.uploaded',
  {
    photoId: string;
    albumId: string;
    ownerId: string;
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  }
>;

export type PhotoProcessedEvent = EventEnvelope<
  'gallery.photo.processed',
  {
    photoId: string;
    albumId: string;
    ownerId: string;
    status: Extract<PhotoStatus, 'READY' | 'FAILED'>;
    thumbnailKey: string | null;
    mediumKey: string | null;
    width: number | null;
    height: number | null;
    error: string | null;
  }
>;

export type AlbumSharedEvent = EventEnvelope<
  'gallery.album.shared',
  {
    albumId: string;
    albumTitle: string;
    ownerId: string;
    ownerEmail: string | null;
    recipientEmail: string | null;
    shareUrl: string;
    expiresAt: string | null;
  }
>;

export type CommentCreatedEvent = EventEnvelope<
  'gallery.comment.created',
  {
    commentId: string;
    albumId: string;
    albumTitle: string;
    ownerId: string;
    ownerEmail: string | null;
    authorName: string;
    body: string;
  }
>;

export type PaymentSucceededEvent = EventEnvelope<
  'gallery.payment.succeeded',
  {
    paymentId: string;
    userId: string;
    plan: PremiumPlan;
    amountCents: number;
    currency: string;
  }
>;

export type GalleryEvent =
  | PhotoUploadedEvent
  | PhotoProcessedEvent
  | AlbumSharedEvent
  | CommentCreatedEvent
  | PaymentSucceededEvent;
