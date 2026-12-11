import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="page">
      <div className="container center" style={{ paddingTop: 40 }}>
        <h1 style={{ fontSize: 'clamp(5rem, 22vw, 14rem)', color: 'var(--c-accent)', margin: 0 }}>404</h1>
        <p className="muted" style={{ marginBottom: 24 }}>That page does not exist.</p>
        <Link to="/" className="btn btn-gold">Back home</Link>
      </div>
    </div>
  );
}
