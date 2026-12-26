// Peer-to-peer networking with PeerJS. The host's browser runs the match;
// friends connect straight to it over WebRTC. PeerJS's free public server
// is only used to introduce the browsers to each other.
//
// Two routers that do not know each other often refuse a direct connection
// (mobile networks and shared Wi-Fi nearly always do). The browsers then need
// a relay to pass the messages on. PeerJS used to include two free ones, but
// they no longer exist, so the game reads its own from relay.json.
const PREFIX = 'toyaces-v10-'; // goes up whenever the messages change, so that an old copy of the game never joins a new one

export function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the network library')); document.head.appendChild(s); });
}
const query = () => new URLSearchParams(location.search);
const quick = async (url, ms, opts) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { ...opts, signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };

// Two companies' address finders: each tells a browser how the internet sees it.
export const FINDERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
// One relay as typed in relay.json -> what the browser wants. A plain "host:port" is tried over UDP first and TCP second.
export function relayEntry(r) {
  const username = String(r?.username ?? '').trim(), credential = String(r?.password ?? r?.credential ?? '').trim(), urls = [];
  for (const one of [].concat(r?.server ?? r?.urls ?? [])) {
    const u = String(one).trim().replace(/^(turns?):\/\//i, '$1:'); if (!u || /^stun:/i.test(u)) continue;
    if (/^turns?:/i.test(u) && /[?]transport=/i.test(u)) { urls.push(u); continue; }
    const safe = /^turns:/i.test(u), at = u.replace(/^turns?:/i, '').replace(/[?].*$/, ''), host = /:\d+$/.test(at) ? at : at + (safe ? ':5349' : ':3478');
    if (safe) urls.push('turns:' + host + '?transport=tcp'); else urls.push('turn:' + host + '?transport=udp', 'turn:' + host + '?transport=tcp');
  }
  return urls.length && username && credential ? { urls, username, credential } : null;
}
// The relays this copy of the game may use: { list, state } where state is 'ready', 'empty' (nobody filled the file in) or 'broken'.
let relays = null;
export async function findRelays(again) {
  if (relays && !again) return relays;
  let state = 'empty', list = [];
  try {
    const j = await quick('relay.json', 5000, { cache: 'no-cache' }), all = Array.isArray(j) ? j : j.relays || [j];
    for (const r of all) {
      if (r?.list) { state = 'broken'; list.push(...[].concat(await quick(r.list, 6000)).map(relayEntry).filter(Boolean)); } // some services hand out a fresh list at an address of their own
      else { const e = relayEntry(r); if (e) list.push(e); else if (r?.server || r?.username || r?.password) state = 'broken'; }
    }
    if (list.length) state = 'ready';
  } catch (e) { console.warn('relay.json:', e.message || e); if (!/^404$/.test(e.message)) state = 'broken'; if (list.length) state = 'ready'; }
  const out = { list: list.slice(0, 3), state }; if (state !== 'broken') relays = out; return out;
}
export async function peerOptions() {
  const q = query(), sig = q.get('signal'), r = await findRelays();
  const opts = { debug: 1, config: { iceServers: [...FINDERS, ...r.list], sdpSemantics: 'unified-plan' } };
  if (q.get('relay') === 'only') opts.config.iceTransportPolicy = 'relay'; // ?relay=only never connects directly: a way to try the relay from one house
  if (sig) { const [host, port, sec] = sig.split(':'); Object.assign(opts, { host, port: +port || 443, secure: sec ? sec === 'secure' : (+port === 443), path: '/' }); } // ?signal=host:port[:secure] points at your own PeerJS server
  return opts;
}
const fault = (kind, text) => Object.assign(new Error(text), { kind });
function blocked() {
  return fault('blocked', relays?.list.length ? 'Found your friend, but the connection is blocked, even through the relay. Try another Wi-Fi, or a phone hotspot.' : 'Found your friend, but your two networks refuse a direct connection. Playing on the same Wi-Fi works.');
}
export function cleanCode(c) { return String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5); }
export function makeCode() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

export class Net {
  constructor() { this.peer = null; this.conns = new Map(); this.isHost = false; this.myId = null; this.handlers = {}; this.code = null; }
  on(type, fn) { this.handlers[type] = fn; }
  emit(type, ...a) { this.handlers[type]?.(...a); }

  async host(code) {
    const [opts] = await Promise.all([peerOptions(), loadPeerJS()]);
    this.isHost = true; this.code = code;
    return new Promise((res, rej) => {
      const peer = this.peer = new window.Peer(PREFIX + code, opts); this.keepListed(peer);
      const to = setTimeout(() => rej(new Error('The matchmaking server did not answer. Check your connection and try again.')), 15000);
      peer.on('open', id => { clearTimeout(to); this.myId = id; res(id); });
      peer.on('error', e => { clearTimeout(to); if (e.type === 'unavailable-id') rej(new Error('That room code is taken, try again.')); else if (!this.myId) rej(new Error(niceError(e))); else this.emit('error', niceError(e)); });
      peer.on('connection', conn => {
        conn.on('open', () => { this.conns.set(conn.peer, conn); });
        conn.on('data', d => this.emit('data', conn.peer, d));
        conn.on('close', () => { this.conns.delete(conn.peer); this.emit('leave', conn.peer); });
        conn.on('error', () => { });
      });
    });
  }
  // A phone drops the matchmaking server while its owner sends the invite from another app. Sign in again when they come back, or friends find an empty room.
  keepListed(peer) {
    let tries = 0, timer = 0; const again = () => { clearTimeout(timer); if (peer.destroyed) { stop(); return; } if (peer.disconnected) try { peer.reconnect(); } catch (e) { } };
    const back = () => { if (!document.hidden) { tries = 0; again(); } }, stop = () => { clearTimeout(timer); removeEventListener('online', back); document.removeEventListener('visibilitychange', back); };
    peer.on('open', () => { tries = 0; }); peer.on('disconnected', () => { clearTimeout(timer); timer = setTimeout(again, Math.min(10000, 250 * 2 ** tries++)); }); peer.on('close', stop);
    addEventListener('online', back); document.addEventListener('visibilitychange', back);
  }
  async join(code) {
    const [opts] = await Promise.all([peerOptions(), loadPeerJS()]);
    this.isHost = false; this.code = code;
    return new Promise((res, rej) => {
      const peer = this.peer = new window.Peer(opts); let conn = null, done = false;
      const fail = e => { if (done) return; done = true; clearTimeout(to); rej(e); };
      const answered = () => !!conn?.peerConnection?.remoteDescription; // the host's browser replied, so the room is there and only the road between the two is missing
      const to = setTimeout(() => fail(answered() ? blocked() : fault('silent', this.myId ? 'Your friend\u2019s game did not answer. Ask them to keep it open on their screen, then try again.' : 'The matchmaking server did not answer. Check your connection and try again.')), 22000);
      peer.on('open', id => {
        if (conn) return; this.myId = id; this.emit('progress', 'Found the matchmaking server, reaching your friend\u2026');
        conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
        conn.on('open', () => { if (done) return; done = true; clearTimeout(to); this.conns.set('host', conn); res(id); });
        conn.on('data', d => this.emit('data', 'host', d));
        conn.on('close', () => { if (this.conns.has('host')) this.emit('hostgone'); else fail(answered() ? blocked() : fault('silent', 'Your friend\u2019s game closed the connection. Try again.')); });
        conn.on('error', e => { if (e?.type === 'negotiation-failed') fail(blocked()); });
      });
      peer.on('error', e => { if (e.type === 'peer-unavailable') fail(fault('empty', 'No match is running in room ' + code.toUpperCase() + '. Ask your friend to send a new link.')); else if (!this.conns.size) fail(fault(e.type, niceError(e))); else this.emit('error', niceError(e)); });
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
