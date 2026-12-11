import { useEffect, useRef, useState } from 'react';
import { api, formatDateTime } from '../../lib/api';
import styles from './Receipts.module.css';

// Thumbnails of an order's uploaded receipts. Files are private, so each is fetched with the login token.
export function ReceiptList({ order }) {
  if (!order.receipts?.length) return null;
  return <div className={styles.list}>{order.receipts.map((r) => <ReceiptThumb key={r.id} order={order} r={r} />)}</div>;
}

function ReceiptThumb({ order, r }) {
  const [url, setUrl] = useState('');
  const [err, setErr] = useState(false);
  useEffect(() => {
    let u = ''; let alive = true;
    api.blob(`/api/orders/${order.number}/receipts/${r.id}`).then((x) => { u = x; if (alive) setUrl(x); else URL.revokeObjectURL(x); }).catch(() => alive && setErr(true));
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [order.number, r.id]);
  const pdf = r.mime === 'application/pdf';
  return (
    <a className={styles.thumb} href={url || undefined} target="_blank" rel="noreferrer" title="Open receipt">
      {err ? <span>Could not load</span> : !url ? <span>Loading…</span> : pdf ? <span className={styles.pdf}>PDF</span> : <img src={url} alt="Payment receipt" />}
      <small>{formatDateTime(r.created_at)}</small>
    </a>
  );
}

// Lets the customer upload a screenshot / PDF of their transfer.
export function ReceiptUpload({ order, onUploaded }) {
  const input = useRef(null);
  const [state, setState] = useState({ busy: false, error: '' });
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // photos are shrunk automatically before upload; only big PDFs can be too large
    if (file.type === 'application/pdf' && file.size > 5_000_000) return setState({ busy: false, error: 'That PDF is too big (max 5 MB). A screenshot works best.' });
    setState({ busy: true, error: '' });
    try { onUploaded(await api.uploadReceipt(order.number, file)); setState({ busy: false, error: '' }); }
    catch (err) { setState({ busy: false, error: err.message }); }
  };
  const has = order.receipts?.length > 0;
  return (
    <div className={styles.upload}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" hidden onChange={pick} />
      {has && <p className={styles.ok}>✓ Receipt received — we'll confirm your payment shortly.</p>}
      <ReceiptList order={order} />
      {state.error && <div className="err">{state.error}</div>}
      {(order.receipts?.length || 0) < 5 && (
        <button type="button" className={`btn ${has ? 'btn-line' : 'btn-gold'}`} disabled={state.busy} onClick={() => input.current?.click()}>
          {state.busy ? 'Uploading…' : has ? 'Upload another receipt' : 'Upload payment receipt'}
        </button>
      )}
      {!has && <p className="muted" style={{ fontSize: '0.8rem', marginTop: 8 }}>A screenshot from your bank app is fine (JPG, PNG or PDF).</p>}
    </div>
  );
}
