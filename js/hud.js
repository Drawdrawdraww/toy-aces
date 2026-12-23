// Everything drawn over the 3D view.
import * as THREE from 'three';
export const $ = id => document.getElementById(id);
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), clamp = THREE.MathUtils.clamp;
const setText = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } }, setStyle = (e, k, v) => { const c = e._s ||= {}; if (c[k] !== v) { c[k] = v; e.style[k] = v; } };

export class HUD {
  constructor() { this.markers = new Map(); this.feedEls = []; this.hitT = 0; this.centerT = 0; this.hurts = []; this.mapT = 0; this.medals = []; this.medalT = 0; }
  feed(text, color) { const d = document.createElement('div'); d.textContent = text; if (color) d.style.setProperty('--c', color); $('feed').appendChild(d); this.feedEls.push(d); if (this.feedEls.length > 5) this.feedEls.shift().remove(); setTimeout(() => d.remove(), 6200); }
  hitMark(kill) { const h = $('hitmark'); h.classList.toggle('kill', !!kill); h.classList.add('on'); this.hitT = kill ? 0.35 : 0.1; }
  center(t, dur = 3) { setText($('center-msg'), t); this.centerT = dur; }
  medal(t) { this.medals.push(t); }
  // red arc pointing toward whoever hit you
  hurtFrom(dir) { this.hurts.push({ dir: dir.clone(), t: 1.1 }); if (this.hurts.length > 4) this.hurts.shift(); }
  update(dt, g) {
    const { me, planes, camera, cockpit, lock, bulletSpeed } = g, W = innerWidth, H = innerHeight;
    setText($('spd'), me.speed.toFixed(1)); setText($('alt'), me.pos.y.toFixed(1)); setStyle($('thr'), 'width', (me.throttle * 100).toFixed(0) + '%'); setStyle($('bst'), 'width', (me.boost * 100).toFixed(0) + '%'); $('bst').parentElement.classList.toggle('go', me.boosting); $('flight').classList.toggle('flash', g.throttleFlash > 0);
    setText($('rockets'), g.rockets > 0 ? `${g.rockets} rocket${g.rockets > 1 ? 's' : ''}${g.touch ? '' : ' (Shift)'}` : g.streak > 0 ? `${g.streak} of 3 kills for rockets` : ''); $('rockets').classList.toggle('ready', g.rockets > 0); if (g.touch) this.pads(me, g);
    setStyle($('hp'), 'width', Math.max(0, Math.round(me.hp)) + '%'); $('hp').parentElement.classList.toggle('low', me.hp < 30 && me.alive);
    if (this.hitT > 0 && (this.hitT -= dt) <= 0) $('hitmark').classList.remove('on'); if (this.centerT > 0 && (this.centerT -= dt) <= 0) setText($('center-msg'), '');
    if (this.medalT > 0) this.medalT -= dt; else if (this.medals.length) { const m = $('medal'); m.textContent = this.medals.shift(); m.classList.remove('on'); void m.offsetWidth; m.classList.add('on'); this.medalT = this.medals.length ? 0.9 : 1.7; }
    const f = me.forward(new THREE.Vector3()), seen = new Set(); let pip = null, best = 0.5;
    for (const p of planes.values()) {
      if (p === me || !p.alive) continue; seen.add(p.id); let m = this.markers.get(p.id);
      if (!m) { m = document.createElement('div'); m.className = 'mk'; m.innerHTML = '<span></span><div class="hpb"><i></i></div><div class="box"></div>'; m._ar = document.createElement('div'); m._ar.className = 'arrow'; m._n = m.firstChild; m._h = m.querySelector('i'); m._b = m.querySelector('.box'); $('markers').append(m, m._ar); this.markers.set(p.id, m); }
      setStyle(m, 'color', p.color); setText(m._n, p.name); setStyle(m._h, 'width', Math.max(0, p.hp) + '%'); _p.copy(p.pos).project(camera); const behind = _p.z > 1, x = (_p.x * 0.5 + 0.5) * W, y = (-_p.y * 0.5 + 0.5) * H, dist = p.pos.distanceTo(camera.position), vis = g.visible(p);
      if (!behind && x > 0 && x < W && y > 0 && y < H) { setStyle(m, 'display', ''); setStyle(m._ar, 'display', 'none'); m.style.transform = `translate(${x}px,${y + 13}px) translate(-50%,-100%)`; setStyle(m, 'opacity', vis ? (dist > 9 ? 0.75 : 1) : 0.28); m._b.style.transform = `scale(${clamp(1.4 / dist, 0.55, 1.8)})`;
        if (vis) { const dir = _a.subVectors(p.pos, me.pos), d = dir.length(), ang = f.angleTo(dir); if (ang < best && d < 10) { best = ang; pip = _b.copy(p.pos).addScaledVector(p.vel, d / bulletSpeed).addScaledVector(me.vel, -d / bulletSpeed).project(camera).clone(); } }
      } else { setStyle(m, 'display', 'none'); const ar = m._ar; setStyle(ar, 'display', ''); setStyle(ar, 'color', p.color); setStyle(ar, 'opacity', dist > 12 ? 0.35 : 0.9); let ax = _p.x, ay = _p.y; if (behind) { ax = -ax; ay = -ay; } const an = Math.atan2(ay, ax), r = Math.min(W, H) * 0.42; ar.style.transform = `translate(${W / 2 + Math.cos(an) * r - 7}px,${H / 2 - Math.sin(an) * r - 7}px) rotate(${Math.PI / 2 - an}rad)`; }
      m.classList.toggle('locked', p.id === lock.id); m.classList.toggle('locking', p.id !== lock.id && p.id === lock.cand);
    }
    for (const [id, m] of this.markers) if (!seen.has(id)) { m._ar.remove(); m.remove(); this.markers.delete(id); }
    const pe = $('pipper'); if (pip && !cockpit && pip.z < 1) { setStyle(pe, 'display', ''); pe.style.left = (pip.x * 0.5 + 0.5) * W + 'px'; pe.style.top = (-pip.y * 0.5 + 0.5) * H + 'px'; } else setStyle(pe, 'display', 'none');
    // the reticle sits where the guns point
    _p.copy(me.pos).addScaledVector(f, 4).project(camera); const rx = (_p.x * 0.5 + 0.5) * W + 'px', ry = (-_p.y * 0.5 + 0.5) * H + 'px', ring = $('lockring'), R = g.lockRadius(); for (const e of [$('reticle'), $('hitmark')]) { e.style.left = rx; e.style.top = ry; setStyle(e, 'display', me.alive ? '' : 'none'); }
    setStyle(ring, 'display', me.alive && g.autolock ? '' : 'none'); setStyle(ring, 'width', R * 2 + 'px'); setStyle(ring, 'height', R * 2 + 'px'); ring.style.left = rx; ring.style.top = ry; const cls = lock.id ? 'locked' : lock.cand ? 'locking' : ''; if (ring._c !== cls) { ring._c = cls; ring.setAttribute('class', cls); }
    const lk = lock.id && planes.get(lock.id); setText($('lock-label'), lk ? 'Locked on ' + lk.name : '');
    const hd = $('hurtdir'); this.hurts = this.hurts.filter(h => (h.t -= dt) > 0); let s = ''; for (const h of this.hurts) { _a.copy(h.dir).applyQuaternion(_q.copy(camera.quaternion).invert()); const a = Math.atan2(_a.x, -_a.z), q = 0.3; s += `<path opacity="${Math.min(1, h.t).toFixed(2)}" d="M${(Math.sin(a - q) * 92).toFixed(1)} ${(-Math.cos(a - q) * 92).toFixed(1)}A92 92 0 0 1 ${(Math.sin(a + q) * 92).toFixed(1)} ${(-Math.cos(a + q) * 92).toFixed(1)}"/>`; } if (hd._s0 !== s) { hd._s0 = s; hd.innerHTML = s; }
    if ((this.mapT -= dt) <= 0) { this.mapT = 0.066; this.map(g); }
  }
  // the phone's buttons show what they have left
  pads(me, g) {
    const b = $('boost-btn'), r = $('rocket-btn'), ring = (e, v) => { v = v.toFixed(2); if (e._p !== v) { e._p = v; e.style.setProperty('--p', v); } };
    setText($('thr-spd'), me.speed.toFixed(1)); ring(b, me.boost); b.classList.toggle('empty', !me.boosting && me.boost < 0.15);
    ring(r, g.rockets > 0 ? 1 : Math.min(g.streak, 3) / 3); r.classList.toggle('empty', g.rockets < 1); setText($('rocket-n'), g.rockets > 0 ? String(g.rockets) : '');
  }
  // floor plan with everyone on it
  map(g) {
    const c = $('map'), x = c.getContext('2d'), w = g.world, B = w.bounds, k = Math.min((c.width - 16) / (B.max.x - B.min.x), (c.height - 16) / (B.max.z - B.min.z)), X = v => 8 + (v - B.min.x) * k, Y = v => c.height - 8 - (B.max.z - v) * k; x.clearRect(0, 0, c.width, c.height);
    if (!this.plan) { const o = this.plan = document.createElement('canvas'); o.width = c.width; o.height = c.height; const q = o.getContext('2d'); q.lineWidth = 2; for (const r of w.roomList) { const b = r.box; q.fillStyle = 'rgba(16,12,8,.55)'; q.fillRect(X(b.min.x), Y(b.min.z), (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k); q.strokeStyle = 'rgba(251,245,234,.5)'; q.strokeRect(X(b.min.x), Y(b.min.z), (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k); } q.globalCompositeOperation = 'destination-out'; for (const d of w.doors) { const b = d.box; if (d.axis === 'z') q.fillRect(X(b.min.x), Y(b.min.z) - 3, (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k + 6); else q.fillRect(X(b.min.x) - 3, Y(b.min.z), (b.max.x - b.min.x) * k + 6, (b.max.z - b.min.z) * k); } q.fillRect(X(8.25 * w.S) + 2, Y(5.75 * w.S) - 3, 2.25 * w.S * k - 4, 6); q.globalCompositeOperation = 'source-over'; q.fillStyle = 'rgba(16,12,8,.55)'; for (const d of w.doors) { const b = d.box; q.fillRect(X(b.min.x), Y(b.min.z), (b.max.x - b.min.x) * k, (b.max.z - b.min.z) * k); } }
    x.drawImage(this.plan, 0, 0); for (const p of g.pickups) if (!p.taken) { x.fillStyle = { repair: '#9fe08a', rocket: '#ffb557', boost: '#7fd0ff' }[p.k]; x.beginPath(); x.arc(X(p.p.x), Y(p.p.z), 3.4, 0, 7); x.fill(); }
    const dart = (p, col, s) => { const f = p.forward(_a), a = Math.atan2(f.z, f.x); x.save(); x.translate(X(p.pos.x), Y(p.pos.z)); x.rotate(a); x.fillStyle = col; x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(s, 0); x.lineTo(-s * 0.7, s * 0.68); x.lineTo(-s * 0.3, 0); x.lineTo(-s * 0.7, -s * 0.68); x.closePath(); x.stroke(); x.fill(); x.restore(); };
    for (const p of g.planes.values()) if (p !== g.me && p.alive) dart(p, p.color, 9); if (g.me.alive) dart(g.me, '#fbf5ea', 12);
  }
}
const _q = new THREE.Quaternion();
