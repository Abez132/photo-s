'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { PaymentDto } from '@gallery/contracts';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/components/AuthProvider';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';

/**
 * Sandbox checkout page for the Premium subscription. The payment component
 * returns `${PUBLIC_WEB_URL}/checkout/{paymentId}` as the checkout URL for the
 * mock adapter; this page confirms the payment through
 * `POST /payments/:id/confirm`, which upgrades the account tier in auth.
 */
export default function CheckoutPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading, refresh } = useAuth();
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=/checkout/${params.id}`);
  }, [loading, user, router, params.id]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const result = await api<PaymentDto>('payment', `/payments/${params.id}`);
      setPayment(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this payment');
    }
  }, [user, params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // If the payment was already confirmed (for example after a refresh), make
  // sure the nav chip and account page show the Premium tier.
  useEffect(() => {
    if (payment?.status === 'SUCCEEDED' && user?.tier !== 'PREMIUM') void refresh();
  }, [payment?.status, user?.tier, refresh]);

  async function confirm() {
    if (!payment) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<PaymentDto>('payment', `/payments/${payment.id}/confirm`, { method: 'POST' });
      setPayment(result);
      if (result.status === 'SUCCEEDED') await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment confirmation failed');
    } finally {
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  return (
    <div className="shell page" style={{ maxWidth: 640 }}>
      <div className="eyebrow">Sandbox checkout</div>
      <h1 style={{ marginBottom: '0.4rem' }}>Premium subscription</h1>
      <p>
        Unlock unlimited albums and more than 500 photos per album. No real money moves through this page — the
        payment component runs its mock adapter.
      </p>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {!payment && !error ? (
        <div className="skeleton" style={{ height: 220, marginTop: '1.2rem' }} />
      ) : null}

      {payment ? (
        <div className="card" style={{ marginTop: '1.2rem' }}>
          <div className="row-between" style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.3rem' }}>{formatMoney(payment.amountCents, payment.currency)}</h2>
            <StatusBadge status={payment.status} />
          </div>

          <table className="table">
            <tbody>
              <tr>
                <td className="muted">Plan</td>
                <td>{payment.plan === 'PREMIUM' ? 'Premium — unlimited albums and photos per album' : payment.plan}</td>
              </tr>
              <tr>
                <td className="muted">Payment</td>
                <td className="mono">{payment.id}</td>
              </tr>
              <tr>
                <td className="muted">Provider</td>
                <td>{payment.provider}</td>
              </tr>
              <tr>
                <td className="muted">Created</td>
                <td>{formatDateTime(payment.createdAt)}</td>
              </tr>
              {payment.paidAt ? (
                <tr>
                  <td className="muted">Paid</td>
                  <td>{formatDateTime(payment.paidAt)}</td>
                </tr>
              ) : null}
            </tbody>
          </table>

          {payment.status === 'PENDING' ? (
            <div className="stack-sm" style={{ marginTop: '1.2rem' }}>
              <button type="button" className="btn btn-primary btn-block" onClick={confirm} disabled={busy}>
                {busy
                  ? 'Confirming…'
                  : `Pay ${formatMoney(payment.amountCents, payment.currency)} and activate Premium (sandbox)`}
              </button>
              <p className="small muted center" style={{ margin: 0 }}>
                Calls <code>POST /payments/{payment.id}/confirm</code>. A real provider would call a webhook instead.
              </p>
            </div>
          ) : null}

          {payment.status === 'SUCCEEDED' ? (
            <div className="alert alert-ok" style={{ marginTop: '1.2rem' }}>
              Payment confirmed. Your account is on the Premium tier — album and per-album photo limits are removed.
              A receipt notification is in your inbox.
            </div>
          ) : null}

          {payment.status === 'FAILED' ? (
            <div className="alert alert-error" style={{ marginTop: '1.2rem' }}>
              The provider declined this payment. You can start a new upgrade from your account page.
            </div>
          ) : null}

          <div className="row" style={{ marginTop: '1.2rem' }}>
            <Link href="/account" className="btn btn-primary">
              View account details
            </Link>
            <Link href="/dashboard" className="btn btn-ghost">
              Back to my albums
            </Link>
            <Link href="/notifications" className="btn btn-quiet">
              Notifications
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
