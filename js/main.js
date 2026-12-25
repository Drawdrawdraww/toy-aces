// Toy Aces: game loop, controls, camera, combat, bots and multiplayer glue.
import * as THREE from 'three';
import { buildWorld } from './world.js?v=40';
import { Renderer } from './render.js?v=40';
import { Plane, COLORS, TYPES, K, SPEED, loadPlaneKit, makePlaneMesh } from './plane.js?v=40';
import { FX } from './fx.js?v=40';
import { Props } from './props.js?v=40';
import { Nav } from './nav.js?v=40';
import { HUD, $ } from './hud.js?v=40';
import { Touch, canFullscreen, isFullscreen, goFullscreen, leaveFullscreen, stayFullscreen } from './touch.js?v=40';
import { Cockpit, loadCockpitKit } from './cockpit.js?v=40';
import { Net, makeCode, cleanCode } from './net.js?v=40';
import { Sound } from './sound.js?v=40';
import { Match, MODES, LEVELS, BOTMAX, botsFrom, levelAt } from './match.js?v=40'; import { Army } from './army.js?v=40'; import { Pace } from './pace.js?v=40';
import { Powers, POWERS, parcelMesh } from './powers.js?v=40';
import { Replay } from './replay.js?v=40';
import { Cat, loadCat } from './cat.js?v=40';
import { LOAD } from './raid.js?v=40';
import { MISSIONS } from './op.js?v=40';
import { lit } from './shaders.js?v=40';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a);
// a phone or tablet: touch is the main input and there's no mouse or trackpad
// (some phones with a pen claim to have a mouse, so also ask the browser whether this is a phone)
const isTouch = matchMedia('(pointer: coarse)').matches && (!matchMedia('(any-pointer: fine)').matches || navigator.userAgentData?.mobile === true || /Android|iPhone|iPod/.test(navigator.userAgent));
if (isTouch) document.body.classList.add('touch');

// ---------- settings ----------
const store = { get(k, d) { try { const v = localStorage.getItem('toyaces.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('toyaces.' + k, JSON.stringify(v)); } catch (e) { } } };
const params = new URLSearchParams(location.search), DEBUG = params.has('debug');
// graphics built into the processor start on Medium; a graphics card starts on High
function weakGPU() { try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /intel|adreno|mali|powervr|swiftshader|llvmpipe|basic render|radeon\(tm\) (vega )?\d* ?(\d+m )?graphics/i.test(n) && !/arc\(tm\)|arc a\d|rtx|gtx| rx /i.test(n); } catch (e) { return false; } }
const settings = {
  name: store.get('name', 'Pilot ' + Math.floor(Math.random() * 90 + 10)), color: store.get('color', COLORS[Math.floor(Math.random() * COLORS.length)]),
  quality: params.get('q') || store.get('quality', isTouch || weakGPU() ? 'medium' : 'high'),
  assist: store.get('assist', true), autolock: store.get('autolock', true), invert: store.get('invert', false), sound: store.get('sound', true), music: store.get('music', true), fullscreen: store.get('fullscreen', true),
  replay: store.get('replay', true), mode: store.get('mode', 'ffa'), level: store.get('level', 'normal'), type: store.get('type', 'fighter'),
  op: ['story', '1', '2'].includes(String(store.get('op', 'story'))) ? String(store.get('op', 'story')) : 'story', // Operation Marmalade: the whole story, or one mission
  bots: botsFrom(store.get('bots', null)), friends: store.get('friends', 'take') === 'add' ? 'add' : 'take', // how many bots, and whether friends take their places or come on top
};
if (!MODES[settings.mode]) settings.mode = 'ffa'; if (!LEVELS[settings.level]) settings.level = 'normal'; if (!TYPES[settings.type]) settings.type = 'fighter';
const Q = ['high', 'medium', 'low'].includes(settings.quality) ? settings.quality : 'high';

// ---------- loading ----------
const canvas = $('c'); let R; const bar = v => { $('load-bar').style.width = Math.round(4 + v * 96) + '%'; }, msg = t => { $('load-msg').textContent = t; }, breathe = () => new Promise(r => setTimeout(r));
try { R = new Renderer(canvas, Q, isTouch); } catch (e) { msg('This browser cannot show 3D graphics. Try an up-to-date Chrome, Edge, Firefox or Safari.'); throw e; }
const scene = new THREE.Scene(), overlay = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.02, 320); scene.matrixWorldAutoUpdate = true;
const sound = new Sound(); sound.enabled = settings.sound; sound.music = settings.music; sound.hrtf = !isTouch; const net = new Net(), hud = new HUD();
const addDyn = m => R.addDyn(m); let world, fx, props, nav, cockpit = null, cat = null, catKit = null;
try {
  const [w] = await Promise.all([buildWorld(scene, R.r, Q, v => bar(v * 0.72), roomy()), loadPlaneKit(Q), loadCockpitKit(), Promise.all([loadCat('assets/cat.bin?v=40'), fetch('assets/house/floor.json?v=40').then(r => r.json())]).then(k => { catKit = k; }).catch(e => console.warn('The cat is out:', e))]); world = w; msg('Setting out the good china'); bar(0.75); await breathe();
  fx = new FX(scene, Q); await fx.load(); props = new Props(world, fx, sound, Q, addDyn); await props.load(); R.onSee = () => { props.cull(camera.position); for (const p of planes.values()) p.detail(camera.position); }; bar(0.82); msg('Letting the sun in'); await breathe();
  R.setup(world, scene); R.overlayEnv = e => { overlay.environment = e; overlay.environmentIntensity = 0.9; }; R.envs(); bar(0.9); msg('Warming up the engines'); await breathe();
  nav = new Nav(world); sound.setWorld(world); sound.props = props; await sound.prepare(breathe); bar(1);
} catch (e) { console.error(e); msg('The game could not load. Check your connection and refresh the page.'); throw e; }
const pitSun = new THREE.DirectionalLight(world.sun.color, 0); pitSun.position.copy(world.sunDir).multiplyScalar(10); overlay.add(pitSun);
// is the pilot flying through a sunbeam? look toward the sun and see whether a window is in the way
function sunOn(p) { const d = world.free(p, world.sunDir, 60), S = world.S, q = _pit.copy(world.sunDir).multiplyScalar(d).add(p).divideScalar(S), r = world.J.rooms; if (q.x > r.sun[0] && q.y > 0.7) return 1; return world.J.win.some(w => { const m = r[w[0]], n = w[1] === 'n' || w[1] === 's', u = n ? q.x : q.z, e = w[1] === 'n' ? q.z - m[2] : w[1] === 's' ? m[3] - q.z : q.x - m[0]; return Math.abs(e) < 0.45 && u > w[2] && u < w[3] && q.y > w[4] && q.y < w[5]; }) ? 1 : 0; }
const _pit = new V3();
// Does this phone have memory to spare for bigger textures? Chrome says how much there is; iPhones and iPads don't, so go by the screen (these sizes came with 4 GB or more).
// If the page has died twice while you were looking at it, it was too much, and the smaller ones are used from then on
function roomy() {
  if (!isTouch) return false; const died = store.get('died', 0), big = Math.max(screen.width, screen.height), dpr = window.devicePixelRatio || 1, apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent); const mark = on => store.set('died', on ? died + 1 : died < 2 ? 0 : 2); mark(true); addEventListener('pagehide', () => mark(false)); document.addEventListener('visibilitychange', () => mark(!document.hidden));
  return died < 2 && (navigator.deviceMemory >= 6 || (apple && (dpr >= 3 ? big >= 844 : big >= 1080)));
}
function onResize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); R.resize(); }
addEventListener('resize', onResize);

// ---------- game state ----------
const planes = new Map(); // id -> Plane
let me = null, mode = null; // 'solo' | 'host' | 'client'
let camMode = 0, now = 0, inGame = false, hurt = 0, shake = 0, shock = 0, flash = 0;
const BULLET_SPEED = 10, DMG = 7, FIRE_INTERVAL = 0.085;
const BOT_NAMES = ['Biscuit', 'Pickles', 'Noodle', 'Waffles', 'Sprout', 'Toffee', 'Pepper', 'Crumpet', 'Dumpling', 'Gherkin', 'Marzipan', 'Radish'], BOT_COLORS = [...COLORS, '#e07a26', '#9fb0c0', '#a3c23a', '#8a5a34'];
let botCount = 0;
const simulates = p => p === me || (p.bot && (mode === 'host' || mode === 'solo')), ownsPlane = simulates;
const tell = m => { if (mode === 'client') net.send('host', m); else if (mode === 'host') net.broadcast(m); };
const foe = (a, b) => army.on ? !!b && army.foe(a, b) : !!b && a !== b && !(a && a.team && a.team === b.team); // is b an enemy of a?
const who = id => { const p = planes.get(id); if (!army.on || p?.alive) return p; const m = army.get(id); return m && (m.alive || !p) ? m : p; }; // a plane, or one of the army men (a player is both, one after the other)
function* everyone() { yield* planes.values(); if (army.on) yield* army.targets(); }
// what the other modules may use
const G = {
  planes, world, fx, props, sound, hud, net, scene, nav, Q, settings, store, addDyn, camera, isTouch, tell, foe, simulates, get me() { return me; }, get mode() { return mode; }, get now() { return now; }, get camMode() { return camMode; }, get rockets() { return rockets; }, get cat() { return cat; },
  broadcast: m => { if (mode === 'host') net.broadcast(m); }, tellOne: (id, m) => { if (mode === 'host') net.send(id, m); }, applyDamage: (...a) => applyDamage(...a), registerHit: (...a) => registerHit(...a), shootCat: id => { if (mode === 'client') net.send('host', { t: 'cs' }); else cat?.shotBy(id); }, shatterAround: (...a) => shatterAround(...a), jar: (...a) => jar(...a), rocketMesh: () => rocketMesh(), updateBoard: () => updateBoard(), boardHost: () => boardHost(), addBot: o => addBot(o),
  dropPlane: id => { removePlane(id); if (mode === 'host') net.broadcast({ t: 'leave', id }); }, respawnAll: () => { for (const p of planes.values()) if (simulates(p)) respawn(p); else if (p !== me) p.alive = false; }, resetMine: () => { streak = 0; myRockets = 0; multi = 0; firstBlood = true; lastKill = -99; for (const r of rockets) { r.dead = true; r.mesh.removeFromParent(); } rockets.length = 0; },
  avoid: (...a) => avoidDir(...a), steer: (...a) => steerTo(...a), releaseStick: () => { mouse.x = mouse.y = 0; input.pitch = input.roll = 0; }, who, R, overlay, levelAt, get keys() { return keys; }, get mouse() { return mouse; }, get touch() { return touch; }, respawn: p => respawn(p), breakProp: (...a) => breakProp(...a), setHurt: v => { hurt = Math.min(1, hurt + v); }, dropMat: m => { R.dynMats.delete(m); m.dispose(); },
  prey: () => army.on ? everyone() : planes.values(), swat: (p, v) => p.army ? army.swat(p, v) : swat(p, v), catMad: id => { const m = { t: 'cm', id }; tell(m); catMad(m); },
};
const army = G.army = new Army(G), match = G.match = new Match(G), powers = G.powers = new Powers(G), replay = G.replay = new Replay(G); await replay.load();
if (catKit) { cat = new Cat(catKit[0], world.S, Q, addDyn, G, catKit[1]); scene.add(cat.root); cat.place(4.9, -0.75); cat.draw(0.016); cat.bell.visible = store.get('op.bell', 0) === 1; /* who has finished Operation Marmalade hears her coming, in every mode */ }

function addPlane(id, name, color, o = {}) {
  let p = planes.get(id); if (p) { p.name = name; return p; }
  p = new Plane(id, name, color, addDyn, o.type); p.bot = !!o.bot; p.team = o.team || 0; p.raider = o.raider ? 1 : 0; p.boss = o.boss ? 1 : 0; if (o.big > 1) p.big = p.size = Math.min(3, o.big); if (o.hp) { p.hpMax = o.hp; p.fixedHp = o.hp; } if (o.pace) p.pace = o.pace; scene.add(p.mesh); planes.set(id, p); return p;
}
// everything another player needs to build the same plane
const describe = p => ({ name: p.name, color: p.own || p.color, bot: p.bot ? 1 : 0, ty: p.type, tm: p.team, rd: p.raider, bs: p.boss, big: p.big, hp: p.fixedHp || 0 }), fromWire = i => ({ bot: !!i.bot, type: String(i.ty), team: [0, 1, 2].includes(i.tm) ? i.tm : 0, raider: !!i.rd, boss: !!i.bs, big: +i.big || 1, hp: clamp(+i.hp || 0, 0, 5000) });
function changeType(p, type) { const old = p.setType(type); if (old) dropMesh(old); }
function dropMesh(mesh) { mesh.removeFromParent(); for (const m of mesh.userData.mats || []) { R.dynMats.delete(m); m.dispose(); } }
function removePlane(id) { const p = planes.get(id); if (!p) return; dropMesh(p.mesh); p.bubble?.removeFromParent(); p.bubble?.material.dispose(); fx.unpin(p.blob); planes.delete(id); }
function spawnPoint(p) {
  if (army.on) return army.airSpawn();
  let best = world.spawns[0], bestD = -1;
  for (const s of world.spawns) { let d = 14; for (const o of planes.values()) if (foe(p, o) && o.alive) d = Math.min(d, o.pos.distanceTo(s) + (world.clear(o.pos, s) ? 0 : 4)); d += Math.random() * 3; if (d > bestD) { bestD = d; best = s; } }
  return best;
}
function respawn(p) { const s = spawnPoint(p); let look = world.center, bd = 0; for (const n of nav.nodes) { const d = n.distanceTo(s); if (d > bd && d < 9 && world.clear(s, n)) { bd = d; look = n; } } if (p === me && settings.type !== p.type) { changeType(p, settings.type); tell({ t: 'ty', id: p.id, k: p.type }); if (p.fixedHp) p.hpMax = p.fixedHp; }
  p.spawn(s, _a.copy(look).setY(s.y)); p.ai = null; p.pw = null; if (army.raid) army.raid.launch(p); else if (p.type === 'bomber' && !p.raider) p.pw = { k: 'mine', n: 2 }; if (p === me) { if (replay.isMine || replay.queue?.mine) replay.stop(); sound.ui1('spawn', 0.5); camPos.copy(me.pos).addScaledVector(me.forward(_b), -1.2).setY(me.pos.y + 0.35); camUp.set(0, 1, 0); } }

// ---------- controls ----------
const keys = new Set(), input = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, fire: false }, mouse = { x: 0, y: 0, locked: false, had: false, free: false, edge: 0, edgeT: 0, down: false, boost: false };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; keys.add(e.code);
  if (e.code === 'KeyC' && inGame && !army.foot) camMode ^= 1;
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && inGame && !e.repeat && !army.foot) fireRocket();
  if (e.code === 'KeyG' && inGame && me && !e.repeat) powers.use(me); if (e.code === 'Space' && !e.repeat) skipReplay();
  if (e.code === 'Tab' && inGame) { e.preventDefault(); toggle('board', true); }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Tab') toggle('board', false); });
addEventListener('blur', () => { keys.clear(); mouse.down = mouse.boost = false; });
addEventListener('pointerdown', () => sound.unlock()); addEventListener('contextmenu', e => { if (inGame) e.preventDefault(); });
canvas.addEventListener('click', () => { if (inGame && !isTouch && !mouse.locked && !mouse.free) { try { canvas.requestPointerLock()?.catch?.(noLock); } catch (e) { noLock(); } } });
// some pages and browsers won't let a game hold the mouse. Then it steers without being held, and the screen's edges keep you turning
function noLock() { if (mouse.had || mouse.free) return; mouse.free = true; army.locked = true; document.body.classList.add('free-mouse'); if (army.foot) hud.center('Move the mouse to look.\nHold it at an edge to keep turning', 4); }
document.addEventListener('pointerlockerror', noLock); document.addEventListener('mouseleave', () => { mouse.edgeT = 0.7; });
const grabbed = () => mouse.locked || mouse.free && inGame && !document.body.classList.contains('at-results') && $('menu').classList.contains('hidden') && $('board').classList.contains('hidden');
function edgeTurn(dt) { if (!mouse.free || !army.foot || !mouse.edge || !grabbed() || (mouse.edgeT -= dt) < 0) return; army.look(mouse.edge * 1100 * dt, 0); }
document.addEventListener('pointerlockchange', () => { mouse.locked = document.pointerLockElement === canvas; if (mouse.locked) mouse.had = true; if (mouse.locked && army.foot) { army.locked = true; hud.center('', 0); } mouse.x = mouse.y = 0; mouse.down = mouse.boost = false; });
document.addEventListener('mousemove', e => { if (!grabbed()) return; if (mouse.free) { const u = e.clientX / innerWidth * 2 - 1; mouse.edge = Math.abs(u) > 0.8 ? (u - Math.sign(u) * 0.8) * 5 : 0; mouse.edgeT = 1e9; } if (army.foot) { army.look(e.movementX, e.movementY); return; } mouse.x = clamp(mouse.x + e.movementX / 450, -1, 1); mouse.y = clamp(mouse.y + e.movementY / 450, -1, 1); });
// mouse wheel: scroll up for more throttle, down for less
addEventListener('wheel', e => { if (inGame && army.foot && army.hold && !e.target.closest?.('.panel, #menu')) { e.preventDefault(); if (Math.abs(e.deltaY) > 3) army.hold.other(); return; } if (inGame && army.foot && army.alone && !e.target.closest?.('.panel, #menu')) { e.preventDefault(); if (Math.abs(e.deltaY) > 3) army.pickGun(Math.sign(e.deltaY)); return; } if (!inGame || !me || !me.alive || e.target.closest?.('.panel, #menu')) return; e.preventDefault(); me.throttle = clamp(me.throttle + clamp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.0012), -0.08, 0.08), 0, 1); throttleFlash = 1; }, { passive: false });
let throttleFlash = 0;
document.addEventListener('mousedown', e => { if (army.play?.on) { army.play.skip(); return; } if (!grabbed() || mouse.free && e.target.closest?.('button, a, input, .panel')) return; if (e.button === 0) { mouse.down = true; skipReplay(); } if (e.button === 1 && me) { e.preventDefault(); powers.use(me); } if (e.button === 2) mouse.boost = true; });
document.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.boost = false; });
const tips = new Set(store.get('tips', [])); // hints beside the controls, until each has been used once
const touch = isTouch ? new Touch({ rocket: () => { if (army.foot) army.aimHold = !army.aimHold; else fireRocket(); }, bash: () => army.bash(army.me), power: () => { if (army.foot) army.rq = 0.5; else if (inGame && me) powers.use(me); }, look: (x, y) => army.look(x, y), foot: () => army.foot, used: k => { if (inGame && !tips.has(k)) { tips.add(k); store.set('tips', [...tips]); showTips(); } } }) : { sx: 0, sy: 0, fire: false, boost: false, thr: 0.6 };
function skipReplay() { if (replay.on && replay.isMine) replay.skip(); if (army.play?.on) army.play.skip(); }
replay.onEnd = mine => { if (mine && me && !me.alive && match.canFly(me)) me.respawnAt = Math.min(me.respawnAt, now + 0.05); };
if (isTouch) $('replay').addEventListener('pointerdown', skipReplay);
function showTips() { $('stick').classList.toggle('tip', !tips.has('steer')); $('fire').classList.toggle('tip', !tips.has('fire')); }
if (isTouch) { toggle('touch', true); showTips(); }
function readInput(dt) {
  const k = c => keys.has(c) ? 1 : 0, inv = settings.invert ? -1 : 1;
  // airplane style by default: push forward (W / up) to dive
  let pitch = (k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp')) * inv, roll = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'); const yaw = k('KeyE') - k('KeyQ');
  if (grabbed()) { pitch += -mouse.y * inv; roll += mouse.x * 1.2; const rc = Math.exp(-2.2 * dt); mouse.x *= rc; mouse.y *= rc; } // stick drifts back to centre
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
const roam = () => army.on ? army.roam() : nav.nodes[Math.floor(Math.random() * nav.nodes.length)];
function botThink(p, dt) {
  if (army.raid) { p.lv ||= levelAt(1); return army.raid.pilot(p, dt); }
  const lv = p.lv || (p.lv = { skill: 0.95, err: 0, cone: 0.4, range: 6, on: 9, off: 0, dmg: 1, rocket: 1, dodge: 1, react: 0, thr: 1, crowd: 0 });
  const ai = p.ai ||= { t: 0, target: null, wander: roam(), path: null, age: 0, bumps: 0, see: false }; ai.t -= dt; ai.age += dt; ai.bumps = Math.max(0, ai.bumps - dt * 0.6);
  if (ai.t <= 0) {
    ai.t = 0.35 + Math.random() * 0.4; let best = null, bd = 1e9;
    for (const o of everyone()) if (foe(p, o) && o.alive && !(o.inv > 0)) { let d = o.pos.distanceTo(p.pos); if (!lineClear(p.pos, o.pos)) d += 5; if (o === ai.target) d -= 1.2; else if (lv.crowd) for (const b of planes.values()) if (b !== p && b.bot && b.ai?.target === o) d += lv.crowd; if (p.raider) d *= 0.6; if (d < bd) { bd = d; best = o; } } const had = ai.target; ai.target = bd < 17 && !match.over ? best : null; if (ai.target !== had) ai.seeT = 0; ai.see = !!ai.target && lineClear(p.pos, ai.target.pos);
    if (p.pos.distanceTo(ai.wander) < 1.4 || Math.random() < 0.04) ai.wander = roam();
    // go for a pickup when it would help
    ai.pick = null; if (p.hp < p.hpMax * 0.55 || p.boost < 0.3 || Math.random() < 0.15) for (const q of pickups) if (!q.taken && q.p.distanceTo(p.pos) < 6 && !p.raider && (q.k !== 'repair' || p.hp < p.hpMax * 0.8) && (q.k !== 'power' || !p.pw)) { ai.pick = q; break; }
  }
  const fwd = p.forward(new V3()), desired = new V3(), t = ai.target && ai.target.alive ? ai.target : null; let dist = 99, goal;
  if (t && ai.see && !ai.pick) { dist = t.pos.distanceTo(p.pos); goal = _a.copy(t.pos).addScaledVector(t.vel, dist / BULLET_SPEED).clone(); } else goal = nav.step(p.pos, ai.pick ? ai.pick.p : t ? t.pos : ai.wander, ai);
  desired.subVectors(goal, p.pos).normalize(); let danger = 0; const av = avoidDir(p, fwd, desired); if (av) { danger = av.danger; if (danger > 0.25) desired.lerp(av.dir, clamp(danger * 1.8, 0, 1)).normalize(); }
  if (ai.bumps > 3) { ai.bumps = 0; const n = nav.nodes[nav.nearest(p.pos)]; p.quat.setFromRotationMatrix(_m4.lookAt(p.pos, n, UP)); }
  if (p.pos.y < 0.45) desired.y += (0.45 - p.pos.y) * 3; desired.normalize();
  const st = steerTo(p, desired); let roll = st.roll, pitch = st.pitch; if (st.behind && danger < 0.3) { roll = Math.sign(st.lx || 1); pitch = 0.7; }
  // weaker pilots need a moment before they open fire, shoot in bursts and stop to look around
  ai.seeT = t && ai.see ? (ai.seeT || 0) + dt : 0; ai.burst = (ai.burst ?? 0) + dt; if (ai.burst > lv.on + lv.off) ai.burst = -Math.random() * 0.3; if ((ai.errT = (ai.errT || 0) - dt) <= 0) { ai.errT = 0.35 + Math.random() * 0.4; (p.aimErr ||= new V3()).set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(lv.err); }
  const soft = !t || !t.bot, burst = soft ? ai.burst < lv.on : ai.burst < lv.on * 2.2 + 0.4, react = soft ? lv.react : lv.react * 0.4;
  const skill = soft ? lv.skill : Math.max(lv.skill, 0.88), throttle = danger > 0.45 ? 0.15 : t && dist > 3 ? 0.95 * lv.thr : 0.55, aim = fwd.angleTo(_b.subVectors(goal, p.pos)), fire = !!t && ai.see && !ai.pick && dist < lv.range && aim < lv.cone && ai.seeT > react && burst;
  // break hard when a rocket is chasing it, or an enemy sits on its tail
  const chaser = rockets.find(r => !r.dead && !r.lost && r.target === p.id); let tail = false; for (const o of planes.values()) if (foe(p, o) && o.alive && o.pos.distanceTo(p.pos) < 3.5 && fwd.dot(_c.subVectors(o.pos, p.pos).normalize()) < -0.6) { tail = true; break; }
  if (chaser && chaser !== ai.saw) { ai.saw = chaser; ai.dodge = Math.random() < lv.dodge; } if (tail && ai.tailT === undefined) { ai.tailT = 0; ai.brk = Math.random() < lv.dodge; } else if (!tail) ai.tailT = undefined;
  if (p.pw && !match.over && (ai.pwT = (ai.pwT ?? 1.5) - dt) <= 0) { const k = p.pw.k, use = k === 'flares' ? chaser && ai.dodge : k === 'mine' ? tail || Math.random() < dt * 0.05 : k === 'shield' ? (p.hp < p.hpMax * 0.5 && now - p.lastHitTime < 0.6) || (chaser && chaser.pos.distanceTo(p.pos) < 1.4) : tail && now - p.lastHitTime < 1; if (use) { powers.use(p); ai.pwT = 2; } }
  if (danger < 0.3 && ((chaser && ai.dodge) || (tail && ai.brk && !fire))) { ai.breakDir ||= Math.random() < 0.5 ? -1 : 1; roll = ai.breakDir; pitch = 0.9; } else ai.breakDir = 0;
  // rockets: one every so often when locked on (plus streak rockets), aimed like a player's
  p.rocketCd = (p.rocketCd ?? 15) - dt * lv.rocket; if (t && ai.see && p.rocketCd <= 0 && (p.botRockets || 0) > 0 && dist < 7 && dist > 1.5 && aim < 0.3) { p.rocketCd = 22 + Math.random() * 10; botRocket(p, t); } if (p.rocketCd <= 0 && !(p.botRockets > 0)) { p.botRockets = 1; p.rocketCd = 4; }
  return { pitch: danger ? pitch : pitch * skill, roll, yaw: 0, throttle, assist: true, fire, boost: danger < 0.05 && ((t && dist > 5 && aim < 0.4) || (chaser && ai.dodge) || (tail && p.hp < p.hpMax * 0.5)) };
}
function addBot(o = {}) {
  botCount++; const id = 'bot-' + botCount + '-' + Math.floor(Math.random() * 1e4), used = new Set([...planes.values()].map(p => p.color)), names = new Set([...planes.values()].map(p => p.name)), color = BOT_COLORS.find(c => !used.has(c)) || BOT_COLORS[botCount % BOT_COLORS.length], kinds = Object.keys(TYPES);
  const p = addPlane(id, o.name || BOT_NAMES.find(n => !names.has(n)) || BOT_NAMES[botCount % BOT_NAMES.length], color, { bot: true, type: kinds[Math.random() < 0.5 ? 1 : Math.random() < 0.6 ? 0 : 2], ...o }); p.lv = o.lv || levelAt(LEVELS[match.rules.level].x); p.rocketCd = 10 + Math.random() * 10; p.botRockets = 1; match.dress(p); respawn(p); if (o.raider) p.inv = 1.2;
  if (mode === 'host') net.broadcast({ t: 'join', id, ...describe(p) }); updateBoard(); return p;
}

// ---------- touching the house ----------
// With flight assist the plane bounces off and loses some hull; without it, it crashes.
const _m4 = new THREE.Matrix4();
function touchWorld(p, prev, forgiving) {
  // smash straight through anything breakable
  const h = props.hit(prev, p.pos, p.radius * 0.7); if (h) { breakProp(h.it, _d.copy(p.vel).normalize(), 0.5 + p.speed * 0.45, 0, p.id); p.jolt(0.8); if (p === me) { shake = Math.max(shake, 0.35); sound.crash(p.pos); } }
  const c = world.contact(p.pos, p.radius * 0.8, prev); if (!c) return; if (DEBUG) console.log('touch', p.name, c.type, c.surf, p.pos.toArray().map(v => v.toFixed(2)).join(','));
  const by = now - p.lastHitTime < 5 ? p.lastHitBy : null, into = -p.vel.dot(c.n); if (!forgiving && !match.over && !(p.shield > 0) && (into > 0.35 || c.type === 'fan')) { killPlane(p, by); return; }
  const f = p.forward(new V3()); if (into > 0) { f.reflect(c.n); if (Math.abs(c.n.y) < 0.4) f.y *= 0.4; f.addScaledVector(c.n, 0.25).normalize(); } if (Math.abs(f.y) > 0.9) { f.y *= 0.5; f.normalize(); }
  p.pos.copy(c.out ? c.point : prev).addScaledVector(c.n, 0.02); for (let i = 0; i < 4 && world.collide(p.pos, p.radius * 0.75); i++) p.pos.addScaledVector(c.n, 0.03); if (world.collide(p.pos, 0.02)) { const n = nav.nodes[nav.nearest(p.pos)]; p.pos.lerp(n, 0.12); }
  p.quat.setFromRotationMatrix(_m4.lookAt(p.pos, _a.copy(p.pos).add(f), UP)); p.ang.set(0, 0, 0); p.speed = Math.max(p.speed * 0.6, 0.9 * K); p.jolt(1.6); if (p.ai) p.ai.bumps++;
  if (now - (p.scrapeT || -9) > 0.12) { p.scrapeT = now; fx.sparks(c.point, 10, c.n); fx.dustHit(c.point, c.n, c.surf); sound.crash(p.pos); if (p === me) { hurt = Math.max(hurt, 0.5); shake = Math.max(shake, 0.6); } }
  if (p.inv > 0 || p.shield > 0 || match.over) return; p.hp -= p.boss ? 0 : c.type === 'fan' ? 25 : 8; p.lastHitTime = Math.max(p.lastHitTime, now - 3); if (p.hp <= 0) killPlane(p, by);
}
// break something and tell everyone else
function breakProp(it, dir, power, viaDamage, who) { const gone = viaDamage ? props.damage(it, dir, viaDamage) : (props.smash(it, dir, power), true); if (gone) match.smashed(who); if (gone) tell({ o: who, t: 'brk', i: it.i, d: [+dir.x.toFixed(2), +dir.y.toFixed(2), +dir.z.toFixed(2)], k: +(viaDamage ? 1 : power).toFixed(2) }); return gone; }
function shatterAround(pos, R0, power, mine, who) { const out = props.blast(pos, R0, power, mine); if (mine && out.length) match.smashed(who, out.length); if (mine && out.length) tell({ t: 'blw', o: who, p: pos.toArray().map(v => +v.toFixed(2)), r: R0, k: power, l: out.map(([it]) => it.i) }); }

// ---------- pickups ----------
const pickups = world.picks.map(({ k, p }, i) => ({ i, k, p, taken: 0, g: pickupMesh(k) })); for (const q of pickups) { q.g.position.copy(q.p); scene.add(q.g); }
function pickupMesh(k) {
  const g = new THREE.Group(), M = o => addDyn(lit(new THREE.MeshStandardMaterial(o), { quality: Q })), add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  if (k === 'power') return parcelMesh(M);
  if (k === 'repair') { const w = M({ color: '#ece6d8', roughness: 0.3 }), r = M({ color: '#d0241a', roughness: 0.35, emissive: '#ff2a18', emissiveIntensity: 0.5 }), b = M({ color: '#d0a354', metalness: 1, roughness: 0.25 }); add(new THREE.BoxGeometry(0.13, 0.095, 0.06), w); for (const z of [0.031, -0.031]) { add(new THREE.BoxGeometry(0.052, 0.017, 0.003), r, 0, 0, z); add(new THREE.BoxGeometry(0.017, 0.052, 0.003), r, 0, 0, z); } const h = add(new THREE.TorusGeometry(0.022, 0.004, 8, 20, Math.PI), b, 0, 0.047, 0); void h; }
  else if (k === 'boost') { const c = M({ color: '#1d6fae', roughness: 0.22, metalness: 0.5 }), b = M({ color: '#d0a354', metalness: 1, roughness: 0.25 }), e = M({ color: '#aee6ff', emissive: '#58c8ff', emissiveIntensity: 5 }); add(new THREE.CapsuleGeometry(0.034, 0.07, 8, 24), c); add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 28), e); add(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 14), b, 0, 0.076, 0); add(new THREE.TorusGeometry(0.018, 0.0035, 8, 20), b, 0, 0.092, 0); }
  else { for (const x of [-0.022, 0.022]) { const r = rocketMesh(false); r.rotation.x = Math.PI / 2; r.position.x = x; r.scale.setScalar(1.7); g.add(r); } const b = M({ color: '#d0a354', metalness: 1, roughness: 0.25 }); add(new THREE.TorusGeometry(0.044, 0.004, 8, 28), b).rotation.x = Math.PI / 2; }
  return g;
}
function takePickup(q, p) {
  q.taken = now + 20; q.g.visible = false; const c = { repair: '#9fe08a', boost: '#7fd0ff', rocket: '#ffb557', power: '#4fe0d2' }[q.k]; for (let i = 0; i < 16; i++) fx.part(2, q.p, _a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(0.3, 1)), 0.014, rnd(0.4, 0.8), { col: c, k: 3, drag: 2 }); if (!p) return;
  if (q.k === 'power') { powers.give(p); return; } if (q.k === 'repair') { p.hp = Math.min(p.hpMax, p.hp + 50); } if (q.k === 'boost') p.boost = 1; if (q.k === 'rocket' && army.raid) p.bombs = Math.min(6, (p.bombs || 0) + 1); else if (q.k === 'rocket') { if (p === me) myRockets = Math.min(MAX_ROCKETS, myRockets + 1); else p.botRockets = Math.min(MAX_ROCKETS, (p.botRockets || 0) + 1); }
  if (p === me) { sound.ui1(q.k === 'repair' ? 'repair' : 'pickup', 0.6); hud.center({ repair: 'Hull patched', boost: 'Boost refilled', rocket: army.raid ? 'One bomb more' : 'Rocket loaded' }[q.k], 1.2); }
}
let pickOff = false;
function updatePickups(dt) {
  { const off = !!army.hold && !army.raid; if (off !== pickOff) { pickOff = off; for (const q of pickups) q.g.visible = !off && !q.taken; } if (off) return; } // nobody flies there, so nobody can fetch them
  for (const q of pickups) {
    if (q.taken) { if (now > q.taken) { q.taken = 0; q.g.visible = true; } continue; }
    q.g.rotation.y = now * 1.6 + q.i; q.g.position.y = q.p.y + Math.sin(now * 2 + q.i) * 0.025; if (Math.random() < dt * 5) fx.part(2, _a.set(rnd(-0.08, 0.08), rnd(-0.08, 0.08), rnd(-0.08, 0.08)).add(q.p), _b.set(0, 0.12, 0), 0.007, 0.9, { col: { repair: '#9fe08a', boost: '#7fd0ff', rocket: '#ffb557', power: '#4fe0d2' }[q.k], k: 2.4 });
    for (const p of planes.values()) if (p.alive && simulates(p) && !p.raider && !match.over && p.pos.distanceTo(q.p) < 0.24) { takePickup(q, p); tell({ t: 'pk', i: q.i }); break; }
  }
}

// ---------- combat ----------
const _seg = new V3(), _toP = new V3();
function segDist(a, b, p) { _seg.subVectors(b, a); const l2 = _seg.lengthSq(); let t = l2 ? _toP.subVectors(p, a).dot(_seg) / l2 : 0; t = clamp(t, 0, 1); return _toP.copy(a).addScaledVector(_seg, t).distanceTo(p); }
// bots below Ace go easier on people than on each other
const mercy = (from, to) => !from?.bot || !from.lv ? 1 : to.bot ? 1.35 : from.lv.dmg;
// what does this bullet strike between two points?
function onBullet(tr, from, to) {
  const shooter = planes.get(tr.owner); if (tr.local) for (const p of planes.values()) {
    if (p.id === tr.owner || !p.alive || p.inv > 0 || !foe(shooter, p)) continue;
    if (segDist(from, to, p.pos) < p.hitR) { if (p.shield > 0) { p.shieldHit = now; fx.part(2, to, null, 0.05, 0.15, { col: '#7fd0ff', k: 5 }); sound.play('ping', { pos: p.pos, vol: 0.6 }); return true; } _c.copy(p.pos).addScaledVector(_d.subVectors(from, p.pos).normalize(), 0.04); fx.sparks(_c, 7, _d, 0.8); if (p !== me) p.jolt(0.5); if (tr.owner === me?.id) { hud.hitMark(); sound.hit(); } registerHit(p.id, tr.owner, tr.dmg * mercy(shooter, p)); return true; }
  }
  if (tr.local && army.on && army.strafed(tr, from, to)) return true;
  if (tr.local && powers.bullet(from, to, segDist)) return true;
  if (cat && cat.touched(from, to, segDist)) { for (let i = 0; i < 5; i++) fx.part(0, to, _a.set(rnd(-0.3, 0.3), rnd(0, 0.4), rnd(-0.3, 0.3)), 0.014, rnd(0.5, 1), { grow: 1.5, col: '#e8b27a', a: 0.6, drag: 3 }); if (tr.local) { if (mode === 'client') net.send('host', { t: 'cs' }); else cat.shotBy(tr.owner); } return true; }
  const w = world.hit(from, to), h = tr.local ? props.hit(from, w ? w.point : to) : null;
  if (h) { const at = _c.copy(from).lerp(w ? w.point : to, h.t).clone(); breakProp(h.it, _d.copy(tr.vel).normalize(), 1, 1, tr.owner); fx.sparks(at, 3); return true; }
  if (w) { if (army.on && tr.local) army.splash(w.point, tr); fx.dustHit(w.point, w.normal, w.surf); fx.bulletMark(w); sound.impact(w.surf, w.point); if (w.surf === 'glass' || w.surf === 'cloth') { const l = world.killLamp(w.point); if (l) { fx.sparks(l, 26, null, 1.3); fx.light(l, '#bfe0ff', 2.4, 7, 5); sound.smash('glass', l, 0.1); } } if (w.surf === 'wood' && Math.random() < 0.1) sound.impact('stone', w.point, 0.4); return true; }
  if (tr.whiz && tr.owner !== me?.id && me?.alive && segDist(from, to, camera.position) < 0.55) { tr.whiz = 0; sound.whiz(to); shake = Math.max(shake, 0.08); }
  return false;
}
function registerHit(targetId, fromId, dmg) { const p = planes.get(targetId); if (!p) return; if (ownsPlane(p)) applyDamage(p, dmg, fromId); else if (mode === 'client') net.send('host', { t: 'hit', to: targetId, dmg, from: fromId }); else if (mode === 'host') net.send(targetId, { t: 'hit', to: targetId, dmg, from: fromId }); }
function applyDamage(p, dmg, from) {
  if (!p.alive || p.inv > 0 || match.over) return; if (p.shield > 0) { p.shieldHit = now; sound.play('ping', { pos: p.pos, vol: 0.8 }); return; } p.hp -= dmg; p.lastHitBy = from; p.lastHitTime = now; p.jolt(0.6 + dmg * 0.02);
  if (p === me) { hurt = Math.min(1, hurt + 0.35 + dmg * 0.01); shake = Math.max(shake, 0.25 + dmg * 0.012); sound.hurt(); const k = who(from); if (k) hud.hurtFrom(_a.subVectors(k.pos, me.pos).normalize()); fx.sparks(p.pos, 5); }
  if (p.hp <= 0) killPlane(p, from);
}
// the cat got you: a hard knock and a spin
function swat(p, v) { if (mode === 'host' && !ownsPlane(p)) { net.send(p.id, { t: 'swt', v: v.toArray().map(q => +q.toFixed(2)) }); swatFX(p.pos, p.id); return; } swatFX(p.pos, p.id); G.broadcast({ t: 'swx', id: p.id, p: p.pos.toArray() }); if (p.shield > 0 || p.inv > 0) { p.shieldHit = now; return; } p.knock = v.clone().multiplyScalar(p.boss ? 0.4 : 1); p.jolt(3); applyDamage(p, 55, 'cat'); if (p === me && me.alive) { shake = 1; hud.center('Swatted by Marmalade!', 1.6); } }
function swatFX(pos, id) { sound.play('thwack', { pos, vol: 1.3, ref: 1.2 }); fx.sparks(pos, 12); for (let i = 0; i < 10; i++) fx.part(0, pos, _a.set(rnd(-0.5, 0.5), rnd(-0.2, 0.5), rnd(-0.5, 0.5)), 0.016, rnd(0.6, 1.2), { grow: 2, col: '#e8b27a', a: 0.5, drag: 3 }); void id; }
function catMad(m) { const p = planes.get(m.id); if (p) hud.feed('Marmalade is after ' + (p === me ? 'you' : p.name), '#f09a4a'); if (p === me) hud.center('You made Marmalade angry.\nFly high!', 2.6); }
function killPlane(p, by) {
  if (!p.alive || match.over) return; p.alive = false; p.hp = 0; p.respawnAt = now + 4.2; const k = by === 'cat' || who(by); if (p === me) { mouse.down = mouse.boost = false; onMyDeath(); if (!army.on && k && k !== me && replay.mine(by, me.id, by === 'cat' ? 'Swatted by Marmalade' : 'Shot down by ' + k.name)) p.respawnAt = now + 5.4; } wreck(p, true);
  if (army.on) { const m = { t: 'dead', id: p.id, by: by || null, at: p.pos.toArray(), v: p.vel.toArray().map(v => +v.toFixed(2)) }; if (mode === 'client') { p.respawnAt = now + 5; net.send('host', m); } else { army.planeDown(p, by); if (mode === 'host') net.broadcast(m); } return; }
  const m = { t: 'dead', id: p.id, by: by || null, at: p.pos.toArray(), v: p.vel.toArray().map(v => +v.toFixed(2)) }; if (mode === 'client') net.send('host', m); else onDeath(m);
}
// The plane comes apart: wings and propeller spin away, the burning fuselage falls and goes up when it lands.
function wreck(p, mine) {
  fx.explode(p.pos, { s: 0.95 }); sound.boom(p.pos, 0.75); jar(p.pos, 0.8); shatterAround(p.pos, 0.45 * p.big, 0.8, mine, p.id); if (army.on) army.smash(p.pos, 0.26, 120, p.id); if (p.boss) { fx.explode(p.pos, { s: 2 }); jar(p.pos, 1.4); } const mesh = makePlaneMesh(p.color, addDyn, p.type), ud = mesh.userData; ud.U.hurtK.value = 0.85; ud.U.glowK.value = 1; for (const d of ud.discs) d.visible = false; mesh.scale.setScalar(p.size); scene.add(mesh); mesh.position.copy(p.pos); mesh.quaternion.copy(p.quat); mesh.updateMatrixWorld(true); let left = 0; const v0 = p.vel.clone();
  const loose = (names, vel, o) => { const g = new THREE.Group(), box = new THREE.Box3(); for (const n of names) box.expandByObject(ud.parts[n]); box.getCenter(g.position); g.quaternion.copy(p.quat); scene.add(g); g.updateMatrixWorld(true); for (const n of names) g.attach(ud.parts[n]); left++; return props.addObject(g, { vel, onEnd: () => { if (!--left) dropMesh(mesh); }, ...o }); };
  const keep = Math.random() < 0.5 ? 'wingL' : 'wingR', other = keep === 'wingL' ? 'wingR' : 'wingL', side = new V3(other === 'wingR' ? 1 : -1, 0.3, 0).applyQuaternion(p.quat);
  const smoke = (rate, big) => (dt, b) => { if (b.life > 1.2 && Math.random() < dt * rate * (0.4 + fx.k * 0.6)) { fx.puff(b.pos, true, b.vel, big); if (Math.random() < 0.6) fx.flame(b.pos, b.vel, big); } };
  loose([other], v0.clone().multiplyScalar(0.7).addScaledVector(side, 1.3).add(_a.set(rnd(-0.3, 0.3), rnd(0.3, 1), rnd(-0.3, 0.3))), { life: 6, r: 0.02, thin: 0.006, ax: new V3(0, 1, 0), step: smoke(22, 0.7) });
  for (let i = 0; i < ud.props.length; i++) loose(['prop' + i], v0.clone().multiplyScalar(1.3).add(_a.set(rnd(-0.6, 0.6), rnd(0.6, 1.5), rnd(-0.6, 0.6))), { life: 6, r: 0.02, thin: 0.01, ax: new V3(0, 0, 1), ang: new V3(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)) });
  let blown = false; const body = loose(['body', 'tail', 'key', keep], v0.clone().add(_a.set(rnd(-0.2, 0.2), rnd(0.1, 0.4), rnd(-0.2, 0.2))), { life: 7, r: 0.045, thin: 0.03, rest: 0.2, g0: 4.2, ax: new V3(0, 1, 0), ang: _b.set(rnd(-1, 1), rnd(-1, 1), rnd(4, 8) * (keep === 'wingL' ? 1 : -1)).applyQuaternion(p.quat).clone(), step: smoke(46, 1.15) });
  const go = () => { if (blown) return; blown = true; fx.explode(body.pos, { s: 1.2 }); sound.boom(body.pos, 1); jar(body.pos, 1.1); shatterAround(body.pos, 0.6, 1.2, mine, p.id); if (army.on) army.smash(body.pos, 0.38, 190, p.id); }; body.onHit = (h, vn) => { if (blown) return; if (vn < -0.35 || h.normal.y > 0.5) { go(); fx.decal(8 + Math.floor(Math.random() * 2), h.point, h.normal, rnd(0.26, 0.38)); fx.dustHit(h.point, h.normal, h.surf); } }; p.wreckBody = body;
}
// shake the camera, more when closer
function jar(pos, k = 1) { const d = pos.distanceTo(camera.position), s = clamp(1.25 - d / 6, 0, 1) * k; shake = Math.max(shake, s); shock = Math.max(shock, s * 0.8); flash = Math.max(flash, clamp(0.5 - d / 7, 0, 0.5) * k); }
function onDeath(m) { // host or solo: scores
  const v = planes.get(m.id), k = m.by && planes.get(m.by); if (!v || match.over) return; if (k && k !== v) { if (k === me) onMyKill(v); if (k.bot) { k.botStreak = (k.botStreak || 0) + 1; if (k.botStreak >= 3 && !k.raider) k.botRockets = Math.min(MAX_ROCKETS, (k.botRockets || 0) + 1); } } if (v.bot) v.botStreak = 0;
  feed(m); if (mode === 'host') net.broadcast(m); match.onDeath(m); if (mode === 'host') net.broadcast(match.scores()); updateBoard();
}
function scoreTable() { const s = {}; for (const p of planes.values()) s[p.id] = [p.kills, p.deaths]; return s; }
// Direction to fire so bullets meet a moving target, or null if it's outside the guns' swivel.
const GUN_SWIVEL = 0.45; // radians the guns can turn toward a locked target
function leadDir(p, muzzle, t) { const rel = new V3(), dv = new V3().subVectors(t.vel, p.vel); let tof = t.pos.distanceTo(muzzle) / BULLET_SPEED; for (let i = 0; i < 3; i++) { rel.subVectors(t.pos, muzzle).addScaledVector(dv, tof); tof = rel.length() / BULLET_SPEED; } rel.normalize(); return p.forward(new V3()).angleTo(rel) <= GUN_SWIVEL ? rel : null; }
function shoot(p, dir, local) { const mz = p.gunMuzzle(p.gunSide, new V3()), v = dir.clone().multiplyScalar(BULLET_SPEED).add(p.vel); if (local) { v.x += rnd(-0.075, 0.075); v.y += rnd(-0.075, 0.075); v.z += rnd(-0.075, 0.075); } fx.tracer(mz, v, p.id, local, local ? DMG * p.T.dmg : 0); replay.shot(mz, v); fx.muzzle(mz, dir, p === me); if (p.pos.distanceToSquared(camera.position) < 6) fx.shell(mz, p.vel); sound.gun(mz, p === me); if (p === me) shake = Math.max(shake, 0.055); }
function fireGuns(p, dt, wantFire, target = null) {
  p.fireCd -= dt; p.firing = !!wantFire && p.alive && !match.over; if (!p.firing) p.aimDir = null; if (!p.firing || p.fireCd > 0) return; p.fireCd = Math.max(0, p.fireCd + FIRE_INTERVAL); p.gunSide ^= 1;
  const dir = (target && target.alive && leadDir(p, p.gunMuzzle(p.gunSide, _a), target)) || p.forward(new V3()); if (p.aimErr && p.bot) { dir.addScaledVector(p.aimErr, target && !target.bot ? 1 : 0.4).normalize(); } p.aimDir = target ? dir.clone() : null; shoot(p, dir, true);
}

// ---------- rockets ----------
// Earned with 3 kills in a row (then one more per extra kill, up to 3), or picked up; streak rockets are lost when you go down.
// A locked rocket is faster than a boosting plane and leads its target, so flying straight or turning early won't lose it.
// Just before impact (ROCKET_COMMIT) it can't swerve as sharply: that is the moment to boost and turn hard.
// It flies on blind if you get more than about 75 degrees off its nose, and it hits furniture you duck behind.
const ROCKET_SPEED = 3.4, ROCKET_TURN = 1.35, ROCKET_LIFE = 5.5, ROCKET_DMG = 65, MAX_ROCKETS = 3, ROCKET_SIGHT = 1.3, ROCKET_LEAD = 0.5, ROCKET_COMMIT = 1.3, ROCKET_COMMIT_TURN = 0.6;
const rockets = []; let streak = 0, myRockets = 0, warnT = 0, rocketSeq = 0, lastKill = -99, multi = 0, firstBlood = true;
function rocketMesh(add = true) {
  const kit = rocketMesh.kit ||= (() => { const cyl = new THREE.LatheGeometry([[0, -0.03], [0.0045, -0.03], [0.006, -0.026], [0.007, -0.02], [0.007, 0.024], [0.0062, 0.033], [0.0038, 0.043], [0, 0.049]].map(p => new THREE.Vector2(...p)), 18), band = new THREE.CylinderGeometry(0.0073, 0.0073, 0.006, 18), fs = new THREE.Shape(); fs.moveTo(0.005, -0.03); fs.lineTo(0.019, -0.036); fs.lineTo(0.019, -0.026); fs.lineTo(0.006, -0.008); const fin = new THREE.ExtrudeGeometry(fs, { depth: 0.0012, bevelEnabled: false }); return { cyl, band, fin, w: addDyn(lit(new THREE.MeshStandardMaterial({ color: '#e9e3d6', roughness: 0.3 }), { quality: Q })), r: addDyn(lit(new THREE.MeshStandardMaterial({ color: '#c62318', roughness: 0.32 }), { quality: Q })) }; })();
  const g = new THREE.Group(), i = new THREE.Group(); i.rotation.x = -Math.PI / 2; g.add(i); i.add(new THREE.Mesh(kit.cyl, kit.w)); for (const y of [0.027, -0.012]) { const b = new THREE.Mesh(kit.band, kit.r); b.position.y = y; i.add(b); } for (let a = 0; a < 4; a++) { const f = new THREE.Mesh(kit.fin, kit.r); f.rotation.y = a * Math.PI / 2; i.add(f); } g.traverse(o => { o.castShadow = true; }); if (add) scene.add(g); return g;
}
function spawnRocket(id, owner, target, pos, dir, local) { const r = { id, owner, target, pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(ROCKET_SPEED), life: ROCKET_LIFE, age: 0, local, lost: !target, mesh: rocketMesh(), puffT: 0 }; r.mesh.position.copy(r.pos); rockets.push(r); for (let i = 0; i < 8; i++) fx.part(0, pos, _a.copy(dir).multiplyScalar(-rnd(0.4, 1.2)).add(_b.set(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2))), 0.03, rnd(0.6, 1.2), { grow: 4, col: '#cfc8bd', a: 0.4, drag: 3 }); return r; }
function botRocket(p, t) { p.botRockets = Math.max(0, (p.botRockets || 0) - 1); const id = p.id + ':' + (++rocketSeq), pos = p.gunMuzzle(rocketSeq % 2, new V3()), dir = p.forward(new V3()); spawnRocket(id, p.id, t.id, pos, dir, true); sound.rocket(pos); if (mode === 'host') net.broadcast({ t: 'rk', id, o: p.id, tg: t.id, p: pos.toArray(), d: dir.toArray() }); }
function fireRocket() {
  if (army.raid) { if (!army.foot) army.raid.drop(me); return; }
  if (!me || !me.alive || match.over) return; if (myRockets <= 0) { hud.center(streak > 0 ? `${3 - Math.min(streak, 3)} more kill${3 - streak === 1 ? '' : 's'} in a row for rockets` : 'Get 3 kills in a row, or find a rocket crate', 1.6); return; }
  const t = lock.id && who(lock.id); myRockets--; const id = me.id + ':' + (++rocketSeq), pos = me.gunMuzzle(rocketSeq % 2, new V3()).addScaledVector(_a.set(0, -1, 0).applyQuaternion(me.quat), 0.02), dir = me.forward(new V3());
  spawnRocket(id, me.id, t ? t.id : null, pos, dir, true); sound.rocket(pos); shake = Math.max(shake, 0.3); tell({ t: 'rk', id, o: me.id, tg: t ? t.id : null, p: pos.toArray(), d: dir.toArray() });
}
function endRocket(r, pos, notify, h) { r.dead = true; r.mesh.removeFromParent(); const at = (pos || r.pos).clone(); if (army.on) army.blast(at, { boom: 0.42, dmg: 190 }, r.owner, 0); fx.explode(at, { s: 1.4 }); sound.boom(at, 1.1); jar(at, 1.2); replay.bang(at, 1.4); shatterAround(at, 0.85, 1.5, r.local, r.owner); if (h) fx.decal(8 + Math.floor(Math.random() * 2), h.point, h.normal, rnd(0.34, 0.48)); if (notify && r.local) tell({ t: 'rkx', id: r.id, p: at.toArray() }); }
const _rd = new V3(), _rq = new THREE.Quaternion(), _sc = new V3();
// turns a rocket toward where its target is heading; returns the distance left
function steerRocket(r, t, dt) {
  const dist = t.pos.distanceTo(r.pos); _rd.copy(t.pos).addScaledVector(t.vel, Math.min(dist / ROCKET_SPEED, ROCKET_LEAD)).sub(r.pos).normalize(); const cur = _sc.copy(r.vel).normalize(), ang = cur.angleTo(_rd);
  if (ang > ROCKET_SIGHT) r.lost = true;
  else { const k = Math.min(1, (dist < ROCKET_COMMIT ? ROCKET_COMMIT_TURN : ROCKET_TURN) * dt / Math.max(ang, 1e-4)); _rq.setFromUnitVectors(cur, _rd); _rq.slerp(_iq.identity(), 1 - k); r.vel.applyQuaternion(_rq).setLength(ROCKET_SPEED); }
  return dist;
}
function updateRockets(dt) {
  let incoming = null;
  for (const r of rockets) {
    if (r.dead) continue; r.life -= dt; r.age += dt; if (r.life <= 0) { endRocket(r, null, true); continue; } const t = !r.lost && who(r.target);
    if (r.flare) { // it swallowed the bait
      if (r.flare.t > 0) { r.lost = false; steerRocket(r, r.flare, dt); if (r.pos.distanceTo(r.flare.pos) < 0.10) { endRocket(r, null, true); continue; } } else { r.flare = null; r.target = null; r.lost = true; }
    } else if (t && t.alive) {
      const dist = steerRocket(r, t, dt);
      if (t === me && !r.lost && (incoming === null || dist < incoming.d)) incoming = { d: dist, pos: r.pos };
    } else r.lost = true;
    const prev = r.pos.clone(); r.pos.addScaledVector(r.vel, dt); r.mesh.position.copy(r.pos); r.mesh.lookAt(_rd.copy(r.pos).add(r.vel)); r.mesh.children[0].rotation.y += dt * 9;
    r.puffT -= dt; if (r.puffT <= 0) { r.puffT = 0.016; const back = _a.copy(r.vel).normalize().multiplyScalar(-0.035).add(r.pos).clone(); fx.part(2, back, null, 0.05, 0.07, { col: '#ffb050', k: 8 }); fx.flame(back, r.vel, 0.5); fx.part(0, prev, _b.set(rnd(-0.05, 0.05), rnd(0, 0.08), rnd(-0.05, 0.05)), 0.018, 1.7, { grow: 4.2, col: '#bdb6ab', a: 0.42, drag: 2 }); fx.light(back, '#ff9a48', 0.9, 14, 4); }
    let hitPlane = null; for (const p of planes.values()) if (p.id !== r.owner && p.alive && !(p.inv > 0) && foe(planes.get(r.owner), p) && segDist(prev, r.pos, p.pos) < p.hitR * 1.2) { hitPlane = p; break; }
    if (!hitPlane && army.on) for (const m of army.targets()) if (!(m.inv > 0) && segDist(prev, r.pos, m.pos) < 0.09) { endRocket(r, m.pos, true); break; } if (r.dead) continue;
    if (hitPlane) { if (r.local) { registerHit(hitPlane.id, r.owner, ROCKET_DMG * (0.4 + 0.6 * mercy(planes.get(r.owner), hitPlane))); if (r.owner === me?.id) { hud.hitMark(); sound.hit(); } } endRocket(r, r.pos, true); continue; }
    const h = world.hit(prev, r.pos), ph = r.local && props.hit(prev, r.pos, 0.01); if (h || ph) endRocket(r, h ? h.point.clone().addScaledVector(h.normal, 0.05) : r.pos, true, h); else if (!world.inside(r.pos)) endRocket(r, prev, true);
  }
  for (let i = rockets.length - 1; i >= 0; i--) if (rockets[i].dead) rockets.splice(i, 1);
  const w = $('warn'), arr = $('rocket-arrow'); // warn the pilot a rocket is chasing them, and show where it's coming from
  if (incoming !== null && me.alive) {
    w.textContent = me.pw?.k === 'flares' ? `Rocket on your tail! ${isTouch ? 'Tap Flares' : 'Press G for flares'}` : incoming.d < 2.3 ? 'Rocket close! Boost and turn hard now' : 'Rocket on your tail! Get ready to dodge, or duck behind furniture'; w.classList.remove('hidden'); warnT -= dt; if (warnT <= 0) { warnT = clamp(incoming.d / 10, 0.1, 0.45); sound.warn(); }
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
  const valid = (p, rs, gs) => p && p.alive && !(p.inv > 0) && foe(me, p) && p.pos.distanceTo(me.pos) < LOCK_RANGE * gs && screenDist(p, cx, cy) < R0 * rs && lineClear(me.pos, p.pos);
  if (lock.id && valid(who(lock.id), 1.25, 1.15)) return; if (lock.id) { lock.id = null; sound.unlockTone(); } // keep the lock (with a little slack)
  let best = null, bd = Infinity; for (const p of everyone()) if (valid(p, 1, 1)) { const d = screenDist(p, cx, cy); if (d < bd) { bd = d; best = p; } }
  if (!best) { lock.cand = null; lock.t = 0; return; } if (best.id !== lock.cand) { lock.cand = best.id; lock.t = 0; sound.lockingTone(); } lock.t += dt; if (lock.t >= LOCK_TIME) { lock.id = best.id; sound.lockTone(); }
}

// ---------- networking ----------
let sendT = 0, lastSnap = 0; const isV = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), toV = a => new V3().fromArray(a);
function remoteBreak(m) { if (m.t === 'brk') { const it = props.items[m.i]; if (it && isV(m.d)) props.smash(it, toV(m.d), clamp(+m.k || 1, 0, 3)); } else if (m.t === 'blw' && isV(m.p) && Array.isArray(m.l)) { const c = toV(m.p); m.l.slice(0, 60).forEach((i, n) => { const it = props.items[i]; if (it) props.smash(it, _a.subVectors(it.c, c).clone(), clamp(+m.k || 1, 0, 3) * 1.4, n > 6); }); } else if (m.t === 'pk') { const q = pickups[m.i]; if (q && !q.taken) takePickup(q, null); } }
function remoteDeath(m) { const p = planes.get(m.id); if (!p || p === me) return; if (isV(m.at)) p.pos.fromArray(m.at); if (isV(m.v)) p.vel.fromArray(m.v); if (p.alive || !p.wreckT || now - p.wreckT > 1.5) { p.wreckT = now; wreck(p, false); } p.alive = false; }
net.on('data', (from, m) => {
  if (!m || typeof m !== 'object') return;
  if (typeof m.t === 'string' && m.t[0] === 'A') { if (army.link) army.link.data(from, m); return; } // the floor war has words of its own
  if (mode === 'host') {
    if (m.t === 'hello') {
      const name = String(m.name || 'Pilot').slice(0, 14), color = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : COLORS[1], p = addPlane(from, name, color, { type: TYPES[m.ty] ? m.ty : 'fighter' }); p.alive = false; p.lastSeen = now; if (!army.on) match.joined(p);
      const players = {}; for (const q of planes.values()) players[q.id] = describe(q);
      if (army.on) { net.send(from, { t: 'welcome', army: army.hold ? army.hold.key : 'army', you: from, players, code: net.code, broken: props.items.filter(i => i.dead).map(i => i.i) }); net.broadcast({ t: 'join', id: from, ...describe(p) }, from); return; }
      net.send(from, { t: 'welcome', you: from, players, scores: scoreTable(), code: net.code, broken: props.items.filter(i => i.dead).map(i => i.i), round: match.hello('go'), mines: powers.list() }); net.broadcast({ t: 'join', id: from, ...describe(p) }, from); net.broadcast(match.hello('tm'), from); hud.feed(name + ' joined', color); updateBoard();
    } else if (m.t === 'st') { const p = planes.get(from); if (p) p.lastSeen = now; if (p && Array.isArray(m.d) && m.d.length >= 13 && m.d.every(Number.isFinite)) { const was = p.remoteAlive; p.pushRemote(m.d, now); p.alive = !!m.d[10]; if (was === false && p.alive) p.buf = [p.buf[p.buf.length - 1]]; }
    } else if (m.t === 'hit') { const t = planes.get(m.to); if (!t) return; if (ownsPlane(t)) applyDamage(t, clamp(+m.dmg || 0, 0, 100), m.from); else net.send(m.to, { t: 'hit', to: m.to, dmg: +m.dmg || 0, from: m.from });
    } else if (m.t === 'rk' && m.o === from) { onRemoteRocket(m); net.broadcast(m, from); } else if (m.t === 'rkx' && String(m.id).startsWith(from + ':')) { onRemoteRocketEnd(m); net.broadcast(m, from);
    } else if ((m.t === 'bm' && m.o === from) || (m.t === 'bmx' && String(m.id).startsWith(from + ':'))) { army.raid?.remote(m); net.broadcast(m, from);
    } else if (m.t === 'brk' || m.t === 'blw' || m.t === 'pk') { remoteBreak(m); net.broadcast(m, from); if (m.t !== 'pk') match.smashed(m.o || from, m.t === 'blw' ? Math.min(60, m.l?.length || 0) : 1);
    } else if (m.t === 'pw' || m.t === 'mx') { if (m.t === 'mx' || m.o === from) { powers.remote(m); net.broadcast(m, from); }
    } else if (m.t === 'ty') { const p = planes.get(from); if (p && TYPES[m.k]) { changeType(p, m.k); net.broadcast({ t: 'ty', id: from, k: m.k }, from); }
    } else if (m.t === 'cs') { cat?.shotBy(from);
    } else if (m.t === 'dead') { const p = planes.get(m.id); if (p && m.id === from) { remoteDeath(m); if (army.on) { army.planeDown(p, m.by); net.broadcast({ t: 'dead', id: m.id, by: m.by, at: m.at, v: m.v }, from); return; } onDeath({ t: 'dead', id: m.id, by: m.by, at: m.at, v: m.v }); } }
  } else if (mode === 'client') {
    if (m.t === 'welcome') { for (const [id, i] of Object.entries(m.players)) if (id !== me.id) addPlane(id, i.name, i.color, fromWire(i)); applyScores(m.scores); if (m.army) joinArmy(m.army); else cover(''); if (m.round) match.follow(m.round, false); for (const q of Array.isArray(m.mines) ? m.mines.slice(0, 60) : []) powers.remote(q); for (const i of m.broken || []) { const it = props.items[i]; if (it && !it.dead) { it.dead = props.t + 60; props.show(it, false); } } }
    else if (m.t === 'join') { if (m.id !== me.id) { addPlane(m.id, m.name, m.color, fromWire(m)); if (!army.on) match.dress(planes.get(m.id)); } if (!m.bot && !army.on) hud.feed(m.name + ' joined', m.color); updateBoard(); }
    else if (m.t === 'leave') { const p = planes.get(m.id); if (p && !p.bot) hud.feed(p.name + ' left', p.color); removePlane(m.id); updateBoard(); }
    else if (m.t === 'snap') { lastSnap = now; if (cat && m.c) cat.unpack(m.c); for (const [id, s] of Object.entries(m.s)) { if (id === me.id) continue; const p = planes.get(id); if (p) { p.pushRemote(s, now); if (!(p.wreckT && now - p.wreckT < 0.6)) p.alive = !!s[10]; } } }
    else if (m.t === 'hit') { if (m.to === me.id) applyDamage(me, +m.dmg || 0, m.from); }
    else if (m.t === 'dead' && army.on) { remoteDeath(m); army.planeDown(planes.get(m.id), m.by); } else if (m.t === 'dead') { remoteDeath(m); if (m.by === me.id && m.id !== me.id) onMyKill(planes.get(m.id)); feed(m); }
    else if (m.t === 'rk') onRemoteRocket(m); else if (m.t === 'rkx') onRemoteRocketEnd(m); else if (m.t === 'bm' || m.t === 'bmx') army.raid?.remote(m); else if (m.t === 'brk' || m.t === 'blw' || m.t === 'pk') remoteBreak(m); else if (m.t === 'scores') { if (Array.isArray(m.team)) match.team = m.team.map(Number); applyScores(m.s); }
    else if (m.t === 'pw' || m.t === 'mx') powers.remote(m); else if (m.t === 'ty') { const p = planes.get(m.id); if (p && p !== me && TYPES[m.k]) changeType(p, m.k); } else if (m.t === 'go' || m.t === 'tm') match.follow(m, m.t === 'go'); else if (m.t === 'wv') match.followWave(m); else if (m.t === 'end') match.end(m);
    else if (m.t === 'swt' && isV(m.v)) swat(me, toV(m.v)); else if (m.t === 'swx' && isV(m.p)) { if (m.id !== me.id) swatFX(toV(m.p), m.id); } else if (m.t === 'cm') catMad(m); else if (m.t === 'cw') hud.center(army.foot ? 'Marmalade has seen you.\nStand still!' : 'Marmalade has seen you.\nClimb!', 1.4); else if (m.t === 'cv' && cat) sound.play(String(m.n), { pos: cat.root.position.clone().setY(0.5), vol: 0.9, rate: clamp(+m.r || 1, 0.5, 2), ref: 1.1 });
  }
});
net.on('leave', id => { if (mode !== 'host') return; const p = planes.get(id); if (p) hud.feed(p.name + ' left', p.color); removePlane(id); net.broadcast({ t: 'leave', id }); if (army.on) army.link?.left(id); else if (p) match.left_(p); updateBoard(); });
net.on('hostgone', () => { if (mode !== 'client') return; hud.center('The host left the match', 4); setTimeout(() => { location.href = location.pathname; }, 3500); });
net.on('error', t => setStatus(t));
function onRemoteRocket(m) { if (!isV(m.p) || !isV(m.d) || rockets.some(r => r.id === m.id)) return; spawnRocket(String(m.id), m.o, m.tg, toV(m.p), toV(m.d), false); sound.rocket(toV(m.p)); }
function onRemoteRocketEnd(m) { const r = rockets.find(x => x.id === m.id); if (r && !r.dead && isV(m.p)) endRocket(r, toV(m.p), false); }
function applyScores(s) { for (const [id, [k, d]] of Object.entries(s || {})) { const p = planes.get(id); if (p) { p.kills = k; p.deaths = d; } } updateBoard(); }
function dropSilent() {
  if (mode === 'host') for (const p of [...planes.values()]) if (!p.bot && p !== me && p.lastSeen !== undefined && now - p.lastSeen > 8) { net.conns.get(p.id)?.close(); net.conns.delete(p.id); hud.feed(p.name + ' lost connection', p.color); removePlane(p.id); net.broadcast({ t: 'leave', id: p.id }); army.link?.left(p.id); updateBoard(); }
  if (mode === 'client' && lastSnap && now - lastSnap > 10) { lastSnap = 0; net.emit('hostgone'); }
}
function netTick(dt) {
  dropSilent(); sendT -= dt; if (sendT > 0) return; sendT = army.on && mode === 'client' && !me.alive ? 0.5 : 1 / 20; if (mode === 'client') net.send('host', { t: 'st', d: me.packState() });
  else if (mode === 'host' && net.conns.size) { const s = {}; for (const p of planes.values()) s[p.id] = ownsPlane(p) ? p.packState() : (p.buf.length ? p.buf[p.buf.length - 1].s : p.packState()); net.broadcast({ t: 'snap', s, c: cat ? cat.pack() : 0 }); }
}

// ---------- camera ----------
const _cq = new THREE.Quaternion(), _cx = new V3(1, 0, 0), camPos = new V3(5, 2.5, 4), camLook = new V3(), camUp = new V3(0, 1, 0), camAt = new V3(), S = world.S; let expo = 1.4, menuT = 0;
let show = null; function showPlane() { if (show) dropMesh(show); show = makePlaneMesh(settings.color, addDyn, settings.type); show.scale.setScalar({ racer: 2.2, fighter: 2.1, bomber: 1.55 }[settings.type]); scene.add(show); } showPlane(); const showAt = new V3(-0.8, 2.2, -1.05).multiplyScalar(S); // the plane on the title screen
const EXPO = { great: 1.55, hall: 1.9, east: 1.7, play: 1.6, library: 2.6, sun: 0.85 };
const watching = () => { const p = [...planes.values()].find(q => q !== me && !q.bot && q.alive); return p ? p.id : null; };
function placeCamera(p, look, up) { camera.position.copy(p); camera.up.copy(up); camera.lookAt(look); }
let bombTip = 0; // 0 to 1: looking down a little, while there are bombs to drop
function updateCamera(dt) {
  show.visible = !inGame; if (replay.on) { replay.apply(camera); return; } if (army.view(dt, camera)) { shake = shock = 0; flash = Math.max(0, flash - dt * 4.5); return; } shake = Math.max(0, shake - dt * (1.2 + shake * 2.2)); shock = Math.max(0, shock - dt * 1.7); flash = Math.max(0, flash - dt * 4.5);
  if (!inGame || !me) { // title: circle slowly round your plane, kept in the open right half of the screen
    menuT += dt; const a = 2.80 + Math.sin(menuT * 0.12) * 0.30, wide = innerWidth > (isTouch ? 480 : 720) && innerWidth > innerHeight; show.position.copy(showAt).setY(showAt.y + (wide ? (isTouch ? 0.215 : 0.02) : 0.11) + Math.sin(menuT * 0.8) * 0.02); show.rotation.set(0.08 + Math.sin(menuT * 0.5) * 0.04, 0.45 + Math.sin(menuT * 0.23) * 0.3, -0.30 + Math.sin(menuT * 0.62) * 0.08, 'YXZ'); const ud = show.userData; for (const q of ud.props) q.rotation.z += dt * 30; ud.key.rotation.y += dt * 2; for (const d of ud.discs) d.rotation.z -= dt * 9; ud.U.team.value.set(settings.color);
    _a.set(Math.sin(a) * 0.98, 0.17 + Math.sin(menuT * 0.2) * 0.03, Math.cos(a) * 0.98).add(showAt); _b.subVectors(showAt, _a).cross(UP).normalize(); _c.copy(showAt).addScaledVector(_b, wide ? (isTouch ? -0.34 : -0.05) : 0).setY(showAt.y + (wide ? 0.03 : -0.10)); placeCamera(_a, _c, UP); camera.fov = wide ? 48 : 62; camera.updateProjectionMatrix(); return;
  }
  if (match.over || (match.out.has(me.id) && !me.alive)) { // circle the winner, or watch a friend once you're out
    const w = planes.get(match.over ? match.won?.w : watching()) || [...planes.values()].find(p => p.alive && (match.won?.tm ? p.team === match.won.tm : p.bot)) || me, a = now * 0.45, r = 0.62 * Math.max(1, w.size); _a.copy(w.pos).add(_b.set(Math.cos(a) * r, 0.16, Math.sin(a) * r)); const h = world.hit(w.pos, _a); if (h) _a.copy(h.point).addScaledVector(h.normal, 0.05); camLook.lerp(w.pos, 1 - Math.exp(-14 * dt)); camPos.lerp(_a, 1 - Math.exp(-6 * dt)); if (camPos.distanceTo(w.pos) > 3) { camPos.copy(_a); camLook.copy(w.pos); } camUp.lerp(UP, 1 - Math.exp(-4 * dt)); placeCamera(camPos, camLook, camUp); camera.fov += (52 - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix(); return;
  }
  const f = me.forward(new V3()), up = new V3(0, 1, 0).applyQuaternion(me.quat); let fov = 70 + (me.speed - 1.2) * 6 + (me.boosting ? 7 : 0);
  if (!me.alive) { // watch the wreck come down
    const b = me.wreckBody && me.wreckBody.life > 0 ? me.wreckBody.pos : me.pos; camLook.lerp(b, 1 - Math.exp(-5 * dt)); _a.copy(camLook).add(_b.set(Math.cos(now * 0.5) * 0.95, 0.5, Math.sin(now * 0.5) * 0.95)); const h = world.hit(camLook, _a); if (h) _a.copy(h.point).addScaledVector(h.normal, 0.06); camPos.lerp(_a, 1 - Math.exp(-2.4 * dt)); camUp.lerp(UP, 1 - Math.exp(-4 * dt)); placeCamera(camPos, camLook, camUp); fov = 58;
  } else if (camMode === 1) { camera.position.copy(me.pos).addScaledVector(up, 0.035).addScaledVector(f, 0.01); camera.quaternion.copy(me.quat).multiply(_cq.setFromAxisAngle(_cx, -0.06)); fov = 78 + (me.boosting ? 6 : 0); camLook.copy(me.pos); camPos.copy(camera.position); }
  else {
    const cz = (me.type === 'bomber' ? 1.22 : 1) * (0.55 + 0.45 * me.size), tip = bombTip += ((army.raid && !me.roll && me.bombs > 0 && !me.served ? 1 : 0) - bombTip) * (1 - Math.exp(-2 * dt)); const want = _a.copy(me.pos).addScaledVector(f, (-0.40 - (me.boosting ? 0.07 : 0)) * cz).addScaledVector(up, (0.055 + 0.055 * tip) * cz).add(_b.set(0, 0.05 * cz, 0)); camPos.lerp(want, 1 - Math.exp(-9 * dt)); // keep the camera out of walls and furniture
    const h = world.hit(me.pos, _c.copy(camPos).addScaledVector(_d.subVectors(camPos, me.pos).normalize(), 0.05)); if (h) camPos.copy(h.point).addScaledVector(h.normal, 0.045); camLook.copy(me.pos).addScaledVector(f, 0.9).addScaledVector(up, -0.13 * tip);
    camUp.lerp(_b.copy(up).lerp(UP, 0.45).normalize(), 1 - Math.exp(-6 * dt)); placeCamera(camPos, camLook, camUp);
  }
  if (shake > 0.005) { const s = shake * shake * 0.9 + shake * 0.12, n = k => Math.sin(now * (41 + k * 7.3) + k * 9) * Math.sin(now * (23 + k * 5.1) + k); camera.quaternion.multiply(_cq.setFromEuler(new THREE.Euler(n(1) * s * 0.045, n(2) * s * 0.045, n(3) * s * 0.06))); camera.position.addScaledVector(up, n(4) * s * 0.008); }
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix();
}

// ---------- board and feed ----------
function feed(m) { const v = planes.get(m.id), k = m.by && planes.get(m.by); if (!v) return; if (m.by === 'cat') { hud.feed('Marmalade swatted ' + v.name, '#f09a4a'); return; } hud.feed(k && k !== v ? `${k.name} shot down ${v.name}` : `${v.name} crashed`, k ? k.color : v.color); }
function setStatus(t) { const e = $('status'); e.textContent = t; if (t && !$('menu').classList.contains('hidden')) setTimeout(() => e.scrollIntoView({ block: 'nearest' }), 30); } // on a phone the line sits below the edge of the screen
function updateBoard() {
  if (army.on) { army.board(); return; }
  match.checkLead(); const rows = [...planes.values()].filter(p => !p.raider).sort((a, b) => (match.teams ? match.team[b.team] - match.team[a.team] || a.team - b.team : 0) || b.kills - a.kills || a.deaths - b.deaths), body = $('board-body'); body.textContent = '';
  for (const p of rows) { const tr = document.createElement('tr'); for (const [v, c] of [[(match.leader === p.id ? '♛ ' : '') + p.name + (p === me ? ' (you)' : p.bot ? ' (bot)' : ''), p.color], [p.kills], [p.deaths]]) { const td = document.createElement('td'); td.textContent = v; if (c) td.style.color = c; tr.appendChild(td); } body.appendChild(tr); }
  const mini = $('score-mini'); mini.textContent = ''; for (const p of rows.slice(0, 5)) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = (match.leader === p.id ? '♛ ' : '') + p.name; a.style.color = p.color; b.textContent = p.kills; d.append(a, b); mini.appendChild(d); }
  boardHost(); $('board-line').textContent = MODES[match.rules.mode].line;
}

// ---------- main loop ----------
let last = performance.now(), lastRAF = 0, warned = false;
function loop(t) { requestAnimationFrame(loop); lastRAF = performance.now(); if (!window.__pause) { pace?.frame(t); frame(true); } }
// When the tab is hidden the browser stops drawing frames. A worker timer keeps
// the match (and the host's relay) running in the background, without drawing.
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (!window.__pause && (document.hidden || performance.now() - lastRAF > 1500)) frame(false); }; } catch (e) { }
// smoke, fire and wing-tip trails that follow each plane
function planeFX(p, dt) {
  const k = fx.k; const hp = p.hp / p.hpMax * 100; if (hp < 60 && Math.random() < dt * (hp < 30 ? 34 : 14) * k) fx.puff(_a.copy(p.pos).addScaledVector(p.forward(_b), 0.02), hp < 35, p.vel, p.big); if (hp < 28 && Math.random() < dt * 26 * k) fx.flame(p.pos, p.vel, 0.75);
  if (p.boosting) { if (!p.wasBoost) sound.boostOn(p.pos); for (const s of [0, 1]) { const e = p.exhaust(s, new V3()); if (Math.random() < dt * 60) fx.flame(e, p.vel, 0.32); fx.part(2, e, null, 0.03, 0.05, { col: '#7fc8ff', k: 5 }); } if (Math.random() < 0.3) fx.light(p.pos, '#7fb8ff', 0.5, 16, 3); } p.wasBoost = p.boosting;
  if (!p.boosting && Math.random() < dt * 7 * k * (0.3 + p.throttle)) { const e = p.exhaust(Math.random() < 0.5 ? 1 : 0, new V3()); fx.part(0, e, _a.copy(p.vel).multiplyScalar(0.25), 0.006, 0.45, { grow: 3, col: '#a39c92', a: 0.18 }); }
  const g = Math.abs(p.bank()) * p.speed; if (k > 0.5 && (g > 1.5 || p.boosting) && (p.tipT = (p.tipT || 0) - dt) <= 0) { p.tipT = 0.012; for (const s of [0, 1]) fx.streak(p.wingTip(s, new V3()), p.vel); }
}
// a soft shadow straight below each plane, so you can judge height out of the sun
function groundShadow(p) {
  p.blob ??= fx.pin(fx.decal(10, p.pos, UP, 0, 0)); const h = p.alive && p.mesh.visible ? world.hit(_a.copy(p.pos).addScaledVector(UP, -0.05), _b.copy(p.pos).addScaledVector(UP, -2.6)) : null;
  if (h) fx.moveDecal(p.blob, h.point, h.normal, (0.12 + h.distance * 0.13) * p.size * (p.type === 'bomber' ? 1.4 : 1), Math.max(0.04, 0.62 * Math.exp(-h.distance * 1.15))); else fx.hideDecal(p.blob);
}
function frame(draw) {
  const t = performance.now(); let dt = Math.min((t - last) / 1000, draw ? 0.05 : 0.1); last = t; step(dt, draw);
}
// on a phone, practice waits for you while the menu or the scores are open
const waiting = () => mode === 'solo' && (army.foot && army.locked && !mouse.locked && !mouse.free && !isTouch) || (isTouch || army.on) && mode === 'solo' && !match.over && ['menu', 'board', 'rotate'].some(id => !$(id).classList.contains('hidden'));
function step(dt, draw) {
  const paused = army.paused = waiting(); if (paused) dt = Math.min(dt, 0.0001); else { edgeTurn(dt); if (army.on) dt = army.pace(dt); } now += dt; world.update(dt, now + (army.on && army.shift || 0));
  if (inGame && me && !paused) {
    if (me.alive && (match.over || window.__auto)) { const inp = botThink(me, dt), prev = me.pos.clone(); lock.id = lock.cand = null; if (!army.raid?.roll(me, dt)) { me.step(inp, dt); fireGuns(me, dt, inp.fire && !match.over, me.ai?.target); if (!army.raid?.wheels(me, prev)) touchWorld(me, prev, true); } if (me.alive) planeFX(me, dt); }
    else if (me.alive && army.raid?.roll(me, dt)) { readInput(dt); updateLock(dt); planeFX(me, dt); }
    else if (me.alive) {
      const inp = readInput(dt);
      if (settings.assist) {
        const f = me.forward(new V3()), want = f.clone(); if (me.pos.y < 0.3) want.y += 0.6; const av = avoidDir(me, f, want.normalize()), idle = Math.abs(inp.pitch) < 0.15 && Math.abs(inp.roll) < 0.15;
        // when you're not steering, or about to hit something, the assist helps steer clear
        const k = idle ? 0.85 : av ? clamp((av.danger - 0.55) * 1.6, 0, 0.7) : 0; if (k > 0 && (av || me.pos.y < 0.3)) { const st = steerTo(me, av ? av.dir : want); inp.roll += (st.roll - inp.roll) * k; inp.pitch += (st.pitch - inp.pitch) * k; }
      }
      const prev = me.pos.clone(); me.step(inp, dt); updateLock(dt); fireGuns(me, dt, input.fire, lock.id ? who(lock.id) : null); if (!army.raid?.wheels(me, prev)) touchWorld(me, prev, settings.assist); if (me.alive) planeFX(me, dt);
    } else if (now > me.respawnAt && !army.over && (match.canFly(me) || match.over)) { respawn(me); hurt = 0; } else if (match.out.has(me.id) && !match.over && !replay.on) hud.center('Out of planes.\nYou fly again when this wave is cleared', 0.4);
    for (const p of planes.values()) { // bots and remote planes
      if (p === me) continue;
      if (simulates(p)) { if (p.alive) { if (army.raid?.roll(p, dt)) planeFX(p, dt); else { const inp = botThink(p, dt), prev = p.pos.clone(); p.step(inp, dt); fireGuns(p, dt, inp.fire, inp.fire ? p.ai?.target : null); if (!army.raid?.wheels(p, prev)) touchWorld(p, prev, true); if (p.alive) planeFX(p, dt); } } else if (now > p.respawnAt) { if (p.raider) G.dropPlane(p.id); else respawn(p); } }
      else { p.interpolate(now); if (p.alive) { p.remoteFireCd -= dt; if (p.firing && p.remoteFireCd <= 0) { p.remoteFireCd = FIRE_INTERVAL; p.gunSide ^= 1; shoot(p, p.aimDir ? p.aimDir.clone() : p.forward(new V3()), false); } planeFX(p, dt); } } // cosmetic tracers for other players' guns
    }
    for (const p of planes.values()) { if (ownsPlane(p) && p.alive && !p.raider && p.hp < p.hpMax && now - p.lastHitTime > 6) p.hp = Math.min(p.hpMax, p.hp + dt * 4); p.sync(dt, now); if (fx.k > 0.5) groundShadow(p); } // hull slowly repairs itself after a few quiet seconds
    if (army.on) army.step(dt); else match.moveCrown(dt); powers.update(dt); if (!army.on) { match.update(dt); if (match.over) match.after(dt); replay.record(dt); }
    updatePickups(dt); if (mode !== 'solo') { netTick(dt); if (army.on) army.link?.tick(dt); } hurt = Math.max(0, hurt - dt * 1.5); warned = updateRockets(dt); throttleFlash = Math.max(0, throttleFlash - dt * 2);
  }
  if (cat) { if (!paused) { if (mode === 'client') cat.follow(dt); else cat.think(dt); } cat.draw(dt); cat.detail(camera.position); }
  props.update(dt); fx.update(dt, camera, onBullet); if (inGame) replay.update(dt); updateCamera(dt);
  if (army.on) army.draw(dt); const room = world.roomAt(camera.position); const boots = army.foot || army.play?.busy, light = boots && room.name === 'play' ? 3.05 : EXPO[room.name] || 1.5; expo += (light - expo) * (army.play?.on ? 1 : 1 - Math.exp(-dt * 1.8)); R.exposure = expo; if (room.name !== sound.roomName) sound.setRoom(room.name);
  sound.update(dt, camera, { me: inGame && !paused ? me : null, planes: inGame && !paused ? [...planes.values()] : [], vel: me ? me.vel : _zero, cockpit: camMode === 1, menu: !inGame });
  if (draw) render(dt);
}
const _zero = new V3();
function render(dt) {
  const boots = army.foot && army.me.alive, inPit = inGame && camMode === 1 && me && me.alive && !replay.on && !match.over; if (boots) { const rm = world.roomAt(camera.position); overlay.environment = rm.env; overlay.environmentIntensity = 1.15; pitSun.intensity += (sunOn(camera.position) * world.sun.intensity * 0.8 - pitSun.intensity) * Math.min(1, dt * 14); } if (inPit) { me.mesh.visible = false; const rm = world.roomAt(camera.position); overlay.environment = rm.env; overlay.environmentIntensity = 1.15; pitSun.intensity += (sunOn(camera.position) * world.sun.intensity * 0.55 - pitSun.intensity) * Math.min(1, dt * 14); }
  if (me) { $('flight').classList.toggle('hidden', !!inPit); $('health').classList.toggle('hidden', !!inPit); cockpit?.update(dt, { visible: inPit, throttle: me.throttle, speed: me.speed, maxSpeed: SPEED.max, hp: me.hp / me.hpMax * 100, pitch: input.pitch, roll: input.roll, firing: me.firing, rockets: army.raid ? me.bombs : myRockets, locked: !!lock.id, locking: !!lock.cand, warn: warned }, camera); }
  if (army.foot || army.over) army.hud(dt); else if (inGame && me) { hud.update(dt, { me, raid: army.raid, planes: army.on ? army.marks() : planes, camera, cockpit: inPit, lock, bulletSpeed: BULLET_SPEED, throttleFlash, rockets: myRockets, streak, touch: isTouch, autolock: settings.autolock, lockRadius, world, pickups, foe, powers: POWERS, strip: army.on ? army.strip() : match.strip(), leader: match.leader, boss: match.boss, mines: powers.mines, cat: cat && cat.root.position, visible: p => { if ((p.visT = (p.visT || 0) - dt) <= 0) { p.visT = 0.15; p.vis = lineClear(camera.position, p.pos); } return p.vis; } }); army.raid?.hud(dt); if (!me.alive && !match.over && !replay.on) { const k = me.lastHitBy && who(me.lastHitBy), out = match.out.has(me.id); hud.center((me.lastHitBy === 'cat' ? 'Swatted by Marmalade' : k && k !== me ? `Shot down by ${k.name}` : 'You crashed') + (out ? '\nNo planes left. You rejoin if the wave is cleared' : `\nBack in the air in ${Math.max(0, Math.ceil(me.respawnAt - now))}`), 0.2); } }
  if (fx.dust) fx.dust.material.uniforms.px.value = R.H;
  R.render(scene, camera, inPit || boots ? overlay : null, { ao: army.foot || army.over ? 1 : 0, photo: army.foot || army.over ? 1 : 0, foc: army.play?.on ? army.play.foc : 0, ads: army.foot && army.me.alive && !army.scope ? army.ads : 0, lens: army.foot ? (army.scope ? 0 : 1) : 0, hands: boots, focus: army.foot ? camera.position : replay.on || match.over ? camera.position : inGame && me ? me.pos : null, hurt: inGame && !replay.on ? hurt * 0.8 + (me?.alive && me.hp < me.hpMax * 0.3 ? 0.22 + Math.sin(now * 6) * 0.1 : 0) : 0, low: army.on ? (army.foot ? (army.me.alive ? (army.sup || 0) * 0.35 : 0.7) : 0) : inGame && me && !me.alive && !replay.on && !match.over ? 1 : 0, blur: inGame && me?.alive && !replay.on ? clamp(0.42 * (0.0167 / Math.max(dt, 0.005)), 0.1, 0.6) : 0, shock, flash, onMirror: on => { if (inPit) me.mesh.visible = on; if (army.on) army.field.detail(camera.position, on); } });
}

// Keep it smooth, and as sharp as this device can: see pace.js. It watches real time, not game time, so pauses and slow motion don't fool it.
const pace = params.has('noadapt') ? null : new Pace({ top: R.pr, floor: isTouch ? Math.min(0.85, R.pr) : 0.62 * Math.min(1, R.pr), refl: R.fx.refl, on: { size: k => { R.scale = k / R.pr; R.resize(); }, refl: v => { R.fx.refl = v; }, vol: v => { R.fx.vol = v && Q !== 'low'; }, thin: () => !!army.foot && army.field.thin() } });
// Time some real frames before the game starts, to begin near the right size. A cold graphics chip is slow at first, so the last frames count; if this comes out too low, it climbs back by itself
function tune() {
  if (!pace) return; const g = R.r.getContext(), px = new Uint8Array(4), shot = () => { const t = performance.now(); render(0.016); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - t; }; shot(); const t0 = performance.now(), L = []; while (L.length < 6 || (L.length < 24 && performance.now() - t0 < 450)) L.push(shot());
  const l = L.slice(L.length >> 1).sort((a, b) => a - b), ms = l[l.length >> 1], was = store.get('size.' + Q, 0), k = Math.max(R.pr * Math.min(1, Math.sqrt(13 / ms)), was * 0.99, isTouch ? Math.min(1, R.pr) : 0); if (DEBUG) console.log('frame ms', ms.toFixed(1), 'at', R.W, R.H, 'start at', k.toFixed(2)); pace.set(pace.near(Math.min(k, R.pr))); pace.fresh();
}
function sizeLine() { // Settings says how sharp the picture is, so that nobody has to guess
  if (!pace || document.hidden) return; const dpr = window.devicePixelRatio || 1, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr); if (!pace.trial && (pace.i === 0 || pace.fps > 50)) store.set('size.' + Q, +pace.k.toFixed(2)); $('size-line').textContent = `Now drawing ${R.W} × ${R.H} for your ${W} × ${H} screen` + (pace.fps ? `, ${Math.round(pace.fps)} frames a second.` : '.') + (pace.wall > 30 && pace.wall < 36 ? ' Something is holding it to 30 frames, perhaps a battery saver.' : '');
}
setInterval(sizeLine, 1000);

// ---------- menus ----------
function toggle(id, on) { $(id).classList.toggle('hidden', !on); if (id === 'menu') document.body.classList.toggle('menu-open', on); }
function buildColors() { const box = $('colors'); box.textContent = ''; COLORS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', ['Red', 'Blue', 'Yellow', 'Green', 'Purple', 'Pink', 'Teal', 'Cream'][i]); if (c === settings.color) b.classList.add('on'); b.onclick = () => { settings.color = c; store.set('color', c); sound.ui1('click', 0.4); buildColors(); }; box.appendChild(b); }); }
// one row of buttons where exactly one is on
function choices(id, list, get, set) { const box = $(id); box.textContent = ''; for (const [k, name] of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', k === get()); b.classList.toggle('on', k === get()); b.onclick = () => { set(k); sound.ui1('click', 0.4); buildChoices(); }; box.appendChild(b); } }
// which kind of match is on screen: the one being played, or the one being chosen
const onFoot = m => m === 'army' || m === 'hold' || m === 'raid' || m === 'op', solid = m => m === 'survival' || m === 'op' /* no bots to choose */, kind = () => !inGame ? settings.mode : army.on ? (army.hold ? army.hold.key : 'army') : match.rules.mode;
// - 5 +, the number of bots. In red vs blue there are two of them: the ones with you and the ones against you
const PARTS = { ffa: [['ffa', '', 'Bots']], army: [['army', '', 'Bots']], teams: [['red', isTouch ? 'With you' : 'Bots with you', 'Bots with you'], ['blue', 'Against you', 'Bots against you']], hold: [['fr', isTouch ? 'With you' : 'Bots with you', 'Bots with you'], ['fb', 'Against you', 'Bots against you']], raid: [['rp', 'Planes', 'Planes in the raid'], ['rs', 'Soldiers', 'Soldiers on the ground']], op: [], survival: [] };
function buildBots(id) {
  const box = $(id), m = kind(), P = PARTS[m]; if (box._m !== m) { box._m = m; box.textContent = ''; for (const e of [box, box.closest('.lvl')]) e.classList.toggle('two', P.length > 1); for (const [k, text, say] of P) { const g = document.createElement('div'), n = document.createElement('b'); g.className = 'steps'; g.dataset.k = k; g.setAttribute('role', 'group'); g.setAttribute('aria-label', say); if (text) { const t = document.createElement('span'); t.textContent = text; box.appendChild(t); } n.setAttribute('aria-live', 'polite'); const mk = (t, d, name) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', name); b.onclick = () => setBots(k, settings.bots[k] + d); return b; }; g.append(mk('−', -1, 'One less'), n, mk('+', 1, 'One more')); box.appendChild(g); } }
  for (const g of box.querySelectorAll('.steps')) { const k = g.dataset.k, v = settings.bots[k], [a, n, b] = g.children; n.textContent = v || (P.length > 1 ? '0' : 'Off'); a.disabled = v <= 0; b.disabled = v >= BOTMAX[k]; } toggle(id, P.length > 0);
}
const botCountOf = m => PARTS[m].reduce((n, [k]) => n + settings.bots[k], 0);
function setBots(k, v) { settings.bots[k] = clamp(v, 0, BOTMAX[k]); store.set('bots', settings.bots); sound.ui1('click', 0.4); recrew(); }
// a change in the middle of a match counts at once
function recrew() { buildChoices(); if (inGame && mode !== 'client') { if (army.on) army.crew(); else match.fill(); tagRoom(); } }
function tagRoom() { $('room-tag').textContent = mode === 'solo' ? ((army.on ? army.alone || army.op : match.alone) ? 'On your own' : 'Against bots') : 'Room ' + net.code.toUpperCase() + (mode === 'host' ? ', you are hosting' : ''); }
// the part of the scores panel, the pause menu and the invitation that belongs to whoever runs the match
function boardHost() {
  const run = mode === 'host' || mode === 'solo', m = kind(); toggle('board-host', run && !solid(m)); $('btn-board2').textContent = run && !solid(m) ? 'Scores and bots' : 'Scores'; toggle('btn-reset', run); for (const id of ['board-bots', 'resume-bots']) { toggle(id + '-row', run && !solid(m)); if (run) buildBots(id); }
  const ask = mode === 'host' && !solid(m) && botCountOf(m) > 0; for (const id of ['board-friends', 'invite-friends']) { toggle(id + '-row', ask); if (ask && $(id)._k !== settings.friends) $(id)._k = settings.friends, choices(id, [['take', 'Take a bot’s place'], ['add', 'Join as extras']], () => settings.friends, v => { settings.friends = v; store.set('friends', v); recrew(); }); }
  const f = army.on ? army.link?.guests.size || 0 : match.humans().length - 1, n = army.on ? army.men.filter(q => q.bot && !q.gone).length : match.bots().length, e = $('board-note'), t = ask && f > 0 ? `Now: ${n} ${n === 1 ? 'bot' : 'bots'} and ${f + 1} players` : ''; e.textContent = t; toggle('board-note', !!t);
}
function buildChoices() {
  const keep = k => v => { settings[k] = v; store.set(k, v); };
  choices('pick-mode', Object.entries(MODES).map(([k, m]) => [k, m.name]), () => settings.mode, keep('mode')); choices('pick-level', Object.entries(LEVELS).map(([k, m]) => [k, m.name]), () => settings.level, keep('level'));
  const best = store.get('best.' + settings.level, 0); { const op = settings.mode === 'op', L = [['story', 'Story'], ['1', 'Mission 1'], ['2', 'Mission 2'], ['3', 'Mission 3'], ['4', 'Mission 4']]; toggle('pick-op', op); if (op) choices('pick-op', L, () => settings.op, keep('op')); } const next = Math.min(MISSIONS.length - 1, Math.max(1, (settings.op === 'story' ? store.get('op.next', 1) : +settings.op) | 0)), rec = store.get('op.best.' + next, 0);
  $('mode-line').textContent = settings.mode === 'op' ? `${settings.op === 'story' ? `For 1 to 4 soldiers. ${next > 1 ? `You are up to mission ${next}: ` : ''}` : ''}${MISSIONS[next].line}${rec ? ` Your best time: ${Math.floor(rec / 60)}:${String(rec % 60).padStart(2, '0')}.` : ''}` : MODES[settings.mode].line + (settings.mode === 'survival' && best ? ` Your record: ${best} wave${best > 1 ? 's' : ''}.` : '');
  { const a = onFoot(settings.mode), none = !solid(settings.mode) && !botCountOf(settings.mode); $('btn-solo').textContent = settings.mode === 'op' ? 'Go in alone' : none ? (settings.mode === 'raid' ? 'Raid the empty town' : settings.mode === 'hold' ? 'Look round on your own' : a ? 'Try the guns on your own' : 'Fly on your own') : settings.mode === 'raid' ? 'Start the engines' : settings.mode === 'hold' ? 'March on the fort' : a ? 'Storm the playroom' : 'Fly against bots'; if (!inGame) { $('bots-label').textContent = settings.mode === 'survival' ? 'Raiders' : settings.mode === 'op' ? 'Her senses' : settings.mode === 'raid' ? 'Toys' : 'Bots'; buildBots('pick-bots'); $('main-buttons').classList.toggle('two', PARTS[settings.mode].length > 1 || settings.mode === 'op'); $('pick-level').classList.toggle('faint', none); } boardHost(); }
  choices('pick-type', Object.entries(TYPES).map(([k, t]) => [k, t.name]), () => settings.type, v => { keep('type')(v); if (!inGame) showPlane(); else if (me && v !== me.type) $('type-line').dataset.next = 1; }); const T = TYPES[settings.type]; $('type-line').textContent = ((settings.mode === 'hold' || settings.mode === 'op') && !inGame ? 'No planes in this one: it stays on the shelf. ' : settings.mode === 'army' && !inGame ? 'Yours when you earn your wings. ' : '') + (kind() === 'raid' && settings.type === 'bomber' ? 'Slow and tough' : T.line) + (kind() === 'raid' ? `. Carries ${LOAD[settings.type]} bombs` : '') + (inGame && me && settings.type !== me.type ? '. Yours from your next take-off' : '');
  const st = $('type-stats'); st.textContent = ''; ['Speed', 'Turning', 'Hull', 'Guns'].forEach((n, i) => { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('i'); a.textContent = n; b.style.setProperty('--v', T.stars[i] / 5); d.append(a, b); st.appendChild(d); });
}
function initMenu() {
  $('name').value = settings.name; $('name').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 14) || 'Pilot'; store.set('name', settings.name); }); buildColors(); buildChoices(); $('quality').value = Q;
  $('quality').addEventListener('change', e => { store.set('quality', e.target.value); if (!inGame) { const u = new URL(location.href); u.searchParams.delete('q'); location.href = u; } else setStatus('The new graphics setting applies next time you open the game.'); });
  for (const k of ['assist', 'autolock', 'invert', 'replay', 'sound', 'music']) { const box = $(k === 'replay' ? 'replay-on' : k); box.checked = settings[k]; box.addEventListener('change', e => { settings[k] = e.target.checked; store.set(k, settings[k]); if (k === 'sound') { sound.enabled = settings[k]; sound.unlock(); } if (k === 'music') sound.music = settings[k]; }); }
  document.addEventListener('click', e => { if (e.target.closest('.btn, .chip, summary')) sound.ui1('click', 0.4); });
  const room = cleanCode(params.get('room')); if (room) { $('join-code').textContent = room; toggle('join-box', true); toggle('main-buttons', false); if (store.get('name', null)) setTimeout(() => startJoin(room), 300); } // returning pilots go straight in from the link; first-timers can set a name and tap Join
  $('code-form').addEventListener('submit', e => { e.preventDefault(); const c = cleanCode($('code-input').value); if (c.length === 5) startJoin(c); else setStatus('Room codes have 5 letters and numbers.'); }); $('code-input').addEventListener('input', e => { e.target.value = cleanCode(e.target.value).toUpperCase(); });
  $('btn-share').onclick = async () => { const url = inviteLink(); if (navigator.share) { try { await navigator.share({ title: 'Toy Aces', text: 'Join my Toy Aces dogfight! Room ' + net.code.toUpperCase(), url }); return; } catch (e) { if (e.name === 'AbortError') return; } } $('btn-copy').click(); };
  $('btn-host').onclick = () => startHost(); $('btn-net').onclick = () => testConnection(); $('btn-solo').onclick = () => startSolo(); $('btn-join').onclick = () => startJoin(room); $('btn-resume').onclick = () => toggle('menu', false); $('btn-leave').onclick = () => { net.close(); location.href = location.pathname; };
  $('btn-menu').onclick = () => { document.exitPointerLock?.(); touch.reset?.(); $('pause-line').textContent = mode === 'solo' ? 'Paused' : 'Room ' + net.code.toUpperCase() + '. The match keeps going.'; toggle('btn-invite2', mode !== 'solo'); toggle('menu', true); toggle('resume-box', true); toggle('join-box', false); toggle('main-buttons', false); buildChoices(); }; $('btn-board').onclick = () => toggle('board', $('board').classList.contains('hidden')); $('btn-view').onclick = () => { camMode ^= 1; };
  $('btn-fs').onclick = () => toggle('ios-tip', true); $('btn-board2').onclick = () => $('btn-board').onclick(); $('btn-invite2').onclick = () => showInvite(); $('btn-invite').onclick = () => showInvite();
  const again = () => { if (mode === 'client') return; if (army.on) { army.begin(); army.shown = false; } else match.begin(); }; $('btn-reset').onclick = () => { toggle('board', false); again(); }; $('btn-again').onclick = again; for (const b of [$('btn-change'), $('btn-quit')]) b.onclick = () => $('btn-leave').onclick();
  $('btn-copy').onclick = async () => { const i = $('invite-link'); try { await navigator.clipboard.writeText(i.value); $('btn-copy').textContent = 'Copied'; } catch (e) { i.select(); $('btn-copy').textContent = 'Select and copy'; } setTimeout(() => $('btn-copy').textContent = 'Copy link', 2000); }; for (const b of document.querySelectorAll('.panel .close')) b.onclick = () => b.closest('.panel').classList.add('hidden');
}
function inviteLink() { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', net.code); const sig = params.get('signal'); if (sig) u.searchParams.set('signal', sig); return u.toString(); }
function showInvite() { if (mode !== 'host' && mode !== 'client') { hud.center('This match is just you and the bots.\nHost a match to play with friends.', 3); return; } $('invite-link').value = inviteLink(); $('invite-code').textContent = net.code.toUpperCase(); { const b = $('invite').querySelector('.close'); if (b && army.on) b.textContent = 'Start fighting'; } boardHost(); toggle('invite', true); }
// phones: full screen from the first tap. iPhones can't, so they get a button that explains the home screen way.
if (isTouch) {
  stayFullscreen(() => settings.fullscreen); toggle('btn-fs', !canFullscreen() && !isFullscreen()); toggle('fullscreen-row', canFullscreen());
  $('fullscreen').checked = settings.fullscreen; $('fullscreen').addEventListener('change', e => { settings.fullscreen = e.target.checked; store.set('fullscreen', settings.fullscreen); if (settings.fullscreen) goFullscreen(); else leaveFullscreen(); });
  for (const n of ['fullscreenchange', 'webkitfullscreenchange', 'orientationchange']) document.addEventListener(n, () => setTimeout(() => { onResize(); touch.reset(); }, 250));
}
function checkRotate() { toggle('rotate', isTouch && inGame && innerHeight > innerWidth * 1.05); }
addEventListener('resize', () => checkRotate()); addEventListener('orientationchange', () => setTimeout(checkRotate, 200));
function enterGame(m) {
  if (isTouch && settings.fullscreen) goFullscreen(); mode = m; inGame = true; sound.unlock(); document.body.classList.add('playing'); checkRotate(); toggle('menu', false); toggle('hud', true); touch.reset?.(); $('btn-invite').classList.toggle('hidden', m === 'solo');
  if (m === 'client') { respawn(me); updateBoard(); } else if (onFoot(settings.mode)) army.start(me); else match.begin({ mode: settings.mode, level: settings.level }); tagRoom(); pace?.fresh(); if (!army.on) { const L = []; if (m !== 'client' && match.alone) L.push(m === 'host' ? 'The house is yours until your friends arrive' : 'No bots: you have the house to yourself'); if (!isTouch) L.push('Click to steer with the mouse'); if (L.length) hud.center(L.join('.\n'), L.length > 1 ? 5 : 3); }
}
function makeMe(id) { me = addPlane(id, settings.name, settings.color, { type: settings.type }); cockpit = new Cockpit(overlay); }
async function testConnection() {
  const b = $('btn-net'), rows = $('net-rows'); b.disabled = true; b.textContent = 'Testing…'; rows.textContent = ''; $('net-verdict').textContent = ''; toggle('net-report', true);
  const row = (name, state, text) => { let dt = [...rows.children].find(x => x.tagName === 'DT' && x.textContent === name); if (!dt) { dt = document.createElement('dt'); dt.textContent = name; rows.append(dt, document.createElement('dd')); } dt.className = state; dt.nextSibling.textContent = text; };
  try { const { checkConnection } = await import('./netcheck.js?v=40'); $('net-verdict').textContent = await checkConnection(row); } catch (e) { console.error(e); $('net-verdict').textContent = 'The test could not run. Check your internet and try again.'; }
  b.disabled = false; b.textContent = 'Test again';
}
function busy(b, text) { for (const id of ['btn-host', 'btn-solo', 'btn-join', 'btn-join-code']) $(id).disabled = b; setStatus(text || ''); $('status').classList.toggle('busy', b); }
async function startSolo(bots = null) { if (mode) return; if (bots !== null) settings.bots = { ...settings.bots, ffa: bots, army: bots }; if (onFoot(settings.mode)) { busy(true, 'Unpacking the toy box…'); try { await army.load(); } catch (e) { console.error(e); busy(false, 'The army men could not load. Check your connection and try again.'); return; } busy(false); if (mode) return; } makeMe('me'); enterGame('solo'); }
// a sheet over the picture while something is being fetched; '' takes it away
function cover(text) { toggle('cover', !!text); $('cover-text').textContent = text || ''; }
// the friend's match is on foot: fetch the soldiers, then ask for a place
async function joinArmy(game) {
  me.alive = false; me.mesh.visible = false; me.respawnAt = Infinity; cover('Unpacking the toy box…'); try { await army.load(String(game || 'army')); } catch (e) { console.error(e); cover('The army men could not load.\nCheck your connection and try again'); setTimeout(() => { location.href = location.pathname; }, 3500); return; }
  const L = army.open(false); L.onStart = st => { army.start(me, st); cover(''); }; L.onWait = () => cover('This match is nearly over.\nYou are in the next one'); L.onFull = () => { cover('This mission is full.\nFour soldiers at most'); setTimeout(() => { location.href = location.pathname; }, 3500); }; net.send('host', { t: 'Ar' });
}
async function startHost() { const a = onFoot(settings.mode); if (a) { busy(true, 'Unpacking the toy box…'); try { await army.load(); } catch (e) { console.error(e); busy(false, 'The army men could not load. Check your connection and try again.'); return; } } busy(true, 'Opening a room…'); try { const code = makeCode(); await net.host(code); makeMe(net.myId); if (a) army.open(true); enterGame('host'); showInvite(); busy(false); } catch (e) { busy(false, e.message + (/claude|usercontent/.test(location.hostname) ? ' Online play does not work in this preview, but playing against bots does.' : '')); net.close(); } }
async function startJoin(code) {
  code = cleanCode(code); if (!code || mode) return; busy(true, 'Connecting to room ' + code.toUpperCase() + '…'); net.on('progress', t => setStatus(t));
  for (let attempt = 0; attempt < 2; attempt++) {
    try { await net.join(code); makeMe(net.myId); cover('Joining the match…'); enterGame('client'); net.send('host', { t: 'hello', name: settings.name, color: settings.color, ty: settings.type }); busy(false); try { history.replaceState(null, '', inviteLink()); } catch (e) { } return; }
    catch (e) { net.close(); if (attempt === 0 && e.kind !== 'empty' && e.kind !== 'blocked') { setStatus('Trying again…'); await new Promise(r => setTimeout(r, 800)); continue; } busy(false, e.message); toggle('join-box', false); toggle('main-buttons', true); $('code-input').value = code.toUpperCase(); return; }
  }
}

// a small handle for automated tests
window.__toyaces = { pace, touch, world, planes, camera, R, fx, props, nav, sound, hud, net, lock, rockets, input, keys, settings, pickups, step, render, startHost, startJoin, startSolo, setBots, recrew, addBot, killPlane, botRocket, fireRocket, steerRocket, ROCKET_SPEED, ROCKET_LIFE, onMyKill, applyDamage, army, match, powers, replay, cat, addPlane, G, swat, onDeath, get me() { return me; }, get mode() { return mode; }, get now() { return now; }, set myRockets(v) { myRockets = v; }, get myRockets() { return myRockets; }, set camMode(v) { camMode = v; }, summary: () => [...planes.values()].map(p => ({ id: p.id, name: p.name, alive: p.alive, hp: Math.round(p.hp), k: p.kills, d: p.deaths, pos: p.pos.toArray().map(v => +v.toFixed(2)), room: world.roomAt(p.pos).name })) };

initMenu(); addEventListener('pagehide', () => net.close());
frame(true); tune(); last = performance.now(); $('loading').classList.add('gone'); setTimeout(() => $('loading').remove(), 800); toggle('menu', true); requestAnimationFrame(loop);
