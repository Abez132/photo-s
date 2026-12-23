import { env } from './env.js';
import { createLogger } from './logger.js';
import { upstream } from './errors.js';

const log = createLogger('payment-adapter');

export interface CheckoutRequest {
  paymentId: string;
  amountCents: number;
  currency: string;
  description: string;
  returnUrl: string;
  customer: { email: string; name: string };
}

export interface CheckoutSession {
  providerRef: string;
  /** Where the browser is sent to complete the payment. */
  checkoutUrl: string;
}

export type ProviderStatus = 'SUCCEEDED' | 'FAILED' | 'PENDING';

/**
 * Payment adapter port.
 *
 * The payment component depends on this interface only, so a real provider
 * (Chapa, telebirr, CBE, Stripe) can be dropped in without touching the
 * checkout flow, the database or the events published on success.
 */
export interface PaymentPort {
  readonly provider: string;
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  confirm(providerRef: string): Promise<ProviderStatus>;
}

/**
 * Default adapter. It performs no network call and charges no money: the
 * "checkout page" is a local screen that calls back into the payment component.
 * This is what the live demo uses.
 */
class MockPaymentAdapter implements PaymentPort {
  readonly provider = 'mock';

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
    const providerRef = `mock_${request.paymentId}`;
    return {
      providerRef,
      checkoutUrl: `${env.publicWebUrl}/checkout/${request.paymentId}`,
    };
  }

  async confirm(providerRef: string): Promise<ProviderStatus> {
    return providerRef.startsWith('mock_') ? 'SUCCEEDED' : 'FAILED';
  }
}

/**
 * Chapa sandbox adapter. Only used when PAYMENT_PROVIDER=chapa and a test
 * secret key is configured; it never touches live money.
 */
class ChapaPaymentAdapter implements PaymentPort {
  readonly provider = 'chapa';

  private get key(): string {
    if (!env.payment.chapaSecretKey) {
      throw upstream('payment', 'CHAPA_SECRET_KEY is not configured');
    }
    return env.payment.chapaSecretKey;
  }

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
    const response = await fetch(`${env.payment.chapaBaseUrl}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: (request.amountCents / 100).toFixed(2),
        currency: request.currency,
        email: request.customer.email,
        first_name: request.customer.name.split(' ')[0] ?? request.customer.name,
        last_name: request.customer.name.split(' ').slice(1).join(' ') || 'Customer',
        tx_ref: request.paymentId,
        callback_url: request.returnUrl,
        return_url: request.returnUrl,
        customization: { title: 'Gallery Premium subscription', description: request.description },
      }),
    });

    const body = (await response.json().catch(() => null)) as
      | { status?: string; data?: { checkout_url?: string } }
      | null;

    if (!response.ok || !body?.data?.checkout_url) {
      throw upstream('payment', `Chapa initialize failed (HTTP ${response.status})`, body);
    }
    log.info('chapa_checkout_created', { paymentId: request.paymentId });
    return { providerRef: request.paymentId, checkoutUrl: body.data.checkout_url };
  }

  async confirm(providerRef: string): Promise<ProviderStatus> {
    const response = await fetch(`${env.payment.chapaBaseUrl}/transaction/verify/${providerRef}`, {
      headers: { Authorization: `Bearer ${this.key}` },
    });
    const body = (await response.json().catch(() => null)) as
      | { status?: string; data?: { status?: string } }
      | null;
    if (!response.ok || !body) return 'PENDING';
    if (body.data?.status === 'success') return 'SUCCEEDED';
    if (body.data?.status === 'failed') return 'FAILED';
    return 'PENDING';
  }
}

let singleton: PaymentPort | null = null;

export function getPaymentAdapter(): PaymentPort {
  if (singleton) return singleton;
  singleton = env.payment.provider === 'chapa' ? new ChapaPaymentAdapter() : new MockPaymentAdapter();
  log.info('payment_adapter_ready', { provider: singleton.provider });
  return singleton;
}
