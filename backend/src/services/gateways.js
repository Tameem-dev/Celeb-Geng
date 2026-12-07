// Online payment providers. Each one sends the customer to the provider's own payment page and is confirmed
// by asking the provider directly (never by trusting the browser or a webhook body).
// To add another provider later (e.g. Moniepoint via Monnify, or PalmPay): write a service with
// configured / mode / createCheckout / checkStatus, add it here, and add a matching entry in
// DEFAULT_SETTINGS.payments (database/db.js).
import * as opay from './opay.js';

export const GATEWAYS = {
  opay: {
    name: 'OPay',
    configured: opay.opayConfigured,
    mode: opay.opayMode,
    envKeys: ['OPAY_MERCHANT_ID', 'OPAY_PUBLIC_KEY', 'OPAY_SECRET_KEY'],
    createCheckout: opay.createCheckout,
    checkStatus: opay.checkStatus,
  },
};

export const isGateway = (method) => Object.hasOwn(GATEWAYS, method);

// Our references look like CG-1A2B3C4D-<timestamp>; this recovers the order number from one.
export const orderNumberFromRef = (ref) => (/^(CG-[0-9A-F]{8})-[0-9A-Z]+$/.exec(String(ref || '')) || [])[1] || null;
