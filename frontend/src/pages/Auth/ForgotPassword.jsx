import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import styles from './Auth.module.css';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ busy: false, error: '', done: null });
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '', done: null });
    try { setState({ busy: false, error: '', done: await api.post('/api/auth/forgot', { email }) }); }
    catch (err) { setState({ busy: false, error: err.message, done: null }); }
  };
  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <Link to="/"><img src="/logo.jpeg" alt="Celeb Geng" /></Link>
        <h1>Reset password</h1>
        <p className={styles.sub}>Enter your email and we will send you a reset link.</p>
        <form className={styles.card} onSubmit={submit}>
          {state.error && <div className="err">{state.error}</div>}
          {state.done && <div className="okmsg">{state.done.message}</div>}
          {state.done?.devLink && <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 14, wordBreak: 'break-all' }}>Dev mode (email not configured): <Link className="link-gold" to={state.done.devLink.replace(/^https?:\/\/[^/]+/, '')}>open reset link</Link></p>}
          <label className="field"><span>Email</span><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <button className="btn btn-gold btn-block" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
        <p className={styles.foot}><Link className="link-gold" to="/login">Back to login</Link></p>
      </div>
    </div>
  );
}
