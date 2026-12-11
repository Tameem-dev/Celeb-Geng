import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useUI } from '../context/UIContext';
import styles from './Admin.module.css';

const blank = { name: '', description: '', image: '', sort: 0, active: true };

export default function AdminCollections() {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { showToast } = useUI();
  const load = () => api.get('/api/admin/collections').then(setList).catch((e) => showToast(e.message, 'error'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setBusy(true);
    try { setEdit((x) => ({ ...x, image: '' })); const r = await api.upload(file); setEdit((x) => ({ ...x, image: r.url })); } catch (err) { setError(err.message); } finally { setBusy(false); e.target.value = ''; }
  };
  const save = async (e) => {
    e.preventDefault(); setError('');
    try {
      edit.id ? await api.put(`/api/admin/collections/${edit.id}`, edit) : await api.post('/api/admin/collections', edit);
      setEdit(null); showToast('Collection saved'); load();
    } catch (err) { setError(err.message); }
  };
  const remove = async (c) => {
    if (!window.confirm(`Delete collection "${c.name}"? Products inside are kept.`)) return;
    try { await api.del(`/api/admin/collections/${c.id}`); showToast('Collection deleted'); load(); } catch (err) { showToast(err.message, 'error'); }
  };

  return (
    <>
      <div className={styles.top}><h1>Collections</h1><button className="btn btn-gold btn-sm" onClick={() => { setError(''); setEdit({ ...blank }); }}>+ New collection</button></div>
      {!list ? <div className="spinner" /> : list.length === 0 ? <div className="empty"><h3>No collections yet</h3><p>Group your products into collections like “Oversized Tees” or “Headwear”.</p></div> : (
        <div className="tablewrap"><table className="tbl">
          <thead><tr><th>Collection</th><th>Products</th><th>Order</th><th>Status</th><th /></tr></thead>
          <tbody>{list.map((c) => (
            <tr key={c.id}>
              <td><div className={styles.cell}><div className={styles.thumb}>{c.image && <img src={c.image} alt="" />}</div><div><b>{c.name}</b><br /><span className="muted">/{c.slug}</span></div></div></td>
              <td>{c.product_count}</td><td>{c.sort}</td>
              <td><span className={`pill ${c.active ? 'green' : ''}`}>{c.active ? 'Live' : 'Hidden'}</span></td>
              <td><div className={styles.actions}><button className="btn btn-line btn-sm" onClick={() => { setError(''); setEdit({ ...c, active: !!c.active }); }}>Edit</button><button className="btn btn-danger btn-sm" onClick={() => remove(c)}>Delete</button></div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="muted" style={{ fontSize: '0.82rem', marginTop: 14 }}>Add products to a collection from the product’s edit page.</p>

      {edit && (
        <div className={styles.modal} onMouseDown={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className={styles.modalBox} onSubmit={save}>
            <h3 style={{ fontSize: '1.4rem', marginBottom: 18 }}>{edit.id ? 'Edit collection' : 'New collection'}</h3>
            {error && <div className="err">{error}</div>}
            <label className="field"><span>Name</span><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></label>
            <label className="field"><span>Description</span><textarea className="textarea" value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
            <div className="field"><span>Cover image</span>
              <div className={styles.images}>
                {edit.image && <div className={styles.img}><img src={edit.image} alt="" /><button type="button" onClick={() => setEdit({ ...edit, image: '' })}>✕</button></div>}
                <label className={styles.upload}>{busy ? '…' : '+ Upload'}<input type="file" accept="image/*" hidden onChange={upload} /></label>
              </div>
            </div>
            <div className="row"><label className="field"><span>Display order</span><input className="input" type="number" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: e.target.value })} /></label>
              <label className="check" style={{ alignSelf: 'center', marginTop: 14 }}><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Visible in store</label></div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}><button type="button" className="btn btn-line btn-sm" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-gold btn-sm" disabled={busy}>Save</button></div>
          </form>
        </div>
      )}
    </>
  );
}
