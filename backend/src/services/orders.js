import { all, get, run } from '../database/db.js';
import { HttpError } from '../utils/helpers.js';

export const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];
export const PAYMENT_STATUSES = ['unpaid', 'paid', 'failed', 'refunded'];

export function orderDetail(o) {
  if (!o) return null;
  return {
    ...o,
    items: all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', o.id),
    events: all('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id', o.id),
    receipts: all('SELECT id, mime, size, created_at FROM receipts WHERE order_id = ? ORDER BY id', o.id),
  };
}
export function addEvent(orderId, status, note = '') {
  run('INSERT INTO order_events (order_id, status, note) VALUES (?,?,?)', orderId, status, note);
}
export function restock(orderId) {
  for (const it of all('SELECT variant_id, qty FROM order_items WHERE order_id = ?', orderId)) {
    if (it.variant_id) run('UPDATE variants SET stock = stock + ? WHERE id = ?', it.qty, it.variant_id);
  }
}
/** Change fulfilment status, with stock restore on cancel and COD auto-paid on delivery. */
export function setStatus(order, status, note = '') {
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Unknown status');
  if (order.status === status) return;
  if (order.status === 'cancelled') throw new HttpError(400, 'A cancelled order cannot be reopened');
  run('UPDATE orders SET status = ? WHERE id = ?', status, order.id);
  addEvent(order.id, status, note);
  if (status === 'cancelled') restock(order.id);
  if (status === 'delivered' && order.payment_method === 'cod' && order.payment_status !== 'paid') {
    run("UPDATE orders SET payment_status = 'paid' WHERE id = ?", order.id);
  }
}
export function markPaid(order, ref) {
  if (order.payment_status === 'paid') return;
  run("UPDATE orders SET payment_status = 'paid', payment_ref = COALESCE(?, payment_ref) WHERE id = ?", ref || null, order.id);
  addEvent(order.id, order.status, 'Payment received');
  if (order.status === 'pending') setStatus({ ...order, payment_status: 'paid' }, 'confirmed', 'Order confirmed');
}
export const orderByNumber = (n) => get('SELECT * FROM orders WHERE number = ?', n);
