import { existsSync } from 'node:fs';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';

/**
 * Loads the repository-root `.env` no matter which workspace directory the
 * process was started from (npm workspaces run scripts with cwd = package dir).
 */
function loadRootEnv(): void {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    const candidate = path.join(dir, '.env');
    if (existsSync(candidate)) {
      loadDotenv({ path: candidate });
      return;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
}

loadRootEnv();

function str(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function bool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function int(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const nodeEnv = str('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';
const jwtSecret = str('JWT_SECRET', 'dev-only-insecure-secret-change-me');

if (isProduction && jwtSecret.includes('change-me')) {
  throw new Error('JWT_SECRET must be set to a strong value in production');
}

/** Default ports of every deployable component. */
export const PORTS = {
  auth: 4010,
  album: 4011,
  upload: 4012,
  worker: 4013,
  notification: 4014,
  report: 4015,
  payment: 4016,
  web: 3000,
} as const;

export const env = {
  nodeEnv,
  isProduction,
  logLevel: str('LOG_LEVEL', 'info'),

  databaseUrl: str('DATABASE_URL', 'postgresql://gallery:gallery@localhost:5432/gallery?schema=public'),
  redisUrl: str('REDIS_URL', 'redis://localhost:6379'),

  jwtSecret,
  jwtExpiresIn: str('JWT_EXPIRES_IN', '7d'),
  internalApiKey: str('INTERNAL_API_KEY', 'local-internal-key'),

  publicWebUrl: str('PUBLIC_WEB_URL', `http://localhost:${PORTS.web}`),

  services: {
    auth: str('AUTH_SERVICE_URL', `http://localhost:${PORTS.auth}`),
    album: str('ALBUM_SERVICE_URL', `http://localhost:${PORTS.album}`),
    upload: str('UPLOAD_SERVICE_URL', `http://localhost:${PORTS.upload}`),
    notification: str('NOTIFICATION_SERVICE_URL', `http://localhost:${PORTS.notification}`),
    report: str('REPORT_SERVICE_URL', `http://localhost:${PORTS.report}`),
    payment: str('PAYMENT_SERVICE_URL', `http://localhost:${PORTS.payment}`),
  },

  /**
   * URLs the browser must use. In compose the service hostnames (`upload:4012`)
   * are not reachable from the host, so components build public links from
   * these values instead of `services`.
   */
  publicUrls: {
    album: str('PUBLIC_ALBUM_URL', `http://localhost:${PORTS.album}`),
    upload: str('PUBLIC_UPLOAD_URL', `http://localhost:${PORTS.upload}`),
    report: str('PUBLIC_REPORT_URL', `http://localhost:${PORTS.report}`),
  },

  storage: {
    driver: str('STORAGE_DRIVER', 'local') as 'local' | 's3',
    localDir: str('LOCAL_STORAGE_DIR', './data/uploads'),
    s3: {
      endpoint: str('S3_ENDPOINT', 'http://localhost:9000'),
      region: str('S3_REGION', 'us-east-1'),
      bucket: str('S3_BUCKET', 'gallery'),
      accessKeyId: str('S3_ACCESS_KEY', 'minioadmin'),
      secretAccessKey: str('S3_SECRET_KEY', 'minioadmin'),
      forcePathStyle: bool('S3_FORCE_PATH_STYLE', true),
    },
  },

  mail: {
    transport: str('MAIL_TRANSPORT', 'console') as 'console' | 'smtp',
    smtpUrl: str('SMTP_URL', 'smtp://localhost:1025'),
    from: str('MAIL_FROM', 'Gallery <no-reply@gallery.local>'),
  },

  payment: {
    provider: str('PAYMENT_PROVIDER', 'mock') as 'mock' | 'chapa',
    chapaSecretKey: str('CHAPA_SECRET_KEY', ''),
    chapaBaseUrl: str('CHAPA_BASE_URL', 'https://api.chapa.co/v1'),
  },

  /** Free-tier limits and the Premium subscription price (server-side only). */
  plans: {
    freeAlbums: int('FREE_ALBUM_LIMIT', 10),
    freePhotosPerAlbum: int('FREE_PHOTOS_PER_ALBUM', 500),
    premiumPriceCents: int('PREMIUM_PRICE_CENTS', 25000),
    currency: str('PREMIUM_PRICE_CURRENCY', 'ETB'),
  },
};

export function port(name: keyof typeof PORTS): number {
  return int('PORT', PORTS[name]);
}
