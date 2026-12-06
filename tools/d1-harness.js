// Test harness: runs worker/worker.js in the browser against real SQLite (sql.js / WebAssembly)
// through a small D1-compatible shim, and routes the app's API calls to it.
// Dev only — the app never imports this. Usage from the console on http://localhost:8766/pms/:
//
//   const h = await import('/tools/d1-harness.js');
//   const api = await h.start();                       // fresh in-memory D1 + schema
//   await api.addDesk('admin', 'makkah', 'admin', 'admin-pass-1');
//   h.routeFetch('https://pms-api.test');              // app requests to that URL hit the Worker

const SQLJS = 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/';

function loadSqlJs() {
    if (window.initSqlJs) return window.initSqlJs({ locateFile: f => SQLJS + f });
    return new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = SQLJS + 'sql-wasm.js';
        s.onload = () => res(window.initSqlJs({ locateFile: f => SQLJS + f }));
        s.onerror = rej;
        document.head.appendChild(s);
    });
}

// Minimal D1: prepare().bind().first()/all()/run(), batch() as a transaction
class Stmt {
    constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
    bind(...args) { return new Stmt(this.db, this.sql, args.map(a => a === undefined ? null : a)); }
    _rows() {
        const st = this.db.prepare(this.sql);
        st.bind(this.args);
        const rows = [];
        while (st.step()) rows.push(st.getAsObject());
        st.free();
        return rows;
    }
    _run() {
        this.db.run(this.sql, this.args);
        const changes = this.db.getRowsModified();
        const last = this.db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
        return { success: true, results: [], meta: { changes, last_row_id: last } };
    }
    _exec() { return /^\s*(select|with)/i.test(this.sql) ? { success: true, results: this._rows(), meta: {} } : this._run(); }
    async first(col) { const r = this._rows()[0]; return r ? (col ? r[col] : r) : null; }
    async all() { return { success: true, results: this._rows(), meta: {} }; }
    async run() { return this._run(); }
}

class D1 {
    constructor(db) { this.db = db; }
    prepare(sql) { return new Stmt(this.db, sql); }
    async batch(stmts) {
        this.db.run('BEGIN');
        try { const out = stmts.map(s => s._exec()); this.db.run('COMMIT'); return out; }
        catch (e) { this.db.run('ROLLBACK'); throw e; }
    }
}

let current = null;

// a Workers-KV stand-in (put / get / list with metadata) for the backup tests
function makeKv() {
    const store = new Map();
    return {
        store,
        async put(k, v, o = {}) { store.set(k, { v: typeof v === 'string' ? v : new Uint8Array(v), meta: o.metadata }); },
        async get(k, t) {
            const e = store.get(k); if (!e) return null;
            if (t && typeof t === 'object') t = t.type;
            if (t === 'json') return JSON.parse(e.v);
            if (t === 'arrayBuffer') return e.v.buffer.slice(e.v.byteOffset, e.v.byteOffset + e.v.byteLength);
            return e.v;
        },
        async delete(k) { store.delete(k); },
        async list({ prefix = '' } = {}) { return { keys: [...store].filter(([k]) => k.startsWith(prefix)).map(([name, e]) => ({ name, metadata: e.meta })), list_complete: true }; },
    };
}

export async function start() {
    const SQL = await loadSqlJs();
    const db = new SQL.Database();
    db.run(await (await fetch('/worker/schema.sql', { cache: 'no-store' })).text());
    // worker.js imports cloudflare:sockets (SMTP) — not in a browser: a stand-in that records what would be sent (window.__mails)
    const src = (await (await fetch('/worker/worker.js', { cache: 'no-store' })).text())
        .replace(/^import \{ connect \} from 'cloudflare:sockets';.*$/m, 'const connect = (...a) => globalThis.__smtpConnect(...a);');
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const worker = (await import(url)).default;
    const env = { DB: new D1(db), BACKUPS: makeKv(), SIGNAGE_MEDIA: makeKv(), ALLOWED_ORIGINS: location.origin };
    globalThis.__mails = [];
    globalThis.__smtpConnect = () => {   // a stand-in SMTP server: the replies smtpSend() waits for, in order; the message is kept in window.__mails
        const NL = String.fromCharCode(13, 10), enc = new TextEncoder(), dec = new TextDecoder();
        const replies = ['220 hi']; let step = 0, inData = false, msg = '';
        const readable = new ReadableStream({ pull(c) { return new Promise(r => { const tick = () => { if (replies.length) { c.enqueue(enc.encode(replies.shift() + NL)); r(); } else setTimeout(tick, 5); }; tick(); }); } });
        const writable = new WritableStream({ write(chunk) {
            const t = dec.decode(chunk);
            if (inData) { msg += t; inData = false; globalThis.__mails.push(msg); replies.push('250 queued'); return; }
            const cmd = t.trim().split(' ')[0].toUpperCase(); step++;
            if (cmd === 'AUTH') { step = 100; replies.push('334 user'); return; }
            if (step === 101) { replies.push('334 pass'); return; }
            if (step === 102) { replies.push('235 ok'); return; }
            if (cmd === 'DATA') { inData = true; replies.push('354 go'); return; }
            replies.push(cmd === 'QUIT' ? '221 bye' : '250 ok');
        } });
        return { readable, writable, close() {} };
    };
    Object.assign(env, { SMTP_USER: 'pms@test.local', SMTP_PASS: 'x', ACCESS_OTP_TO: 'approver@test.local' });
    const call = (path, init = {}) => worker.fetch(new Request('https://pms-api.test' + path, { ...init, headers: { Origin: location.origin, ...(init.headers || {}) } }), env);
    current = { db, env, worker, call };
    return {
        db, env, call,
        // same hashing as tools/make_desk.py, but through the Worker's own admin API when possible
        async addDesk(name, site, role, password) {
            const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
            const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
            const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt.match(/../g).map(h => parseInt(h, 16))), iterations: 100000 }, key, 256);
            const hash = [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
            db.run('INSERT INTO desks (name, site, role, pw_hash, pw_salt, pw_iter, created_at) VALUES (?,?,?,?,?,?,?)', [name, site, role, hash, salt, 100000, new Date().toISOString()]);
        },
        query: (sql, args = []) => { const st = db.prepare(sql); st.bind(args); const r = []; while (st.step()) r.push(st.getAsObject()); st.free(); return r; },
    };
}

// Send the page's requests for `apiUrl` to the in-browser Worker instead of the network
export function routeFetch(apiUrl) {
    const real = window.__realFetch || (window.__realFetch = window.fetch.bind(window));
    window.fetch = async (input, init = {}) => {
        const url = typeof input === 'string' ? input : input.url;
        if (!current || !url.startsWith(apiUrl)) return real(input, init);
        const path = url.slice(apiUrl.length);
        const headers = new Headers(init.headers || {});
        headers.set('Origin', location.origin);
        return current.worker.fetch(new Request('https://pms-api.test' + path, { ...init, headers }), current.env);
    };
}
