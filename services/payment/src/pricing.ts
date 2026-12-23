import type { PremiumPlanDto } from '@gallery/contracts';

export const PREMIUM_PLAN = 'PREMIUM' as const;

export interface PlanLimits {
  freeAlbums: number;
  freePhotosPerAlbum: number;
}

/**
 * Server-side description of the Premium plan and the free-tier limits. The
 * account page renders this instead of hard-coding prices or limits in the UI.
 */
export function planInfo(priceCents: number, currency: string, limits: PlanLimits): PremiumPlanDto {
  return {
    plan: PREMIUM_PLAN,
    priceCents: Math.max(0, Math.round(priceCents)),
    currency,
    limits: {
      freeAlbums: Math.max(0, Math.round(limits.freeAlbums)),
      freePhotosPerAlbum: Math.max(0, Math.round(limits.freePhotosPerAlbum)),
    },
  };
}

/** Human-readable checkout description handed to the payment provider. */
export function subscriptionDescription(plan: string): string {
  return plan === PREMIUM_PLAN
    ? 'Gallery Premium subscription - more than 10 albums and more than 500 photos per album'
    : `Gallery ${plan} subscription`;
}
