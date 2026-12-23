import type { Express } from 'express';
import { z } from 'zod';
import { prisma, type Payment } from '@gallery/db';
import {
  asyncHandler,
  badRequest,
  callService,
  canAccess,
  conflict,
  createLogger,
  createService,
  env,
  forbidden,
  getPaymentAdapter,
  notFound,
  PORTS,
  publishEvent,
  requireAuth,
  type ServiceDefinition,
} from '@gallery/common';
import {
  EVENT_CHANNELS,
  type PaymentDto,
  type PremiumPlan,
  type PublicUser,
} from '@gallery/contracts';
import { PREMIUM_PLAN, planInfo, subscriptionDescription } from './pricing.js';

const log = createLogger('payment');

/**
 * Subscription payment adapter component (sandbox only).
 *
 * Owns the Premium subscription purchase and its checkout flow; the provider
 * sits behind the PaymentPort adapter, so `mock` (default) and `chapa`
 * (sandbox) are interchangeable through configuration. A successful Premium
 * payment upgrades the account tier through the auth internal interface and
 * publishes `gallery.payment.succeeded` for the notification component.
 *
 * Plan rules: the Free tier includes up to 10 albums and up to 500 photos per
 * album (enforced by the album and upload components). Premium removes both
 * limits.
 *
 * Provided interface:  GET /payments/plan, POST /payments,
 *                      POST /payments/:id/confirm, GET /payments,
 *                      GET /payments/:id
 * Required interfaces: auth component (/internal/users, PATCH tier),
 *                      payment provider adapter,
 *                      event bus (gallery.payment.succeeded)
 */
export const definition: ServiceDefinition = {
  name: 'payment',
  port: PORTS.payment,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { database: 'up', provider: getPaymentAdapter().provider };
  },
  register(app: Express) {
    /** Premium price and free-tier limits, served to the account page. */
    app.get('/payments/plan', (_req, res) => {
      res.json(
        planInfo(env.plans.premiumPriceCents, env.plans.currency, {
          freeAlbums: env.plans.freeAlbums,
          freePhotosPerAlbum: env.plans.freePhotosPerAlbum,
        }),
      );
    });

    app.post(
      '/payments',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const body = createPaymentSchema.parse(req.body ?? {});
        const user = await callService<PublicUser>('auth', `/internal/users/${req.user!.sub}`, {
          internal: true,
        });
        if (user.tier === 'PREMIUM') {
          throw conflict('Your account is already on the Premium plan');
        }

        const plan = planInfo(env.plans.premiumPriceCents, env.plans.currency, {
          freeAlbums: env.plans.freeAlbums,
          freePhotosPerAlbum: env.plans.freePhotosPerAlbum,
        });
        const payment = await prisma.payment.create({
          data: {
            userId: req.user!.sub,
            plan: body.plan,
            amountCents: plan.priceCents,
            currency: plan.currency,
            provider: getPaymentAdapter().provider,
            status: 'PENDING',
          },
        });

        const session = await getPaymentAdapter().createCheckout({
          paymentId: payment.id,
          amountCents: payment.amountCents,
          currency: payment.currency,
          description: subscriptionDescription(payment.plan),
          returnUrl: `${env.publicWebUrl}/checkout/${payment.id}`,
          customer: { email: req.user!.email, name: req.user!.name },
        });

        const updated = await prisma.payment.update({
          where: { id: payment.id },
          data: { providerRef: session.providerRef },
        });

        log.info('subscription_checkout_created', {
          paymentId: updated.id,
          plan: updated.plan,
          amountCents: updated.amountCents,
          provider: updated.provider,
        });

        res.status(201).json({ ...toPaymentDto(updated), checkoutUrl: session.checkoutUrl });
      }),
    );

    /**
     * Sandbox confirmation. The mock checkout page calls this; a real provider
     * would call a webhook endpoint instead, and the logic below is the same.
     * On success the tier is upgraded in auth before the payment is stored as
     * SUCCEEDED, so a failed upgrade can be retried safely.
     */
    app.post(
      '/payments/:id/confirm',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
        if (!payment) throw notFound('Payment not found');
        if (payment.userId !== req.user!.sub) throw forbidden('This payment belongs to another account');
        if (payment.status === 'SUCCEEDED' || payment.status === 'FAILED') {
          return res.json(toPaymentDto(payment));
        }
        if (!payment.providerRef) throw badRequest('Payment has no provider reference yet');

        const result = await getPaymentAdapter().confirm(payment.providerRef);
        if (result === 'PENDING') {
          return res.status(202).json(toPaymentDto(payment));
        }

        if (result === 'FAILED') {
          const failed = await prisma.payment.update({
            where: { id: payment.id },
            data: { status: 'FAILED', paidAt: null },
          });
          return res.json(toPaymentDto(failed));
        }

        if (payment.plan === PREMIUM_PLAN) {
          await callService<PublicUser>('auth', `/internal/users/${payment.userId}/tier`, {
            method: 'PATCH',
            internal: true,
            body: { tier: 'PREMIUM' },
          });
        }

        const updated = await prisma.payment.update({
          where: { id: payment.id },
          data: { status: 'SUCCEEDED', paidAt: new Date() },
        });

        await publishEvent(
          {
            type: EVENT_CHANNELS.paymentSucceeded,
            source: 'payment',
            payload: {
              paymentId: updated.id,
              userId: updated.userId,
              plan: updated.plan as PremiumPlan,
              amountCents: updated.amountCents,
              currency: updated.currency,
            },
          },
          'payment',
        );

        res.json(toPaymentDto(updated));
      }),
    );

    app.get(
      '/payments',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const payments = await prisma.payment.findMany({
          where: { userId: req.user!.sub },
          orderBy: { createdAt: 'desc' },
          take: 50,
        });
        res.json(payments.map(toPaymentDto));
      }),
    );

    app.get(
      '/payments/:id',
      requireAuth(),
      asyncHandler(async (req, res) => {
        const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
        if (!payment) throw notFound('Payment not found');
        if (!canAccess({ userId: req.user!.sub, role: req.user!.role }, payment.userId)) {
          throw forbidden('This payment belongs to another account');
        }
        res.json(toPaymentDto(payment));
      }),
    );
  },
};

const createPaymentSchema = z.object({
  plan: z.literal('PREMIUM').default('PREMIUM'),
});

function toPaymentDto(payment: Payment): PaymentDto {
  return {
    id: payment.id,
    userId: payment.userId,
    plan: payment.plan as PremiumPlan,
    amountCents: payment.amountCents,
    currency: payment.currency,
    status: payment.status,
    provider: payment.provider,
    providerRef: payment.providerRef,
    checkoutUrl: `${env.publicWebUrl}/checkout/${payment.id}`,
    createdAt: payment.createdAt.toISOString(),
    paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
  };
}

export function buildApp() {
  return createService(definition).app;
}
