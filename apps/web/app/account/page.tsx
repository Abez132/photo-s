'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { AlbumUsageDto, PaymentDto, PremiumPlanDto } from '@gallery/contracts';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/components/AuthProvider';
import { ApiError, api } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';

function usagesPercent(used: number, limit: number): number {
  if (limit <= 0) return 100;
  return Math.min(100, Math.round((used / limit) * 100));
}

export default function AccountPage() {
  const router = useRouter();
  const { user, loading, refresh } = useAuth();
  const [usage, setUsage] = useState<AlbumUsageDto | null>(null);
  const [plan, setPlan] = useState<PremiumPlanDto | null>(null);
  const [payments, setPayments] = useState<PaymentDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/account');
  }, [loading, user, router]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [usageData, planData, paymentData] = await Promise.all([
        api<AlbumUsageDto>('album', '/albums/usage'),
        api<PremiumPlanDto>('payment', '/payments/plan', { auth: false }),
        api<PaymentDto[]>('payment', '/payments'),
      ]);
      setUsage(usageData);
      setPlan(planData);
      setPayments(paymentData);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your account details');
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function upgrade() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const payment = await api<PaymentDto>('payment', '/payments', {
        method: 'POST',
        body: { plan: plan?.plan ?? 'PREMIUM' },
      });
      if (payment.checkoutUrl) {
        window.location.href = payment.checkoutUrl;
        return;
      }
      setError('The payment component did not return a checkout URL.');
      setBusy(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // The account was upgraded elsewhere (for example in another tab).
        await refresh();
        await load();
        setBusy(false);
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not start the Premium upgrade');
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 260 }} />
      </div>
    );
  }

  const premium = user.tier === 'PREMIUM';
  const limits = plan?.limits;
  const albumsLimit = limits?.freeAlbums ?? 10;
  const photosLimit = limits?.freePhotosPerAlbum ?? 500;
  const tierBadge = (
    <span className={premium ? 'badge badge-warn' : 'badge'}>
      {premium ? 'Premium' : 'Free'} tier
    </span>
  );

  return (
    <div className="shell page" style={{ maxWidth: 980 }}>
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div>
          <div className="eyebrow">Account details</div>
          <div className="row" style={{ gap: '0.7rem', marginBottom: '0.3rem' }}>
            <h1 style={{ margin: 0 }}>{user.name}</h1>
            {tierBadge}
          </div>
          <p className="muted" style={{ margin: 0 }}>
            {premium
              ? 'Premium is active — your account has unlimited albums and photos per album.'
              : `You are on the Free tier: up to ${albumsLimit} albums and up to ${photosLimit} photos per album.`}
          </p>
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          <Link href="/following" className="btn btn-ghost btn-sm">
            Following
          </Link>
          <Link href="/dashboard" className="btn btn-ghost btn-sm">
            My albums
          </Link>
        </div>
      </div>

      {error ? (
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          {error}
        </div>
      ) : null}

      <div className="grid-2" style={{ marginTop: '1.6rem', alignItems: 'start' }}>
        <section className="card stack-sm">
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Profile</h2>
          <table className="table">
            <tbody>
              <tr>
                <td className="muted">Name</td>
                <td>{user.name}</td>
              </tr>
              <tr>
                <td className="muted">E-mail</td>
                <td>{user.email}</td>
              </tr>
              <tr>
                <td className="muted">Role</td>
                <td>{user.role}</td>
              </tr>
              <tr>
                <td className="muted">Subscription tier</td>
                <td>
                  {premium
                    ? `Premium${user.premiumSince ? ` since ${formatDate(user.premiumSince)}` : ''}`
                    : 'Free (10 albums, 500 photos per album)'}
                </td>
              </tr>
              <tr>
                <td className="muted">Member since</td>
                <td>{formatDate(user.createdAt)}</td>
              </tr>
              <tr>
                <td className="muted">Account id</td>
                <td className="mono">{user.id}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="card stack">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Usage and plan</h2>
            <p className="small muted" style={{ margin: '0.25rem 0 0' }}>
              {premium
                ? 'No free-tier caps apply on Premium.'
                : `Free-tier limits: ${albumsLimit} albums and ${photosLimit} photos in any one album.`}
            </p>
          </div>

          {premium ? (
            <div className="alert alert-ok small" style={{ margin: 0 }}>
              Premium tier is on{user.premiumSince ? ` since ${formatDate(user.premiumSince)}` : ''}. Both the album
              cap and the per-album photo cap are removed.
            </div>
          ) : null}

          {usage && limits ? (
            <div className="bars">
              <div className="bar-row">
                <span className="bar-label">Albums owned</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: premium ? '0%' : `${usagesPercent(usage.albums, limits.freeAlbums)}%` }}
                  />
                </div>
                <span className="bar-value">
                  {usage.albums} / {premium ? '∞' : limits.freeAlbums}
                </span>
              </div>
              <div className="bar-row">
                <span className="bar-label" title={usage.largestAlbumTitle ?? undefined}>
                  Largest album
                </span>
                <div className="bar-track">
                  <div
                    className="bar-fill alt"
                    style={{ width: premium ? '0%' : `${usagesPercent(usage.largestAlbumPhotos, limits.freePhotosPerAlbum)}%` }}
                  />
                </div>
                <span className="bar-value">
                  {usage.largestAlbumPhotos} / {premium ? '∞' : limits.freePhotosPerAlbum}
                </span>
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                {usage.photoTotal} photo{usage.photoTotal === 1 ? '' : 's'} across {usage.albums} album
                {usage.albums === 1 ? '' : 's'}
                {usage.largestAlbumTitle ? ` · largest album: "${usage.largestAlbumTitle}"` : ''}
              </p>
            </div>
          ) : (
            <div className="skeleton" style={{ height: 90 }} />
          )}

          {!premium ? (
            <div className="panel stack-sm" style={{ background: 'var(--gold-soft)', borderColor: '#ecdcbe' }}>
              <div>
                <h3 style={{ margin: 0 }}>Upgrade to Premium</h3>
                <p className="small" style={{ margin: '0.3rem 0 0' }}>
                  {plan
                    ? `${formatMoney(plan.priceCents, plan.currency)} unlocks unlimited albums and unlimited photos per album — for example uploading more than ${plan.limits.freePhotosPerAlbum} photos in one album or keeping more than ${plan.limits.freeAlbums} albums.`
                    : 'Unlock unlimited albums and unlimited photos per album.'}
                </p>
              </div>
              <div className="row">
                <button type="button" className="btn btn-primary" onClick={() => void upgrade()} disabled={busy}>
                  {busy ? 'Opening checkout…' : plan ? `Upgrade for ${formatMoney(plan.priceCents, plan.currency)}` : 'Upgrade to Premium'}
                </button>
                <span className="small muted">Sandbox checkout only — no real money is charged.</span>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="card" style={{ marginTop: '1.5rem' }}>
        <div className="row-between" style={{ marginBottom: '0.8rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Subscription payments</h2>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => void load()}>
            Refresh
          </button>
        </div>

        {payments === null ? (
          <div className="skeleton" style={{ height: 80 }} />
        ) : payments.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>
            No subscription payments yet. The Free tier stays active until you upgrade.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>Provider</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{formatDateTime(payment.createdAt)}</td>
                    <td>{payment.plan === 'PREMIUM' ? 'Premium' : payment.plan}</td>
                    <td>{formatMoney(payment.amountCents, payment.currency)}</td>
                    <td>{payment.provider}</td>
                    <td>
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="num">
                      {payment.status === 'PENDING' && payment.checkoutUrl ? (
                        <a href={payment.checkoutUrl} className="btn btn-primary btn-sm">
                          Continue checkout
                        </a>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
