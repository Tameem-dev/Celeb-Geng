import { useEffect, useState } from 'react';
import { api, formatNaira, PAY_METHODS, ONLINE_METHODS, TRANSFER_METHODS } from '../lib/api';
import { useUI } from '../context/UIContext';
import styles from './Admin.module.css';

const SOCIALS = [['instagram', 'Instagram URL'], ['tiktok', 'TikTok URL'], ['twitter', 'X / Twitter URL'], ['facebook', 'Facebook URL'], ['youtube', 'YouTube URL'], ['whatsapp', 'WhatsApp number or link (e.g. 2348012345678)']];

export default function Settings() {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState('payments');
  const [busy, setBusy] = useState(false);
  const { showToast } = useUI();
  useEffect(() => { api.get('/api/admin/settings').then((d) => setS({ ...d, delivery: { ...d.delivery, zones: d.delivery.zones.map((z) => ({ ...z, states: z.states.join(', ') })) } })).catch((e) => showToast(e.message, 'error')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <div className="spinner" />;

  const setIn = (section, key, val) => setS({ ...s, [section]: { ...s[section], [key]: val } });
  const setPay = (m, key, val) => setS({ ...s, payments: { ...s.payments, [m]: { ...s.payments[m], [key]: val } } });
  const setZone = (i, key, val) => setS({ ...s, delivery: { ...s.delivery, zones: s.delivery.zones.map((z, j) => (j === i ? { ...z, [key]: val } : z)) } });

  const save = async (section) => {
    setBusy(true);
    try {
      const body = { [section]: section === 'delivery' ? { ...s.delivery, zones: s.delivery.zones.map((z) => ({ ...z, states: z.states.split(',').map((x) => x.trim()).filter(Boolean) })) } : s[section] };
      await api.put('/api/admin/settings', body);
      showToast('Settings saved');
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  const Save = ({ section }) => <button className="btn btn-gold" disabled={busy} onClick={() => save(section)}>Save changes</button>;
  const Switch = ({ checked, onChange, label }) => <label className={`check ${styles.switch}`} style={{ justifyContent: 'flex-start' }}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;

  return (
    <>
      <div className={styles.top}><h1>Payment &amp; delivery</h1></div>
      <div className={styles.tabs}>{[['payments', 'Payment methods'], ['delivery', 'Delivery'], ['store', 'Store info'], ['social', 'Social media']].map(([k, l]) => <button key={k} className={`btn btn-sm ${tab === k ? 'btn-gold' : 'btn-line'}`} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === 'payments' && (() => {
        // What customers can actually use right now, so the owner sees at a glance whether checkout works.
        const ready = PAY_METHODS.filter((m) => s.payments[m].enabled && (
          ONLINE_METHODS[m] ? s.gateways[m].configured : TRANSFER_METHODS[m] ? /^\d{10}$/.test(String(s.payments[m].account_number).replace(/\s+/g, '')) : true));
        const copy = (t) => navigator.clipboard?.writeText(t).then(() => showToast('Copied'), () => {});
        return (
        <div style={{ display: 'grid', gap: 20, maxWidth: 760 }}>
          {ready.length
            ? <div className="card" style={{ borderColor: 'var(--c-accent)' }}><b>Customers can pay with:</b> <span className="muted">{ready.map((m) => s.payments[m].label).join(' · ')}</span></div>
            : <div className="err"><b>No payment method is ready yet — customers cannot check out.</b> Connect OPay below, or switch on bank transfer with your account number, then save.</div>}

          <div className="card"><h3>OPay online payment — confirmed automatically</h3>
            <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 14 }}>The customer is taken to OPay's own payment page and pays with the OPay app, card, bank transfer or USSD. The order is marked paid by itself once OPay confirms the money arrived.</p>
            {Object.entries(ONLINE_METHODS).map(([m, name]) => { const g = s.gateways[m]; return (
              <div key={m} className={styles.payBlock}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                  <b>{name}</b>
                  <span className={`pill ${g.configured ? 'green' : 'red'}`}>{g.configured ? (g.mode === 'live' ? 'Connected · LIVE' : g.mode === 'sandbox' ? 'Connected · TEST mode' : 'Connected') : 'Not connected'}</span>
                </div>
                {!g.configured && <p className="muted" style={{ fontSize: '0.84rem', marginBottom: 10 }}>To connect, add {g.envKeys.map((k, i) => <span key={k}>{i > 0 && ', '}<code>{k}</code></span>)} to <code>backend/.env</code> (see README) and restart the server. Until then customers won't see this option.</p>}
                {g.configured && g.mode === 'sandbox' && <p className="muted" style={{ fontSize: '0.84rem', marginBottom: 10 }}>Test mode: no real money moves. Set <code>{m === 'opay' ? 'OPAY_MODE' : 'MONNIFY_MODE'}=live</code> with your live keys when you're ready.</p>}
                <p className="muted" style={{ fontSize: '0.84rem', marginBottom: 10 }}>Webhook / callback URL for your {name} dashboard: <code style={{ wordBreak: 'break-all' }}>{g.callbackUrl}</code> <button type="button" className="link-gold" onClick={() => copy(g.callbackUrl)}>Copy</button></p>
                <Switch checked={s.payments[m].enabled} onChange={(v) => setPay(m, 'enabled', v)} label={`Offer ${name} at checkout`} />
                <label className="field"><span>Label shown at checkout</span><input className="input" value={s.payments[m].label} onChange={(e) => setPay(m, 'label', e.target.value)} /></label>
              </div>
            ); })}
          </div>

          <div className="card"><h3>Bank transfer + receipt — you confirm by hand</h3>
            <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 14 }}>The customer sees your account number, transfers the money, then uploads their receipt on their order page. You get it under <b>Dashboard → Receipts to check</b>: confirm the money is in your account, then press <b>Mark as paid</b>. No setup or fees.</p>
            {Object.entries(TRANSFER_METHODS).map(([m, name]) => (
              <div key={m} className={styles.payBlock}>
                <Switch checked={s.payments[m].enabled} onChange={(v) => setPay(m, 'enabled', v)} label={<b>Offer bank transfer at checkout</b>} />
                <div className="row">
                  {m === 'bank' && <label className="field"><span>Bank name</span><input className="input" value={s.payments.bank.bank_name} onChange={(e) => setPay('bank', 'bank_name', e.target.value)} placeholder="e.g. Moniepoint" /></label>}
                  <label className="field"><span>Account number (10 digits)</span><input className="input" inputMode="numeric" value={s.payments[m].account_number} onChange={(e) => setPay(m, 'account_number', e.target.value)} /></label>
                  <label className="field"><span>Account name</span><input className="input" value={s.payments[m].account_name} onChange={(e) => setPay(m, 'account_name', e.target.value)} /></label>
                </div>
                <label className="field"><span>Label shown at checkout</span><input className="input" value={s.payments[m].label} onChange={(e) => setPay(m, 'label', e.target.value)} /></label>
                <label className="field"><span>Instructions shown to customer</span><textarea className="textarea" style={{ minHeight: 70 }} value={s.payments[m].instructions} onChange={(e) => setPay(m, 'instructions', e.target.value)} /></label>
              </div>
            ))}
          </div>

          <div className="card"><h3>Pay on delivery</h3>
            <Switch checked={s.payments.cod.enabled} onChange={(v) => setPay('cod', 'enabled', v)} label="Offer pay on delivery" />
            <label className="field"><span>Instructions shown to customer</span><textarea className="textarea" value={s.payments.cod.instructions} onChange={(e) => setPay('cod', 'instructions', e.target.value)} /></label>
          </div>
          <div><Save section="payments" /></div>
        </div>
        );
      })()}

      {tab === 'delivery' && (
        <div className="card" style={{ maxWidth: 900 }}>
          <h3>Delivery zones &amp; fees</h3>
          <p className="muted" style={{ fontSize: '0.85rem', marginBottom: 10 }}>Customers are matched by the state they choose. Use <b>*</b> as the state list for “everywhere else”. The first matching zone wins.</p>
          {s.delivery.zones.map((z, i) => (
            <div key={i} className={styles.zone}>
              <label className="field"><span>Zone name</span><input className="input" value={z.name} onChange={(e) => setZone(i, 'name', e.target.value)} /></label>
              <label className="field"><span>States (comma separated, or *)</span><input className="input" value={z.states} onChange={(e) => setZone(i, 'states', e.target.value)} /></label>
              <label className="field"><span>Fee (₦)</span><input className="input" type="number" min="0" value={z.fee} onChange={(e) => setZone(i, 'fee', e.target.value)} /></label>
              <label className="field"><span>Delivery time</span><input className="input" value={z.eta} onChange={(e) => setZone(i, 'eta', e.target.value)} /></label>
              <button className="btn btn-danger btn-sm" onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: s.delivery.zones.filter((_, j) => j !== i) } })}>Remove</button>
            </div>
          ))}
          <button className="btn btn-line btn-sm" style={{ margin: '14px 0 22px' }} onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: [...s.delivery.zones, { name: '', states: '', fee: 0, eta: '' }] } })}>+ Add zone</button>
          <label className="field" style={{ maxWidth: 360 }}><span>Free delivery on orders over (₦, 0 = never)</span><input className="input" type="number" min="0" value={s.delivery.free_over} onChange={(e) => setIn('delivery', 'free_over', e.target.value)} /></label>
          {Number(s.delivery.free_over) > 0 && <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 14 }}>Orders of {formatNaira(Number(s.delivery.free_over))} or more ship free.</p>}
          <Save section="delivery" />
        </div>
      )}

      {tab === 'store' && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3>Store information</h3>
          <p className="muted" style={{ fontSize: '0.85rem', marginBottom: 14 }}>Shown in the footer, contact section and contact page.</p>
          {[['name', 'Store name'], ['tagline', 'Tagline'], ['email', 'Contact email'], ['phone', 'Phone'], ['address', 'Address'], ['hours', 'Opening hours']].map(([k, l]) => <label key={k} className="field"><span>{l}</span><input className="input" value={s.store[k] || ''} onChange={(e) => setIn('store', k, e.target.value)} /></label>)}
          <Save section="store" />
        </div>
      )}

      {tab === 'social' && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3>Social media links</h3>
          <p className="muted" style={{ fontSize: '0.85rem', marginBottom: 14 }}>Leave blank to hide an icon.</p>
          {SOCIALS.map(([k, l]) => <label key={k} className="field"><span>{l}</span><input className="input" value={s.social[k] || ''} onChange={(e) => setIn('social', k, e.target.value)} placeholder="https://" /></label>)}
          <Save section="social" />
        </div>
      )}
    </>
  );
}
