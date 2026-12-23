import type { Express, Request } from 'express';
import { prisma } from '@gallery/db';
import {
  asyncHandler,
  badRequest,
  conflict,
  createService,
  forbidden,
  hashPassword,
  notFound,
  optionalAuth,
  PORTS,
  requireAuth,
  requireService,
  signToken,
  toPublicUser,
  verifyPassword,
  type ServiceDefinition,
} from '@gallery/common';
import type { AuthSession, PublicUser } from '@gallery/contracts';
import { loginSchema, registerSchema, updateRoleSchema, updateTierSchema } from './schemas.js';

/**
 * Auth component - Identity and Access Management.
 *
 * Provided interface:
 *   POST /auth/register, POST /auth/login, GET /auth/me, GET /users,
 *   PATCH /users/:id/role, GET /internal/users/:id, PATCH /internal/users/:id/tier
 * Required interfaces:
 *   PostgreSQL (User table). It depends on no other component.
 *
 * The account also owns the subscription tier (FREE / PREMIUM). The payment
 * component upgrades the tier through the internal interface after a successful
 * Premium checkout; album and upload read it through /internal/users.
 */
export const definition: ServiceDefinition = {
  name: 'auth',
  port: PORTS.auth,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up' };
  },
  register(app: Express) {
    app.post(
      '/auth/register',
      asyncHandler(async (req, res) => {
        const body = registerSchema.parse(req.body);
        const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
        if (existing) throw conflict('An account with this e-mail already exists');

        const user = await prisma.user.create({
          data: {
            email: body.email.toLowerCase(),
            name: body.name,
            passwordHash: await hashPassword(body.password),
            // Self-service registration can never mint an ADMIN.
            role: body.role ?? 'OWNER',
          },
        });

        const session: AuthSession = { token: signToken(user), user: toPublicUser(user) };
        res.status(201).json(session);
      }),
    );

    app.post(
      '/auth/login',
      asyncHandler(async (req, res) => {
        const body = loginSchema.parse(req.body);
        const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
        if (!user) throw badRequest('E-mail or password is incorrect');
        const valid = await verifyPassword(body.password, user.passwordHash);
        if (!valid) throw badRequest('E-mail or password is incorrect');

        const session: AuthSession = { token: signToken(user), user: toPublicUser(user) };
        res.json(session);
      }),
    );

    app.get(
      '/auth/me',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const user = await prisma.user.findUnique({ where: { id: req.user!.sub } });
        if (!user) throw notFound('User no longer exists');
        res.json(toPublicUser(user));
      }),
    );

    // --- admin interface ---------------------------------------------------

    app.get(
      '/users',
      requireAuth('ADMIN'),
      asyncHandler(async (_req, res) => {
        const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
        const body: PublicUser[] = users.map(toPublicUser);
        res.json(body);
      }),
    );

    app.patch(
      '/users/:id',
      requireAuth('ADMIN'),
      asyncHandler(async (req, res) => {
        const { role } = updateRoleSchema.parse(req.body);
        const target = await prisma.user.findUnique({ where: { id: req.params.id } });
        if (!target) throw notFound('User not found');
        if (target.id === req.user!.sub && role !== 'ADMIN') {
          throw forbidden('You cannot remove your own admin role');
        }
        const updated = await prisma.user.update({ where: { id: target.id }, data: { role } });
        res.json(toPublicUser(updated));
      }),
    );

    // --- internal interface (service-to-service) ---------------------------

    app.get(
      '/internal/users/:id',
      requireService(),
      asyncHandler(async (req, res) => {
        const user = await prisma.user.findUnique({ where: { id: req.params.id } });
        if (!user) throw notFound('User not found');
        res.json(toPublicUser(user));
      }),
    );

    app.get(
      '/internal/users',
      requireService(),
      asyncHandler(async (req, res) => {
        const ids = String(req.query.ids ?? '')
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean);
        if (ids.length === 0) return res.json([] as PublicUser[]);
        const users = await prisma.user.findMany({ where: { id: { in: ids } } });
        res.json(users.map(toPublicUser));
      }),
    );

    /** Called by the payment component once a Premium subscription is paid. */
    app.patch(
      '/internal/users/:id/tier',
      requireService(),
      asyncHandler(async (req, res) => {
        const { tier } = updateTierSchema.parse(req.body);
        const target = await prisma.user.findUnique({ where: { id: req.params.id } });
        if (!target) throw notFound('User not found');
        const updated = await prisma.user.update({
          where: { id: target.id },
          data: {
            tier,
            ...(tier === 'PREMIUM' && target.tier !== 'PREMIUM' ? { premiumSince: new Date() } : {}),
            ...(tier === 'FREE' ? { premiumSince: null } : {}),
          },
        });
        res.json(toPublicUser(updated));
      }),
    );

    // Small helper for the UI: who am I, without a token round-trip.
    app.get(
      '/auth/optional',
      optionalAuth(),
      asyncHandler(async (req: Request, res) => {
        res.json({ authenticated: Boolean(req.user), user: req.user ?? null });
      }),
    );
  },
};

export function buildApp() {
  return createService(definition).app;
}
