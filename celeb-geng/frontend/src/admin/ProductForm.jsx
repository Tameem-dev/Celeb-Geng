import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useUI } from '../context/UIContext';
import styles from './Admin.module.css';

const PRESETS = { Tees: ['S', 'M', 'L', 'XL', 'XXL'], 'One size': ['One size'], Numbers: ['38', '39', '40', '41', '42', '43', '44'] };
const key = (c, s) => `${c}|${s}`;

export default function ProductForm() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { showToast } = useUI();
  const [f, setF] = useState({ name: '', description: '', price: '', compare_at: '', tag: '', featured: false, active: true, images: [], collections: [] });
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);
  const [stock, setStock] = useState({});
  const [allCollections, setAllCollections] = useState([]);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [sizeInput, setSizeInput] = useState('');
  const [colorInput, setColorInput] = useState({ name: '', hex: '#0a0a0a' });

  useEffect(() => {
    api.get('/api/admin/collections').then(setAllCollections).catch(() => {});
    if (isNew) return;
    api.get(`/api/admin/products/${id}`).then((p) => {
      setF({ name: p.name, description: p.description || '', price: p.price, compare_at: p.compare_at || '', tag: p.tag || '', featured: p.featured, active: p.active, images: p.images, collections: p.collections.map((c) => c.id) });
      setSizes(p.sizes); setColors(p.colors);
      setStock(Object.fromEntries(p.variants.map((v) => [key(v.color_name, v.size), v.stock])));
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [id, isNew]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const addSizes = (list) => setSizes((s) => [...s, ...list.map((x) => x.trim()).filter((x) => x && !s.includes(x))].filter((x, i, a) => a.indexOf(x) === i));
  const addColor = () => {
    const name = colorInput.name.trim();
    if (!name || colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    setColors([...colors, { name, hex: colorInput.hex }]); setColorInput({ name: '', hex: '#0a0a0a' });
  };

  const onFiles = async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    setUploading(true); setError('');
    try {
      const urls = [];
      for (const file of files) urls.push((await api.upload(file)).url);
      setF((x) => ({ ...x, images: [...x.images, ...urls] }));
    } catch (err) { setError(err.message); } finally { setUploading(false); }
  };
  const makeFirst = (i) => setF({ ...f, images: [f.images[i], ...f.images.filter((_, j) => j !== i)] });

  const save = async (e) => {
    e.preventDefault(); setError('');
    if (!sizes.length || !colors.length) return setError('Add at least one size and one colour, then set stock for each combination.');
    const variants = colors.flatMap((c) => sizes.map((s) => ({ size: s, color_name: c.name, color_hex: c.hex, stock: Math.max(0, parseInt(stock[key(c.name, s)], 10) || 0) })));
    setBusy(true);
    try {
      const body = { ...f, price: Number(f.price), compare_at: f.compare_at ? Number(f.compare_at) : null, variants };
      if (isNew) await api.post('/api/admin/products', body); else await api.put(`/api/admin/products/${id}`, body);
      showToast(isNew ? 'Product created' : 'Product saved'); navigate('/admin/products');
    } catch (err) { setError(err.message); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setBusy(false); }
  };

  if (loading) return <div className="spinner" />;
  return (
    <form onSubmit={save}>
      <div className={styles.top}>
        <h1>{isNew ? 'New product' : 'Edit product'}</h1>
        <div className="inline" style={{ display: 'flex', gap: 10 }}><Link to="/admin/products" className="btn btn-line btn-sm">Cancel</Link><button className="btn btn-gold btn-sm" disabled={busy || uploading}>{busy ? 'Saving…' : 'Save product'}</button></div>
      </div>
      {error && <div className="err">{error}</div>}
      <div className={styles.formGrid}>
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="card">
            <h3>Details</h3>
            <label className="field"><span>Name</span><input className="input" value={f.name} onChange={set('name')} required /></label>
            <label className="field"><span>Description</span><textarea className="textarea" style={{ minHeight: 140 }} value={f.description} onChange={set('description')} /></label>
            <div className="row">
              <label className="field"><span>Price (₦)</span><input className="input" type="number" min="0" step="50" value={f.price} onChange={set('price')} required /></label>
              <label className="field"><span>Compare-at price (₦, optional)</span><input className="input" type="number" min="0" step="50" value={f.compare_at} onChange={set('compare_at')} placeholder="Original price if on sale" /></label>
            </div>
          </div>

          <div className="card">
            <h3>Images</h3>
            <div className={styles.images}>
              {f.images.map((src, i) => (
                <div key={src} className={`${styles.img} ${i === 0 ? styles.first : ''}`}>
                  <img src={src} alt="" />
                  <button type="button" aria-label="Remove image" onClick={() => setF({ ...f, images: f.images.filter((_, j) => j !== i) })}>✕</button>
                  {i === 0 ? <em>Main</em> : <em style={{ cursor: 'pointer' }} onClick={() => makeFirst(i)}>Make main</em>}
                </div>
              ))}
              <label className={styles.upload}>{uploading ? 'Uploading…' : '+ Upload'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={onFiles} /></label>
            </div>
            <p className="muted" style={{ fontSize: '0.8rem', marginTop: 12 }}>JPG, PNG, WEBP or GIF. Big phone photos are shrunk automatically before upload. The first image is the main one.</p>
          </div>

          <div className="card">
            <h3>Sizes, colours &amp; stock</h3>
            <div className="field"><span>Sizes</span>
              <div className={styles.chips}>{sizes.map((s) => <span key={s} className={styles.chip}>{s}<button type="button" onClick={() => setSizes(sizes.filter((x) => x !== s))} aria-label={`Remove ${s}`}>✕</button></span>)}</div>
              <div className={styles.inline}>
                <input className="input" placeholder="Type a size, e.g. XL (comma for several)" value={sizeInput} onChange={(e) => setSizeInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSizes(sizeInput.split(',')); setSizeInput(''); } }} />
                <button type="button" className="btn btn-line btn-sm" onClick={() => { addSizes(sizeInput.split(',')); setSizeInput(''); }}>Add</button>
              </div>
              <div className={styles.inline} style={{ marginTop: 8 }}>{Object.entries(PRESETS).map(([k, v]) => <button type="button" key={k} className="btn btn-line btn-sm" onClick={() => addSizes(v)}>+ {k}</button>)}</div>
            </div>
            <div className="field"><span>Colours</span>
              <div className={styles.chips}>{colors.map((c) => <span key={c.name} className={styles.chip}><i style={{ background: c.hex }} />{c.name}<button type="button" onClick={() => setColors(colors.filter((x) => x.name !== c.name))} aria-label={`Remove ${c.name}`}>✕</button></span>)}</div>
              <div className={styles.inline}>
                <input className="input" placeholder="Colour name, e.g. Black" value={colorInput.name} onChange={(e) => setColorInput({ ...colorInput, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addColor(); } }} />
                <input className="input" type="color" value={colorInput.hex} onChange={(e) => setColorInput({ ...colorInput, hex: e.target.value })} aria-label="Colour" />
                <button type="button" className="btn btn-line btn-sm" onClick={addColor}>Add</button>
              </div>
            </div>
            {sizes.length > 0 && colors.length > 0 && (
              <div className="field"><span>Stock per colour &amp; size</span>
                <div className="tablewrap"><table className={`tbl ${styles.matrix}`} style={{ minWidth: 0 }}>
                  <thead><tr><th>Colour</th>{sizes.map((s) => <th key={s}>{s}</th>)}</tr></thead>
                  <tbody>{colors.map((c) => (
                    <tr key={c.name}><td><span className={styles.cell}><i style={{ width: 14, height: 14, borderRadius: '50%', background: c.hex, border: '1px solid var(--c-border-strong)' }} />{c.name}</span></td>
                      {sizes.map((s) => <td key={s}><input className="input" type="number" min="0" value={stock[key(c.name, s)] ?? ''} placeholder="0" onChange={(e) => setStock({ ...stock, [key(c.name, s)]: e.target.value })} aria-label={`${c.name} ${s} stock`} /></td>)}
                    </tr>
                  ))}</tbody>
                </table></div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gap: 20 }}>
          <div className="card">
            <h3>Visibility</h3>
            <label className="check" style={{ marginBottom: 12 }}><input type="checkbox" checked={f.active} onChange={set('active')} /> Visible in store</label>
            <label className="check" style={{ marginBottom: 16 }}><input type="checkbox" checked={f.featured} onChange={set('featured')} /> Featured (shown first)</label>
            <label className="field"><span>Badge</span>
              <select className="select" value={f.tag} onChange={set('tag')}><option value="">None</option><option>New</option><option>Bestseller</option><option>Sale</option><option>Limited</option></select>
            </label>
          </div>
          <div className="card">
            <h3>Collections</h3>
            {allCollections.length === 0 ? <p className="muted">No collections yet. <Link className="link-gold" to="/admin/collections">Create one</Link>.</p> : allCollections.map((c) => (
              <label key={c.id} className="check" style={{ marginBottom: 10 }}>
                <input type="checkbox" checked={f.collections.includes(c.id)} onChange={(e) => setF({ ...f, collections: e.target.checked ? [...f.collections, c.id] : f.collections.filter((x) => x !== c.id) })} /> {c.name}
              </label>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
