import { useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export default function ContactForm() {
  const { user } = useAuth();
  const [f, setF] = useState({ name: user?.name || '', email: user?.email || '', message: '' });
  const [state, setState] = useState({ busy: false, error: '', sent: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '', sent: false });
    try { await api.post('/api/contact', f); setState({ busy: false, error: '', sent: true }); setF({ ...f, message: '' }); }
    catch (err) { setState({ busy: false, error: err.message, sent: false }); }
  };

  return (
    <form onSubmit={submit}>
      {state.error && <div className="err">{state.error}</div>}
      {state.sent && <div className="okmsg">Message sent. We will get back to you soon.</div>}
      <div className="row">
        <label className="field"><span>Name</span><input className="input" value={f.name} onChange={set('name')} required /></label>
        <label className="field"><span>Email</span><input className="input" type="email" value={f.email} onChange={set('email')} required /></label>
      </div>
      <label className="field"><span>Message</span><textarea className="textarea" value={f.message} onChange={set('message')} required /></label>
      <button className="btn btn-gold" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send message'}</button>
    </form>
  );
}
