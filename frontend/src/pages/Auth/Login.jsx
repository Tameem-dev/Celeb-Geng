import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import styles from './Auth.module.css';

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const [f, setF] = useState({ email: '', password: '' });
  const [state, setState] = useState({ busy: false, error: '' });
  if (user) return <Navigate to={from || (user.role === 'admin' ? '/admin' : '/account')} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '' });
    try { const u = await login(f.email, f.password); navigate(from || (u.role === 'admin' ? '/admin' : '/account'), { replace: true }); }
    catch (err) { setState({ busy: false, error: err.message }); }
  };
  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <Link to="/"><img src="/logo.jpeg" alt="Celeb Geng" /></Link>
        <h1>Welcome back</h1>
        <p className={styles.sub}>Log in to track orders and check out faster.</p>
        <form className={styles.card} onSubmit={submit}>
          {state.error && <div className="err">{state.error}</div>}
          <label className="field"><span>Email</span><input className="input" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
          <label className="field"><span>Password</span><input className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
          <Link to="/forgot-password" className={`link-gold ${styles.forgot}`}>Forgot password?</Link>
          <button className="btn btn-gold btn-block" disabled={state.busy}>{state.busy ? 'Logging in…' : 'Log in'}</button>
        </form>
        <p className={styles.foot}>New here? <Link className="link-gold" to="/register" state={location.state}>Create an account</Link></p>
      </div>
    </div>
  );
}
