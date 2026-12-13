// Peer-to-peer rooms over WebRTC (PeerJS). The host's browser is the server.
const PREFIX = 'mafianight-v2-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ICE = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  },
  debug: 1,
};

export const newCode = () => Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const hasPeer = () => typeof window.Peer === 'function';

// ---------- host ----------
export class HostNet {
  constructor({ onHello, onMessage, onLeave, onStatus }) {
    Object.assign(this, { onHello, onMessage, onLeave, onStatus });
    this.conns = new Map();   // playerId -> conn
    this.byConn = new Map();  // conn -> playerId
    this.peer = null; this.code = null; this.closed = false;
  }

  // Claims the room id. Retries when reclaiming after a refresh (the broker may hold the old id briefly).
  open(code, { retries = 0 } = {}) {
    if (!hasPeer()) return Promise.reject(new Error('peerjs'));
    return new Promise((resolve, reject) => {
      const attempt = left => {
        const peer = new window.Peer(PREFIX + code, ICE);
        let settled = false;
        peer.on('open', () => { settled = true; this.peer = peer; this.code = code; this.wire(peer); resolve(code); });
        peer.on('error', err => {
          if (settled) { this.onStatus?.('error', err.type); return; }
          peer.destroy();
          if (err.type === 'unavailable-id' && left > 0) setTimeout(() => attempt(left - 1), 2500);
          else reject(err);
        });
      };
      attempt(retries);
    });
  }

  wire(peer) {
    peer.on('connection', conn => {
      conn.on('data', msg => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'hello') {
          const res = this.onHello(msg);
          if (res.error) { conn.send({ t: 'error', code: res.error }); setTimeout(() => conn.close(), 400); return; }
          const old = this.conns.get(res.id);
          if (old && old !== conn) { this.byConn.delete(old); try { old.close(); } catch {} }
          this.conns.set(res.id, conn); this.byConn.set(conn, res.id);
          conn.send({ t: 'welcome', id: res.id, token: res.token });
          res.after?.();
          return;
        }
        const id = this.byConn.get(conn);
        if (id) this.onMessage(id, msg);
      });
      const gone = () => {
        const id = this.byConn.get(conn);
        this.byConn.delete(conn);
        if (id && this.conns.get(id) === conn) { this.conns.delete(id); this.onLeave(id); }
      };
      conn.on('close', gone);
      conn.on('error', gone);
    });
    peer.on('disconnected', () => { if (!this.closed) { this.onStatus?.('reconnecting'); try { peer.reconnect(); } catch {} } });
  }

  send(id, msg) { const c = this.conns.get(id); if (c && c.open) { try { c.send(msg); } catch {} } }
  drop(id) { const c = this.conns.get(id); if (c) setTimeout(() => { try { c.close(); } catch {} }, 300); }
  close() { this.closed = true; for (const c of this.conns.values()) { try { c.send({ t: 'hostLeft' }); } catch {} } setTimeout(() => this.peer?.destroy(), 300); }
}

// ---------- client ----------
export class ClientNet {
  constructor({ onMessage, onStatus }) {
    Object.assign(this, { onMessage, onStatus });
    this.peer = null; this.conn = null; this.hello = null; this.closed = false; this.welcomed = false; this.retries = 0;
  }

  connect(code, hello) {
    if (!hasPeer()) return Promise.reject(new Error('peerjs'));
    this.code = code; this.hello = hello;
    return new Promise((resolve, reject) => {
      const peer = new window.Peer(ICE);
      this.peer = peer;
      let first = true;
      peer.on('open', () => this.dial(r => { if (first) { first = false; r.ok ? resolve(r) : reject(r.err); } }));
      peer.on('error', err => {
        if (first) { first = false; reject(err); return; }
        if (err.type === 'peer-unavailable' && this.welcomed) this.retry();
      });
      peer.on('disconnected', () => { if (!this.closed) { try { peer.reconnect(); } catch {} } });
    });
  }

  dial(done) {
    const conn = this.peer.connect(PREFIX + this.code, { reliable: true });
    this.conn = conn;
    let opened = false;
    const timer = setTimeout(() => { if (!opened) { try { conn.close(); } catch {} done?.({ ok: false, err: { type: 'timeout' } }); if (this.welcomed) this.retry(); } }, 12000);
    conn.on('open', () => { opened = true; clearTimeout(timer); conn.send({ t: 'hello', ...this.hello }); });
    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'welcome') { this.welcomed = true; this.retries = 0; this.hello.token = msg.token; this.onStatus?.('online'); done?.({ ok: true, id: msg.id, token: msg.token }); done = null; }
      else if (msg.t === 'error' && done) { done({ ok: false, err: { type: 'room', code: msg.code } }); done = null; }
      this.onMessage(msg);
    });
    conn.on('close', () => { if (this.conn === conn && this.welcomed && !this.closed) this.retry(); });
  }

  retry() {
    if (this.closed || this.retrying) return;
    this.retrying = true;
    this.onStatus?.('reconnecting');
    if (++this.retries > 30) { this.onStatus?.('lost'); return; }
    setTimeout(() => { this.retrying = false; if (!this.closed) this.dial(); }, 2000);
  }

  send(msg) { if (this.conn && this.conn.open) { try { this.conn.send(msg); } catch {} } }
  close() { this.closed = true; try { this.conn?.close(); } catch {} setTimeout(() => this.peer?.destroy(), 200); }
}
