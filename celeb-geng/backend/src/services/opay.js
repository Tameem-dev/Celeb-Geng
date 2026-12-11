// OPay Express Checkout (OPay Cashier) — https://doc.opaycheckout.com
//
// Flow:
//   1. createCheckout()  → POST /cashier/create (auth: public key) → we send the customer to data.cashierUrl
//   2. The customer pays on OPay's page (OPay wallet, card, bank transfer, USSD…)
//   3. OPay redirects the customer back to returnUrl and POSTs a notification to callbackUrl
//   4. In both cases we call checkStatus() → POST /cashier/status (auth: HMAC-SHA512 signature with the
//      secret key). Only a SUCCESS status for the exact order amount marks the order paid, so a forged
//      redirect or callback can never mark an order as paid.
//
// Amounts: OPay Cashier uses kobo (₦1 = 100). Orders are stored in whole naira.
import crypto from 'node:crypto';
import { HttpError } from '../utils/helpers.js';

const BASE_URLS = {
  // From OPay's official Cashier docs (doc.opaycheckout.com/cashier-create). If OPay ever changes them,
  // set OPAY_BASE_URL in .env instead of editing code.
  sandbox: 'https://sandboxapi.opaycheckout.com',
  live: 'https://api.opaycheckout.com',
};

const cfg = () => ({
  merchantId: process.env.OPAY_MERCHANT_ID || '',
  publicKey: process.env.OPAY_PUBLIC_KEY || '',
  secretKey: process.env.OPAY_SECRET_KEY || '',
  base: (process.env.OPAY_BASE_URL || BASE_URLS[process.env.OPAY_MODE === 'live' ? 'live' : 'sandbox']).replace(/\/+$/, ''),
});

/** True when all three OPay keys are set in the environment. */
export const opayConfigured = () => { const c = cfg(); return !!(c.merchantId && c.publicKey && c.secretKey); };
export const opayMode = () => (process.env.OPAY_BASE_URL ? 'custom' : process.env.OPAY_MODE === 'live' ? 'live' : 'sandbox');

const toKobo = (naira) => Math.round(Number(naira) * 100);

async function call(path, body, auth) {
  const c = cfg();
  const json = JSON.stringify(body);
  let r;
  try {
    r = await fetch(`${c.base}/api/v1/international${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', MerchantId: c.merchantId, Authorization: `Bearer ${auth(json)}` },
      body: json,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(502, 'Could not reach OPay. Please try again in a moment.');
  }
  const j = await r.json().catch(() => ({}));
  if (j.code !== '00000') {
    console.error(`[opay] ${path} failed`, r.status, j.code, j.message);
    throw new HttpError(502, j.message ? `OPay: ${j.message}` : 'OPay could not process the request. Please try again.');
  }
  return j.data || {};
}

/**
 * Start an OPay checkout for an order. Returns { url, reference }.
 * A fresh reference is used on every attempt so a customer can retry an expired/abandoned payment.
 */
export async function createCheckout({ order, user, appUrl, itemCount }) {
  if (!opayConfigured()) throw new HttpError(503, 'OPay payment is not set up yet. Please choose another payment method.');
  const c = cfg();
  const reference = `${order.number}-${Date.now().toString(36).toUpperCase()}`;
  const data = await call('/cashier/create', {
    country: 'NG',
    reference,
    amount: { total: toKobo(order.total), currency: 'NGN' },
    returnUrl: `${appUrl}/order/${order.number}/success?ref=${encodeURIComponent(reference)}`,
    callbackUrl: `${appUrl}/api/payments/opay/callback`,
    cancelUrl: `${appUrl}/account/orders/${order.number}`,
    expireAt: 30, // minutes
    userInfo: { userId: String(user.id), userName: user.name, userEmail: user.email, userMobile: order.ship_phone || user.phone || '' },
    product: { name: `Order ${order.number}`, description: `${itemCount} item${itemCount === 1 ? '' : 's'} from Celeb Geng` },
  }, () => c.publicKey);
  if (!data.cashierUrl) throw new HttpError(502, 'OPay did not return a payment page. Please try again.');
  return { url: data.cashierUrl, reference };
}

/**
 * Ask OPay for the real status of a payment.
 * Returns { paid, status, amountMatches, providerRef }.
 */
export async function checkStatus(reference, expectedNaira) {
  if (!opayConfigured()) throw new HttpError(503, 'OPay payment is not set up');
  const c = cfg();
  const data = await call('/cashier/status', { country: 'NG', reference },
    (json) => crypto.createHmac('sha512', c.secretKey).update(json).digest('hex'));
  const amountMatches = Number(data.amount?.total) === toKobo(expectedNaira) && (data.amount?.currency || 'NGN') === 'NGN';
  return { paid: data.status === 'SUCCESS' && amountMatches, status: data.status, amountMatches, providerRef: data.orderNo };
}
