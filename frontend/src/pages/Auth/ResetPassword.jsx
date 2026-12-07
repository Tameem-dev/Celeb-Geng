import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useUI } from '../../context/UIContext';
import styles from './Auth.module.css';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const { showToast } = useUI();
  const [pw, setPw] = useState({ a: '', b: '' });
  const [state, setState] = useState({ busy: false, error: '' });
  const submit = async (e) => {
    e.preventDefault();
    if (pw.a !== pw.b) return setState({ busy: false, error: 'Passwords do not match' });
    setState({ busy: true, error: '' });
    try { await api.post('/api/auth/reset', { token, password: pw.a }); showToast('Password updated. Please log in.'); navigate('/login'); }
    catch (err) { setState({ busy: false, error: err.message }); }
  };
  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <Link to="/"><img src="/logo.jpeg" alt="Celeb Geng" /></Link>
        <h1>New password</h1>
        <p className={styles.sub}>Choose a new password for your account.</p>
        <form className={styles.card} onSubmit={submit}>
          {!token && <div className="err">This reset link is missing its token. Request a new one.</div>}
          {state.error && <div className="err">{state.error}</div>}
          <label className="field"><span>New password</span><input className="input" type="password" minLength={8} autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} required /></label>
          <label className="field"><span>Confirm password</span><input className="input" type="password" minLength={8} autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} required /></label>
          <button className="btn btn-gold btn-block" disabled={state.busy || !token}>{state.busy ? 'Saving…' : 'Update password'}</button>
        </form>
        <p className={styles.foot}><Link className="link-gold" to="/forgot-password">Request a new link</Link></p>
      </div>
    </div>
  );
}
