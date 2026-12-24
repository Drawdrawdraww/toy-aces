// "Test my connection" in the menu: is the matchmaking server up, can this
// network connect directly, and does the relay let us in? Nothing is sent
// anywhere except the few packets that find these things out.
import { loadPeerJS, peerOptions, findRelays, FINDERS } from './net.js?v=39';

const wait = ms => new Promise(r => setTimeout(r, ms));
async function matchmaking() {
  let peer; try { const [opts] = await Promise.all([peerOptions(), loadPeerJS()]); return await new Promise(res => { peer = new window.Peer(opts); peer.on('open', () => res(true)); peer.on('error', () => res(false)); setTimeout(() => res(false), 9000); }); } catch (e) { return false; } finally { try { peer?.destroy(); } catch (e) { } }
}
// Ask both address finders from one and the same port. An easy router shows both of them the same outside port; a strict one makes up a new port for each, and then a friend cannot be told where to knock.
async function direct() {
  const pc = new RTCPeerConnection({ iceServers: FINDERS }), seen = new Map();
  try {
    pc.createDataChannel('x'); const end = new Promise(res => { pc.onicecandidate = e => { const c = e.candidate; if (!c) return res(); if (c.type !== 'srflx' || !c.address) return; if (!seen.has(c.address)) seen.set(c.address, new Set()); seen.get(c.address).add(c.port); }; });
    await pc.setLocalDescription(await pc.createOffer()); await Promise.race([end, wait(7000)]);
    if (!seen.size) return 'shut'; return [...seen.values()].every(s => s.size > 1) ? 'strict' : 'easy';
  } catch (e) { return 'shut'; } finally { pc.close(); }
}
// Two ends in this browser that may only talk through the relay. Resolves to { ok, ms } or { ok: false, why }.
async function relay(list) {
  const cfg = { iceServers: list, iceTransportPolicy: 'relay' }, a = new RTCPeerConnection(cfg), b = new RTCPeerConnection(cfg); let got = false, code = 0;
  try {
    const ms = await new Promise(async res => {
      const t = setTimeout(() => res(0), 12000), out = v => { clearTimeout(t); res(v); };
      a.onicecandidate = e => { if (e.candidate) { got = true; b.addIceCandidate(e.candidate).catch(() => { }); } else if (!got) out(0); }; b.onicecandidate = e => { if (e.candidate) a.addIceCandidate(e.candidate).catch(() => { }); };
      a.onicecandidateerror = e => { if (e.errorCode === 401 || e.errorCode === 403 || !code) code = e.errorCode; };
      const c = a.createDataChannel('x'), trips = []; let sent = 0; b.ondatachannel = e => { e.channel.onmessage = m => e.channel.send(m.data); }; const ping = () => { sent = performance.now(); c.send('p'); };
      c.onopen = ping; c.onmessage = () => { trips.push(performance.now() - sent); trips.length < 9 ? ping() : out(Math.max(1, trips.sort((x, y) => x - y)[4])); };
      try { await a.setLocalDescription(await a.createOffer()); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(await b.createAnswer()); await a.setRemoteDescription(b.localDescription); } catch (e) { out(0); }
    });
    return ms || got ? { ok: true, ms: Math.round(ms) } : { ok: false, why: code === 401 || code === 403 ? 'refused' : 'silent' };
  } finally { a.close(); b.close(); }
}

// row(name, state, text) is called as answers come in; state is 'wait', 'good', 'fair' or 'bad'. Returns the verdict in one sentence.
export async function checkConnection(row) {
  if (!window.RTCPeerConnection) { row('Browser', 'bad', 'Cannot connect to other players'); return 'This browser cannot play online. Try Chrome, Edge, Firefox or Safari.'; }
  const own = await findRelays(true), some = own.state !== 'empty'; // most copies of the game have no relay, and then there is nothing to say about one
  row('Matchmaking', 'wait', 'Asking…'); row('Direct link', 'wait', 'Asking…'); if (some) row('Relay', 'wait', 'Asking…');
  const [mm, road, rel] = await Promise.all([
    matchmaking().then(ok => { row('Matchmaking', ok ? 'good' : 'bad', ok ? 'Working' : 'No answer'); return ok; }),
    direct().then(k => { row('Direct link', k === 'easy' ? 'good' : 'fair', { easy: 'Your network allows it', strict: 'Only on the same Wi-Fi', shut: 'Only on the same Wi-Fi' }[k]); return k; }),
    (async r => { if (!some) return { ok: false, why: 'empty' }; if (r.state === 'broken') { row('Relay', 'bad', 'The relay settings are incomplete'); return { ok: false, why: 'broken' }; } const x = await relay(r.list); row('Relay', x.ok ? 'good' : 'bad', x.ok ? 'Working' + (x.ms ? ', ' + x.ms + ' ms' : '') : x.why === 'refused' ? 'Wrong username or password' : 'No answer'); return x; })(own)]);
  if (!mm) return 'Online play cannot start from here right now. Check your internet, or try again in a minute.';
  if (rel.ok) return 'All set. Friends can join from any network.';
  if (road === 'easy') return 'Friends on your Wi-Fi can join. Friends elsewhere can join only if their network allows it too.';
  return 'Only friends on the same Wi-Fi can join from here.';
}
