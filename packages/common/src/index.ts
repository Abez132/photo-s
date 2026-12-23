import './types.js';

export { env, PORTS, port } from './env.js';
export { prisma } from '@gallery/db';
export { createLogger, type Logger } from './logger.js';
export {
  AppError,
  badRequest,
  conflict,
  forbidden,
  gone,
  isAppError,
  notFound,
  premiumRequired,
  timeout,
  unauthorized,
  unprocessable,
  upstream,
} from './errors.js';
export { asyncHandler, createService, type ServiceDefinition } from './http.js';
export {
  canAccess,
  optionalAuth,
  requireAuth,
  requireService,
  signToken,
  toPublicUser,
  verifyToken,
} from './auth.js';
export { assertPasswordPolicy, hashPassword, verifyPassword, PASSWORD_MIN_LENGTH } from './password.js';
export {
  canCreateAlbum,
  canUploadPhotos,
  remainingPhotoSlots,
  type FreeLimits,
} from './limits.js';
export {
  closeEventBus,
  CONSUMERS,
  createConsumer,
  publishEvent,
  type ConsumerName,
  type EventHandler,
} from './events.js';
export {
  buildStorageKey,
  contentTypeForKey,
  extensionForMime,
  getStorage,
  type StorageObject,
  type StoragePort,
} from './storage.js';
export {
  getPaymentAdapter,
  type CheckoutRequest,
  type CheckoutSession,
  type PaymentPort,
  type ProviderStatus,
} from './payment.js';
export { callService, type CallOptions, type ComponentName } from './service-client.js';
