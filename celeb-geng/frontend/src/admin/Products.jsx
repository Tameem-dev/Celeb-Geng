import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatNaira } from '../lib/api';
import { useUI } from '../context/UIContext';
import styles from './Admin.module.css';

export default function Products() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const { showToast } = useUI();
  const load = () => api.get('/api/admin/products').then(setList).catch((e) => showToast(e.message, 'error'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.name}"?`)) return;
    try { const r = await api.del(`/api/admin/products/${p.id}`); showToast(r.message || 'Product deleted'); load(); } catch (e) { showToast(e.message, 'error'); }
  };
  const shown = (list || []).filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className={styles.top}><h1>Products</h1><Link to="/admin/products/new" className="btn btn-gold btn-sm">+ Add product</Link></div>
      <div className={styles.filters}><input className="input" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!list ? <div className="spinner" /> : shown.length === 0 ? <div className="empty"><h3>No products</h3><p>Add your first product to start selling.</p></div> : (
        <div className="tablewrap"><table className="tbl cards">
          <thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Collections</th><th>Status</th><th /></tr></thead>
          <tbody>{shown.map((p) => (
            <tr key={p.id}>
              <td><div className={styles.cell}><div className={styles.thumb}>{p.images[0] && <img src={p.images[0]} alt="" />}</div><div><b>{p.name}</b><br /><span className="muted">{p.variants.length} variants</span></div></div></td>
              <td data-label="Price">{formatNaira(p.price)}</td>
              <td data-label="Stock"><span className={`pill ${p.stock === 0 ? 'red' : p.stock <= 5 ? 'gold' : 'green'}`}>{p.stock} in stock</span></td>
              <td data-label="Collections" className="muted">{p.collections.map((c) => c.name).join(', ') || '—'}</td>
              <td data-label="Status"><span className={`pill ${p.active ? 'green' : ''}`}>{p.active ? 'Live' : 'Hidden'}</span></td>
              <td><div className={styles.actions}><Link to={`/admin/products/${p.id}`} className="btn btn-line btn-sm">Edit</Link><button className="btn btn-danger btn-sm" onClick={() => remove(p)}>Delete</button></div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
