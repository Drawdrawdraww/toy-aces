// Everything drawn over the 3D view.
import * as THREE from 'three';
export const $ = id => document.getElementById(id);
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), clamp = THREE.MathUtils.clamp;
const setText = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } }, setStyle = (e, k, v) => { const c = e._s ||= {}; if (c[k] !== v) { c[k] = v; e.style[k] = v; } };

const _w = new THREE.Color('#ffffff'), tint = c => new THREE.Color(c).lerp(_w, 0.34).getStyle(); // light enough to read on the picture
export class HUD {
  constructor() { this.markers = new Map(); this.feedEls = []; this.hitT = 0; this.centerT = 0; this.hurts = []; this.mapT = 0; this.medals = []; this.medalT = 0; this.papers = []; this.paperT = 0; }
  feed(text, color) { const d = document.createElement('div'); d.textContent = text; if (color) d.style.setProperty('--c', color); $('feed').appendChild(d); this.feedEls.push(d); if (this.feedEls.length > 5) this.feedEls.shift().remove(); setTimeout(() => d.remove(), 6200); }
  // who got whom, with what: the gun's outline between two names
  kill({ by, c, icon, head, what, who, wc, self, me }) {
    const d = document.createElement('div'), t = (s, k) => { const e = document.createElement('b'); e.textContent = s; e.style.color = tint(k); d.append(e); }; d.className = 'killline' + (me ? ' mine' : ''); d.style.setProperty('--c', c); t(by, c); if (icon) { const i = document.createElement('i'); const w = Math.min(50, 19 * icon.ar); i.style.cssText = `--g:url(${icon.url});width:${w.toFixed(1)}px;height:${(w / icon.ar).toFixed(1)}px`; i.setAttribute('role', 'img'); i.setAttribute('aria-label', what); d.append(i); if (head) { const h = document.createElement('i'); h.className = 'head'; d.append(h); } } else d.append(' ' + what + ' '); if (!self) t(who, wc);
    $('feed').appendChild(d); this.feedEls.push(d); if (this.feedEls.length > 5) this.feedEls.shift().remove(); setTimeout(() => d.remove(), 6200);
  }
  hitMark(kill, how = '') { const h = $('hitmark'); h.classList.toggle('kill', !!kill); h.classList.toggle('head', how === 'head'); h.classList.toggle('block', how === 'block'); h.classList.remove('on', 'bang'); void h.offsetWidth; h.classList.add('on', 'bang'); this.hitT = kill ? 0.38 : 0.12; }
  center(t, dur = 3) { setText($('center-msg'), t); this.centerT = dur; }
  medal(t) { this.medals.push(t); }
  // the front page spins in whenever the lead changes hands. If a newer edition is waiting, the old one is skipped.
  paper(p) { this.papers = [p]; }
  showPaper(p) {
    const e = $('paper'), art = { flag: 'M22 62V4h4v4c16-8 26 8 46 0v28c-20 8-30-8-46 0v26z', racer: 'M4 30h70l16 4-16 4H4l-3-4zM14 28l8-16h7l4 16zM38 30l4 18h12l6-18zM66 28q4-7 10 0z', fighter: 'M4 28l78-3 13 9-13 9-78-3zM5 27l6-15h9l4 15zM34 32l6 24h16l4-24zM52 25q9-11 18 0z', bomber: 'M4 26h74q17 2 17 10T78 46H4zM2 28V10h10l5 18zM30 34l4 26h20l4-26zM30 30h36v14H30zM58 26q8-10 17 0z' }[p.type] || '';
    $('paper-head').textContent = p.head; $('paper-sub').textContent = p.sub; $('paper-art').innerHTML = `<svg viewBox="0 0 100 64" aria-hidden="true"><path d="${art}" fill="${/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#a33'}" stroke="#1d1712" stroke-width="1.6"/><path d="M50 14l-3-11 6 4 4-7 4 7 6-4-3 11z" fill="#e0a52c" stroke="#1d1712" stroke-width="1.4"/></svg>`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); this.paperT = 3.4;
  }
  // who is in front, or how the waves are going
  strip(s) {
    const e = $('strip'); if (!s) { setStyle(e, 'display', 'none'); return; } setStyle(e, 'display', ''); const key = JSON.stringify(s); if (e._k === key) return; e._k = key; e.className = s.k; e.textContent = ''; const add = (t, c, col) => { const d = document.createElement('span'); d.textContent = t; if (c) d.className = c; if (col) d.style.color = col; e.append(d); return d; };
    if (s.k === 't') { add('Red', s.me === 1 ? 'us' : '', '#ff7566'); add(s.r, 'n', '#ff7566'); add('to ' + s.g, 'dim'); add(s.b, 'n', '#74b4ff'); add('Blue', s.me === 2 ? 'us' : '', '#74b4ff'); }
    else if (s.k === 'w') { add(s.a, 'n'); if (s.b) add(s.b); add('♥'.repeat(Math.min(6, s.lives)) || 'Last plane', 'hearts'); }
    else { if (s.crown) add('♛', 'crown'); add(s.n, '', s.c); if (s.v !== '') add(s.v, 'n'); if (s.y !== null) add('You ' + s.y, 'dim'); if (s.crown) add('of ' + s.g, 'dim'); }
  }
  // on foot: the parts of the display that planes and army men share
  basics(dt, camera, alive) {
    if (this.paperT > 0) { if ((this.paperT -= dt) <= 0) document.body.classList.remove('papered'); } else if (this.papers.length) { this.showPaper(this.papers.shift()); document.body.classList.add('papered'); }
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) $('hitmark').classList.remove('on'); if (this.centerT > 0 && (this.centerT -= dt) <= 0) setText($('center-msg'), ''); if (this.medalT > 0) this.medalT -= dt; else if (this.medals.length) { const m = $('medal'); m.textContent = this.medals.shift(); m.classList.remove('on'); void m.offsetWidth; m.classList.add('on'); this.medalT = this.medals.length ? 0.9 : 1.7; }
    const h = $('hitmark'); h.style.left = '50%'; h.style.top = '50%'; setStyle(h, 'display', alive ? '' : 'none'); this.arcs(dt, camera); if (this.markers.size) { for (const m of this.markers.values()) { m._ar.remove(); m.remove(); } this.markers.clear(); }
  }
  // red arc pointing toward whoever hit you
  hurtFrom(dir) { this.hurts.push({ dir: dir.clone(), t: 1.1 }); if (this.hurts.length > 4) this.hurts.shift(); }
  update(dt, g) {
    const { me, planes, camera, cockpit, lock, bulletSpeed } = g, W = innerWidth, H = innerHeight;
    setText($('spd'), me.speed.toFixed(1)); setText($('alt'), me.pos.y.toFixed(1)); setStyle($('thr'), 'width', (me.throttle * 100).toFixed(0) + '%'); setStyle($('bst'), 'width', (me.boost * 100).toFixed(0) + '%'); $('bst').parentElement.classList.toggle('go', me.boosting); $('flight').classList.toggle('flash', g.throttleFlash > 0);
    if (!g.raid) setText($('rockets'), g.rockets > 0 ? `${g.rockets} rocket${g.rockets > 1 ? 's' : ''}${g.touch ? '' : ' (Shift)'}` : g.streak > 0 ? `${g.streak} of 3 kills for rockets` : ''); if (!g.raid) $('rockets').classList.toggle('ready', g.rockets > 0); if (g.touch) this.pads(me, g);
    setStyle($('hp'), 'width', Math.max(0, Math.round(me.hp / me.hpMax * 100)) + '%'); $('hp').parentElement.classList.toggle('low', me.hp < me.hpMax * 0.3 && me.alive); this.strip(g.strip);
    if (this.paperT > 0) { if ((this.paperT -= dt) <= 0) document.body.classList.remove('papered'); } else if (this.papers.length && me.alive) { this.showPaper(this.papers.shift()); document.body.classList.add('papered'); }
    const pw = $('power'), w = me.pw, pk = w ? w.k + w.n : ''; if (pw._k !== pk) { pw._k = pk; pw.className = w ? 'on ' + w.k : ''; const P = w && g.powers[w.k]; pw.textContent = w ? `${P.name}${w.n > 1 ? ' ×' + w.n : ''}${g.touch ? '' : ' (G)'}` : ''; if (w) pw.style.setProperty('--c', P.col); if (g.touch) { const b = $('power-btn'); b.classList.toggle('empty', !w); b.dataset.k = w ? w.k : ''; if (w) b.style.setProperty('--c', P.col); $('power-n').textContent = w && w.n > 1 ? w.n : ''; $('power-name').textContent = w ? P.name.split(' ')[0] : ''; } }
    const ac = $('active'), left = me.shield > 0 ? ['Shield', me.shield / 5, '#7fd0ff'] : me.small > 0 ? ['Tiny', me.small / 8, '#d59bff'] : null; setStyle(ac, 'display', left && me.alive ? '' : 'none'); if (left) { setText(ac.firstElementChild, left[0]); setStyle(ac.lastElementChild.firstElementChild, 'width', (left[1] * 100).toFixed(0) + '%'); setStyle(ac.lastElementChild.firstElementChild, 'background', left[2]); }
    const bs = g.boss && planes.get(g.boss), bb = $('boss'); setStyle(bb, 'display', bs && bs.alive ? '' : 'none'); if (bs) { setText(bb.firstElementChild, bs.name); setStyle(bb.lastElementChild.firstElementChild, 'width', Math.max(0, bs.hp / bs.hpMax * 100).toFixed(1) + '%'); }
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) $('hitmark').classList.remove('on'); if (this.centerT > 0 && (this.centerT -= dt) <= 0) setText($('center-msg'), '');
    if (this.medalT > 0) this.medalT -= dt; else if (this.medals.length) { const m = $('medal'); m.textContent = this.medals.shift(); m.classList.remove('on'); void m.offsetWidth; m.classList.add('on'); this.medalT = this.medals.length ? 0.9 : 1.7; }
    const f = me.forward(new THREE.Vector3()), seen = new Set(); let pip = null, best = 0.5;
    for (const p of planes.values()) {
      if (p === me || !p.alive) continue; seen.add(p.id); let m = this.markers.get(p.id);
      if (!m) { m = document.createElement('div'); m.className = 'mk'; m.innerHTML = '<span></span><div class="hpb"><i></i></div><div class="box"></div>'; m._ar = document.createElement('div'); m._ar.className = 'arrow'; m._n = m.firstChild; m._h = m.querySelector('i'); m._b = m.querySelector('.box'); $('markers').append(m, m._ar); this.markers.set(p.id, m); }
      const mate = !g.foe(me, p); setStyle(m, 'color', p.tag || p.color); m.classList.toggle('mate', mate); setText(m._n, (g.leader === p.id ? '♛ ' : '') + p.name); setStyle(m._h, 'width', Math.max(0, p.hp / p.hpMax * 100).toFixed(0) + '%'); _p.copy(p.pos).project(camera); const behind = _p.z > 1, x = (_p.x * 0.5 + 0.5) * W, y = (-_p.y * 0.5 + 0.5) * H, dist = p.pos.distanceTo(camera.position), vis = g.visible(p);
      if (!behind && x > 0 && x < W && y > 0 && y < H) { setStyle(m, 'display', ''); setStyle(m._ar, 'display', 'none'); m.style.transform = `translate(${x}px,${y + 13}px) translate(-50%,-100%)`; setStyle(m, 'opacity', vis ? (dist > 9 ? 0.75 : 1) : 0.28); m._b.style.transform = `scale(${clamp(1.4 / dist, 0.55, 1.8)})`;
        if (vis && !mate) { const dir = _a.subVectors(p.pos, me.pos), d = dir.length(), ang = f.angleTo(dir); if (ang < best && d < 10) { best = ang; pip = _b.copy(p.pos).addScaledVector(p.vel, d / bulletSpeed).addScaledVector(me.vel, -d / bulletSpeed).project(camera).clone(); } }
      } else if (g.raid && p.army) { setStyle(m, 'display', 'none'); setStyle(m._ar, 'display', 'none'); } else { setStyle(m, 'display', 'none'); const ar = m._ar; setStyle(ar, 'display', ''); setStyle(ar, 'color', p.tag || p.color); setStyle(ar, 'opacity', mate ? 0.3 : dist > 12 ? 0.35 : 0.9); let ax = _p.x, ay = _p.y; if (behind) { ax = -ax; ay = -ay; } const an = Math.atan2(ay, ax), r = Math.min(W, H) * 0.42; ar.style.transform = `translate(${W / 2 + Math.cos(an) * r - 7}px,${H / 2 - Math.sin(an) * r - 7}px) rotate(${Math.PI / 2 - an}rad)`; }
      m.classList.toggle('locked', p.id === lock.id); m.classList.toggle('locking', p.id !== lock.id && p.id === lock.cand);
    }
    for (const [id, m] of this.markers) if (!seen.has(id)) { m._ar.remove(); m.remove(); this.markers.delete(id); }
    const pe = $('pipper'); if (pip && !cockpit && pip.z < 1) { setStyle(pe, 'display', ''); pe.style.left = (pip.x * 0.5 + 0.5) * W + 'px'; pe.style.top = (-pip.y * 0.5 + 0.5) * H + 'px'; } else setStyle(pe, 'display', 'none');
    // the reticle sits where the guns point
    _p.copy(me.pos).addScaledVector(f, 4).project(camera); const rx = (_p.x * 0.5 + 0.5) * W + 'px', ry = (-_p.y * 0.5 + 0.5) * H + 'px', ring = $('lockring'), R = g.lockRadius(); for (const e of [$('reticle'), $('hitmark')]) { e.style.left = rx; e.style.top = ry; setStyle(e, 'display', me.alive ? '' : 'none'); }
    setStyle(ring, 'display', me.alive && g.autolock ? '' : 'none'); setStyle(ring, 'width', R * 2 + 'px'); setStyle(ring, 'height', R * 2 + 'px'); ring.style.left = rx; ring.style.top = ry; const cls = lock.id ? 'locked' : lock.cand ? 'locking' : ''; if (ring._c !== cls) { ring._c = cls; ring.setAttribute('class', cls); }
    const lk = lock.id && planes.get(lock.id); setText($('lock-label'), lk ? 'Locked on ' + lk.name : '');
    this.arcs(dt, camera);
    if ((this.mapT -= dt) <= 0) { this.mapT = 0.066; this.map(g); }
  }
  arcs(dt, camera) {
    const hd = $('hurtdir'); this.hurts = this.hurts.filter(h => (h.t -= dt) > 0); let s = ''; for (const h of this.hurts) { _a.copy(h.dir).applyQuaternion(_q.copy(camera.quaternion).invert()); const a = Math.atan2(_a.x, -_a.z), q = 0.3; s += `<path opacity="${Math.min(1, h.t).toFixed(2)}" d="M${(Math.sin(a - q) * 92).toFixed(1)} ${(-Math.cos(a - q) * 92).toFixed(1)}A92 92 0 0 1 ${(Math.sin(a + q) * 92).toFixed(1)} ${(-Math.cos(a + q) * 92).toFixed(1)}"/>`; } if (hd._s0 !== s) { hd._s0 = s; hd.innerHTML = s; }
  }
  // the phone's buttons show what they have left
  pads(me, g) {
    const b = $('boost-btn'), r = $('rocket-btn'), ring = (e, v) => { v = v.toFixed(2); if (e._p !== v) { e._p = v; e.style.setProperty('--p', v); } };
    setText($('thr-spd'), me.speed.toFixed(1)); ring(b, me.boost); b.classList.toggle('empty', !me.boosting && me.boost < 0.15);
    if (g.raid) return; ring(r, g.rockets > 0 ? 1 : Math.min(g.streak, 3) / 3); r.classList.toggle('empty', g.rockets < 1); setText($('rocket-n'), g.rockets > 0 ? String(g.rockets) : '');
  }
  // floor plan with everyone on it
  map(g) {
    const c = $('map'), x = c.getContext('2d'), w = g.world, B = w.bounds, k = Math.min((c.width - 16) / (B.max.x - B.min.x), (c.height - 16) / (B.max.z - B.min.z)), X = v => 8 + (v - B.min.x) * k, Y = v => c.height - 8 - (B.max.z - v) * k; x.clearRect(0, 0, c.width, c.height);
    if (!this.plan) { const o = this.plan = document.createElement('canvas'); o.width = c.width; o.height = c.height; const q = o.getContext('2d'); q.lineWidth = 2; for (const r of w.roomList) { const b = r.box; q.fillStyle = 'rgba(16,12,8,.55)'; q.fillRect(X(b.min.x), Y(b.min.z), (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k); q.strokeStyle = 'rgba(251,245,234,.5)'; q.strokeRect(X(b.min.x), Y(b.min.z), (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k); } q.globalCompositeOperation = 'destination-out'; for (const d of w.doors) { const b = d.box; if (d.axis === 'z') q.fillRect(X(b.min.x), Y(b.min.z) - 3, (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k + 6); else q.fillRect(X(b.min.x) - 3, Y(b.min.z), (b.max.x - b.min.x) * k + 6, (b.max.z - b.min.z) * k); } q.fillRect(X(8.25 * w.S) + 2, Y(5.75 * w.S) - 3, 2.25 * w.S * k - 4, 6); q.globalCompositeOperation = 'source-over'; q.fillStyle = 'rgba(16,12,8,.55)'; for (const d of w.doors) { const b = d.box; q.fillRect(X(b.min.x), Y(b.min.z), (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k); } }
    x.drawImage(this.plan, 0, 0); for (const p of g.pickups) if (!p.taken) { x.fillStyle = { repair: '#9fe08a', rocket: '#ffb557', boost: '#7fd0ff', power: '#4fe0d2' }[p.k]; x.beginPath(); x.arc(X(p.p.x), Y(p.p.z), 3.4, 0, 7); x.fill(); }
    const dart = (p, col, s) => { const f = p.forward(_a), a = Math.atan2(f.z, f.x); x.save(); x.translate(X(p.pos.x), Y(p.pos.z)); x.rotate(a); x.fillStyle = col; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(s, 0); x.lineTo(-s * 0.7, s * 0.68); x.lineTo(-s * 0.3, 0); x.lineTo(-s * 0.7, -s * 0.68); x.closePath(); x.stroke(); x.fill(); x.restore(); };
    for (const m of g.mines) { x.fillStyle = g.foe(g.planes.get(m.owner), g.me) ? '#ff5442' : '#8dff9d'; x.beginPath(); x.arc(X(m.pos.x), Y(m.pos.z), 2.6, 0, 7); x.fill(); }
    if (g.raid) for (const t of g.raid.T) { const u = X(t.c.x), v = Y(t.c.z); x.strokeStyle = t.dead ? 'rgba(251,245,234,.35)' : '#ffcf5a'; x.lineWidth = 2.4; x.beginPath(); if (t.dead) { x.moveTo(u - 3, v - 3); x.lineTo(u + 3, v + 3); x.moveTo(u + 3, v - 3); x.lineTo(u - 3, v + 3); } else x.arc(u, v, 4, 0, 7); x.stroke(); }
    if (g.cat) { const cx = X(g.cat.x), cy = Y(g.cat.z); x.fillStyle = '#f09a4a'; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx - 6, cy - 8); x.lineTo(cx - 1.5, cy - 4.5); x.lineTo(cx + 1.5, cy - 4.5); x.lineTo(cx + 6, cy - 8); x.lineTo(cx + 6, cy + 1); x.arc(cx, cy + 0.5, 6, 0, Math.PI); x.closePath(); x.stroke(); x.fill(); }
    for (const p of g.planes.values()) if (p !== g.me && p.alive) dart(p, p.tag || p.color, p.boss ? 14 : 9); if (g.me.alive) dart(g.me, '#fbf5ea', 12);
  }
}
const _q = new THREE.Quaternion();
