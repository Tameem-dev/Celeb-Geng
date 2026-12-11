import { STATUS_FLOW, STATUS_LABEL, formatDateTime } from '../../lib/api';
import styles from './OrderTimeline.module.css';

export default function OrderTimeline({ order }) {
  const cancelled = order.status === 'cancelled';
  const idx = STATUS_FLOW.indexOf(order.status);
  return (
    <div>
      {cancelled ? <div className="err">This order was cancelled.</div> : (
        <ol className={styles.steps}>
          {STATUS_FLOW.map((s, i) => (
            <li key={s} className={`${i <= idx ? styles.done : ''} ${i === idx ? styles.current : ''}`}>
              <span className={styles.dot}>{i < idx ? '✓' : i + 1}</span>
              <span className={styles.label}>{STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}
      {(order.courier || order.tracking_number) && (
        <p className={styles.track}>Courier: <b>{order.courier || '—'}</b> · Tracking no: <b>{order.tracking_number || '—'}</b></p>
      )}
      <ul className={styles.log}>
        {[...order.events].reverse().map((e, i) => (
          <li key={i}><span className={styles.when}>{formatDateTime(e.created_at)}</span><span><b>{STATUS_LABEL[e.status] || e.status}</b>{e.note ? ` — ${e.note}` : ''}</span></li>
        ))}
      </ul>
    </div>
  );
}
