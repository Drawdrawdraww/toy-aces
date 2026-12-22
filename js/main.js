// Toy Aces: game loop, controls, camera, HUD, bots and multiplayer glue.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildWorld, S } from './world.js?v=9';
import { Cockpit } from './cockpit.js?v=9';
import { Plane, COLORS, PLANE_RADIUS, K } from './plane.js?v=9';
import { FX } from './fx.js?v=9';
import { Net, makeCode, cleanCode } from './net.js?v=9';
import { setAniso } from './textures.js?v=9';
import { Sound } from './sound.js?v=9';

const $ = id => document.getElementById(id);
// a phone or tablet: touch is the main input and there's no mouse or trackpad
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
if (isTouch) document.body.classList.add('touch');

// ---------- settings ----------
const store = { get(k, d) { try { const v = localStorage.getItem('toyaces.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('toyaces.' + k, JSON.stringify(v)); } catch (e) { } } };
const params = new URLSearchParams(location.search);
const settings = {
  name: store.get('name', 'Pilot ' + Math.floor(Math.random() * 90 + 10)),
  color: store.get('color', COLORS[Math.floor(Math.random() * COLORS.length)]),
  quality: params.get('q') || store.get('quality', isTouch ? 'medium' : 'high'),
  assist: store.get('assist', true), autolock: store.get('autolock', true), invert: store.get('invert', false), sound: store.get('sound', true),
};
const Q = settings.quality;

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q === 'low', powerPreference: 'high-performance' });
const maxPR = Q === 'high' ? 2 : Q === 'medium' ? 1.5 : 1;
let pixelRatio = Math.min(window.devicePixelRatio || 1, maxPR);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = Q === 'low' ? 1.1 : 1.25;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = Q !== 'low'; renderer.shadowMap.type = Q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
setAniso(Math.min(renderer.capabilities.getMaxAnisotropy(), Q === 'high' ? 16 : 4));

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#cfdcea', 30, 95);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.02, 320);
camera.position.set(5, 2.5, 4);

$('load-msg').textContent = 'Building the house…';
await new Promise(r => setTimeout(r, 30));
const world = buildWorld(scene, Q);
const ROOM = world.room;
// the cockpit is drawn in its own pass on top, so it never pokes into walls
const overlay = new THREE.Scene();
overlay.add(new THREE.HemisphereLight('#fff4e4', '#8a6a4a', 1.2));
{ const d = new THREE.DirectionalLight('#ffe1b5', 2.2); d.position.copy(world.sunDir).multiplyScalar(10); overlay.add(d); }
let cockpit = null;
const fx = new FX(scene, Q);

// environment reflections captured from the room itself
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.position.set(0, -1.6 * S, 0); scene.updateMatrixWorld(true);
  const env = pmrem.fromScene(scene, 0.02, 0.05, 120);
  scene.position.set(0, 0, 0); scene.updateMatrixWorld(true);
  overlay.environment = env.texture; overlay.environmentIntensity = 0.7;
  scene.environment = env.texture; scene.environmentIntensity = Q === 'low' ? 0.9 : 0.85;
  pmrem.dispose();
}

// ---------- post-processing ----------
let composer = null, bloom = null;
if (Q !== 'low') {
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: Q === 'high' ? 4 : 2 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  { const op = new RenderPass(overlay, camera); op.clear = false; op.clearDepth = true; composer.addPass(op); }
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), Q === 'high' ? 0.4 : 0.3, 0.55, 1.1);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float hurt; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))+time)*43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv-0.5; float v = smoothstep(0.85, 0.25, length(d*vec2(1.1,1.)));
        c.rgb *= mix(0.72, 1.0, v); c.rgb += (h(vUv*vec2(913.,577.))-0.5)*0.025;
        c.rgb = mix(c.rgb, vec3(0.9,0.12,0.08), hurt*(1.-v)*0.8); gl_FragColor = c; }`
  }));
  composer.passes[composer.passes.length - 1].renderToScreen = true;
}
const gradePass = composer ? composer.passes[composer.passes.length - 1] : null;

function onResize() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) { composer.setPixelRatio(pixelRatio); composer.setSize(innerWidth, innerHeight); }
}
addEventListener('resize', onResize);

// ---------- game state ----------
const sound = new Sound(); sound.enabled = settings.sound;
const net = new Net();
const planes = new Map(); // id -> Plane
let me = null, mode = null; // 'solo' | 'host' | 'client'
let camMode = 0, now = 0, inGame = false, hurt = 0;
const BULLET_SPEED = 10, DMG = 7, FIRE_INTERVAL = 0.085, HIT_R = 0.1;
const BOT_NAMES = ['Biscuit', 'Pickles', 'Noodle', 'Waffles', 'Sprout', 'Toffee', 'Pepper'];
let botCount = 0;

function addPlane(id, name, color, { bot = false, owner = null } = {}) {
  let p = planes.get(id);
  if (p) { p.name = name; return p; }
  p = new Plane(id, name, color, Q); p.bot = bot; p.owner = owner; scene.add(p.mesh); planes.set(id, p);
  return p;
}
function removePlane(id) { const p = planes.get(id); if (!p) return; scene.remove(p.mesh); planes.delete(id); }
const ownsPlane = p => p === me || (p.bot && (mode === 'host' || mode === 'solo'));

function spawnPoint(p) {
  let best = world.spawns[0], bestD = -1;
  for (const s of world.spawns) {
    let d = 99; for (const o of planes.values()) if (o !== p && o.alive) d = Math.min(d, o.pos.distanceTo(s));
    d += Math.random() * 1.5; if (d > bestD) { bestD = d; best = s; }
  }
  return best;
}
function respawn(p) { p.spawn(spawnPoint(p), world.center); }

// ---------- controls ----------
const keys = new Set();
const input = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, fire: false };
const mouse = { x: 0, y: 0, locked: false, down: false };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  if (e.code === 'KeyC' && inGame) camMode = (camMode + 1) % 2;
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && inGame && !e.repeat) fireRocket();
  if (e.code === 'Tab' && inGame) { e.preventDefault(); toggle('board', true); }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') toggle('board', false); });
addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => { if (inGame && !isTouch && !mouse.locked) canvas.requestPointerLock?.()?.catch?.(() => { }); sound.unlock(); });
document.addEventListener('pointerlockchange', () => { mouse.locked = document.pointerLockElement === canvas; mouse.x = mouse.y = 0; });
document.addEventListener('mousemove', e => { if (!mouse.locked) return; mouse.x = THREE.MathUtils.clamp(mouse.x + e.movementX / 450, -1, 1); mouse.y = THREE.MathUtils.clamp(mouse.y + e.movementY / 450, -1, 1); });
// mouse wheel: scroll up for more throttle, down for less
addEventListener('wheel', e => {
  if (!inGame || !me || !me.alive || e.target.closest?.('.panel, .screen')) return;
  e.preventDefault();
  const step = THREE.MathUtils.clamp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.0012), -0.08, 0.08);
  me.throttle = THREE.MathUtils.clamp(me.throttle + step, 0, 1); throttleFlash = 1;
}, { passive: false });
let throttleFlash = 0;
document.addEventListener('mousedown', e => { if (mouse.locked && e.button === 0) mouse.down = true; });
document.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });

// touch: stick, throttle, fire
const touch = { sx: 0, sy: 0, stickId: null, fire: false, thr: 0.6 };
if (isTouch) {
  $('touch').classList.remove('hidden');
  const stick = $('stick'), knob = $('knob');
  const setStick = (t) => { const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (t.clientX - cx) / (r.width / 2), dy = (t.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } touch.sx = dx; touch.sy = dy; knob.style.transform = `translate(${dx * 48}px,${dy * 48}px)`; };
  stick.addEventListener('pointerdown', e => { touch.stickId = e.pointerId; stick.setPointerCapture(e.pointerId); setStick(e); sound.unlock(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === touch.stickId) setStick(e); });
  const endStick = e => { if (e.pointerId !== touch.stickId) return; touch.stickId = null; touch.sx = touch.sy = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
  const fire = $('fire');
  fire.addEventListener('pointerdown', e => { touch.fire = true; fire.classList.add('on'); fire.setPointerCapture(e.pointerId); sound.unlock(); });
  const endFire = () => { touch.fire = false; fire.classList.remove('on'); };
  fire.addEventListener('pointerup', endFire); fire.addEventListener('pointercancel', endFire);
  const tz = $('throttle-zone'), tk = $('throttle-knob');
  const setThr = e => { const r = tz.getBoundingClientRect(); touch.thr = THREE.MathUtils.clamp(1 - (e.clientY - r.top - 22) / (r.height - 44), 0, 1); tk.style.top = (4 + (1 - touch.thr) * (r.height - 52)) + 'px'; };
  tz.addEventListener('pointerdown', e => { tz.setPointerCapture(e.pointerId); setThr(e); });
  tz.addEventListener('pointermove', e => { if (e.buttons || e.pressure) setThr(e); });
  requestAnimationFrame(() => { const r = tz.getBoundingClientRect(); tk.style.top = (4 + (1 - touch.thr) * (r.height - 52)) + 'px'; });
}

function readInput(dt) {
  const k = c => keys.has(c) ? 1 : 0;
  const inv = settings.invert ? -1 : 1;
  // airplane style by default: push forward (W / up) to dive
  let pitch = (k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp')) * inv;
  let roll = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
  let yaw = k('KeyE') - k('KeyQ');
  if (mouse.locked) {
    pitch += -mouse.y * inv; roll += mouse.x * 1.2;
    const rc = Math.exp(-2.2 * dt); mouse.x *= rc; mouse.y *= rc; // stick drifts back to centre
  }
  if (isTouch) { const ex = v => v * Math.abs(v) * 0.75 + v * 0.25; pitch += ex(touch.sy) * inv; roll += ex(touch.sx); }
  // ease keys and stick in, so a tap never jerks the plane
  const ease = 1 - Math.exp(-6 * dt);
  input.pitch += (THREE.MathUtils.clamp(pitch, -1, 1) * 0.85 - input.pitch) * ease; input.roll += (THREE.MathUtils.clamp(roll, -1, 1) - input.roll) * ease; input.yaw += (yaw - input.yaw) * ease;
  input.throttleDelta = k('KeyR') - k('KeyF');
  input.fire = keys.has('Space') || mouse.down || touch.fire;
  const out = { pitch: input.pitch, roll: input.roll, yaw: input.yaw, assist: settings.assist };
  if (isTouch && !keys.size) out.throttle = touch.thr; else out.throttleDelta = input.throttleDelta;
  return out;
}

// ---------- bots ----------
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _iq = new THREE.Quaternion();
function lineClear(a, b) { for (let i = 1; i < 8; i++) { _c.lerpVectors(a, b, i / 8); if (world.collide(_c, 0.02)) return false; } return true; }
function avoidDir(p, fwd, desired) {
  const probe = (dir) => { let free = 0; for (const d of [0.3, 0.6, 1.0, 1.5]) { _b.copy(p.pos).addScaledVector(dir, d); if (world.collide(_b, 0.15)) break; free = d; } return free; };
  const ahead = probe(fwd);
  if (ahead >= 1.5) return null;
  const up = new THREE.Vector3(0, 1, 0); let bestDir = null, bestScore = -1e9;
  for (const [yr, pu] of [[0, 0], [0.7, 0], [-0.7, 0], [1.3, 0], [-1.3, 0], [0, 0.6], [0, -0.5], [0.7, 0.4], [-0.7, 0.4]]) {
    const dir = fwd.clone().applyAxisAngle(up, -yr).addScaledVector(up, pu).normalize();
    const sc = probe(dir) * 2 + dir.dot(desired) * 0.6 - Math.abs(yr) * 0.05;
    if (sc > bestScore) { bestScore = sc; bestDir = dir; }
  }
  return { dir: bestDir, danger: 1 - ahead / 1.5 };
}
function steerTo(p, desired) {
  const local = desired.clone().applyQuaternion(_iq.copy(p.quat).invert());
  return { roll: THREE.MathUtils.clamp(local.x * 3, -1, 1), pitch: THREE.MathUtils.clamp(local.y * 3.5, -1, 1), behind: local.z > 0.2, lx: local.x };
}
function botThink(p, dt) {
  p.ai = p.ai || { t: 0, target: null, wander: new THREE.Vector3((Math.random() * 10 - 5) * S, 2.2 * S, (Math.random() * 6 - 3) * S) };
  const ai = p.ai; ai.t -= dt;
  if (ai.t <= 0) {
    ai.t = 0.5 + Math.random() * 0.5;
    let best = null, bd = 1e9;
    for (const o of planes.values()) if (o !== p && o.alive && !(o.inv > 0)) { const d = o.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = o; } }
    ai.target = best;
    if (Math.random() < 0.3) ai.wander.set((Math.random() * 10 - 5) * S, (1.2 + Math.random() * 1.6) * S, (Math.random() * 6 - 3) * S);
  }
  const fwd = p.forward(new THREE.Vector3());
  const desired = new THREE.Vector3();
  const t = ai.target && ai.target.alive ? ai.target : null;
  let dist = 99;
  if (t) { dist = t.pos.distanceTo(p.pos); _a.copy(t.pos).addScaledVector(t.vel, dist / BULLET_SPEED); _a.y = THREE.MathUtils.clamp(_a.y, 0.9, ROOM.h - 1.4); desired.subVectors(_a, p.pos).normalize(); }
  else desired.subVectors(ai.wander, p.pos).normalize();
  let danger = 0;
  const av = avoidDir(p, fwd, desired);
  if (av) { danger = av.danger; desired.copy(av.dir); }
  if (p.pos.y < 0.9) desired.y += (0.9 - p.pos.y) * 3; if (p.pos.y > ROOM.h - 1.3) desired.y -= (p.pos.y - (ROOM.h - 1.3)) * 3;
  if (fwd.y < -0.5 && p.pos.y < 1.6) desired.y += 1.5;
  desired.normalize();
  const st = steerTo(p, desired);
  let roll = st.roll, pitch = st.pitch;
  if (st.behind && danger === 0) { roll = Math.sign(st.lx || 1); pitch = 0.7; }
  const skill = p.skill ?? 0.8;
  const throttle = danger > 0.4 ? 0.25 : t && dist > 3 ? 1 : 0.6;
  const aim = fwd.angleTo(_b.subVectors(t ? _a : ai.wander, p.pos));
  const fire = !!t && dist < 6 && aim < 0.4 && lineClear(p.pos, t.pos);
  // break hard when a rocket is chasing it, or an enemy sits on its tail
  const chaser = rockets.find(r => !r.dead && !r.lost && r.target === p.id);
  let tail = null; for (const o of planes.values()) if (o !== p && o.alive && o.pos.distanceTo(p.pos) < 3.5 && fwd.dot(_c.subVectors(o.pos, p.pos).normalize()) < -0.6) { tail = o; break; }
  if (!danger && (chaser || (tail && !fire))) { ai.breakDir = ai.breakDir || (Math.random() < 0.5 ? -1 : 1); roll = ai.breakDir; pitch = 0.9; } else ai.breakDir = 0;
  // rockets: one every so often when locked on (plus streak rockets), aimed like a player's
  p.rocketCd = (p.rocketCd ?? 15) - dt;
  if (t && p.rocketCd <= 0 && (p.botRockets || 0) > 0 && dist < 7 && aim < 0.3 && lineClear(p.pos, t.pos)) { p.rocketCd = 22 + Math.random() * 10; botRocket(p, t); }
  if (p.rocketCd <= 0 && !(p.botRockets > 0)) { p.botRockets = 1; p.rocketCd = 4; }
  return { pitch: danger ? pitch : pitch * skill, roll, yaw: 0, throttle, assist: true, fire };
}
function addBot() {
  botCount++; const id = 'bot-' + botCount + '-' + Math.floor(Math.random() * 1e4);
  const used = new Set([...planes.values()].map(p => p.color));
  const color = COLORS.find(c => !used.has(c)) || COLORS[botCount % COLORS.length];
  const p = addPlane(id, 'Bot ' + BOT_NAMES[(botCount - 1) % BOT_NAMES.length], color, { bot: true });
  p.skill = 0.92 + Math.random() * 0.08; p.rocketCd = 10 + Math.random() * 8; p.botRockets = 1;
  respawn(p);
  if (mode === 'host') net.broadcast({ t: 'join', id, name: p.name, color, bot: 1 });
  updateBoard();
}
function removeBot() {
  const b = [...planes.values()].reverse().find(p => p.bot); if (!b) return;
  removePlane(b.id); if (mode === 'host') net.broadcast({ t: 'leave', id: b.id }); updateBoard();
}

// ---------- touching walls and furniture ----------
// With flight assist the plane bounces off and loses some hull; without it, it crashes.
const _m4 = new THREE.Matrix4(), _wup = new THREE.Vector3(0, 1, 0);
function touchWorld(p, prev, forgiving) {
  const c = world.contact(p.pos, PLANE_RADIUS * 0.8);
  if (!c) return;
  if (DEBUG) console.log('touch', p.name, c.type, p.pos.toArray().map(v => v.toFixed(2)).join(','));
  const by = now - p.lastHitTime < 5 ? p.lastHitBy : null;
  if (!forgiving) { killPlane(p, by); return; }
  const f = p.forward(new THREE.Vector3());
  f.reflect(c.n); if (c.n.y === 0) f.y *= 0.4; f.normalize();
  if (Math.abs(f.y) > 0.9) { f.y *= 0.5; f.normalize(); }
  p.pos.copy(prev).addScaledVector(c.n, 0.015);
  if (world.collide(p.pos, PLANE_RADIUS * 0.8)) p.pos.addScaledVector(c.n, 0.05);
  p.quat.setFromRotationMatrix(_m4.lookAt(p.pos, _a.copy(p.pos).add(f), _wup));
  p.ang.set(0, 0, 0); p.speed = Math.max(p.speed * 0.6, 0.9 * K);
  fx.sparks(p.pos, 5);
  if (p === me) { hurt = Math.max(hurt, 0.6); sound.hurt(); }
  if (p.inv > 0) return;
  p.hp -= c.type === 'fan' ? 25 : 8;
  if (p.hp <= 0) killPlane(p, by);
}

// ---------- combat ----------
const _seg = new THREE.Vector3(), _toP = new THREE.Vector3();
function segDist(a, b, p) { _seg.subVectors(b, a); const l2 = _seg.lengthSq(); let t = l2 ? _toP.subVectors(p, a).dot(_seg) / l2 : 0; t = THREE.MathUtils.clamp(t, 0, 1); return _toP.copy(a).addScaledVector(_seg, t).distanceTo(p); }
function hitTest(tr, from, to) {
  for (const p of planes.values()) {
    if (p.id === tr.owner || !p.alive || p.inv > 0) continue;
    if (segDist(from, to, p.pos) < HIT_R) {
      fx.sparks(to, 7);
      if (tr.owner === me?.id) { hitMark(); sound.hit(); }
      registerHit(p.id, tr.owner, tr.dmg);
      return true;
    }
  }
  return false;
}
function registerHit(targetId, fromId, dmg) {
  const p = planes.get(targetId); if (!p) return;
  if (ownsPlane(p)) applyDamage(p, dmg, fromId);
  else if (mode === 'client') net.send('host', { t: 'hit', to: targetId, dmg, from: fromId });
  else if (mode === 'host') net.send(targetId, { t: 'hit', to: targetId, dmg, from: fromId });
}
function applyDamage(p, dmg, from) {
  if (!p.alive || p.inv > 0) return;
  p.hp -= dmg; p.lastHitBy = from; p.lastHitTime = now;
  if (p === me) { hurt = 1; sound.hurt(); }
  if (p.hp <= 0) killPlane(p, from);
}
function killPlane(p, by) {
  if (!p.alive) return;
  p.alive = false; p.hp = 0; p.respawnAt = now + 3.2;
  fx.explode(p.pos, p.color); sound.boom(p.pos.distanceTo(camera.position));
  if (p === me) { mouse.down = false; onMyDeath(); }
  const msg = { t: 'dead', id: p.id, by: by || null, at: [p.pos.x, p.pos.y, p.pos.z] };
  if (mode === 'client') net.send('host', msg); else onDeath(msg);
}
function onDeath(msg) { // host or solo: scores
  const v = planes.get(msg.id), k = msg.by && planes.get(msg.by);
  if (v) v.deaths++; if (k && k !== v) { k.kills++; if (k === me) onMyKill(); if (k.bot) { k.botStreak = (k.botStreak || 0) + 1; if (k.botStreak >= 3) k.botRockets = Math.min(MAX_ROCKETS, (k.botRockets || 0) + 1); } }
  if (v && v.bot) v.botStreak = 0;
  feed(msg);
  if (mode === 'host') { net.broadcast(msg); net.broadcast({ t: 'scores', s: scoreTable() }); }
  updateBoard();
}
function scoreTable() { const s = {}; for (const p of planes.values()) s[p.id] = [p.kills, p.deaths]; return s; }

// Direction to fire so bullets meet a moving target, or null if it's outside the guns' swivel.
const GUN_SWIVEL = 0.45; // radians the guns can turn toward a locked target
function leadDir(p, muzzle, t) {
  const rel = new THREE.Vector3(), dv = new THREE.Vector3().subVectors(t.vel, p.vel);
  let tof = t.pos.distanceTo(muzzle) / BULLET_SPEED;
  for (let i = 0; i < 3; i++) { rel.subVectors(t.pos, muzzle).addScaledVector(dv, tof); tof = rel.length() / BULLET_SPEED; }
  rel.normalize();
  return p.forward(new THREE.Vector3()).angleTo(rel) <= GUN_SWIVEL ? rel : null;
}
function fireGuns(p, dt, wantFire, local, target = null) {
  p.fireCd -= dt; p.firing = !!wantFire && p.alive;
  if (!p.firing) p.aimDir = null;
  if (!p.firing || p.fireCd > 0) return;
  p.fireCd = FIRE_INTERVAL; p.gunSide ^= 1;
  const muzzle = p.gunMuzzle(p.gunSide, new THREE.Vector3());
  const dir = (target && target.alive && leadDir(p, muzzle, target)) || p.forward(new THREE.Vector3());
  p.aimDir = target ? dir.clone() : null;
  const v = dir.clone().multiplyScalar(BULLET_SPEED).add(p.vel);
  // a little spread
  v.x += (Math.random() - 0.5) * 0.15; v.y += (Math.random() - 0.5) * 0.15; v.z += (Math.random() - 0.5) * 0.15;
  fx.tracer(muzzle, v, p.id, local, DMG); fx.muzzle(muzzle);
  const d = p.pos.distanceTo(camera.position);
  if (d < 6) sound.gun(p === me ? 1 : Math.max(0.1, 1 - d / 6) * 0.6);
}

// ---------- rockets ----------
// Earned with 3 kills in a row (then one more per extra kill, up to 3), lost when you go down.
// A locked rocket flies straight for a moment, then chases its target. It turns slower than a plane,
// loses you if you get more than about 35 degrees off its nose, and loses you behind furniture.
const ROCKET_SPEED = 2.5, ROCKET_TURN = 0.6, ROCKET_LIFE = 6, ROCKET_DMG = 65, MAX_ROCKETS = 3, ROCKET_ARM = 0.6, ROCKET_SIGHT = 0.6;
const rockets = [];
let streak = 0, myRockets = 0, warnT = 0, rocketSeq = 0;
const rocketGeo = (() => { const g = new THREE.CylinderGeometry(0.007, 0.007, 0.06, 10); g.rotateX(Math.PI / 2); return g; })();
const noseGeo = (() => { const g = new THREE.ConeGeometry(0.007, 0.02, 10); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.04); return g; })();
const finGeo = new THREE.BoxGeometry(0.03, 0.002, 0.014);
const rocketMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.35 }), rocketRed = new THREE.MeshStandardMaterial({ color: '#d8261b', roughness: 0.4 });
function rocketMesh() {
  const g = new THREE.Group(); g.add(new THREE.Mesh(rocketGeo, rocketMat)); g.add(new THREE.Mesh(noseGeo, rocketRed));
  for (const r of [0, Math.PI / 2]) { const f = new THREE.Mesh(finGeo, rocketRed); f.rotation.z = r; f.position.z = 0.025; g.add(f); }
  g.traverse(o => { o.castShadow = Q !== 'low'; }); scene.add(g); return g;
}
function spawnRocket(id, owner, target, pos, dir, local) {
  const r = { id, owner, target, pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(ROCKET_SPEED), life: ROCKET_LIFE, age: 0, local, lost: !target, mesh: rocketMesh(), puffT: 0, losT: 0 };
  r.mesh.position.copy(r.pos); rockets.push(r); return r;
}
function botRocket(p, t) {
  p.botRockets = Math.max(0, (p.botRockets || 0) - 1);
  const id = p.id + ':' + (++rocketSeq), pos = p.gunMuzzle(rocketSeq % 2, new THREE.Vector3()), dir = p.forward(new THREE.Vector3());
  spawnRocket(id, p.id, t.id, pos, dir, true);
  const d = pos.distanceTo(camera.position); if (d < 8) sound.rocket(Math.max(0.2, 1 - d / 8));
  if (mode === 'host') net.broadcast({ t: 'rk', id, o: p.id, tg: t.id, p: pos.toArray(), d: dir.toArray() });
}
function fireRocket() {
  if (!me || !me.alive) return;
  if (myRockets <= 0) { centerMsg(streak > 0 ? `${3 - Math.min(streak, 3)} more kill${3 - streak === 1 ? '' : 's'} in a row for rockets` : 'Get 3 kills in a row to earn rockets', 1.6); return; }
  const t = lock.id && planes.get(lock.id);
  if (!t) { centerMsg('Lock on to a plane first', 1.4); return; }
  myRockets--;
  const id = me.id + ':' + (++rocketSeq), pos = me.gunMuzzle(rocketSeq % 2, new THREE.Vector3()).addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(me.quat), 0.02);
  const dir = me.forward(new THREE.Vector3());
  spawnRocket(id, me.id, t.id, pos, dir, true); sound.rocket();
  const msg = { t: 'rk', id, o: me.id, tg: t.id, p: pos.toArray(), d: dir.toArray() };
  if (mode === 'client') net.send('host', msg); else if (mode === 'host') net.broadcast(msg);
}
function blast(pos) {
  fx.explode(pos, '#5a5550'); sound.boom(pos.distanceTo(camera.position) * 0.8);
}
function endRocket(r, pos, notify) {
  r.dead = true; scene.remove(r.mesh); blast(pos || r.pos);
  if (notify && r.local) { const msg = { t: 'rkx', id: r.id, p: (pos || r.pos).toArray() }; if (mode === 'client') net.send('host', msg); else if (mode === 'host') net.broadcast(msg); }
}
const _rd = new THREE.Vector3(), _rq = new THREE.Quaternion();
function updateRockets(dt) {
  let incoming = null;
  for (const r of rockets) {
    if (r.dead) continue;
    r.life -= dt; r.age += dt; if (r.life <= 0) { endRocket(r, null, true); continue; }
    const t = !r.lost && planes.get(r.target);
    if (t && t.alive) {
      const dist = t.pos.distanceTo(r.pos);
      _rd.copy(t.pos).addScaledVector(t.vel, Math.min(dist / ROCKET_SPEED, 0.15)).sub(r.pos).normalize();
      const cur = r.vel.clone().normalize(), ang = cur.angleTo(_rd);
      // furniture between the rocket and its target breaks the lock
      r.losT -= dt; if (r.losT <= 0) { r.losT = 0.15; if (!lineClear(r.pos, t.pos)) r.lost = true; }
      if (r.age > ROCKET_ARM && ang > ROCKET_SIGHT) r.lost = true; // you got out of its sight: it flies on blind
      // turning across its path (about 70 degrees off its heading) also shakes it off
      if (r.age > ROCKET_ARM && dist > 0.35 && t.vel.lengthSq() > 0.01 && cur.angleTo(_c.copy(t.vel).normalize()) > 1.2) r.lost = true;
      else if (r.age > ROCKET_ARM && !r.lost) { const k = Math.min(1, ROCKET_TURN * dt / Math.max(ang, 1e-4)); _rq.setFromUnitVectors(cur, _rd); _rq.slerp(new THREE.Quaternion(), 1 - k); r.vel.applyQuaternion(_rq).setLength(ROCKET_SPEED); }
      if (t === me && !r.lost) { if (incoming === null || dist < incoming.d) incoming = { d: dist, pos: r.pos }; }
    } else r.lost = true;
    const prev = r.pos.clone(); r.pos.addScaledVector(r.vel, dt);
    r.mesh.position.copy(r.pos); r.mesh.lookAt(_rd.copy(r.pos).add(r.vel));
    r.puffT -= dt; if (r.puffT <= 0) { r.puffT = 0.025; fx.sprite('fire', r.pos, new THREE.Vector3(), 0.02, 0.08, 1, '#ffb050'); fx.puff(prev, false); }
    // hits: any plane but the shooter
    let hitPlane = null;
    for (const p of planes.values()) if (p.id !== r.owner && p.alive && !(p.inv > 0) && segDist(prev, r.pos, p.pos) < 0.12) { hitPlane = p; break; }
    if (hitPlane) {
      if (r.local) { registerHit(hitPlane.id, r.owner, ROCKET_DMG); if (r.owner === me?.id) { hitMark(); sound.hit(); } }
      endRocket(r, r.pos, true); continue;
    }
    if (world.collide(r.pos, 0.01)) endRocket(r, r.pos, true);
  }
  for (let i = rockets.length - 1; i >= 0; i--) if (rockets[i].dead) rockets.splice(i, 1);
  // warn the pilot a rocket is chasing them, and show where it's coming from
  const w = $('warn'), arr = $('rocket-arrow');
  if (incoming !== null && me.alive) {
    w.textContent = incoming.d < 2.5 ? 'Rocket close! Turn hard now, or duck behind furniture' : 'Rocket on your tail! Turn hard to shake it off';
    w.classList.remove('hidden');
    warnT -= dt; if (warnT <= 0) { warnT = THREE.MathUtils.clamp(incoming.d / 10, 0.1, 0.45); sound.warn(); }
    _sc.copy(incoming.pos).project(camera);
    let ax = _sc.x, ay = _sc.y; if (_sc.z > 1) { ax = -ax; ay = -ay; }
    const onScreen = _sc.z <= 1 && Math.abs(_sc.x) < 0.9 && Math.abs(_sc.y) < 0.9;
    const W = innerWidth, H = innerHeight;
    if (onScreen) { arr.style.left = ((_sc.x * 0.5 + 0.5) * W - 14) + 'px'; arr.style.top = ((-_sc.y * 0.5 + 0.5) * H - 14) + 'px'; arr.className = 'onscreen'; arr.style.transform = ''; }
    else { const a = Math.atan2(ay, ax), rr = Math.min(W, H) * 0.38; arr.style.left = (W / 2 + Math.cos(a) * rr - 14) + 'px'; arr.style.top = (H / 2 - Math.sin(a) * rr - 14) + 'px'; arr.className = ''; arr.style.transform = `rotate(${Math.PI / 2 - a}rad)`; }
  } else { w.classList.add('hidden'); arr.className = 'hidden'; }
  return incoming !== null;
}
function onMyKill() {
  streak++;
  if (streak === 3) { myRockets = Math.min(MAX_ROCKETS, myRockets + 2); centerMsg('3 kills in a row!\nRockets ready: press Shift' + (isTouch ? ' or tap Rocket' : ''), 3); sound.lockTone(); }
  else if (streak > 3) { myRockets = Math.min(MAX_ROCKETS, myRockets + 1); centerMsg(`${streak} kills in a row! +1 rocket`, 2); }
}
function onMyDeath() { streak = 0; myRockets = 0; }

// ---------- auto lock-on ----------
// A plane that stays inside the lock circle and in range for a moment gets locked.
// While locked, the guns swivel toward where it will be.
const LOCK_RANGE = 6, LOCK_TIME = 0.35;
const lock = { id: null, cand: null, t: 0 };
const _sc = new THREE.Vector3();
function lockRadius() { return Math.min(innerWidth, innerHeight) * 0.2; }
function reticleScreen() { _sc.copy(me.pos).addScaledVector(me.forward(new THREE.Vector3()), 4).project(camera); return [(_sc.x * 0.5 + 0.5) * innerWidth, (-_sc.y * 0.5 + 0.5) * innerHeight]; }
function screenDist(p, cx, cy) {
  _sc.copy(p.pos).project(camera); if (_sc.z > 1) return Infinity;
  return Math.hypot((_sc.x * 0.5 + 0.5) * innerWidth - cx, (-_sc.y * 0.5 + 0.5) * innerHeight - cy);
}
function updateLock(dt) {
  if (!settings.autolock || !me.alive) { lock.id = lock.cand = null; lock.t = 0; return; }
  const [cx, cy] = reticleScreen(), R = lockRadius();
  const valid = (p, rScale, rangeScale) => p && p.alive && !(p.inv > 0) && p !== me && p.pos.distanceTo(me.pos) < LOCK_RANGE * rangeScale && screenDist(p, cx, cy) < R * rScale && lineClear(me.pos, p.pos);
  if (lock.id && valid(planes.get(lock.id), 1.25, 1.15)) return; // keep the lock (with a little slack)
  if (lock.id) { lock.id = null; sound.unlockTone(); }
  let best = null, bd = Infinity;
  for (const p of planes.values()) if (valid(p, 1, 1)) { const d = screenDist(p, cx, cy); if (d < bd) { bd = d; best = p; } }
  if (!best) { lock.cand = null; lock.t = 0; return; }
  if (best.id !== lock.cand) { lock.cand = best.id; lock.t = 0; }
  lock.t += dt;
  if (lock.t >= LOCK_TIME) { lock.id = best.id; sound.lockTone(); }
}

// ---------- networking ----------
let sendT = 0, lastSnap = 0;
net.on('data', (from, m) => {
  if (!m || typeof m !== 'object') return;
  if (mode === 'host') {
    if (m.t === 'hello') {
      const name = String(m.name || 'Pilot').slice(0, 14), color = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : COLORS[1];
      const p = addPlane(from, name, color); p.alive = false; p.lastSeen = now;
      const players = {}; for (const q of planes.values()) players[q.id] = { name: q.name, color: q.color, bot: q.bot ? 1 : 0 };
      net.send(from, { t: 'welcome', you: from, players, scores: scoreTable(), code: net.code });
      net.broadcast({ t: 'join', id: from, name, color }, from);
      feed({ text: name + ' joined' }); updateBoard();
    } else if (m.t === 'st') {
      const p = planes.get(from); if (p) p.lastSeen = now; if (p && Array.isArray(m.d)) { const wasAlive = p.remoteAlive; p.pushRemote(m.d, now); p.alive = !!m.d[10]; if (wasAlive === false && p.alive) p.buf = [p.buf[p.buf.length - 1]]; }
    } else if (m.t === 'hit') {
      const target = planes.get(m.to); if (DEBUG) console.log('host got hit', m.to, m.dmg, target && target.alive, target && target.inv); if (!target) return;
      if (ownsPlane(target)) applyDamage(target, +m.dmg || 0, m.from);
      else net.send(m.to, { t: 'hit', to: m.to, dmg: +m.dmg || 0, from: m.from });
    } else if (m.t === 'rk' && m.o === from) { onRemoteRocket(m); net.broadcast(m, from);
    } else if (m.t === 'rkx' && String(m.id).startsWith(from + ':')) { onRemoteRocketEnd(m); net.broadcast(m, from);
    } else if (m.t === 'dead') {
      const p = planes.get(m.id); if (p && m.id === from) { fx.explode(p.pos, p.color); p.alive = false; onDeath({ t: 'dead', id: m.id, by: m.by }); sound.boom(p.pos.distanceTo(camera.position)); }
    }
  } else if (mode === 'client') {
    if (m.t === 'welcome') {
      for (const [id, info] of Object.entries(m.players)) if (id !== me.id) addPlane(id, info.name, info.color, { bot: !!info.bot });
      applyScores(m.scores);
    } else if (m.t === 'join') { if (m.id !== me.id) addPlane(m.id, m.name, m.color, { bot: !!m.bot }); if (!m.bot) feed({ text: m.name + ' joined' }); updateBoard(); }
    else if (m.t === 'leave') { const p = planes.get(m.id); if (p && !p.bot) feed({ text: p.name + ' left' }); removePlane(m.id); updateBoard(); }
    else if (m.t === 'snap') {
      lastSnap = now;
      for (const [id, s] of Object.entries(m.s)) { if (id === me.id) continue; const p = planes.get(id); if (p) { p.pushRemote(s, now); p.alive = !!s[10]; } }
    } else if (m.t === 'hit') { if (m.to === me.id) applyDamage(me, +m.dmg || 0, m.from); }
    else if (m.t === 'dead') { const p = planes.get(m.id); if (p && p !== me) { fx.explode(p.pos, p.color); p.alive = false; sound.boom(p.pos.distanceTo(camera.position)); } if (m.by === me.id && m.id !== me.id) onMyKill(); feed(m); }
    else if (m.t === 'rk') onRemoteRocket(m);
    else if (m.t === 'rkx') onRemoteRocketEnd(m);
    else if (m.t === 'scores') applyScores(m.s);
    else if (m.t === 'reset') { for (const p of planes.values()) p.kills = p.deaths = 0; updateBoard(); }
  }
});
net.on('leave', id => { if (mode !== 'host') return; const p = planes.get(id); if (p) feed({ text: p.name + ' left' }); removePlane(id); net.broadcast({ t: 'leave', id }); updateBoard(); });
net.on('hostgone', () => { if (mode !== 'client') return; centerMsg('The host left the match'); setTimeout(() => { location.href = location.pathname; }, 3500); });
net.on('error', msg => setStatus(msg));
function onRemoteRocket(m) {
  if (!Array.isArray(m.p) || !Array.isArray(m.d) || rockets.some(r => r.id === m.id)) return;
  spawnRocket(String(m.id), m.o, m.tg, new THREE.Vector3().fromArray(m.p), new THREE.Vector3().fromArray(m.d), false);
  const d = new THREE.Vector3().fromArray(m.p).distanceTo(camera.position); if (d < 8) sound.rocket(Math.max(0.2, 1 - d / 8));
}
function onRemoteRocketEnd(m) { const r = rockets.find(x => x.id === m.id); if (r && !r.dead && Array.isArray(m.p)) endRocket(r, new THREE.Vector3().fromArray(m.p), false); }
function applyScores(s) { for (const [id, [k, d]] of Object.entries(s || {})) { const p = planes.get(id); if (p) { p.kills = k; p.deaths = d; } } updateBoard(); }

function dropSilent() {
  if (mode === 'host') for (const p of [...planes.values()]) if (!p.bot && p !== me && p.lastSeen !== undefined && now - p.lastSeen > 8) { net.conns.get(p.id)?.close(); net.conns.delete(p.id); feed({ text: p.name + ' lost connection' }); removePlane(p.id); net.broadcast({ t: 'leave', id: p.id }); updateBoard(); }
  if (mode === 'client' && lastSnap && now - lastSnap > 10) { lastSnap = 0; net.emit('hostgone'); }
}
function netTick(dt) {
  dropSilent();
  sendT -= dt; if (sendT > 0) return; sendT = 1 / 20;
  if (mode === 'client') net.send('host', { t: 'st', d: me.packState() });
  else if (mode === 'host' && net.conns.size) {
    const s = {}; for (const p of planes.values()) s[p.id] = ownsPlane(p) ? p.packState() : (p.buf.length ? p.buf[p.buf.length - 1].s : p.packState());
    net.broadcast({ t: 'snap', s });
  }
}

// ---------- camera ----------
const _cq = new THREE.Quaternion(), _cx = new THREE.Vector3(1, 0, 0);
const camPos = new THREE.Vector3(5, 2.5, 4), camLook = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
let menuAngle = 0;
const DEBUG = params.has('debug');
const debugCam = params.get('cam') ? params.get('cam').split(',').map(Number) : null;
function updateCamera(dt) {
  if (!inGame || !me) {
    menuAngle += dt * 0.06;
    if (debugCam) { camera.position.set(debugCam[0], debugCam[1], debugCam[2]); camera.up.set(0, 1, 0); camera.lookAt(debugCam[3], debugCam[4], debugCam[5]); camera.fov = 70; camera.updateProjectionMatrix(); return; }
    camera.position.set((Math.cos(menuAngle) * 4.5 + 1) * S, (2.1 + Math.sin(menuAngle * 1.7) * 0.3) * S, Math.sin(menuAngle) * 2.8 * S);
    camera.up.set(0, 1, 0); camera.lookAt(-0.5 * S, 1.1 * S, -1.5 * S); camera.fov = 65; camera.updateProjectionMatrix(); return;
  }
  const f = me.forward(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(me.quat);
  if (!me.alive) { // watch the wreck
    camLook.lerp(me.pos, 1 - Math.exp(-3 * dt));
    camera.position.lerp(_a.copy(me.pos).add(_b.set(Math.cos(now * 0.4) * 0.9, 0.45, Math.sin(now * 0.4) * 0.9)), 1 - Math.exp(-2 * dt));
    clampCam(camera.position); camera.up.set(0, 1, 0); camera.lookAt(camLook); return;
  }
  if (camMode === 1) {
    camera.position.copy(me.pos).addScaledVector(up, 0.035).addScaledVector(f, 0.01);
    camera.quaternion.copy(me.quat).multiply(_cq.setFromAxisAngle(_cx, -0.06)); camera.fov = 78; camera.updateProjectionMatrix(); return;
  }
  const want = _a.copy(me.pos).addScaledVector(f, -0.36).addScaledVector(up, 0.055).add(_b.set(0, 0.045, 0));
  camPos.lerp(want, 1 - Math.exp(-9 * dt));
  // keep the camera inside the room and out of furniture
  const p = _c.copy(camPos); clampCam(p);
  for (let i = 0; i < 6 && world.collide(p, 0.03); i++) p.lerp(me.pos, 0.3);
  camera.position.copy(p);
  camLook.copy(me.pos).addScaledVector(f, 0.9);
  camUp.lerp(_b.copy(up).lerp(new THREE.Vector3(0, 1, 0), 0.45).normalize(), 1 - Math.exp(-6 * dt));
  camera.up.copy(camUp); camera.lookAt(camLook);
  const fov = 70 + (me.speed - 1.2) * 5; camera.fov += (fov - camera.fov) * (1 - Math.exp(-3 * dt)); camera.updateProjectionMatrix();
}
function clampCam(p) { p.x = THREE.MathUtils.clamp(p.x, ROOM.x0 + 0.08, ROOM.x1 - 0.08); p.z = THREE.MathUtils.clamp(p.z, ROOM.z0 + 0.08, ROOM.z1 - 0.08); p.y = THREE.MathUtils.clamp(p.y, 0.05, ROOM.h - 0.06); }

// ---------- HUD ----------
const markers = new Map();
const _proj = new THREE.Vector3();
let feedEls = [];
function feed(m) {
  let text = m.text;
  if (!text) { const v = planes.get(m.id), k = m.by && planes.get(m.by); text = !v ? '' : k && k !== v ? `${k.name} shot down ${v.name}` : `${v.name} crashed`; }
  if (!text) return;
  const d = document.createElement('div'); d.textContent = text; $('feed').appendChild(d);
  feedEls.push(d); if (feedEls.length > 5) feedEls.shift().remove(); setTimeout(() => d.remove(), 6200);
}
let hitT = 0; function hitMark() { $('hitmark').classList.add('on'); hitT = 0.12; }
let centerT = 0; function centerMsg(t, dur = 3) { $('center-msg').textContent = t; centerT = dur; }
function setStatus(t) { $('status').textContent = t; }
function updateBoard() {
  const rows = [...planes.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const body = $('board-body'); body.textContent = '';
  for (const p of rows) { const tr = document.createElement('tr'); for (const [v, c] of [[p.name + (p === me ? ' (you)' : ''), p.color], [p.kills], [p.deaths]]) { const td = document.createElement('td'); td.textContent = v; if (c) td.style.color = c; tr.appendChild(td); } body.appendChild(tr); }
  const mini = $('score-mini'); mini.textContent = '';
  for (const p of rows.slice(0, 4)) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = p.name; a.style.color = p.color; b.textContent = p.kills; d.append(a, b); mini.appendChild(d); }
  $('board-host').classList.toggle('hidden', !(mode === 'host' || mode === 'solo'));
  $('btn-addbot').classList.toggle('hidden', mode !== 'solo'); $('btn-rmbot').classList.toggle('hidden', mode !== 'solo');
}
function updateHUD(dt) {
  if (!me) return;
  $('spd').textContent = me.speed.toFixed(1); $('alt').textContent = me.pos.y.toFixed(1);
  $('thr').style.width = (me.throttle * 100).toFixed(0) + '%';
  if (throttleFlash > 0) { throttleFlash -= dt * 2; $('flight').style.borderColor = `rgba(255,170,80,${Math.max(0, throttleFlash)})`; }
  $('rockets').textContent = myRockets > 0 ? `Rockets ${'●'.repeat(myRockets)}${isTouch ? '' : '  (Shift)'}` : `Kill streak ${streak}/3 for rockets`;
  $('rockets').classList.toggle('ready', myRockets > 0);
  $('rocket-btn').classList.toggle('hidden', !(isTouch && myRockets > 0)); $('hp').style.width = Math.max(0, me.hp) + '%';
  if (hitT > 0 && (hitT -= dt) <= 0) $('hitmark').classList.remove('on');
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center-msg').textContent = ''; }
  if (!me.alive) { const s = Math.max(0, me.respawnAt - now); const k = me.lastHitBy && planes.get(me.lastHitBy); $('center-msg').textContent = (k && k !== me ? `Shot down by ${k.name}` : 'You crashed') + `\nBack in the air in ${Math.ceil(s)}`; centerT = 0.2; }
  const W = innerWidth, H = innerHeight, f = me.forward(new THREE.Vector3());
  const seen = new Set(); let pip = null, pipBest = 0.5;
  for (const p of planes.values()) {
    if (p === me || !p.alive) continue; seen.add(p.id);
    let m = markers.get(p.id);
    if (!m) { m = document.createElement('div'); m.className = 'mk'; m.innerHTML = '<span></span><div class="hpb"><i></i></div><div class="box"></div>'; $('markers').appendChild(m); const ar = document.createElement('div'); ar.className = 'arrow'; $('markers').appendChild(ar); m._ar = ar; markers.set(p.id, m); }
    m.style.color = p.color; m.firstChild.textContent = p.name; m.querySelector('i').style.width = Math.max(0, p.hp) + '%';
    _proj.copy(p.pos).project(camera);
    const behind = _proj.z > 1, x = (_proj.x * 0.5 + 0.5) * W, y = (-_proj.y * 0.5 + 0.5) * H;
    if (!behind && x > 0 && x < W && y > 0 && y < H) {
      const dist = p.pos.distanceTo(camera.position); m.style.display = ''; m._ar.style.display = 'none';
      m.style.left = x + 'px'; m.style.top = (y + 11) + 'px'; m.style.opacity = dist > 9 ? 0.6 : 1;
      m.querySelector('.box').style.transform = `scale(${THREE.MathUtils.clamp(1.2 / dist, 0.5, 1.6)})`;
      // lead indicator for the nearest target in front
      const dir = _a.subVectors(p.pos, me.pos), d = dir.length(), ang = f.angleTo(dir);
      if (ang < pipBest && d < 10) { pipBest = ang; pip = _b.copy(p.pos).addScaledVector(p.vel, d / BULLET_SPEED).sub(me.vel.clone().multiplyScalar(d / BULLET_SPEED)).project(camera).clone(); }
    } else {
      m.style.display = 'none'; const ar = m._ar; ar.style.display = ''; ar.style.color = p.color;
      let ax = _proj.x, ay = _proj.y; if (behind) { ax = -ax; ay = -ay; }
      const ang = Math.atan2(ay, ax), r = Math.min(W, H) * 0.42;
      ar.style.left = (W / 2 + Math.cos(ang) * r - 9) + 'px'; ar.style.top = (H / 2 - Math.sin(ang) * r - 8) + 'px';
      ar.style.transform = `rotate(${Math.PI / 2 - ang}rad)`;
    }
  }
  for (const [id, m] of markers) if (!seen.has(id)) { m._ar.remove(); m.remove(); markers.delete(id); }
  const pe = $('pipper');
  if (pip && camMode === 0 && pip.z < 1) { pe.style.display = ''; pe.style.left = ((pip.x * 0.5 + 0.5) * W) + 'px'; pe.style.top = ((-pip.y * 0.5 + 0.5) * H) + 'px'; } else pe.style.display = 'none';
  // reticle shows where the guns point
  _proj.copy(me.pos).addScaledVector(f, 4).project(camera);
  const rt = $('reticle'); rt.style.left = ((_proj.x * 0.5 + 0.5) * W) + 'px'; rt.style.top = ((-_proj.y * 0.5 + 0.5) * H) + 'px'; rt.style.marginLeft = rt.style.marginTop = '-17px';
  rt.style.display = me.alive ? '' : 'none';
  const ring = $('lockring'), R = lockRadius();
  ring.style.display = me.alive && settings.autolock ? '' : 'none';
  ring.style.width = ring.style.height = (R * 2) + 'px'; ring.style.left = rt.style.left; ring.style.top = rt.style.top;
  ring.className = lock.id ? 'locked' : lock.cand ? 'locking' : '';
  for (const [id, m] of markers) { m.classList.toggle('locked', id === lock.id); m.classList.toggle('locking', id !== lock.id && id === lock.cand); }
  const lk = lock.id && planes.get(lock.id);
  $('lock-label').textContent = lk ? 'Locked on ' + lk.name : '';
}

// ---------- main loop ----------
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, lastRAF = 0;
function loop(t) {
  requestAnimationFrame(loop);
  lastRAF = performance.now();
  frame(true);
}
// When the tab is hidden the browser stops drawing frames. A worker timer keeps
// the match (and the host's relay) running in the background, without drawing.
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })));
  w.onmessage = () => { if (document.hidden || performance.now() - lastRAF > 1500) frame(false); };
} catch (e) { }
function frame(draw) {
  const t = performance.now();
  let dt = Math.min((t - last) / 1000, draw ? 0.05 : 0.1); last = t; now += dt;
  world.update(dt, now);
  if (inGame && me) {
    // local player
    if (me.alive) {
      const inp = readInput(dt);
      if (settings.assist) {
        const f = me.forward(new THREE.Vector3()), want = f.clone();
        if (me.pos.y < 0.3) want.y += 0.6; if (me.pos.y > ROOM.h - 0.8) want.y -= 0.6;
        const av = avoidDir(me, f, want.normalize());
        const idle = Math.abs(inp.pitch) < 0.15 && Math.abs(inp.roll) < 0.15;
        // when you're not steering, or about to hit something, the assist helps steer clear
        const k = idle ? 0.85 : av ? THREE.MathUtils.clamp((av.danger - 0.5) * 1.6, 0, 0.8) : 0;
        if (k > 0 && (av || me.pos.y < 0.3 || me.pos.y > ROOM.h - 0.8)) { const st = steerTo(me, av ? av.dir : want); inp.roll += (st.roll - inp.roll) * k; inp.pitch += (st.pitch - inp.pitch) * k; }
      }
      const prev = me.pos.clone();
      me.step(inp, dt);
      updateLock(dt);
      fireGuns(me, dt, input.fire, true, lock.id ? planes.get(lock.id) : null);
      touchWorld(me, prev, settings.assist);
      if (me.hp < 40 && Math.random() < dt * 14) fx.puff(me.pos, me.hp < 20);
    } else if (now > me.respawnAt) { respawn(me); hurt = 0; }
    // bots and remote planes
    for (const p of planes.values()) {
      if (p === me) continue;
      if (p.bot && (mode === 'host' || mode === 'solo')) {
        if (p.alive) {
          const inp = botThink(p, dt); const prev = p.pos.clone(); p.step(inp, dt); fireGuns(p, dt, inp.fire, true, inp.fire ? p.ai?.target : null);
          touchWorld(p, prev, true);
          if (p.hp < 40 && Math.random() < dt * 10) fx.puff(p.pos, p.hp < 20);
        } else if (now > p.respawnAt) respawn(p);
      } else {
        p.interpolate(now);
        if (p.alive) {
          // cosmetic tracers for other players' guns
          p.remoteFireCd -= dt;
          if (p.firing && p.remoteFireCd <= 0) { p.remoteFireCd = FIRE_INTERVAL; p.gunSide ^= 1; const mz = p.gunMuzzle(p.gunSide, new THREE.Vector3()); fx.tracer(mz, (p.aimDir ? p.aimDir.clone() : p.forward(new THREE.Vector3())).multiplyScalar(BULLET_SPEED).add(p.vel), p.id, false, 0); fx.muzzle(mz); const d = p.pos.distanceTo(camera.position); if (d < 6) sound.gun(Math.max(0.1, 1 - d / 6) * 0.5); }
          if (p.hp < 40 && Math.random() < dt * 10) fx.puff(p.pos, p.hp < 20);
        }
      }
    }
    // hull slowly repairs itself after a few quiet seconds
    for (const p of planes.values()) if (ownsPlane(p) && p.alive && p.hp < 100 && now - p.lastHitTime > 6) p.hp = Math.min(100, p.hp + dt * 4);
    for (const p of planes.values()) p.sync(dt);
    if (mode !== 'solo') netTick(dt);
    sound.engine(me.alive ? me.throttle : 0, me.speed);
    hurt = Math.max(0, hurt - dt * 1.8);
  }
  const warned = inGame && me ? updateRockets(dt) : false;
  fx.update(dt, world.collide, hitTest);
  if (!draw) return;
  updateCamera(dt);
  if (me) {
    if (camMode === 1 && me.alive) me.mesh.visible = false;
    $('flight').classList.toggle('hidden', camMode === 1 && me.alive);
    $('health').classList.toggle('hidden', camMode === 1 && me.alive);
    cockpit?.update(dt, { visible: inGame && camMode === 1 && me.alive, throttle: me.throttle, speed: me.speed, maxSpeed: 4.2 * K, hp: me.hp, pitch: input.pitch, roll: input.roll, firing: me.firing, rockets: myRockets, locked: !!lock.id, locking: !!lock.cand, warn: warned }, camera);
  }
  if (inGame) updateHUD(dt);
  if (gradePass) { gradePass.uniforms.time.value = now % 10; gradePass.uniforms.hurt.value = hurt * 0.5 + (me && me.alive && me.hp < 30 ? 0.2 + Math.sin(now * 6) * 0.1 : 0); }
  if (composer) composer.render(); else { renderer.autoClear = false; renderer.clear(); renderer.render(scene, camera); renderer.clearDepth(); renderer.render(overlay, camera); }
  // drop resolution if the device struggles
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 3) { const fps = fpsN / fpsAcc; fpsAcc = fpsN = fpsT = 0; if (fps < 38 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); onResize(); } }
}

// ---------- menus ----------
function toggle(id, show) { $(id).classList.toggle('hidden', !show); }
function buildColors() {
  const box = $('colors'); box.textContent = '';
  for (const c of COLORS) { const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', 'Colour ' + c); if (c === settings.color) b.classList.add('on'); b.onclick = () => { settings.color = c; store.set('color', c); buildColors(); }; box.appendChild(b); }
}
function initMenu() {
  $('name').value = settings.name;
  $('name').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 14) || 'Pilot'; store.set('name', settings.name); });
  buildColors();
  $('quality').value = Q;
  $('quality').addEventListener('change', e => { store.set('quality', e.target.value); if (!inGame) location.reload(); else setStatus('New graphics setting applies next time you open the game.'); });
  for (const k of ['assist', 'autolock', 'invert', 'sound']) { $(k).checked = settings[k]; $(k).addEventListener('change', e => { settings[k] = e.target.checked; store.set(k, settings[k]); if (k === 'sound') sound.enabled = settings[k]; }); }
  const room = cleanCode(params.get('room'));
  if (room) {
    $('join-code').textContent = room; toggle('join-box', true); toggle('main-buttons', false);
    // returning pilots go straight in from the link; first-timers can set a name and tap Join
    if (store.get('name', null)) setTimeout(() => startJoin(room), 300);
  }
  $('code-form').addEventListener('submit', e => { e.preventDefault(); const c = cleanCode($('code-input').value); if (c.length === 5) startJoin(c); else setStatus('Room codes have 5 letters and numbers.'); });
  $('code-input').addEventListener('input', e => { e.target.value = cleanCode(e.target.value).toUpperCase(); });
  $('btn-share').onclick = async () => { const url = inviteLink(); if (navigator.share) { try { await navigator.share({ title: 'Toy Aces', text: 'Join my Toy Aces dogfight! Room ' + net.code.toUpperCase(), url }); return; } catch (e) { if (e.name === 'AbortError') return; } } $('btn-copy').click(); };
  $('btn-host').onclick = () => startHost();
  $('btn-solo').onclick = () => startSolo();
  $('btn-join').onclick = () => startJoin(room);
  $('btn-resume').onclick = () => { toggle('menu', false); };
  $('btn-leave').onclick = () => { net.close(); location.href = location.pathname; };
  $('btn-menu').onclick = () => { document.exitPointerLock?.(); toggle('menu', true); toggle('resume-box', true); toggle('join-box', false); toggle('main-buttons', false); };
  $('btn-board').onclick = () => toggle('board', $('board').classList.contains('hidden'));
  $('btn-view').onclick = () => { camMode = (camMode + 1) % 2; };
  $('btn-fs').onclick = () => { if (canFullscreen()) goFullscreen(); else toggle('ios-tip', true); };
  if (isTouch && !canFullscreen() && !isStandalone()) toggle('ios-hint', true);
  $('rocket-btn').addEventListener('pointerdown', e => { e.preventDefault(); fireRocket(); });
  $('btn-invite').onclick = () => showInvite();
  $('btn-addbot').onclick = () => addBot();
  $('btn-rmbot').onclick = () => removeBot();
  $('btn-reset').onclick = () => { for (const p of planes.values()) p.kills = p.deaths = 0; if (mode === 'host') { net.broadcast({ t: 'reset' }); } updateBoard(); };
  $('btn-copy').onclick = async () => { const i = $('invite-link'); try { await navigator.clipboard.writeText(i.value); $('btn-copy').textContent = 'Copied'; } catch (e) { i.select(); $('btn-copy').textContent = 'Select and copy'; } setTimeout(() => $('btn-copy').textContent = 'Copy', 2000); };
  for (const b of document.querySelectorAll('.panel .close')) b.onclick = () => b.closest('.panel').classList.add('hidden');
}
function inviteLink() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', net.code); const sig = params.get('signal'); if (sig) u.searchParams.set('signal', sig); return u.toString(); }
function showInvite() {
  if (mode !== 'host' && mode !== 'client') { centerMsg('Practice mode has no invite link.\nHost a match to play with friends.', 3); return; }
  $('invite-link').value = inviteLink(); $('invite-code').textContent = net.code.toUpperCase(); toggle('invite', true);
}
function goFullscreen() {
  if (!isTouch) return;
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
    try { const pr = req.call(el, { navigationUI: 'hide' }); pr?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch?.(() => { }); } catch (e) { }
  }
  updateFsButton();
}
const canFullscreen = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
const isStandalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
function updateFsButton() { const on = !!(document.fullscreenElement || document.webkitFullscreenElement) || isStandalone(); $('btn-fs').classList.toggle('hidden', !isTouch || on); }
document.addEventListener('fullscreenchange', updateFsButton); document.addEventListener('webkitfullscreenchange', updateFsButton);
function checkRotate() { toggle('rotate', isTouch && inGame && innerHeight > innerWidth * 1.05); }
addEventListener('resize', () => checkRotate()); addEventListener('orientationchange', () => setTimeout(checkRotate, 200));
function enterGame(m) {
  goFullscreen();
  mode = m; inGame = true; sound.unlock(); document.body.classList.add('playing'); checkRotate();
  toggle('menu', false); toggle('hud', true);
  $('btn-invite').classList.toggle('hidden', m === 'solo');
  $('room-tag').textContent = m === 'solo' ? 'Practice' : 'Room ' + net.code.toUpperCase() + (m === 'host' ? ' · you are hosting' : '');
  respawn(me); camPos.copy(me.pos); updateBoard();
  if (!isTouch) centerMsg('Click to steer with the mouse', 3);
}
function makeMe(id) { me = addPlane(id, settings.name, settings.color); cockpit = new Cockpit(overlay); }
function busy(b, text) { for (const id of ['btn-host', 'btn-solo', 'btn-join', 'btn-join-code']) $(id).disabled = b; setStatus(text || ''); $('status').classList.toggle('busy', b); }
async function startSolo() { makeMe('me'); enterGame('solo'); for (let i = 0; i < 3; i++) addBot(); }
async function startHost() {
  busy(true, 'Opening a room…');
  try {
    const code = makeCode(); await net.host(code);
    makeMe(net.myId); enterGame('host'); showInvite(); busy(false);
  } catch (e) { busy(false, e.message + (/claude|usercontent/.test(location.hostname) ? ' Online play does not work in this preview, but practice against bots does.' : '')); net.close(); }
}
async function startJoin(code) {
  code = cleanCode(code); if (!code || mode) return;
  busy(true, 'Connecting to room ' + code.toUpperCase() + '…');
  net.on('progress', t => setStatus(t));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await net.join(code);
      makeMe(net.myId); enterGame('client');
      net.send('host', { t: 'hello', name: settings.name, color: settings.color }); busy(false);
      try { history.replaceState(null, '', inviteLink()); } catch (e) { }
      return;
    } catch (e) {
      net.close();
      if (attempt === 0 && !/No match is running/.test(e.message)) { setStatus('Trying again…'); await new Promise(r => setTimeout(r, 800)); continue; }
      busy(false, e.message); toggle('join-box', false); toggle('main-buttons', true); $('code-input').value = code.toUpperCase();
      return;
    }
  }
}

// expose a small handle for automated tests
window.__toyaces = { world, get planes() { return planes; }, get camera() { return camera; }, get me() { return me; }, get mode() { return mode; }, net, startHost, startJoin, startSolo, addBot, input, keys, testHit: (id, dmg = 50) => registerHit(id, me.id, dmg), botRocket, lock, rockets, fireRocket, get myRockets() { return myRockets; }, set myRockets(v) { myRockets = v; }, get streak() { return streak; }, onMyKill, get camMode() { return camMode; }, set camMode(v) { camMode = v; }, summary: () => [...planes.values()].map(p => ({ id: p.id, name: p.name, alive: p.alive, hp: p.hp, k: p.kills, d: p.deaths, pos: p.pos.toArray().map(v => +v.toFixed(2)) })) };

initMenu();
addEventListener('pagehide', () => net.close());
toggle('loading', false); toggle('menu', true);
requestAnimationFrame(loop);
