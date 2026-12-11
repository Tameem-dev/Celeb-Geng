import { shrinkImage } from './image';
const TOKEN_KEY = 'cg_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

async function request(method, url, body, raw) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !raw) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(url, { method, headers, body: raw ? body : body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b) => request('POST', u, b),
  put: (u, b) => request('PUT', u, b),
  del: (u) => request('DELETE', u),
  // Photos are shrunk in the browser first (see lib/image.js); max 5 MB after that.
  upload: async (file) => request('POST', '/api/admin/upload', await shrinkImage(file), true),
  uploadReceipt: async (number, file) => request('POST', `/api/orders/${number}/receipts`, await shrinkImage(file), true),
  // Receipts are private, so they are fetched with the login token and shown from a temporary blob URL.
  blob: async (u) => {
    const token = getToken();
    const res = await fetch(u, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error('Could not load the file');
    return URL.createObjectURL(await res.blob());
  },
};

export const formatNaira = (n) => '₦' + Number(n || 0).toLocaleString('en-NG');
export const formatDate = (d) =>
  new Date(String(d).replace(' ', 'T') + 'Z').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
export const formatDateTime = (d) =>
  new Date(String(d).replace(' ', 'T') + 'Z').toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const STATUS_LABEL = {
  pending: 'Order placed', confirmed: 'Confirmed', processing: 'Processing', shipped: 'Shipped',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
};
export const STATUS_FLOW = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
export const PAY_LABEL = {
  opay: 'OPay (online)', bank: 'Bank transfer', cod: 'Pay on delivery',
  // methods used by older orders
  moniepoint: 'Moniepoint (online)', opay_transfer: 'Transfer to OPay', palmpay_transfer: 'Transfer to PalmPay',
  moniepoint_transfer: 'Transfer to Moniepoint', kuda_transfer: 'Transfer to Kuda', paystack: 'Online payment (Paystack)',
};
// Order the methods appear in at checkout and in the admin.
export const PAY_METHODS = ['opay', 'bank', 'cod'];
// Online: the customer is sent to OPay's payment page and the order is confirmed automatically.
export const ONLINE_METHODS = { opay: 'OPay' };
// Transfer to the owner's account: the customer uploads a receipt and the owner marks the order paid.
export const TRANSFER_METHODS = { bank: 'Bank' };
export const isTransferOrder = (m) => m === 'bank' || /_transfer$/.test(m || '');
export const NG_STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];
