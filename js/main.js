// Toy Aces: game loop, controls, camera, combat, bots and multiplayer glue.
import * as THREE from 'three';
import { buildWorld } from './world.js?v=20';
import { Renderer } from './render.js?v=20';
import { Plane, COLORS, PLANE_RADIUS, K, SPEED, loadPlaneKit, makePlaneMesh } from './plane.js?v=20';
import { FX } from './fx.js?v=20';
import { Props } from './props.js?v=20';
import { Nav } from './nav.js?v=20';
import { HUD, $ } from './hud.js?v=20';
import { Cockpit, loadCockpitKit } from './cockpit.js?v=20';
import { Net, makeCode, cleanCode } from './net.js?v=20';
import { Sound } from './sound.js?v=20';
import { lit } from './shaders.js?v=20';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a);
// a phone or tablet: touch is the main input and there's no mouse or trackpad
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
if (isTouch) document.body.classList.add('touch');

// ---------- settings ----------
const store = { get(k, d) { try { const v = localStorage.getItem('toyaces.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('toyaces.' + k, JSON.stringify(v)); } catch (e) { } } };
const params = new URLSearchParams(location.search), DEBUG = params.has('debug');
// graphics built into the processor start on Medium; a graphics card starts on High
function weakGPU() { try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /intel|adreno|mali|powervr|swiftshader|llvmpipe|basic render|radeon\(tm\) (vega )?\d* ?(\d+m )?graphics/i.test(n) && !/arc\(tm\)|arc a\d|rtx|gtx| rx /i.test(n); } catch (e) { return false; } }
const settings = {
  name: store.get('name', 'Pilot ' + Math.floor(Math.random() * 90 + 10)), color: store.get('color', COLORS[Math.floor(Math.random() * COLORS.length)]),
  quality: params.get('q') || store.get('quality', isTouch || weakGPU() ? 'medium' : 'high'),
  assist: store.get('assist', true), autolock: store.get('autolock', true), invert: store.get('invert', false), sound: store.get('sound', true), music: store.get('music', true),
};
const Q = ['high', 'medium', 'low'].includes(settings.quality) ? settings.quality : 'high';

// ---------- loading ----------
const canvas = $('c'); let R; const bar = v => { $('load-bar').style.width = Math.round(4 + v * 96) + '%'; }, msg = t => { $('load-msg').textContent = t; }, breathe = () => new Promise(r => setTimeout(r));
try { R = new Renderer(canvas, Q); } catch (e) { msg('This browser cannot show 3D graphics. Try an up-to-date Chrome, Edge, Firefox or Safari.'); throw e; }
const scene = new THREE.Scene(), overlay = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.02, 320); scene.matrixWorldAutoUpdate = true;
const sound = new Sound(); sound.enabled = settings.sound; sound.music = settings.music; sound.hrtf = !isTouch; const net = new Net(), hud = new HUD();
const addDyn = m => R.addDyn(m); let world, fx, props, nav, cockpit = null;
try {
  const [w] = await Promise.all([buildWorld(scene, R.r, Q, v => bar(v * 0.72)), loadPlaneKit(Q), loadCockpitKit()]); world = w; msg('Setting out the good china'); bar(0.75); await breathe();
  fx = new FX(scene, Q); await fx.load(); props = new Props(world, fx, sound, Q, addDyn); await props.load(); R.onSee = () => { props.cull(camera.position); for (const p of planes.values()) p.detail(camera.position); }; bar(0.82); msg('Letting the sun in'); await breathe();
  R.setup(world, scene); R.overlayEnv = e => { overlay.environment = e; overlay.environmentIntensity = 0.9; }; R.envs(); bar(0.9); msg('Warming up the engines'); await breathe();
  nav = new Nav(world); sound.setWorld(world); sound.props = props; await sound.prepare(breathe); bar(1);
} catch (e) { console.error(e); msg('The game could not load. Check your connection and refresh the page.'); throw e; }
const pitSun = new THREE.DirectionalLight(world.sun.color, 0); pitSun.position.copy(world.sunDir).multiplyScalar(10); overlay.add(pitSun);
// is the pilot flying through a sunbeam? look toward the sun and see whether a window is in the way
function sunOn(p) { const d = world.free(p, world.sunDir, 60), S = world.S, q = _pit.copy(world.sunDir).multiplyScalar(d).add(p).divideScalar(S), r = world.J.rooms; if (q.x > r.sun[0] && q.y > 0.7) return 1; return world.J.win.some(w => { const m = r[w[0]], n = w[1] === 'n' || w[1] === 's', u = n ? q.x : q.z, e = w[1] === 'n' ? q.z - m[2] : w[1] === 's' ? m[3] - q.z : q.x - m[0]; return Math.abs(e) < 0.45 && u > w[2] && u < w[3] && q.y > w[4] && q.y < w[5]; }) ? 1 : 0; }
const _pit = new V3();
function onResize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); R.resize(); }
addEventListener('resize', onResize);

// ---------- game state ----------
const planes = new Map(); // id -> Plane
let me = null, mode = null; // 'solo' | 'host' | 'client'
let camMode = 0, now = 0, inGame = false, hurt = 0, shake = 0, shock = 0, flash = 0;
const BULLET_SPEED = 10, DMG = 7, FIRE_INTERVAL = 0.085, HIT_R = 0.1;
const BOT_NAMES = ['Biscuit', 'Pickles', 'Noodle', 'Waffles', 'Sprout', 'Toffee', 'Pepper'];
let botCount = 0;
const simulates = p => p === me || (p.bot && (mode === 'host' || mode === 'solo')), ownsPlane = simulates;
const tell = m => { if (mode === 'client') net.send('host', m); else if (mode === 'host') net.broadcast(m); };

function addPlane(id, name, color, { bot = false } = {}) {
  let p = planes.get(id); if (p) { p.name = name; return p; }
  p = new Plane(id, name, color, addDyn); p.bot = bot; scene.add(p.mesh); planes.set(id, p); return p;
}
function dropMesh(mesh) { mesh.removeFromParent(); for (const m of mesh.userData.mats || []) { R.dynMats.delete(m); m.dispose(); } }
function removePlane(id) { const p = planes.get(id); if (!p) return; dropMesh(p.mesh); fx.unpin(p.blob); planes.delete(id); }
function spawnPoint(p) {
  let best = world.spawns[0], bestD = -1;
  for (const s of world.spawns) { let d = 14; for (const o of planes.values()) if (o !== p && o.alive) d = Math.min(d, o.pos.distanceTo(s) + (world.clear(o.pos, s) ? 0 : 4)); d += Math.random() * 3; if (d > bestD) { bestD = d; best = s; } }
  return best;
}
function respawn(p) { const s = spawnPoint(p); let look = world.center, bd = 0; for (const n of nav.nodes) { const d = n.distanceTo(s); if (d > bd && d < 9 && world.clear(s, n)) { bd = d; look = n; } } p.spawn(s, _a.copy(look).setY(s.y)); p.ai = null; if (p === me) { sound.ui1('spawn', 0.5); camPos.copy(me.pos).addScaledVector(me.forward(_b), -1.2).setY(me.pos.y + 0.35); camUp.set(0, 1, 0); } }

// ---------- controls ----------
const keys = new Set(), input = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, fire: false }, mouse = { x: 0, y: 0, locked: false, down: false, boost: false };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; keys.add(e.code);
  if (e.code === 'KeyC' && inGame) camMode ^= 1;
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && inGame && !e.repeat) fireRocket();
  if (e.code === 'Tab' && inGame) { e.preventDefault(); toggle('board', true); }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') toggle('board', false); });
addEventListener('blur', () => { keys.clear(); mouse.down = mouse.boost = false; });
addEventListener('pointerdown', () => sound.unlock()); addEventListener('contextmenu', e => { if (inGame) e.preventDefault(); });
canvas.addEventListener('click', () => { if (inGame && !isTouch && !mouse.locked) canvas.requestPointerLock?.()?.catch?.(() => { }); });
document.addEventListener('pointerlockchange', () => { mouse.locked = document.pointerLockElement === canvas; mouse.x = mouse.y = 0; mouse.down = mouse.boost = false; });
document.addEventListener('mousemove', e => { if (!mouse.locked) return; mouse.x = clamp(mouse.x + e.movementX / 450, -1, 1); mouse.y = clamp(mouse.y + e.movementY / 450, -1, 1); });
// mouse wheel: scroll up for more throttle, down for less
addEventListener('wheel', e => { if (!inGame || !me || !me.alive || e.target.closest?.('.panel, #menu')) return; e.preventDefault(); me.throttle = clamp(me.throttle + clamp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.0012), -0.08, 0.08), 0, 1); throttleFlash = 1; }, { passive: false });
let throttleFlash = 0;
document.addEventListener('mousedown', e => { if (!mouse.locked) return; if (e.button === 0) mouse.down = true; if (e.button === 2) mouse.boost = true; });
document.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.boost = false; });
const touch = { sx: 0, sy: 0, stickId: null, fire: false, boost: false, thr: 0.6 };
if (isTouch) {
  $('touch').classList.remove('hidden'); const stick = $('stick'), knob = $('knob');
  const setStick = t => { const r = stick.getBoundingClientRect(); let dx = (t.clientX - r.left - r.width / 2) / (r.width / 2), dy = (t.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } touch.sx = dx; touch.sy = dy; knob.style.transform = `translate(${dx * 46}px,${dy * 46}px)`; };
  stick.addEventListener('pointerdown', e => { touch.stickId = e.pointerId; stick.setPointerCapture(e.pointerId); setStick(e); }); stick.addEventListener('pointermove', e => { if (e.pointerId === touch.stickId) setStick(e); });
  const endStick = e => { if (e.pointerId !== touch.stickId) return; touch.stickId = null; touch.sx = touch.sy = 0; knob.style.transform = ''; }; stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
  for (const [id, k] of [['fire', 'fire'], ['boost-btn', 'boost']]) { const b = $(id), end = () => { touch[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { touch[k] = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); }); b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); }
  const tz = $('throttle-zone'), tk = $('throttle-knob'), put = () => { tk.style.top = 4 + (1 - touch.thr) * (tz.clientHeight - 52) + 'px'; }, setThr = e => { const r = tz.getBoundingClientRect(); touch.thr = clamp(1 - (e.clientY - r.top - 22) / (r.height - 44), 0, 1); put(); };
  tz.addEventListener('pointerdown', e => { tz.setPointerCapture(e.pointerId); setThr(e); }); tz.addEventListener('pointermove', e => { if (e.buttons || e.pressure) setThr(e); }); touch.put = put;
}
function readInput(dt) {
  const k = c => keys.has(c) ? 1 : 0, inv = settings.invert ? -1 : 1;
  // airplane style by default: push forward (W / up) to dive
  let pitch = (k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp')) * inv, roll = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'); const yaw = k('KeyE') - k('KeyQ');
  if (mouse.locked) { pitch += -mouse.y * inv; roll += mouse.x * 1.2; const rc = Math.exp(-2.2 * dt); mouse.x *= rc; mouse.y *= rc; } // stick drifts back to centre
  if (isTouch) { const ex = v => v * Math.abs(v) * 0.75 + v * 0.25; pitch += ex(touch.sy) * inv; roll += ex(touch.sx); }
  // ease keys and stick in, so a tap never jerks the plane
  const ease = 1 - Math.exp(-6 * dt); input.pitch += (clamp(pitch, -1, 1) * 0.85 - input.pitch) * ease; input.roll += (clamp(roll, -1, 1) - input.roll) * ease; input.yaw += (yaw - input.yaw) * ease;
  input.throttleDelta = k('KeyR') - k('KeyF'); input.fire = keys.has('Space') || mouse.down || touch.fire;
  const out = { pitch: input.pitch, roll: input.roll, yaw: input.yaw, assist: settings.assist, boost: keys.has('KeyX') || mouse.boost || touch.boost };
  if (isTouch && !keys.size) out.throttle = touch.thr; else out.throttleDelta = input.throttleDelta; return out;
}

// ---------- bots ----------
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _iq = new THREE.Quaternion(), UP = new V3(0, 1, 0);
const lineClear = (a, b) => world.clear(a, b);
// feel ahead with three whiskers; if something is close, find the most open way round
function probe(p, dir, max) { let d = world.free(p.pos, dir, max); _d.set(-dir.z, 0, dir.x).normalize().multiplyScalar(0.1); d = Math.min(d, world.free(_e.copy(p.pos).add(_d), dir, max), world.free(_e.copy(p.pos).sub(_d), dir, max), world.free(_e.copy(p.pos).setY(p.pos.y - 0.07), dir, max)); const f = world.fan; if (Math.abs(p.pos.y + dir.y * 0.8 - f.c.y) < 0.35 && Math.hypot(p.pos.x + dir.x * 0.9 - f.c.x, p.pos.z + dir.z * 0.9 - f.c.z) < f.r + 0.15) d = Math.min(d, 0.6); return d; }
function avoidDir(p, fwd, desired) {
  const M = 1.7, ahead = probe(p, fwd, M); if (ahead >= M) return null; let bestDir = null, best = -1e9;
  for (const [yr, pu] of [[0, 0], [0.4, 0], [-0.4, 0], [0.8, 0], [-0.8, 0], [1.4, 0], [-1.4, 0], [0, 0.55], [0, -0.5], [0.6, 0.4], [-0.6, 0.4], [0.6, -0.4], [-0.6, -0.4]]) { const dir = fwd.clone().applyAxisAngle(UP, -yr).addScaledVector(UP, pu).normalize(), sc = probe(p, dir, M) * 2 + dir.dot(desired) * 0.8 - Math.abs(yr) * 0.05; if (sc > best) { best = sc; bestDir = dir; } }
  return { dir: bestDir, danger: 1 - ahead / M };
}
function steerTo(p, desired) { const l = _d.copy(desired).applyQuaternion(_iq.copy(p.quat).invert()); return { roll: clamp(l.x * 3, -1, 1), pitch: clamp(l.y * 3.5, -1, 1), behind: l.z > 0.2, lx: l.x }; }
function botThink(p, dt) {
  const ai = p.ai ||= { t: 0, target: null, wander: nav.nodes[Math.floor(Math.random() * nav.nodes.length)], path: null, age: 0, bumps: 0, see: false }; ai.t -= dt; ai.age += dt; ai.bumps = Math.max(0, ai.bumps - dt * 0.6);
  if (ai.t <= 0) {
    ai.t = 0.35 + Math.random() * 0.4; let best = null, bd = 1e9;
    for (const o of planes.values()) if (o !== p && o.alive && !(o.inv > 0)) { let d = o.pos.distanceTo(p.pos); if (!lineClear(p.pos, o.pos)) d += 5; if (o === ai.target) d -= 1.2; if (d < bd) { bd = d; best = o; } } ai.target = bd < 17 ? best : null; ai.see = !!ai.target && lineClear(p.pos, ai.target.pos);
    if (p.pos.distanceTo(ai.wander) < 1.4 || Math.random() < 0.04) ai.wander = nav.nodes[Math.floor(Math.random() * nav.nodes.length)];
    // go for a pickup when it would help
    ai.pick = null; if (p.hp < 55 || p.boost < 0.3 || Math.random() < 0.15) for (const q of pickups) if (!q.taken && q.p.distanceTo(p.pos) < 6 && (q.k !== 'repair' || p.hp < 80)) { ai.pick = q; break; }
  }
  const fwd = p.forward(new V3()), desired = new V3(), t = ai.target && ai.target.alive ? ai.target : null; let dist = 99, goal;
  if (t && ai.see && !ai.pick) { dist = t.pos.distanceTo(p.pos); goal = _a.copy(t.pos).addScaledVector(t.vel, dist / BULLET_SPEED).clone(); } else goal = nav.step(p.pos, ai.pick ? ai.pick.p : t ? t.pos : ai.wander, ai);
  desired.subVectors(goal, p.pos).normalize(); let danger = 0; const av = avoidDir(p, fwd, desired); if (av) { danger = av.danger; if (danger > 0.25) desired.lerp(av.dir, clamp(danger * 1.8, 0, 1)).normalize(); }
  if (ai.bumps > 3) { ai.bumps = 0; const n = nav.nodes[nav.nearest(p.pos)]; p.quat.setFromRotationMatrix(_m4.lookAt(p.pos, n, UP)); }
  if (p.pos.y < 0.45) desired.y += (0.45 - p.pos.y) * 3; desired.normalize();
  const st = steerTo(p, desired); let roll = st.roll, pitch = st.pitch; if (st.behind && danger < 0.3) { roll = Math.sign(st.lx || 1); pitch = 0.7; }
  const skill = p.skill ?? 0.8, throttle = danger > 0.45 ? 0.15 : t && dist > 3 ? 0.95 : 0.55, aim = fwd.angleTo(_b.subVectors(goal, p.pos)), fire = !!t && ai.see && !ai.pick && dist < 6 && aim < 0.4;
  // break hard when a rocket is chasing it, or an enemy sits on its tail
  const chaser = rockets.find(r => !r.dead && !r.lost && r.target === p.id); let tail = false; for (const o of planes.values()) if (o !== p && o.alive && o.pos.distanceTo(p.pos) < 3.5 && fwd.dot(_c.subVectors(o.pos, p.pos).normalize()) < -0.6) { tail = true; break; }
  if (danger < 0.3 && (chaser || (tail && !fire))) { ai.breakDir ||= Math.random() < 0.5 ? -1 : 1; roll = ai.breakDir; pitch = 0.9; } else ai.breakDir = 0;
  // rockets: one every so often when locked on (plus streak rockets), aimed like a player's
  p.rocketCd = (p.rocketCd ?? 15) - dt; if (t && ai.see && p.rocketCd <= 0 && (p.botRockets || 0) > 0 && dist < 7 && dist > 1.5 && aim < 0.3) { p.rocketCd = 22 + Math.random() * 10; botRocket(p, t); } if (p.rocketCd <= 0 && !(p.botRockets > 0)) { p.botRockets = 1; p.rocketCd = 4; }
  return { pitch: danger ? pitch : pitch * skill, roll, yaw: 0, throttle, assist: true, fire, boost: danger < 0.05 && ((t && dist > 5 && aim < 0.4) || chaser || (tail && p.hp < 50)) };
}
function addBot() {
  botCount++; const id = 'bot-' + botCount + '-' + Math.floor(Math.random() * 1e4), used = new Set([...planes.values()].map(p => p.color)), color = COLORS.find(c => !used.has(c)) || COLORS[botCount % COLORS.length];
  const p = addPlane(id, BOT_NAMES[(botCount - 1) % BOT_NAMES.length], color, { bot: true }); p.skill = 0.9 + Math.random() * 0.1; p.rocketCd = 14 + Math.random() * 10; p.botRockets = 1; respawn(p);
  if (mode === 'host') net.broadcast({ t: 'join', id, name: p.name, color, bot: 1 }); updateBoard();
}
function removeBot() { const b = [...planes.values()].reverse().find(p => p.bot); if (!b) return; removePlane(b.id); if (mode === 'host') net.broadcast({ t: 'leave', id: b.id }); updateBoard(); }

// ---------- touching the house ----------
// With flight assist the plane bounces off and loses some hull; without it, it crashes.
const _m4 = new THREE.Matrix4();
function touchWorld(p, prev, forgiving) {
  // smash straight through anything breakable
  const h = props.hit(prev, p.pos, PLANE_RADIUS * 0.7); if (h) { breakProp(h.it, _d.copy(p.vel).normalize(), 0.5 + p.speed * 0.45); p.jolt(0.8); if (p === me) { shake = Math.max(shake, 0.35); sound.crash(p.pos); } }
  const c = world.contact(p.pos, PLANE_RADIUS * 0.8, prev); if (!c) return; if (DEBUG) console.log('touch', p.name, c.type, c.surf, p.pos.toArray().map(v => v.toFixed(2)).join(','));
  const by = now - p.lastHitTime < 5 ? p.lastHitBy : null, into = -p.vel.dot(c.n); if (!forgiving && (into > 0.35 || c.type === 'fan')) { killPlane(p, by); return; }
  const f = p.forward(new V3()); if (into > 0) { f.reflect(c.n); if (Math.abs(c.n.y) < 0.4) f.y *= 0.4; f.addScaledVector(c.n, 0.25).normalize(); } if (Math.abs(f.y) > 0.9) { f.y *= 0.5; f.normalize(); }
  p.pos.copy(c.out ? c.point : prev).addScaledVector(c.n, 0.02); for (let i = 0; i < 4 && world.collide(p.pos, PLANE_RADIUS * 0.75); i++) p.pos.addScaledVector(c.n, 0.03); if (world.collide(p.pos, 0.02)) { const n = nav.nodes[nav.nearest(p.pos)]; p.pos.lerp(n, 0.12); }
  p.quat.setFromRotationMatrix(_m4.lookAt(p.pos, _a.copy(p.pos).add(f), UP)); p.ang.set(0, 0, 0); p.speed = Math.max(p.speed * 0.6, 0.9 * K); p.jolt(1.6); if (p.ai) p.ai.bumps++;
  if (now - (p.scrapeT || -9) > 0.12) { p.scrapeT = now; fx.sparks(c.point, 10, c.n); fx.dustHit(c.point, c.n, c.surf); sound.crash(p.pos); if (p === me) { hurt = Math.max(hurt, 0.5); shake = Math.max(shake, 0.6); } }
  if (p.inv > 0) return; p.hp -= c.type === 'fan' ? 25 : 8; p.lastHitTime = Math.max(p.lastHitTime, now - 3); if (p.hp <= 0) killPlane(p, by);
}
// break something and tell everyone else
function breakProp(it, dir, power, viaDamage) { const gone = viaDamage ? props.damage(it, dir, viaDamage) : (props.smash(it, dir, power), true); if (gone) tell({ t: 'brk', i: it.i, d: [+dir.x.toFixed(2), +dir.y.toFixed(2), +dir.z.toFixed(2)], k: +(viaDamage ? 1 : power).toFixed(2) }); return gone; }
function shatterAround(pos, R0, power, mine) { const out = props.blast(pos, R0, power, mine); if (mine && out.length) tell({ t: 'blw', p: pos.toArray().map(v => +v.toFixed(2)), r: R0, k: power, l: out.map(([it]) => it.i) }); }

// ---------- pickups ----------
const pickups = world.picks.map(({ k, p }, i) => ({ i, k, p, taken: 0, g: pickupMesh(k) })); for (const q of pickups) { q.g.position.copy(q.p); scene.add(q.g); }
function pickupMesh(k) {
  const g = new THREE.Group(), M = o => addDyn(lit(new THREE.MeshStandardMaterial(o), { quality: Q })), add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  if (k === 'repair') { const w = M({ color: '#ece6d8', roughness: 0.3 }), r = M({ color: '#d0241a', roughness: 0.35, emissive: '#ff2a18', emissiveIntensity: 0.5 }), b = M({ color: '#d0a354', metalness: 1, roughness: 0.25 }); add(new THREE.BoxGeometry(0.13, 0.095, 0.06), w); for (const z of [0.031, -0.031]) { add(new THREE.BoxGeometry(0.052, 0.017, 0.003), r, 0, 0, z); add(new THREE.BoxGeometry(0.017, 0.052, 0.003), r, 0, 0, z); } const h = add(new THREE.TorusGeometry(0.022, 0.004, 8, 20, Math.PI), b, 0, 0.047, 0); void h; }
  else if (k === 'boost') { const c = M({ color: '#1d6fae', roughness: 0.22, metalness: 0.5 }), b = M({ color: '#d0a354', metalness: 1, roughness: 0.25 }), e = M({ color: '#aee6ff', emissive: '#58c8ff', emissiveIntensity: 5 }); add(new THREE.CapsuleGeometry(0.034, 0.07, 8, 24), c); add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 28), e); add(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 14), b, 0, 0.076, 0); add(new THREE.TorusGeometry(0.018, 0.0035, 8, 20), b, 0, 0.092, 0); }
  else { for (const x of [-0.022, 0.022]) { const r = rocketMesh(false); r.rotation.x = Math.PI / 2; r.position.x = x; r.scale.setScalar(1.7); g.add(r); } const b = M({ color: '#d0a354', metalness: 1, roughness: 0.25 }); add(new THREE.TorusGeometry(0.044, 0.004, 8, 28), b).rotation.x = Math.PI / 2; }
  return g;
}
function takePickup(q, p) {
  q.taken = now + 20; q.g.visible = false; const c = { repair: '#9fe08a', boost: '#7fd0ff', rocket: '#ffb557' }[q.k]; for (let i = 0; i < 16; i++) fx.part(2, q.p, _a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(0.3, 1)), 0.014, rnd(0.4, 0.8), { col: c, k: 3, drag: 2 }); if (!p) return;
  if (q.k === 'repair') { p.hp = Math.min(100, p.hp + 50); } if (q.k === 'boost') p.boost = 1; if (q.k === 'rocket') { if (p === me) myRockets = Math.min(MAX_ROCKETS, myRockets + 1); else p.botRockets = Math.min(MAX_ROCKETS, (p.botRockets || 0) + 1); }
  if (p === me) { sound.ui1(q.k === 'repair' ? 'repair' : 'pickup', 0.6); hud.center({ repair: 'Hull patched', boost: 'Boost refilled', rocket: 'Rocket loaded' }[q.k], 1.2); }
}
function updatePickups(dt) {
  for (const q of pickups) {
    if (q.taken) { if (now > q.taken) { q.taken = 0; q.g.visible = true; } continue; }
    q.g.rotation.y = now * 1.6 + q.i; q.g.position.y = q.p.y + Math.sin(now * 2 + q.i) * 0.025; if (Math.random() < dt * 5) fx.part(2, _a.set(rnd(-0.08, 0.08), rnd(-0.08, 0.08), rnd(-0.08, 0.08)).add(q.p), _b.set(0, 0.12, 0), 0.007, 0.9, { col: { repair: '#9fe08a', boost: '#7fd0ff', rocket: '#ffb557' }[q.k], k: 2.4 });
    for (const p of planes.values()) if (p.alive && simulates(p) && p.pos.distanceTo(q.p) < 0.24) { takePickup(q, p); tell({ t: 'pk', i: q.i }); break; }
  }
}

// ---------- combat ----------
const _seg = new V3(), _toP = new V3();
function segDist(a, b, p) { _seg.subVectors(b, a); const l2 = _seg.lengthSq(); let t = l2 ? _toP.subVectors(p, a).dot(_seg) / l2 : 0; t = clamp(t, 0, 1); return _toP.copy(a).addScaledVector(_seg, t).distanceTo(p); }
// what does this bullet strike between two points?
function onBullet(tr, from, to) {
  if (tr.local) for (const p of planes.values()) {
    if (p.id === tr.owner || !p.alive || p.inv > 0) continue;
    if (segDist(from, to, p.pos) < HIT_R) { _c.copy(p.pos).addScaledVector(_d.subVectors(from, p.pos).normalize(), 0.04); fx.sparks(_c, 7, _d, 0.8); if (p !== me) p.jolt(0.5); if (tr.owner === me?.id) { hud.hitMark(); sound.hit(); } registerHit(p.id, tr.owner, tr.dmg); return true; }
  }
  const w = world.hit(from, to), h = tr.local ? props.hit(from, w ? w.point : to) : null;
  if (h) { const at = _c.copy(from).lerp(w ? w.point : to, h.t).clone(); breakProp(h.it, _d.copy(tr.vel).normalize(), 1, 1); fx.sparks(at, 3); return true; }
  if (w) { fx.dustHit(w.point, w.normal, w.surf); fx.bulletMark(w); sound.impact(w.surf, w.point); if (w.surf === 'glass' || w.surf === 'cloth') { const l = world.killLamp(w.point); if (l) { fx.sparks(l, 26, null, 1.3); fx.light(l, '#bfe0ff', 2.4, 7, 5); sound.smash('glass', l, 0.1); } } if (w.surf === 'wood' && Math.random() < 0.1) sound.impact('stone', w.point, 0.4); return true; }
  if (tr.whiz && tr.owner !== me?.id && me?.alive && segDist(from, to, camera.position) < 0.55) { tr.whiz = 0; sound.whiz(to); shake = Math.max(shake, 0.08); }
  return false;
}
function registerHit(targetId, fromId, dmg) { const p = planes.get(targetId); if (!p) return; if (ownsPlane(p)) applyDamage(p, dmg, fromId); else if (mode === 'client') net.send('host', { t: 'hit', to: targetId, dmg, from: fromId }); else if (mode === 'host') net.send(targetId, { t: 'hit', to: targetId, dmg, from: fromId }); }
function applyDamage(p, dmg, from) {
  if (!p.alive || p.inv > 0) return; p.hp -= dmg; p.lastHitBy = from; p.lastHitTime = now; p.jolt(0.6 + dmg * 0.02);
  if (p === me) { hurt = Math.min(1, hurt + 0.35 + dmg * 0.01); shake = Math.max(shake, 0.25 + dmg * 0.012); sound.hurt(); const k = planes.get(from); if (k) hud.hurtFrom(_a.subVectors(k.pos, me.pos).normalize()); fx.sparks(p.pos, 5); }
  if (p.hp <= 0) killPlane(p, from);
}
function killPlane(p, by) {
  if (!p.alive) return; p.alive = false; p.hp = 0; p.respawnAt = now + 4.2; wreck(p, true); if (p === me) { mouse.down = mouse.boost = false; onMyDeath(); }
  const m = { t: 'dead', id: p.id, by: by || null, at: p.pos.toArray(), v: p.vel.toArray().map(v => +v.toFixed(2)) }; if (mode === 'client') net.send('host', m); else onDeath(m);
}
// The plane comes apart: wings and propeller spin away, the burning fuselage falls and goes up when it lands.
function wreck(p, mine) {
  fx.explode(p.pos, { s: 0.95 }); sound.boom(p.pos, 0.75); jar(p.pos, 0.8); shatterAround(p.pos, 0.45, 0.8, mine); const mesh = makePlaneMesh(p.color, addDyn), ud = mesh.userData; ud.U.hurtK.value = 0.85; ud.U.glowK.value = 1; ud.disc.visible = false; scene.add(mesh); mesh.position.copy(p.pos); mesh.quaternion.copy(p.quat); mesh.updateMatrixWorld(true); let left = 0; const v0 = p.vel.clone();
  const loose = (names, vel, o) => { const g = new THREE.Group(), box = new THREE.Box3(); for (const n of names) box.expandByObject(ud.parts[n]); box.getCenter(g.position); g.quaternion.copy(p.quat); scene.add(g); g.updateMatrixWorld(true); for (const n of names) g.attach(ud.parts[n]); left++; return props.addObject(g, { vel, onEnd: () => { if (!--left) dropMesh(mesh); }, ...o }); };
  const keep = Math.random() < 0.5 ? 'wingL' : 'wingR', other = keep === 'wingL' ? 'wingR' : 'wingL', side = new V3(other === 'wingR' ? 1 : -1, 0.3, 0).applyQuaternion(p.quat);
  const smoke = (rate, big) => (dt, b) => { if (b.life > 1.2 && Math.random() < dt * rate * (0.4 + fx.k * 0.6)) { fx.puff(b.pos, true, b.vel, big); if (Math.random() < 0.6) fx.flame(b.pos, b.vel, big); } };
  loose([other], v0.clone().multiplyScalar(0.7).addScaledVector(side, 1.3).add(_a.set(rnd(-0.3, 0.3), rnd(0.3, 1), rnd(-0.3, 0.3))), { life: 6, r: 0.02, thin: 0.006, ax: new V3(0, 1, 0), step: smoke(22, 0.7) });
  loose(['prop'], v0.clone().multiplyScalar(1.3).add(_a.set(rnd(-0.6, 0.6), rnd(0.6, 1.5), rnd(-0.6, 0.6))), { life: 6, r: 0.02, thin: 0.01, ax: new V3(0, 0, 1), ang: new V3(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)) });
  let blown = false; const body = loose(['body', 'tail', 'key', keep], v0.clone().add(_a.set(rnd(-0.2, 0.2), rnd(0.1, 0.4), rnd(-0.2, 0.2))), { life: 7, r: 0.045, thin: 0.03, rest: 0.2, g0: 4.2, ax: new V3(0, 1, 0), ang: _b.set(rnd(-1, 1), rnd(-1, 1), rnd(4, 8) * (keep === 'wingL' ? 1 : -1)).applyQuaternion(p.quat).clone(), step: smoke(46, 1.15) });
  const go = () => { if (blown) return; blown = true; fx.explode(body.pos, { s: 1.2 }); sound.boom(body.pos, 1); jar(body.pos, 1.1); shatterAround(body.pos, 0.6, 1.2, mine); }; body.onHit = (h, vn) => { if (blown) return; if (vn < -0.35 || h.normal.y > 0.5) { go(); fx.decal(8 + Math.floor(Math.random() * 2), h.point, h.normal, rnd(0.26, 0.38)); fx.dustHit(h.point, h.normal, h.surf); } }; p.wreckBody = body;
}
// shake the camera, more when closer
function jar(pos, k = 1) { const d = pos.distanceTo(camera.position), s = clamp(1.25 - d / 6, 0, 1) * k; shake = Math.max(shake, s); shock = Math.max(shock, s * 0.8); flash = Math.max(flash, clamp(0.5 - d / 7, 0, 0.5) * k); }
function onDeath(m) { // host or solo: scores
  const v = planes.get(m.id), k = m.by && planes.get(m.by); if (v) v.deaths++; if (k && k !== v) { k.kills++; if (k === me) onMyKill(v); if (k.bot) { k.botStreak = (k.botStreak || 0) + 1; if (k.botStreak >= 3) k.botRockets = Math.min(MAX_ROCKETS, (k.botRockets || 0) + 1); } } if (v && v.bot) v.botStreak = 0;
  feed(m); if (mode === 'host') { net.broadcast(m); net.broadcast({ t: 'scores', s: scoreTable() }); } updateBoard();
}
function scoreTable() { const s = {}; for (const p of planes.values()) s[p.id] = [p.kills, p.deaths]; return s; }
// Direction to fire so bullets meet a moving target, or null if it's outside the guns' swivel.
const GUN_SWIVEL = 0.45; // radians the guns can turn toward a locked target
function leadDir(p, muzzle, t) { const rel = new V3(), dv = new V3().subVectors(t.vel, p.vel); let tof = t.pos.distanceTo(muzzle) / BULLET_SPEED; for (let i = 0; i < 3; i++) { rel.subVectors(t.pos, muzzle).addScaledVector(dv, tof); tof = rel.length() / BULLET_SPEED; } rel.normalize(); return p.forward(new V3()).angleTo(rel) <= GUN_SWIVEL ? rel : null; }
function shoot(p, dir, local) { const mz = p.gunMuzzle(p.gunSide, new V3()), v = dir.clone().multiplyScalar(BULLET_SPEED).add(p.vel); if (local) { v.x += rnd(-0.075, 0.075); v.y += rnd(-0.075, 0.075); v.z += rnd(-0.075, 0.075); } fx.tracer(mz, v, p.id, local, local ? DMG : 0); fx.muzzle(mz, dir, p === me); if (p.pos.distanceToSquared(camera.position) < 6) fx.shell(mz, p.vel); sound.gun(mz, p === me); if (p === me) shake = Math.max(shake, 0.055); }
function fireGuns(p, dt, wantFire, target = null) {
  p.fireCd -= dt; p.firing = !!wantFire && p.alive; if (!p.firing) p.aimDir = null; if (!p.firing || p.fireCd > 0) return; p.fireCd = Math.max(0, p.fireCd + FIRE_INTERVAL); p.gunSide ^= 1;
  const dir = (target && target.alive && leadDir(p, p.gunMuzzle(p.gunSide, _a), target)) || p.forward(new V3()); p.aimDir = target ? dir.clone() : null; shoot(p, dir, true);
}

// ---------- rockets ----------
// Earned with 3 kills in a row (then one more per extra kill, up to 3), or picked up; streak rockets are lost when you go down.
// A locked rocket flies straight for a moment, then chases its target. It turns slower than a plane,
// loses you if you get more than about 35 degrees off its nose, and loses you behind furniture.
const ROCKET_SPEED = 2.5, ROCKET_TURN = 0.6, ROCKET_LIFE = 6, ROCKET_DMG = 65, MAX_ROCKETS = 3, ROCKET_ARM = 0.6, ROCKET_SIGHT = 0.6;
const rockets = []; let streak = 0, myRockets = 0, warnT = 0, rocketSeq = 0, lastKill = -99, multi = 0, firstBlood = true;
function rocketMesh(add = true) {
  const kit = rocketMesh.kit ||= (() => { const cyl = new THREE.LatheGeometry([[0, -0.03], [0.0045, -0.03], [0.006, -0.026], [0.007, -0.02], [0.007, 0.024], [0.0062, 0.033], [0.0038, 0.043], [0, 0.049]].map(p => new THREE.Vector2(...p)), 18), band = new THREE.CylinderGeometry(0.0073, 0.0073, 0.006, 18), fs = new THREE.Shape(); fs.moveTo(0.005, -0.03); fs.lineTo(0.019, -0.036); fs.lineTo(0.019, -0.026); fs.lineTo(0.006, -0.008); const fin = new THREE.ExtrudeGeometry(fs, { depth: 0.0012, bevelEnabled: false }); return { cyl, band, fin, w: addDyn(lit(new THREE.MeshStandardMaterial({ color: '#e9e3d6', roughness: 0.3 }), { quality: Q })), r: addDyn(lit(new THREE.MeshStandardMaterial({ color: '#c62318', roughness: 0.32 }), { quality: Q })) }; })();
  const g = new THREE.Group(), i = new THREE.Group(); i.rotation.x = -Math.PI / 2; g.add(i); i.add(new THREE.Mesh(kit.cyl, kit.w)); for (const y of [0.027, -0.012]) { const b = new THREE.Mesh(kit.band, kit.r); b.position.y = y; i.add(b); } for (let a = 0; a < 4; a++) { const f = new THREE.Mesh(kit.fin, kit.r); f.rotation.y = a * Math.PI / 2; i.add(f); } g.traverse(o => { o.castShadow = true; }); if (add) scene.add(g); return g;
}
function spawnRocket(id, owner, target, pos, dir, local) { const r = { id, owner, target, pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(ROCKET_SPEED), life: ROCKET_LIFE, age: 0, local, lost: !target, mesh: rocketMesh(), puffT: 0, losT: 0 }; r.mesh.position.copy(r.pos); rockets.push(r); for (let i = 0; i < 8; i++) fx.part(0, pos, _a.copy(dir).multiplyScalar(-rnd(0.4, 1.2)).add(_b.set(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2))), 0.03, rnd(0.6, 1.2), { grow: 4, col: '#cfc8bd', a: 0.4, drag: 3 }); return r; }
function botRocket(p, t) { p.botRockets = Math.max(0, (p.botRockets || 0) - 1); const id = p.id + ':' + (++rocketSeq), pos = p.gunMuzzle(rocketSeq % 2, new V3()), dir = p.forward(new V3()); spawnRocket(id, p.id, t.id, pos, dir, true); sound.rocket(pos); if (mode === 'host') net.broadcast({ t: 'rk', id, o: p.id, tg: t.id, p: pos.toArray(), d: dir.toArray() }); }
function fireRocket() {
  if (!me || !me.alive) return; if (myRockets <= 0) { hud.center(streak > 0 ? `${3 - Math.min(streak, 3)} more kill${3 - streak === 1 ? '' : 's'} in a row for rockets` : 'Get 3 kills in a row, or find a rocket crate', 1.6); return; }
  const t = lock.id && planes.get(lock.id); myRockets--; const id = me.id + ':' + (++rocketSeq), pos = me.gunMuzzle(rocketSeq % 2, new V3()).addScaledVector(_a.set(0, -1, 0).applyQuaternion(me.quat), 0.02), dir = me.forward(new V3());
  spawnRocket(id, me.id, t ? t.id : null, pos, dir, true); sound.rocket(pos); shake = Math.max(shake, 0.3); tell({ t: 'rk', id, o: me.id, tg: t ? t.id : null, p: pos.toArray(), d: dir.toArray() });
}
function endRocket(r, pos, notify, h) { r.dead = true; r.mesh.removeFromParent(); const at = (pos || r.pos).clone(); fx.explode(at, { s: 1.4 }); sound.boom(at, 1.1); jar(at, 1.2); shatterAround(at, 0.85, 1.5, r.local); if (h) fx.decal(8 + Math.floor(Math.random() * 2), h.point, h.normal, rnd(0.34, 0.48)); if (notify && r.local) tell({ t: 'rkx', id: r.id, p: at.toArray() }); }
const _rd = new V3(), _rq = new THREE.Quaternion(), _sc = new V3();
function updateRockets(dt) {
  let incoming = null;
  for (const r of rockets) {
    if (r.dead) continue; r.life -= dt; r.age += dt; if (r.life <= 0) { endRocket(r, null, true); continue; } const t = !r.lost && planes.get(r.target);
    if (t && t.alive) {
      const dist = t.pos.distanceTo(r.pos); _rd.copy(t.pos).addScaledVector(t.vel, Math.min(dist / ROCKET_SPEED, 0.15)).sub(r.pos).normalize(); const cur = r.vel.clone().normalize(), ang = cur.angleTo(_rd);
      r.losT -= dt; if (r.losT <= 0) { r.losT = 0.15; if (!lineClear(r.pos, t.pos)) r.lost = true; } // furniture between the rocket and its target breaks the lock
      if (r.age > ROCKET_ARM && ang > ROCKET_SIGHT) r.lost = true; // you got out of its sight: it flies on blind
      // turning across its path (about 70 degrees off its heading) also shakes it off
      if (r.age > ROCKET_ARM && dist > 0.35 && t.vel.lengthSq() > 0.01 && cur.angleTo(_c.copy(t.vel).normalize()) > 1.2) r.lost = true;
      else if (r.age > ROCKET_ARM && !r.lost) { const k = Math.min(1, ROCKET_TURN * dt / Math.max(ang, 1e-4)); _rq.setFromUnitVectors(cur, _rd); _rq.slerp(_iq.identity(), 1 - k); r.vel.applyQuaternion(_rq).setLength(ROCKET_SPEED); }
      if (t === me && !r.lost && (incoming === null || dist < incoming.d)) incoming = { d: dist, pos: r.pos };
    } else r.lost = true;
    const prev = r.pos.clone(); r.pos.addScaledVector(r.vel, dt); r.mesh.position.copy(r.pos); r.mesh.lookAt(_rd.copy(r.pos).add(r.vel)); r.mesh.children[0].rotation.y += dt * 9;
    r.puffT -= dt; if (r.puffT <= 0) { r.puffT = 0.016; const back = _a.copy(r.vel).normalize().multiplyScalar(-0.035).add(r.pos).clone(); fx.part(2, back, null, 0.05, 0.07, { col: '#ffb050', k: 8 }); fx.flame(back, r.vel, 0.5); fx.part(0, prev, _b.set(rnd(-0.05, 0.05), rnd(0, 0.08), rnd(-0.05, 0.05)), 0.018, 1.7, { grow: 4.2, col: '#bdb6ab', a: 0.42, drag: 2 }); fx.light(back, '#ff9a48', 0.9, 14, 4); }
    let hitPlane = null; for (const p of planes.values()) if (p.id !== r.owner && p.alive && !(p.inv > 0) && segDist(prev, r.pos, p.pos) < 0.12) { hitPlane = p; break; }
    if (hitPlane) { if (r.local) { registerHit(hitPlane.id, r.owner, ROCKET_DMG); if (r.owner === me?.id) { hud.hitMark(); sound.hit(); } } endRocket(r, r.pos, true); continue; }
    const h = world.hit(prev, r.pos), ph = r.local && props.hit(prev, r.pos, 0.01); if (h || ph) endRocket(r, h ? h.point.clone().addScaledVector(h.normal, 0.05) : r.pos, true, h); else if (!world.inside(r.pos)) endRocket(r, prev, true);
  }
  for (let i = rockets.length - 1; i >= 0; i--) if (rockets[i].dead) rockets.splice(i, 1);
  const w = $('warn'), arr = $('rocket-arrow'); // warn the pilot a rocket is chasing them, and show where it's coming from
  if (incoming !== null && me.alive) {
    w.textContent = incoming.d < 2.5 ? 'Rocket close! Turn hard, or duck behind furniture' : 'Rocket on your tail! Turn hard to shake it off'; w.classList.remove('hidden'); warnT -= dt; if (warnT <= 0) { warnT = clamp(incoming.d / 10, 0.1, 0.45); sound.warn(); }
    _sc.copy(incoming.pos).project(camera); let ax = _sc.x, ay = _sc.y; if (_sc.z > 1) { ax = -ax; ay = -ay; } const W = innerWidth, H = innerHeight;
    if (_sc.z <= 1 && Math.abs(_sc.x) < 0.9 && Math.abs(_sc.y) < 0.9) { arr.style.left = ((_sc.x * 0.5 + 0.5) * W - 13) + 'px'; arr.style.top = ((-_sc.y * 0.5 + 0.5) * H - 13) + 'px'; arr.className = 'onscreen'; arr.style.transform = ''; }
    else { const a = Math.atan2(ay, ax), rr = Math.min(W, H) * 0.38; arr.style.left = (W / 2 + Math.cos(a) * rr - 13) + 'px'; arr.style.top = (H / 2 - Math.sin(a) * rr - 13) + 'px'; arr.className = ''; arr.style.transform = `rotate(${Math.PI / 2 - a}rad)`; }
  } else { w.classList.add('hidden'); arr.className = 'hidden'; } return incoming !== null;
}
function onMyKill(v) {
  streak++; multi = now - lastKill < 6 ? multi + 1 : 1; lastKill = now; hud.hitMark(true); sound.kill(); if (firstBlood) { firstBlood = false; hud.medal('First down'); } if (multi === 2) hud.medal('Double'); if (multi === 3) hud.medal('Triple'); if (multi > 3) hud.medal('Unstoppable'); if (v) hud.center(`You shot down ${v.name}`, 1.8);
  if (streak === 3) { myRockets = Math.min(MAX_ROCKETS, myRockets + 2); hud.medal('Rockets ready'); sound.ui1('streak', 0.6); } else if (streak > 3) { myRockets = Math.min(MAX_ROCKETS, myRockets + 1); if (streak === 5) hud.medal('House ace'); }
}
function onMyDeath() { streak = 0; myRockets = 0; multi = 0; }

// ---------- auto lock-on ----------
// A plane that stays inside the lock circle and in range for a moment gets locked.
// While locked, the guns swivel toward where it will be.
const LOCK_RANGE = 6, LOCK_TIME = 0.35, lock = { id: null, cand: null, t: 0 }, lockRadius = () => Math.min(innerWidth, innerHeight) * 0.2;
function screenDist(p, cx, cy) { _sc.copy(p.pos).project(camera); if (_sc.z > 1) return Infinity; return Math.hypot((_sc.x * 0.5 + 0.5) * innerWidth - cx, (-_sc.y * 0.5 + 0.5) * innerHeight - cy); }
function updateLock(dt) {
  if (!settings.autolock || !me.alive) { lock.id = lock.cand = null; lock.t = 0; return; }
  _sc.copy(me.pos).addScaledVector(me.forward(new V3()), 4).project(camera); const cx = (_sc.x * 0.5 + 0.5) * innerWidth, cy = (-_sc.y * 0.5 + 0.5) * innerHeight, R0 = lockRadius();
  const valid = (p, rs, gs) => p && p.alive && !(p.inv > 0) && p !== me && p.pos.distanceTo(me.pos) < LOCK_RANGE * gs && screenDist(p, cx, cy) < R0 * rs && lineClear(me.pos, p.pos);
  if (lock.id && valid(planes.get(lock.id), 1.25, 1.15)) return; if (lock.id) { lock.id = null; sound.unlockTone(); } // keep the lock (with a little slack)
  let best = null, bd = Infinity; for (const p of planes.values()) if (valid(p, 1, 1)) { const d = screenDist(p, cx, cy); if (d < bd) { bd = d; best = p; } }
  if (!best) { lock.cand = null; lock.t = 0; return; } if (best.id !== lock.cand) { lock.cand = best.id; lock.t = 0; sound.lockingTone(); } lock.t += dt; if (lock.t >= LOCK_TIME) { lock.id = best.id; sound.lockTone(); }
}

// ---------- networking ----------
let sendT = 0, lastSnap = 0; const isV = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), toV = a => new V3().fromArray(a);
function remoteBreak(m) { if (m.t === 'brk') { const it = props.items[m.i]; if (it && isV(m.d)) props.smash(it, toV(m.d), clamp(+m.k || 1, 0, 3)); } else if (m.t === 'blw' && isV(m.p) && Array.isArray(m.l)) { const c = toV(m.p); m.l.slice(0, 60).forEach((i, n) => { const it = props.items[i]; if (it) props.smash(it, _a.subVectors(it.c, c).clone(), clamp(+m.k || 1, 0, 3) * 1.4, n > 6); }); } else if (m.t === 'pk') { const q = pickups[m.i]; if (q && !q.taken) takePickup(q, null); } }
function remoteDeath(m) { const p = planes.get(m.id); if (!p || p === me) return; if (isV(m.at)) p.pos.fromArray(m.at); if (isV(m.v)) p.vel.fromArray(m.v); if (p.alive || !p.wreckT || now - p.wreckT > 1.5) { p.wreckT = now; wreck(p, false); } p.alive = false; }
net.on('data', (from, m) => {
  if (!m || typeof m !== 'object') return;
  if (mode === 'host') {
    if (m.t === 'hello') {
      const name = String(m.name || 'Pilot').slice(0, 14), color = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : COLORS[1], p = addPlane(from, name, color); p.alive = false; p.lastSeen = now;
      const players = {}; for (const q of planes.values()) players[q.id] = { name: q.name, color: q.color, bot: q.bot ? 1 : 0 };
      net.send(from, { t: 'welcome', you: from, players, scores: scoreTable(), code: net.code, broken: props.items.filter(i => i.dead).map(i => i.i) }); net.broadcast({ t: 'join', id: from, name, color }, from); hud.feed(name + ' joined', color); updateBoard();
    } else if (m.t === 'st') { const p = planes.get(from); if (p) p.lastSeen = now; if (p && Array.isArray(m.d) && m.d.length >= 13 && m.d.every(Number.isFinite)) { const was = p.remoteAlive; p.pushRemote(m.d, now); p.alive = !!m.d[10]; if (was === false && p.alive) p.buf = [p.buf[p.buf.length - 1]]; }
    } else if (m.t === 'hit') { const t = planes.get(m.to); if (!t) return; if (ownsPlane(t)) applyDamage(t, clamp(+m.dmg || 0, 0, 100), m.from); else net.send(m.to, { t: 'hit', to: m.to, dmg: +m.dmg || 0, from: m.from });
    } else if (m.t === 'rk' && m.o === from) { onRemoteRocket(m); net.broadcast(m, from); } else if (m.t === 'rkx' && String(m.id).startsWith(from + ':')) { onRemoteRocketEnd(m); net.broadcast(m, from);
    } else if (m.t === 'brk' || m.t === 'blw' || m.t === 'pk') { remoteBreak(m); net.broadcast(m, from);
    } else if (m.t === 'dead') { const p = planes.get(m.id); if (p && m.id === from) { remoteDeath(m); onDeath({ t: 'dead', id: m.id, by: m.by, at: m.at, v: m.v }); } }
  } else if (mode === 'client') {
    if (m.t === 'welcome') { for (const [id, i] of Object.entries(m.players)) if (id !== me.id) addPlane(id, i.name, i.color, { bot: !!i.bot }); applyScores(m.scores); for (const i of m.broken || []) { const it = props.items[i]; if (it && !it.dead) { it.dead = props.t + 60; props.show(it, false); } } }
    else if (m.t === 'join') { if (m.id !== me.id) addPlane(m.id, m.name, m.color, { bot: !!m.bot }); if (!m.bot) hud.feed(m.name + ' joined', m.color); updateBoard(); }
    else if (m.t === 'leave') { const p = planes.get(m.id); if (p && !p.bot) hud.feed(p.name + ' left', p.color); removePlane(m.id); updateBoard(); }
    else if (m.t === 'snap') { lastSnap = now; for (const [id, s] of Object.entries(m.s)) { if (id === me.id) continue; const p = planes.get(id); if (p) { p.pushRemote(s, now); if (!(p.wreckT && now - p.wreckT < 0.6)) p.alive = !!s[10]; } } }
    else if (m.t === 'hit') { if (m.to === me.id) applyDamage(me, +m.dmg || 0, m.from); }
    else if (m.t === 'dead') { remoteDeath(m); if (m.by === me.id && m.id !== me.id) onMyKill(planes.get(m.id)); feed(m); }
    else if (m.t === 'rk') onRemoteRocket(m); else if (m.t === 'rkx') onRemoteRocketEnd(m); else if (m.t === 'brk' || m.t === 'blw' || m.t === 'pk') remoteBreak(m); else if (m.t === 'scores') applyScores(m.s); else if (m.t === 'reset') { for (const p of planes.values()) p.kills = p.deaths = 0; updateBoard(); }
  }
});
net.on('leave', id => { if (mode !== 'host') return; const p = planes.get(id); if (p) hud.feed(p.name + ' left', p.color); removePlane(id); net.broadcast({ t: 'leave', id }); updateBoard(); });
net.on('hostgone', () => { if (mode !== 'client') return; hud.center('The host left the match', 4); setTimeout(() => { location.href = location.pathname; }, 3500); });
net.on('error', t => setStatus(t));
function onRemoteRocket(m) { if (!isV(m.p) || !isV(m.d) || rockets.some(r => r.id === m.id)) return; spawnRocket(String(m.id), m.o, m.tg, toV(m.p), toV(m.d), false); sound.rocket(toV(m.p)); }
function onRemoteRocketEnd(m) { const r = rockets.find(x => x.id === m.id); if (r && !r.dead && isV(m.p)) endRocket(r, toV(m.p), false); }
function applyScores(s) { for (const [id, [k, d]] of Object.entries(s || {})) { const p = planes.get(id); if (p) { p.kills = k; p.deaths = d; } } updateBoard(); }
function dropSilent() {
  if (mode === 'host') for (const p of [...planes.values()]) if (!p.bot && p !== me && p.lastSeen !== undefined && now - p.lastSeen > 8) { net.conns.get(p.id)?.close(); net.conns.delete(p.id); hud.feed(p.name + ' lost connection', p.color); removePlane(p.id); net.broadcast({ t: 'leave', id: p.id }); updateBoard(); }
  if (mode === 'client' && lastSnap && now - lastSnap > 10) { lastSnap = 0; net.emit('hostgone'); }
}
function netTick(dt) {
  dropSilent(); sendT -= dt; if (sendT > 0) return; sendT = 1 / 20; if (mode === 'client') net.send('host', { t: 'st', d: me.packState() });
  else if (mode === 'host' && net.conns.size) { const s = {}; for (const p of planes.values()) s[p.id] = ownsPlane(p) ? p.packState() : (p.buf.length ? p.buf[p.buf.length - 1].s : p.packState()); net.broadcast({ t: 'snap', s }); }
}

// ---------- camera ----------
const _cq = new THREE.Quaternion(), _cx = new V3(1, 0, 0), camPos = new V3(5, 2.5, 4), camLook = new V3(), camUp = new V3(0, 1, 0), camAt = new V3(), S = world.S; let expo = 1.4, menuT = 0;
const show = makePlaneMesh(settings.color, addDyn); show.scale.setScalar(2.1); scene.add(show); const showAt = new V3(-0.55, 1.5, -2.0).multiplyScalar(S); // the plane on the title screen
const EXPO = { great: 1.55, hall: 1.9, east: 1.7, play: 1.6, library: 2.6, sun: 0.85 };
function placeCamera(p, look, up) { camera.position.copy(p); camera.up.copy(up); camera.lookAt(look); }
function updateCamera(dt) {
  show.visible = !inGame; shake = Math.max(0, shake - dt * (1.2 + shake * 2.2)); shock = Math.max(0, shock - dt * 1.7); flash = Math.max(0, flash - dt * 4.5);
  if (!inGame || !me) { // title: circle slowly round your plane, kept in the open right half of the screen
    menuT += dt; const a = 2.75 + Math.sin(menuT * 0.12) * 0.55, wide = innerWidth > 720 && innerWidth > innerHeight; show.position.copy(showAt).setY(showAt.y + Math.sin(menuT * 0.8) * 0.03); show.rotation.set(0.08 + Math.sin(menuT * 0.5) * 0.04, 0.45 + Math.sin(menuT * 0.23) * 0.3, -0.30 + Math.sin(menuT * 0.62) * 0.08, 'YXZ'); const ud = show.userData; ud.prop.rotation.z += dt * 30; ud.key.rotation.y += dt * 2; ud.disc.rotation.z -= dt * 9; ud.U.team.value.set(settings.color);
    _a.set(Math.sin(a) * 0.98, 0.34 + Math.sin(menuT * 0.2) * 0.07, Math.cos(a) * 0.98).add(showAt); _b.subVectors(showAt, _a).cross(UP).normalize(); _c.copy(showAt).addScaledVector(_b, wide ? -0.30 : 0).setY(showAt.y + (wide ? 0.03 : -0.20)); placeCamera(_a, _c, UP); camera.fov = 48; camera.updateProjectionMatrix(); return;
  }
  const f = me.forward(new V3()), up = new V3(0, 1, 0).applyQuaternion(me.quat); let fov = 70 + (me.speed - 1.2) * 6 + (me.boosting ? 7 : 0);
  if (!me.alive) { // watch the wreck come down
    const b = me.wreckBody && me.wreckBody.life > 0 ? me.wreckBody.pos : me.pos; camLook.lerp(b, 1 - Math.exp(-5 * dt)); _a.copy(camLook).add(_b.set(Math.cos(now * 0.5) * 0.95, 0.5, Math.sin(now * 0.5) * 0.95)); const h = world.hit(camLook, _a); if (h) _a.copy(h.point).addScaledVector(h.normal, 0.06); camPos.lerp(_a, 1 - Math.exp(-2.4 * dt)); camUp.lerp(UP, 1 - Math.exp(-4 * dt)); placeCamera(camPos, camLook, camUp); fov = 58;
  } else if (camMode === 1) { camera.position.copy(me.pos).addScaledVector(up, 0.035).addScaledVector(f, 0.01); camera.quaternion.copy(me.quat).multiply(_cq.setFromAxisAngle(_cx, -0.06)); fov = 78 + (me.boosting ? 6 : 0); camLook.copy(me.pos); camPos.copy(camera.position); }
  else {
    const want = _a.copy(me.pos).addScaledVector(f, -0.40 - (me.boosting ? 0.07 : 0)).addScaledVector(up, 0.055).add(_b.set(0, 0.05, 0)); camPos.lerp(want, 1 - Math.exp(-9 * dt)); // keep the camera out of walls and furniture
    const h = world.hit(me.pos, _c.copy(camPos).addScaledVector(_d.subVectors(camPos, me.pos).normalize(), 0.05)); if (h) camPos.copy(h.point).addScaledVector(h.normal, 0.045); camLook.copy(me.pos).addScaledVector(f, 0.9);
    camUp.lerp(_b.copy(up).lerp(UP, 0.45).normalize(), 1 - Math.exp(-6 * dt)); placeCamera(camPos, camLook, camUp);
  }
  if (shake > 0.005) { const s = shake * shake * 0.9 + shake * 0.12, n = k => Math.sin(now * (41 + k * 7.3) + k * 9) * Math.sin(now * (23 + k * 5.1) + k); camera.quaternion.multiply(_cq.setFromEuler(new THREE.Euler(n(1) * s * 0.045, n(2) * s * 0.045, n(3) * s * 0.06))); camera.position.addScaledVector(up, n(4) * s * 0.008); }
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix();
}

// ---------- board and feed ----------
function feed(m) { const v = planes.get(m.id), k = m.by && planes.get(m.by); if (!v) return; hud.feed(k && k !== v ? `${k.name} shot down ${v.name}` : `${v.name} crashed`, k ? k.color : v.color); }
function setStatus(t) { $('status').textContent = t; }
function updateBoard() {
  const rows = [...planes.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), body = $('board-body'); body.textContent = '';
  for (const p of rows) { const tr = document.createElement('tr'); for (const [v, c] of [[p.name + (p === me ? ' (you)' : p.bot ? ' (bot)' : ''), p.color], [p.kills], [p.deaths]]) { const td = document.createElement('td'); td.textContent = v; if (c) td.style.color = c; tr.appendChild(td); } body.appendChild(tr); }
  const mini = $('score-mini'); mini.textContent = ''; for (const p of rows.slice(0, 5)) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = p.name; a.style.color = p.color; b.textContent = p.kills; d.append(a, b); mini.appendChild(d); }
  toggle('board-host', mode === 'host' || mode === 'solo'); $('btn-addbot').classList.toggle('hidden', mode !== 'solo'); $('btn-rmbot').classList.toggle('hidden', mode !== 'solo');
}

// ---------- main loop ----------
let last = performance.now(), fpsN = 0, fpsT = 0, lastRAF = 0, warned = false, tier = 0;
function loop() { requestAnimationFrame(loop); lastRAF = performance.now(); if (!window.__pause) frame(true); }
// When the tab is hidden the browser stops drawing frames. A worker timer keeps
// the match (and the host's relay) running in the background, without drawing.
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (!window.__pause && (document.hidden || performance.now() - lastRAF > 1500)) frame(false); }; } catch (e) { }
// smoke, fire and wing-tip trails that follow each plane
function planeFX(p, dt) {
  const k = fx.k; if (p.hp < 60 && Math.random() < dt * (p.hp < 30 ? 34 : 14) * k) fx.puff(_a.copy(p.pos).addScaledVector(p.forward(_b), 0.02), p.hp < 35, p.vel); if (p.hp < 28 && Math.random() < dt * 26 * k) fx.flame(p.pos, p.vel, 0.75);
  if (p.boosting) { if (!p.wasBoost) sound.boostOn(p.pos); for (const s of [0, 1]) { const e = p.exhaust(s, new V3()); if (Math.random() < dt * 60) fx.flame(e, p.vel, 0.32); fx.part(2, e, null, 0.03, 0.05, { col: '#7fc8ff', k: 5 }); } if (Math.random() < 0.3) fx.light(p.pos, '#7fb8ff', 0.5, 16, 3); } p.wasBoost = p.boosting;
  if (!p.boosting && Math.random() < dt * 7 * k * (0.3 + p.throttle)) { const e = p.exhaust(Math.random() < 0.5 ? 1 : 0, new V3()); fx.part(0, e, _a.copy(p.vel).multiplyScalar(0.25), 0.006, 0.45, { grow: 3, col: '#a39c92', a: 0.18 }); }
  const g = Math.abs(p.bank()) * p.speed; if (k > 0.5 && (g > 1.5 || p.boosting) && (p.tipT = (p.tipT || 0) - dt) <= 0) { p.tipT = 0.012; for (const s of [0, 1]) fx.streak(p.wingTip(s, new V3()), p.vel); }
}
// a soft shadow straight below each plane, so you can judge height out of the sun
function groundShadow(p) {
  p.blob ??= fx.pin(fx.decal(10, p.pos, UP, 0, 0)); const h = p.alive && p.mesh.visible ? world.hit(_a.copy(p.pos).addScaledVector(UP, -0.05), _b.copy(p.pos).addScaledVector(UP, -2.6)) : null;
  if (h) fx.moveDecal(p.blob, h.point, h.normal, 0.12 + h.distance * 0.13, Math.max(0.04, 0.62 * Math.exp(-h.distance * 1.15))); else fx.hideDecal(p.blob);
}
function frame(draw) {
  const t = performance.now(); let dt = Math.min((t - last) / 1000, draw ? 0.05 : 0.1); last = t; step(dt, draw);
}
function step(dt, draw) {
  now += dt; world.update(dt, now);
  if (inGame && me) {
    if (me.alive) {
      const inp = readInput(dt);
      if (settings.assist) {
        const f = me.forward(new V3()), want = f.clone(); if (me.pos.y < 0.3) want.y += 0.6; const av = avoidDir(me, f, want.normalize()), idle = Math.abs(inp.pitch) < 0.15 && Math.abs(inp.roll) < 0.15;
        // when you're not steering, or about to hit something, the assist helps steer clear
        const k = idle ? 0.85 : av ? clamp((av.danger - 0.55) * 1.6, 0, 0.7) : 0; if (k > 0 && (av || me.pos.y < 0.3)) { const st = steerTo(me, av ? av.dir : want); inp.roll += (st.roll - inp.roll) * k; inp.pitch += (st.pitch - inp.pitch) * k; }
      }
      const prev = me.pos.clone(); me.step(inp, dt); updateLock(dt); fireGuns(me, dt, input.fire, lock.id ? planes.get(lock.id) : null); touchWorld(me, prev, settings.assist); if (me.alive) planeFX(me, dt);
    } else if (now > me.respawnAt) { respawn(me); hurt = 0; }
    for (const p of planes.values()) { // bots and remote planes
      if (p === me) continue;
      if (simulates(p)) { if (p.alive) { const inp = botThink(p, dt), prev = p.pos.clone(); p.step(inp, dt); fireGuns(p, dt, inp.fire, inp.fire ? p.ai?.target : null); touchWorld(p, prev, true); if (p.alive) planeFX(p, dt); } else if (now > p.respawnAt) respawn(p); }
      else { p.interpolate(now); if (p.alive) { p.remoteFireCd -= dt; if (p.firing && p.remoteFireCd <= 0) { p.remoteFireCd = FIRE_INTERVAL; p.gunSide ^= 1; shoot(p, p.aimDir ? p.aimDir.clone() : p.forward(new V3()), false); } planeFX(p, dt); } } // cosmetic tracers for other players' guns
    }
    for (const p of planes.values()) { if (ownsPlane(p) && p.alive && p.hp < 100 && now - p.lastHitTime > 6) p.hp = Math.min(100, p.hp + dt * 4); p.sync(dt, now); if (fx.k > 0.5) groundShadow(p); } // hull slowly repairs itself after a few quiet seconds
    updatePickups(dt); if (mode !== 'solo') netTick(dt); hurt = Math.max(0, hurt - dt * 1.5); warned = updateRockets(dt); throttleFlash = Math.max(0, throttleFlash - dt * 2);
  }
  props.update(dt); fx.update(dt, camera, onBullet); updateCamera(dt);
  const room = world.roomAt(camera.position); expo += ((EXPO[room.name] || 1.5) - expo) * (1 - Math.exp(-dt * 1.8)); R.exposure = expo; if (room.name !== sound.roomName) sound.setRoom(room.name);
  sound.update(dt, camera, { me: inGame ? me : null, planes: inGame ? [...planes.values()] : [], vel: me ? me.vel : _zero, cockpit: camMode === 1, menu: !inGame });
  if (draw) render(dt);
}
const _zero = new V3();
function render(dt) {
  const inPit = inGame && camMode === 1 && me && me.alive; if (inPit) { me.mesh.visible = false; const rm = world.roomAt(camera.position); overlay.environment = rm.env; overlay.environmentIntensity = 1.15; pitSun.intensity += (sunOn(camera.position) * world.sun.intensity * 0.55 - pitSun.intensity) * Math.min(1, dt * 14); }
  if (me) { $('flight').classList.toggle('hidden', !!inPit); $('health').classList.toggle('hidden', !!inPit); cockpit?.update(dt, { visible: inPit, throttle: me.throttle, speed: me.speed, maxSpeed: SPEED.max, hp: me.hp, pitch: input.pitch, roll: input.roll, firing: me.firing, rockets: myRockets, locked: !!lock.id, locking: !!lock.cand, warn: warned }, camera); }
  if (inGame && me) { hud.update(dt, { me, planes, camera, cockpit: inPit, lock, bulletSpeed: BULLET_SPEED, throttleFlash, rockets: myRockets, streak, touch: isTouch, autolock: settings.autolock, lockRadius, world, pickups, visible: p => { if ((p.visT = (p.visT || 0) - dt) <= 0) { p.visT = 0.15; p.vis = lineClear(camera.position, p.pos); } return p.vis; } }); if (!me.alive) { const k = me.lastHitBy && planes.get(me.lastHitBy); hud.center((k && k !== me ? `Shot down by ${k.name}` : 'You crashed') + `\nBack in the air in ${Math.max(0, Math.ceil(me.respawnAt - now))}`, 0.2); } }
  if (fx.dust) fx.dust.material.uniforms.px.value = innerHeight * R.pr;
  R.render(scene, camera, inPit ? overlay : null, { focus: inGame && me ? me.pos : null, hurt: inGame ? hurt * 0.8 + (me?.alive && me.hp < 30 ? 0.22 + Math.sin(now * 6) * 0.1 : 0) : 0, low: inGame && me && !me.alive ? 1 : 0, blur: inGame && me?.alive ? clamp(0.42 * (0.0167 / Math.max(dt, 0.005)), 0.1, 0.6) : 0, shock, flash, onMirror: on => { if (inPit) me.mesh.visible = on; } });
  // keep it smooth: drop resolution first, then the costliest effects
  fpsN++; fpsT += dt; if (fpsT > 2.5) { const fps = fpsN / fpsT; fpsN = fpsT = 0; if (document.hidden || params.has('noadapt')) return; if (fps < 45) { if (R.scale * R.pr > 1.01) { R.scale = Math.max(1 / R.pr, R.scale - 0.2); R.resize(); } else if (tier === 0) { tier = 1; R.fx.refl = false; } else if (R.scale > 0.72) { R.scale -= 0.14; R.resize(); } else if (tier === 1) { tier = 2; R.fx.vol = false; } else if (R.scale > 0.55) { R.scale -= 0.1; R.resize(); } } }
}

// Time a few real frames before the game starts, and pick a resolution this device can hold.
function tune() {
  if (params.has('noadapt')) return; const g = R.r.getContext(), px = new Uint8Array(4), shot = () => { render(0.016); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); }; shot(); shot(); const t = performance.now(); for (let i = 0; i < 4; i++) shot(); const ms = (performance.now() - t) / 4, goal = 11; if (DEBUG) console.log('frame ms', ms.toFixed(1), 'at', R.W, R.H);
  if (ms > goal) { let k = Math.sqrt(goal / ms); if (k < 0.62 && R.fx.refl) { R.fx.refl = false; tier = 1; k = Math.sqrt(goal / (ms * 0.68)); } if (k < 0.5 && R.fx.vol) { R.fx.vol = false; tier = 2; } R.scale = clamp(k, Math.min(1, 0.62 / R.pr), 1); R.resize(); }
}

// ---------- menus ----------
function toggle(id, on) { $(id).classList.toggle('hidden', !on); }
function buildColors() { const box = $('colors'); box.textContent = ''; COLORS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', ['Red', 'Blue', 'Yellow', 'Green', 'Purple', 'Pink', 'Teal', 'Cream'][i]); if (c === settings.color) b.classList.add('on'); b.onclick = () => { settings.color = c; store.set('color', c); sound.ui1('click', 0.4); buildColors(); }; box.appendChild(b); }); }
function initMenu() {
  $('name').value = settings.name; $('name').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 14) || 'Pilot'; store.set('name', settings.name); }); buildColors(); $('quality').value = Q;
  $('quality').addEventListener('change', e => { store.set('quality', e.target.value); if (!inGame) { const u = new URL(location.href); u.searchParams.delete('q'); location.href = u; } else setStatus('The new graphics setting applies next time you open the game.'); });
  for (const k of ['assist', 'autolock', 'invert', 'sound', 'music']) { $(k).checked = settings[k]; $(k).addEventListener('change', e => { settings[k] = e.target.checked; store.set(k, settings[k]); if (k === 'sound') { sound.enabled = settings[k]; sound.unlock(); } if (k === 'music') sound.music = settings[k]; }); }
  document.addEventListener('click', e => { if (e.target.closest('.btn, .chip, summary')) sound.ui1('click', 0.4); });
  const room = cleanCode(params.get('room')); if (room) { $('join-code').textContent = room; toggle('join-box', true); toggle('main-buttons', false); if (store.get('name', null)) setTimeout(() => startJoin(room), 300); } // returning pilots go straight in from the link; first-timers can set a name and tap Join
  $('code-form').addEventListener('submit', e => { e.preventDefault(); const c = cleanCode($('code-input').value); if (c.length === 5) startJoin(c); else setStatus('Room codes have 5 letters and numbers.'); }); $('code-input').addEventListener('input', e => { e.target.value = cleanCode(e.target.value).toUpperCase(); });
  $('btn-share').onclick = async () => { const url = inviteLink(); if (navigator.share) { try { await navigator.share({ title: 'Toy Aces', text: 'Join my Toy Aces dogfight! Room ' + net.code.toUpperCase(), url }); return; } catch (e) { if (e.name === 'AbortError') return; } } $('btn-copy').click(); };
  $('btn-host').onclick = () => startHost(); $('btn-solo').onclick = () => startSolo(); $('btn-join').onclick = () => startJoin(room); $('btn-resume').onclick = () => toggle('menu', false); $('btn-leave').onclick = () => { net.close(); location.href = location.pathname; };
  $('btn-menu').onclick = () => { document.exitPointerLock?.(); toggle('menu', true); toggle('resume-box', true); toggle('join-box', false); toggle('main-buttons', false); }; $('btn-board').onclick = () => toggle('board', $('board').classList.contains('hidden')); $('btn-view').onclick = () => { camMode ^= 1; };
  $('btn-fs').onclick = () => { if (canFullscreen()) goFullscreen(); else toggle('ios-tip', true); }; if (isTouch && !canFullscreen() && !isStandalone()) toggle('ios-hint', true); $('rocket-btn').addEventListener('pointerdown', e => { e.preventDefault(); fireRocket(); }); $('btn-invite').onclick = () => showInvite(); $('btn-addbot').onclick = () => addBot(); $('btn-rmbot').onclick = () => removeBot();
  $('btn-reset').onclick = () => { for (const p of planes.values()) p.kills = p.deaths = 0; if (mode === 'host') net.broadcast({ t: 'reset' }); updateBoard(); };
  $('btn-copy').onclick = async () => { const i = $('invite-link'); try { await navigator.clipboard.writeText(i.value); $('btn-copy').textContent = 'Copied'; } catch (e) { i.select(); $('btn-copy').textContent = 'Select and copy'; } setTimeout(() => $('btn-copy').textContent = 'Copy link', 2000); }; for (const b of document.querySelectorAll('.panel .close')) b.onclick = () => b.closest('.panel').classList.add('hidden');
}
function inviteLink() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', net.code); const sig = params.get('signal'); if (sig) u.searchParams.set('signal', sig); return u.toString(); }
function showInvite() { if (mode !== 'host' && mode !== 'client') { hud.center('Practice has no invite link.\nHost a match to play with friends.', 3); return; } $('invite-link').value = inviteLink(); $('invite-code').textContent = net.code.toUpperCase(); toggle('invite', true); }
function goFullscreen() { if (!isTouch) return; const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen; if (req && !document.fullscreenElement && !document.webkitFullscreenElement) { try { const pr = req.call(el, { navigationUI: 'hide' }); pr?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch?.(() => { }); } catch (e) { } } updateFsButton(); }
const canFullscreen = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen), isStandalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
function updateFsButton() { const on = !!(document.fullscreenElement || document.webkitFullscreenElement) || isStandalone(); $('btn-fs').classList.toggle('hidden', !isTouch || on); }
document.addEventListener('fullscreenchange', updateFsButton); document.addEventListener('webkitfullscreenchange', updateFsButton);
function checkRotate() { toggle('rotate', isTouch && inGame && innerHeight > innerWidth * 1.05); }
addEventListener('resize', () => checkRotate()); addEventListener('orientationchange', () => setTimeout(checkRotate, 200));
function enterGame(m) {
  goFullscreen(); mode = m; inGame = true; sound.unlock(); document.body.classList.add('playing'); checkRotate(); toggle('menu', false); toggle('hud', true); touch.put?.(); $('btn-invite').classList.toggle('hidden', m === 'solo');
  $('room-tag').textContent = m === 'solo' ? 'Practice' : 'Room ' + net.code.toUpperCase() + (m === 'host' ? ', you are hosting' : ''); respawn(me); updateBoard(); if (!isTouch) hud.center('Click to steer with the mouse', 3);
}
function makeMe(id) { me = addPlane(id, settings.name, settings.color); cockpit = new Cockpit(overlay); }
function busy(b, text) { for (const id of ['btn-host', 'btn-solo', 'btn-join', 'btn-join-code']) $(id).disabled = b; setStatus(text || ''); $('status').classList.toggle('busy', b); }
async function startSolo(bots = 3) { if (mode) return; makeMe('me'); enterGame('solo'); for (let i = 0; i < bots; i++) addBot(); }
async function startHost() { busy(true, 'Opening a room…'); try { const code = makeCode(); await net.host(code); makeMe(net.myId); enterGame('host'); showInvite(); busy(false); } catch (e) { busy(false, e.message + (/claude|usercontent/.test(location.hostname) ? ' Online play does not work in this preview, but flying against bots does.' : '')); net.close(); } }
async function startJoin(code) {
  code = cleanCode(code); if (!code || mode) return; busy(true, 'Connecting to room ' + code.toUpperCase() + '…'); net.on('progress', t => setStatus(t));
  for (let attempt = 0; attempt < 2; attempt++) {
    try { await net.join(code); makeMe(net.myId); enterGame('client'); net.send('host', { t: 'hello', name: settings.name, color: settings.color }); busy(false); try { history.replaceState(null, '', inviteLink()); } catch (e) { } return; }
    catch (e) { net.close(); if (attempt === 0 && !/No match is running/.test(e.message)) { setStatus('Trying again…'); await new Promise(r => setTimeout(r, 800)); continue; } busy(false, e.message); toggle('join-box', false); toggle('main-buttons', true); $('code-input').value = code.toUpperCase(); return; }
  }
}

// a small handle for automated tests
window.__toyaces = { world, planes, camera, R, fx, props, nav, sound, hud, net, lock, rockets, input, keys, settings, pickups, step, render, startHost, startJoin, startSolo, addBot, killPlane, botRocket, fireRocket, onMyKill, applyDamage, get me() { return me; }, get mode() { return mode; }, get now() { return now; }, set myRockets(v) { myRockets = v; }, get myRockets() { return myRockets; }, set camMode(v) { camMode = v; }, summary: () => [...planes.values()].map(p => ({ id: p.id, name: p.name, alive: p.alive, hp: Math.round(p.hp), k: p.kills, d: p.deaths, pos: p.pos.toArray().map(v => +v.toFixed(2)), room: world.roomAt(p.pos).name })) };

initMenu(); addEventListener('pagehide', () => net.close());
frame(true); tune(); last = performance.now(); $('loading').classList.add('gone'); setTimeout(() => $('loading').remove(), 800); toggle('menu', true); requestAnimationFrame(loop);
