import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { DecodedToken, PublicUser, Role, Tier } from '@gallery/contracts';
import { env } from './env.js';
import { forbidden, unauthorized } from './errors.js';
import './types.js';

export function signToken(user: {
  id: string;
  email: string;
  name: string;
  role: Role;
}): string {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] },
  );
}

export function verifyToken(token: string): DecodedToken {
  try {
    return jwt.verify(token, env.jwtSecret) as DecodedToken;
  } catch {
    throw unauthorized('Invalid or expired session token');
  }
}

function readBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

/**
 * Provided interface guard: any component can validate a session issued by the
 * auth component because they share the signing contract (JWT + secret),
 * without calling auth on every request.
 */
export function requireAuth(...allowed: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = readBearer(req);
    if (!token) return next(unauthorized());
    try {
      const decoded = verifyToken(token);
      req.user = {
        sub: decoded.sub,
        email: decoded.email,
        name: decoded.name,
        role: decoded.role,
      };
      if (allowed.length > 0 && !allowed.includes(decoded.role)) {
        return next(forbidden(`Requires role: ${allowed.join(' or ')}`));
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

/** Same as requireAuth but anonymous requests continue with `req.user` unset. */
export function optionalAuth(): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = readBearer(req);
    if (!token) return next();
    try {
      const decoded = verifyToken(token);
      req.user = {
        sub: decoded.sub,
        email: decoded.email,
        name: decoded.name,
        role: decoded.role,
      };
      return next();
    } catch {
      return next();
    }
  };
}

/**
 * Service-to-service guard for `/internal/*` routes. These routes are never
 * reachable from the browser: they require the shared key and, in compose, are
 * only exposed on the internal network.
 */
export function requireService(): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.headers['x-internal-key'] !== env.internalApiKey) {
      return next(unauthorized('Internal service key required'));
    }
    return next();
  };
}

export function toPublicUser(user: {
  id: string;
  email: string;
  name: string;
  role: Role;
  tier: Tier;
  premiumSince: Date | null;
  createdAt: Date;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tier: user.tier,
    premiumSince: user.premiumSince ? user.premiumSince.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

/** Ownership rule shared by album/report/payment: admins see everything. */
export function canAccess(requester: { userId: string; role: Role }, ownerId: string): boolean {
  return requester.role === 'ADMIN' || requester.userId === ownerId;
}
