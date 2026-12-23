import type { Role } from '@gallery/contracts';

/**
 * Express request augmentation shared by every component. Kept in one file so
 * the `req.user` shape is identical across services.
 */
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: {
        sub: string;
        email: string;
        name: string;
        role: Role;
      };
      requestId: string;
      startedAt: number;
    }
  }
}

export {};
