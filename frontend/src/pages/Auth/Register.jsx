import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import styles from './Auth.module.css';

export default function Register() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [state, setState] = useState({ busy: false, error: '' });
  if (user) return <Navigate to={from || '/account'} replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '' });
    try { await register(f); navigate(from || '/account', { replace: true }); }
    catch (err) { setState({ busy: false, error: err.message }); }
  };
  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <Link to="/"><img src="/logo.jpeg" alt="Celeb Geng" /></Link>
        <h1>Join the gang</h1>
        <p className={styles.sub}>Create an account to order and track your drops.</p>
        <form className={styles.card} onSubmit={submit}>
          {state.error && <div className="err">{state.error}</div>}
          <label className="field"><span>Full name</span><input className="input" autoComplete="name" value={f.name} onChange={set('name')} required /></label>
          <label className="field"><span>Email</span><input className="input" type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></label>
          <label className="field"><span>Phone (optional)</span><input className="input" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></label>
          <label className="field"><span>Password (min. 8 characters)</span><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.password} onChange={set('password')} required /></label>
          <button className="btn btn-gold btn-block" disabled={state.busy}>{state.busy ? 'Creating…' : 'Create account'}</button>
        </form>
        <p className={styles.foot}>Already have an account? <Link className="link-gold" to="/login" state={useLocation().state}>Log in</Link></p>
      </div>
    </div>
  );
}
