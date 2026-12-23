import { describe, expect, it } from 'vitest';
import { PREMIUM_PLAN, planInfo, subscriptionDescription } from './pricing.js';

describe('planInfo', () => {
  it('publishes the Premium price, currency and both free-tier limits', () => {
    expect(planInfo(25_000, 'ETB', { freeAlbums: 10, freePhotosPerAlbum: 500 })).toEqual({
      plan: 'PREMIUM',
      priceCents: 25_000,
      currency: 'ETB',
      limits: { freeAlbums: 10, freePhotosPerAlbum: 500 },
    });
  });

  it('rounds fractional prices to whole cents', () => {
    expect(planInfo(24999.6, 'ETB', { freeAlbums: 10, freePhotosPerAlbum: 500 }).priceCents).toBe(25_000);
  });

  it('clamps negative prices and limits to zero', () => {
    const info = planInfo(-100, 'ETB', { freeAlbums: -1, freePhotosPerAlbum: -5 });
    expect(info.priceCents).toBe(0);
    expect(info.limits).toEqual({ freeAlbums: 0, freePhotosPerAlbum: 0 });
  });
});

describe('subscriptionDescription', () => {
  it('describes the Premium plan with both benefits', () => {
    const text = subscriptionDescription(PREMIUM_PLAN);
    expect(text).toContain('Premium subscription');
    expect(text).toContain('10 albums');
    expect(text).toContain('500 photos');
  });

  it('falls back to a generic description for unknown plans', () => {
    expect(subscriptionDescription('TEAM')).toBe('Gallery TEAM subscription');
  });
});
