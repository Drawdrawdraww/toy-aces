// Peer-to-peer networking with PeerJS. The host's browser runs the match;
// friends connect straight to it over WebRTC. PeerJS's free public server
// is only used to introduce the browsers to each other.
const PREFIX = 'toyaces-v4-'; // goes up whenever the messages change, so that an old copy of the game never joins a new one

function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the network library')); document.head.appendChild(s); });
}
function peerOptions() {
  // ?signal=host:port[:secure] lets you point at your own PeerJS server
  const sig = new URLSearchParams(location.search).get('signal');
  const opts = { debug: 1 };
  if (sig) { const [host, port, sec] = sig.split(':'); Object.assign(opts, { host, port: +port || 443, secure: sec ? sec === 'secure' : (+port === 443), path: '/' }); }
  return opts;
}
export function cleanCode(c) { return String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5); }
export function makeCode() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

export class Net {
  constructor() { this.peer = null; this.conns = new Map(); this.isHost = false; this.myId = null; this.handlers = {}; this.code = null; }
  on(type, fn) { this.handlers[type] = fn; }
  emit(type, ...a) { this.handlers[type]?.(...a); }

  async host(code) {
    await loadPeerJS();
    this.isHost = true; this.code = code;
    return new Promise((res, rej) => {
      const peer = this.peer = new window.Peer(PREFIX + code, peerOptions());
      const to = setTimeout(() => rej(new Error('The matchmaking server did not answer. Check your connection and try again.')), 15000);
      peer.on('open', id => { clearTimeout(to); this.myId = id; res(id); });
      peer.on('error', e => { clearTimeout(to); if (e.type === 'unavailable-id') rej(new Error('That room code is taken, try again.')); else if (!this.myId) rej(new Error(niceError(e))); else this.emit('error', niceError(e)); });
      peer.on('connection', conn => {
        conn.on('open', () => { this.conns.set(conn.peer, conn); });
        conn.on('data', d => this.emit('data', conn.peer, d));
        conn.on('close', () => { this.conns.delete(conn.peer); this.emit('leave', conn.peer); });
        conn.on('error', () => { });
      });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
    });
  }
  async join(code) {
    await loadPeerJS();
    this.isHost = false; this.code = code;
    return new Promise((res, rej) => {
      const peer = this.peer = new window.Peer(peerOptions());
      const to = setTimeout(() => rej(new Error('Could not reach the host. The match may have ended, or your network blocks direct connections.')), 20000);
      peer.on('open', id => {
        this.myId = id; this.emit('progress', 'Found the matchmaking server, reaching your friend…');
        const conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
        conn.on('open', () => { clearTimeout(to); this.conns.set('host', conn); res(id); });
        conn.on('data', d => this.emit('data', 'host', d));
        conn.on('close', () => { this.emit('hostgone'); });
        conn.on('error', () => { });
      });
      peer.on('error', e => { clearTimeout(to); if (e.type === 'peer-unavailable') rej(new Error('No match is running in room ' + code + '. Ask your friend to send a new link.')); else if (!this.conns.size) rej(new Error(niceError(e))); else this.emit('error', niceError(e)); });
    });
  }
  send(to, msg) { const c = this.conns.get(to); if (c && c.open) try { c.send(msg); } catch (e) { } }
  broadcast(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open) try { c.send(msg); } catch (e) { } }
  close() { try { this.peer?.destroy(); } catch (e) { } this.conns.clear(); }
}
function niceError(e) {
  const m = { 'browser-incompatible': 'This browser cannot do peer-to-peer connections.', network: 'Lost the connection to the matchmaking server.', 'server-error': 'The matchmaking server is not answering right now.', 'socket-error': 'Lost the connection to the matchmaking server.', webrtc: 'Your network blocked the direct connection.' };
  return m[e.type] || (e.message || 'Network error');
}
