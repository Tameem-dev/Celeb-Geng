// Minimal Turso client using Turso's "SQL over HTTP" API (POST /v2/pipeline) — https://docs.turso.tech/sdk/http/reference
// No npm packages needed: plain fetch.
//
//  - Every value is sent typed: { type: 'integer', value: '12' } (integers as strings so nothing loses precision),
//    { type: 'float', value: 1.5 }, { type: 'text', value: 'x' }, { type: 'blob', base64: '...' }, { type: 'null' }.
//  - A one-off statement is sent as [execute, close] in a single request.
//  - A transaction keeps the connection open: the server returns a "baton" that we send back with each next
//    request, and finish with COMMIT/ROLLBACK + close. Turso closes idle connections after 10 s and expects a
//    transaction to finish within 5 s, so transactions must stay short.

export function createTursoClient({ url, authToken }) {
  const origin = String(url).trim().replace(/^libsql:\/\//, 'https://').replace(/\/+$/, '');
  if (!/^https?:\/\//.test(origin)) throw new Error('TURSO_DATABASE_URL must look like libsql://your-db-name.turso.io');

  const encode = (v) => {
    if (v === null || v === undefined) return { type: 'null' };
    if (typeof v === 'boolean') return { type: 'integer', value: v ? '1' : '0' };
    if (typeof v === 'bigint') return { type: 'integer', value: v.toString() };
    if (typeof v === 'number') return Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v };
    if (v instanceof Uint8Array) return { type: 'blob', base64: Buffer.from(v).toString('base64') };
    return { type: 'text', value: String(v) };
  };
  const decode = (v) => {
    switch (v?.type) {
      case 'integer': return Number(v.value);
      case 'float': return Number(v.value);
      case 'text': return v.value;
      case 'blob': return Buffer.from(v.base64 || '', 'base64');
      default: return null;
    }
  };
  const toResult = (r) => {
    const cols = (r.cols || []).map((c) => c.name);
    const rows = (r.rows || []).map((row) => Object.fromEntries(row.map((v, i) => [cols[i], decode(v)])));
    return { rows, changes: Number(r.affected_row_count || 0), id: r.last_insert_rowid == null ? 0 : Number(r.last_insert_rowid) };
  };

  async function pipeline(base, baton, requests) {
    let res;
    try {
      res = await fetch(`${base}/v2/pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
        body: JSON.stringify({ baton, requests }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      throw new Error(`Could not reach the database (${e.name === 'TimeoutError' ? 'timed out' : e.message})`);
    }
    const text = await res.text();
    let body; try { body = JSON.parse(text); } catch { body = null; }
    if (!res.ok || !body) {
      const why = res.status === 401 || res.status === 403 ? 'the TURSO_AUTH_TOKEN is wrong or expired' : `HTTP ${res.status}`;
      throw new Error(`Database request failed: ${why}${body?.message ? ` — ${body.message}` : ''}`);
    }
    const results = body.results || [];
    for (const r of results) {
      if (r?.type === 'error') { const e = new Error(r.error?.message || 'Database error'); e.code = r.error?.code; throw e; }
    }
    return { baton: body.baton ?? null, base: body.base_url ? String(body.base_url).replace(/\/+$/, '') : base, results };
  }

  const stmt = (sql, args) => ({ type: 'execute', stmt: { sql, args: (args || []).map(encode) } });

  return {
    /** One statement on its own connection. */
    async execute(sql, args) {
      const { results } = await pipeline(origin, null, [stmt(sql, args), { type: 'close' }]);
      return toResult(results[0].response.result);
    },
    /** Several statements in one request (e.g. the schema), each on the same connection, then close. */
    async executeMany(sqls) {
      if (!sqls.length) return;
      await pipeline(origin, null, [...sqls.map((s) => stmt(s)), { type: 'close' }]);
    },
    /** Opens a connection for a transaction. Returns { execute, close }. */
    async openStream() {
      let baton = null; let base = origin; let closed = false;
      return {
        async execute(sql, args) {
          if (closed) throw new Error('Transaction already finished');
          const out = await pipeline(base, baton, [stmt(sql, args)]);
          baton = out.baton; base = out.base;
          return toResult(out.results[0].response.result);
        },
        async close() {
          if (closed) return; closed = true;
          if (!baton) return;
          try { await pipeline(base, baton, [{ type: 'close' }]); } catch { /* connection already gone */ }
        },
      };
    },
  };
}
