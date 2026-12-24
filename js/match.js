// The match itself: modes, bot levels, who is winning, the waves in Survival, and how it all ends.
// The host (or your own device, against bots) keeps the score; everyone else follows its messages.
import * as THREE from 'three';
import { lit } from './shaders.js?v=40';
import { TYPES } from './plane.js?v=40';
import { $ } from './hud.js?v=40';

const V3 = THREE.Vector3, _a = new V3(), clamp = THREE.MathUtils.clamp, pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
export const MODES = { ffa: { name: 'Free-for-all', goal: 15, line: 'Everyone for themselves. First to 15 kills wins.' }, teams: { name: 'Teams', goal: 25, line: 'Red against blue. First team to 25 kills wins.' }, survival: { name: 'Survival', goal: 0, line: 'Waves of raiders, and a boss every fifth. How long can you last?' }, army: { name: 'Army men', goal: 0, line: 'On foot, on the playroom floor, against bots or with friends. Every kill gives you a better gun, then wings.' }, hold: { name: 'Hold the Fort', goal: 150, line: 'Red army men against blue. Be alone in the fort and your flag scores every second. First to 150 wins.' }, raid: { name: 'Air Raid', goal: 0, line: 'Planes against army men. Three minutes to blow up five targets while the soldiers defend them, then the sides change places.' }, op: { name: 'Operation Marmalade', goal: 0, line: '' } };
export const TEAMS = [null, { name: 'Red', color: '#e2412f' }, { name: 'Blue', color: '#2f7fd6' }];
// skill: how hard it turns. err: how far its aim wanders. cone, range: when it shoots. burst: seconds firing, seconds resting.
// dmg: share of full damage. rocket: how often it uses rockets (0 never). dodge: chance to react to one. react: seconds before it opens fire. crowd: how much it avoids ganging up.
const LV = [
  { skill: 0.60, err: 0.20, cone: 0.24, range: 3.8, on: 0.5, off: 1.5, dmg: 0.5, rocket: 0, dodge: 0.1, react: 1.0, thr: 0.72, crowd: 5 },
  { skill: 0.80, err: 0.085, cone: 0.32, range: 5, on: 0.9, off: 0.7, dmg: 0.8, rocket: 0.6, dodge: 0.55, react: 0.45, thr: 0.88, crowd: 2.5 },
  { skill: 0.95, err: 0, cone: 0.4, range: 6, on: 9, off: 0, dmg: 1, rocket: 1, dodge: 1, react: 0, thr: 1, crowd: 0 }];
// bots: how many the host asked for. On your own that is exactly how many you meet; online they make way for friends, or friends come on top (settings.friends).
// In red vs blue the host is always red: red counts the bots flying with him, blue the ones against him. Twelve toys at most, everybody counted.
// In Air Raid rp is the number of planes and rs the number of soldiers, people included: whoever you and your friends are not, a bot is.
export const MOST = 12, BOTS = { ffa: 5, army: 7, red: 2, blue: 3, fr: 3, fb: 4, rp: 3, rs: 6 }, BOTMAX = { ffa: 11, army: 11, red: 5, blue: 6, fr: 5, fb: 6, rp: 4, rs: 8 };
// two sides. r, b: the bots the host asked for (his own side is red, and he is not one of them). h: people on each side. Returns the bots each side should have now
export function seats(r, b, h, add) { if (!add) { const even = b > 0 && r + 1 === b, n = Math.max(b, ...h); r = (even ? n : r + 1) - h[0]; b = (even ? n : b) - h[1]; } r = Math.max(0, r); b = Math.max(0, b); while (r + b > Math.max(0, MOST - h[0] - h[1])) if (r > b) r--; else b--; return [r, b]; }
// which side a newcomer joins: the one with fewer toys on it, bots included, then the one with fewer people, then the one that is behind
export function side(r, b, h, add, score) { const x = add ? h[0] + r : Math.max(r + 1, h[0]), y = add ? h[1] + b : Math.max(b, h[1]); return x !== y ? (x < y ? 1 : 2) : h[0] !== h[1] ? (h[0] < h[1] ? 1 : 2) : score[1] <= score[2] ? 1 : 2; }
export function botsFrom(o) { const r = {}; for (const k in BOTS) r[k] = Number.isInteger(o?.[k]) ? clamp(o[k], 0, BOTMAX[k]) : BOTS[k]; return r; }
export const LEVELS = { easy: { name: 'Easy', x: 0 }, normal: { name: 'Normal', x: 1 }, ace: { name: 'Ace', x: 2 } };
export function levelAt(x) { x = clamp(x, 0, 2); const i = Math.min(1, Math.floor(x)), k = x - i, o = {}; for (const q in LV[0]) o[q] = LV[i][q] + (LV[i + 1][q] - LV[i][q]) * k; return o; }

const PESTS = ['Moth', 'Gnat', 'Hornet', 'Midge', 'Wasp', 'Bluebottle', 'Earwig', 'Horsefly', 'Mosquito', 'Weevil', 'Flea', 'Beetle'], BOSSES = ['Baron von Crumb', 'Madame Mothball', 'The Duke of Dust', 'Count Cobweb'];
const RAIDER = '#3d3f49', RAIDER_TAG = '#ff8a66', BOSS = '#5b1d74', BREAK = 6;
const fill = (t, o) => t.replace(/\{(\w)\}/g, (_, k) => o[k]);
const NEWS = {
  lead: ['{n} takes the lead', '{n} grabs the crown', 'All hail {n}', '{n} rules the roost'],
  leadS: ['“I’m not even trying,” says pilot', 'Local cat unimpressed', 'Vases across the house fear the worst', 'Experts: “That is more than the others”', 'House insurance triples overnight', 'Tiny crown, enormous ego', 'Pilot last seen doing a victory roll'],
  over: ['{o} demands a recount', '{o} blames the sun', '{o} “was only warming up”', '{o} crying into a teacup, sources say', '{o} insists the sofa moved'],
  me: ['You take the lead', 'You steal the crown', 'New boss of the house: you'],
  meS: ['Local hero expected to be unbearable', 'Mother says she knew all along', 'Crown fits. Mostly', 'Autographs after the match, please', 'Everyone now aiming at you. Good luck'],
  lost: ['{n} steals your crown', 'You lose the lead to {n}'], lostS: ['Witnesses call it “a bit rude”', 'Crown still warm', 'Dignity last seen near the fireplace', 'Revenge reportedly on the menu'],
  team: ['{n} pulls ahead', '{n} takes the lead'], teamS: ['{o} “regrouping behind the sofa”', 'Teacups tremble', '{o} holds emergency meeting under the table'],
  point: ['{n} needs one more', 'One kill from glory: {n}'], pointMe: ['One more and it’s yours'], pointS: ['Rest of the house asked to do something', 'Somebody stop them'],
};

export class Match {
  constructor(G) { this.G = G; this.rules = { mode: 'ffa', level: 'normal', goal: 15 }; this.over = false; this.team = [0, 0, 0]; this.leader = null; this.stats = new Map(); this.out = new Set(); this.wave = 0; this.lives = 0; this.left = 0; this.queue = []; this.phase = ''; this.phaseT = 0; this.boss = null; this.pointed = null; }
  get auth() { return this.G.mode !== 'client'; }
  get teams() { return this.rules.mode === 'teams'; }
  get survival() { return this.rules.mode === 'survival'; }
  st(id) { let s = this.stats.get(id); if (!s) this.stats.set(id, s = { best: 0, run: 0, smash: 0, swat: 0, crash: 0 }); return s; }
  smashed(id, n = 1) { if (id && !this.over) this.st(id).smash += n; }
  humans() { return [...this.G.planes.values()].filter(p => !p.bot); }
  bots() { return [...this.G.planes.values()].filter(p => p.bot); }

  // ---------- starting ----------
  setRules(r) { const m = MODES[r?.mode] ? r.mode : 'ffa'; this.rules = { mode: m, level: LEVELS[r?.level] ? r.level : 'normal', goal: MODES[m].goal }; }
  // host or solo: a fresh round for everyone
  begin(rules) {
    const G = this.G; if (rules) this.setRules(rules); this.clear(); for (const p of this.bots()) if (p.raider || this.survival) G.dropPlane(p.id); for (const p of G.planes.values()) p.team = 0;
    if (this.teams) { G.me.team = 1; for (const p of this.humans()) if (!p.team) p.team = this.smaller(); }
    else if (this.survival) { for (const p of this.humans()) p.team = 1; this.lives = 3 + (this.humans().length - 1); this.phase = 'break'; this.phaseT = 3.5; }
    this.fill(); for (const p of G.planes.values()) { this.dress(p); p.lv = p.bot ? levelAt(LEVELS[this.rules.level].x) : null; }
    G.broadcast(this.hello('go')); G.respawnAll(); G.updateBoard(); this.announce();
  }
  hello(t) { const tm = {}; for (const p of this.G.planes.values()) tm[p.id] = p.team; return { t, rules: this.rules, tm, team: this.team, wv: this.survival ? this.waveMsg() : null, over: this.over ? 1 : 0 }; }
  // a client hears about the round
  follow(m, fresh) { const G = this.G; this.setRules(m.rules); if (fresh) this.clear(); if (Array.isArray(m.team)) this.team = m.team.map(Number); for (const [id, t] of Object.entries(m.tm || {})) { const p = G.planes.get(id); if (p) { p.team = +t || 0; this.dress(p); } } if (m.wv) this.followWave(m.wv, true); if (fresh) { G.respawnAll(); this.announce(); } else { this.quiet = true; if (m.over && !this.over) { this.over = this.shown = true; this.won = {}; this.endT = 0; G.hud.center('The next match starts in a moment', 25); } } G.updateBoard(); this.quiet = false; }
  clear() { const G = this.G; this.over = false; this.team = [0, 0, 0]; this.leader = null; this.leadT = 0; this.pointed = null; this.stats.clear(); this.out.clear(); this.wave = 0; this.left = 0; this.queue = []; this.phase = ''; this.boss = null; this.endT = 0; for (const p of G.planes.values()) { p.kills = p.deaths = 0; p.botStreak = 0; } G.powers.reset(); G.resetMine(); G.props.restore(); $('results').classList.add('hidden'); document.body.classList.remove('at-results'); G.hud.papers = []; }
  announce() { const M = MODES[this.rules.mode]; this.G.hud.center('', 0); if (this.alone) { this.G.hud.medal('Free flight'); return; } this.G.hud.medal(this.survival ? 'Survival' : this.teams ? 'Red vs Blue' : 'First to ' + M.goal); }
  // paint: teams wear red and blue, raiders are dark, everyone else keeps their own colour
  dress(p) { const c = p.raider ? (p.boss ? BOSS : RAIDER) : this.teams && p.team ? TEAMS[p.team].color : p.own || p.color; p.own ||= p.color; p.tag = p.raider ? RAIDER_TAG : null; if (p.color !== c) p.setColor(c); }
  // nobody to fight: no bots, and no friends yet
  get alone() { return !this.survival && !!this.G.me && ![...this.G.planes.values()].some(p => p !== this.G.me && this.G.foe(p, this.G.me)); }
  // bots per side (free-for-all: all in the first), after friends have taken their places
  want() {
    const B = this.G.settings.bots, add = this.G.settings.friends === 'add', H = this.humans(), room = MOST - H.length; if (!this.teams) return [clamp(add ? B.ffa : B.ffa - (H.length - 1), 0, room)];
    return seats(B.red, B.blue, this.people(), add);
  }
  people() { const h = [0, 0]; for (const p of this.humans()) if (p.team) h[p.team - 1]++; return h; }
  smaller() { const S = this.G.settings; return side(S.bots.red, S.bots.blue, this.people(), S.friends === 'add', this.team); }
  // bring the bots in line with what the host asked for; the ones with the fewest kills leave first
  fill() {
    if (!this.auth || this.over || this.survival) return; const G = this.G, W = this.want(), last = L => L.reduce((a, b) => (b.kills <= a.kills ? b : a));
    if (!this.teams) { let L; while ((L = this.bots()).length > W[0]) G.dropPlane(last(L).id); for (let n = W[0] - this.bots().length; n > 0; n--) G.addBot(); G.updateBoard(); return; }
    const spare = this.bots().filter(p => !p.team); for (const t of [1, 2]) { const mates = () => this.bots().filter(p => p.team === t); while (mates().length > W[t - 1]) G.dropPlane(last(mates()).id); while (mates().length < W[t - 1]) { const b = spare.pop(); if (b) { b.team = t; this.dress(b); } else G.addBot({ team: t }); } } for (const b of spare) G.dropPlane(b.id); G.updateBoard();
  }
  joined(p) { if (this.teams) { p.team = 0; p.team = this.smaller(); this.dress(p); } else if (this.survival) { p.team = 1; this.lives++; this.sendWave(); } this.fill(); }
  left_(p) { this.stats.delete(p.id); this.out.delete(p.id); if (this.survival) this.checkLost(); else this.fill(); if (this.leader === p.id) this.leader = null; }

  // ---------- scoring (host or solo) ----------
  onDeath(m) {
    const G = this.G, v = G.planes.get(m.id), k = m.by && G.planes.get(m.by); if (!v || this.over) return; v.deaths++; const sv = this.st(v.id); sv.run = 0; if (m.by === 'cat') sv.swat++; else if (!k || k === v) sv.crash++;
    if (k && k !== v && G.foe(k, v)) { k.kills++; const sk = this.st(k.id); sk.run++; sk.best = Math.max(sk.best, sk.run); if (k.team) this.team[k.team]++; }
    if (this.survival) { if (v.raider) { this.left = Math.max(0, this.left - 1); if (v.boss) { this.lives++; this.boss = null; G.hud.medal('Boss down'); G.hud.center('One extra life', 2); } this.sendWave(); } else { if (this.lives > 0) this.lives--; else this.out.add(v.id); this.sendWave(); this.checkLost(); } return; }
    const g = this.rules.goal, w = this.teams ? [1, 2].find(t => this.team[t] >= g) : k && k.kills >= g && k !== v ? k.id : null; if (w) this.finish({ w: this.teams ? null : w, tm: this.teams ? w : 0, f: [k?.id || null, v.id] });
  }
  scores() { const s = {}; for (const p of this.G.planes.values()) s[p.id] = [p.kills, p.deaths]; return { t: 'scores', s, team: this.team }; }

  // ---------- who's in front ----------
  checkLead() {
    const G = this.G; if (this.over || this.survival || !G.me) return; const rows = [...G.planes.values()].sort((a, b) => b.kills - a.kills), top = rows[0]; if (!top || top.kills < 1) { this.leader = null; return; }
    if (this.teams) { const [, r, b] = this.team, t = r === b ? this.leadT || 0 : r > b ? 1 : 2, mvp = rows.find(p => p.team === t); if (mvp && (!this.leader || G.planes.get(this.leader)?.team !== t || mvp.kills > (G.planes.get(this.leader)?.kills ?? 0))) this.leader = mvp.id; if (t && t !== this.leadT) { const first = !this.leadT; this.leadT = t; if (!this.quiet && (!first || Math.max(r, b) > 1)) { const o = { n: TEAMS[t].name, o: TEAMS[3 - t].name }; this.paper(fill(pick(NEWS.team), o), fill(pick(NEWS.teamS), o), TEAMS[t].color, G.me.team === t); } } this.matchPoint(Math.max(r, b), TEAMS[t]?.name, TEAMS[t]?.color, false); return; }
    const tied = rows.filter(p => p.kills === top.kills), cur = G.planes.get(this.leader); if (tied.length > 1) { if (cur && tied.includes(cur)) return; this.leader = cur && cur.kills === top.kills ? cur.id : null; return; }
    if (top.id !== this.leader) { const was = cur; this.leader = top.id; if (!this.quiet && (top.kills > 1 || was)) this.leadNews(top, was); } this.matchPoint(top.kills, top.name, top.color, top === G.me);
  }
  leadNews(p, was) {
    const G = this.G, o = { n: p.name, o: was?.name }, mine = p === G.me, lost = was === G.me; const h = mine ? NEWS.me : lost ? NEWS.lost : NEWS.lead, s = mine ? (was && Math.random() < 0.4 ? NEWS.over : NEWS.meS) : lost ? NEWS.lostS : was && Math.random() < 0.55 ? NEWS.over : NEWS.leadS; this.paper(fill(pick(h), o), fill(pick(s), o), p.color, mine, p.type);
    this.crownFrom = was && was.mesh.visible ? was.pos.clone() : null; this.crownT = 0;
  }
  matchPoint(k, name, color, mine) { if (k !== this.rules.goal - 1 || this.pointed === name || this.quiet) return; this.pointed = name; this.paper(fill(pick(mine ? NEWS.pointMe : NEWS.point), { n: name }), pick(NEWS.pointS), color, mine); }
  paper(head, sub, color, good, type = 'fighter') { this.G.hud.paper({ head, sub, color, type }); this.G.sound.ui1(good ? 'fanfare' : 'kazoo', 0.6); }
  // the leader wears a little gold crown, so everyone knows who to chase
  crownMesh() {
    const G = this.G, M = o => G.addDyn(lit(new THREE.MeshStandardMaterial(o), { quality: G.Q })), gold = M({ color: '#f0b93c', metalness: 1, roughness: 0.22, side: THREE.DoubleSide, emissive: '#ff9d20', emissiveIntensity: 0.12 }), red = M({ color: '#c0182a', roughness: 0.12 }), blue = M({ color: '#1f5fd0', roughness: 0.12 }), g = new THREE.Group();
    const N = 60, R = 0.021, P = [], I = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, u = (i / N * 5) % 1, h = 0.011 + 0.015 * Math.pow(1 - Math.abs(u * 2 - 1), 1.3), f = 1 + 0.22 * (h / 0.026); P.push(Math.cos(a) * R, 0, Math.sin(a) * R, Math.cos(a) * R * f, h, Math.sin(a) * R * f); if (i < N) { const b = i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); c.setIndex(I); c.computeVertexNormals(); const add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; }; add(c, gold); add(new THREE.TorusGeometry(R + 0.0006, 0.0021, 8, 40), gold, 0, 0.0018).rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * Math.PI * 2; add(new THREE.SphereGeometry(0.0030, 12, 10), gold, Math.cos(a) * R * 1.23, 0.0275, Math.sin(a) * R * 1.23); add(new THREE.SphereGeometry(0.0027, 12, 10), i % 2 ? red : blue, Math.cos(a) * (R + 0.0015), 0.0082, Math.sin(a) * (R + 0.0015)).scale.set(1, 1.3, 1); } g.visible = false; G.scene.add(g); return g;
  }
  moveCrown(dt, poseOf) {
    const G = this.G, id = this.over ? this.won?.w || null : this.leader, p = id && G.planes.get(id); if (!p || this.survival) { if (this.crown) this.crown.visible = false; return; } const c = this.crown ||= this.crownMesh(), m = p.mesh; if (!m.visible && !poseOf) { c.visible = false; this.crownFrom = null; return; }
    const up = _a.set(0, 0.044, 0.004).multiplyScalar(p.size * p.T.scale).applyQuaternion(m.quaternion), t = this.crownT = (this.crownT ?? 9) + dt; c.position.copy(m.position).add(up); c.position.y += 0.012 + Math.sin(G.now * 5) * 0.004; if (this.crownFrom && t < 0.9) { const k = t / 0.9, e = k * k * (3 - 2 * k); c.position.lerpVectors(this.crownFrom, c.position.clone(), e).setY(c.position.y + Math.sin(k * Math.PI) * 0.5); if (Math.random() < dt * 60) G.fx.part(2, c.position, null, 0.02, 0.5, { col: '#ffd36a', k: 4 }); }
    c.quaternion.copy(m.quaternion); c.rotateY(G.now * 0.9); c.scale.setScalar(Math.max(0.7, p.size) * (t < 0.9 && this.crownFrom ? 1 + Math.sin(t / 0.9 * Math.PI) * 1.4 : 1)); c.visible = !(p === G.me && G.camMode === 1 && !this.over); if (c.visible && Math.random() < dt * 2.5) G.fx.part(2, _a.set(rnd(-0.03, 0.03), rnd(0, 0.03), rnd(-0.03, 0.03)).add(c.position), null, 0.012, 0.35, { col: '#fff0c0', k: 6 });
  }

  // ---------- survival ----------
  waveMsg() { return { t: 'wv', n: this.wave, left: this.left, lives: this.lives, ph: this.phase, s: +this.phaseT.toFixed(1), out: [...this.out], boss: this.boss }; }
  sendWave() { this.G.broadcast(this.waveMsg()); }
  followWave(m, quiet) { const was = this.phase, n = this.wave; this.wave = +m.n || 0; this.left = +m.left || 0; this.lives = +m.lives || 0; this.phase = m.ph; this.phaseT = +m.s || 0; this.out = new Set(m.out || []); this.boss = m.boss || null; if (!quiet && was !== this.phase) this.shout(n); }
  shout(before) { const G = this.G; if (this.phase === 'fight') { const b = this.wave % 5 === 0; G.hud.medal(b ? 'Boss wave' : 'Wave ' + this.wave); G.sound.ui1(b ? 'boss' : 'fanfare', 0.6); if (b) G.hud.center(BOSSES[(this.wave / 5 - 1) % BOSSES.length] + ' has arrived', 3); } else if (this.phase === 'break' && this.wave > 0) { G.hud.medal('Wave ' + this.wave + ' cleared'); G.sound.ui1('streak', 0.6); } void before; }
  // who comes in wave n: more each time, better pilots, then racers and bombers, and a boss every fifth
  plan(n) { const L = [], boss = n % 5 === 0, c = boss ? 2 + Math.floor(n / 5) : Math.min(12, 2 + Math.floor(n * 0.9)); if (boss) L.push({ boss: 1 }); for (let i = 0; i < c; i++) { const r = Math.random(); L.push({ type: n > 3 && r < 0.2 ? 'bomber' : n > 1 && r < 0.55 ? 'racer' : 'fighter' }); } return L; }
  startWave() {
    this.wave++; const L = this.plan(this.wave), more = this.humans().length - 1; for (let i = 0; i < more * Math.ceil(this.wave / 3); i++) L.push({ type: pick(['fighter', 'racer']) }); this.queue = L; this.left = L.length; this.phase = 'fight'; this.phaseT = 0; this.spawnT = 0; this.shout(); this.sendWave();
  }
  spawnRaider(o) {
    const G = this.G, x = LEVELS[this.rules.level].x * 0.7 + this.wave * 0.065 - 0.13, n = this.wave / 5; if (o.boss) { const name = BOSSES[(n - 1) % BOSSES.length], p = G.addBot({ name, type: 'bomber', team: 2, raider: 1, boss: 1, big: 2.1, hp: Math.round((420 + 160 * n) * (1 + 0.5 * (this.humans().length - 1)) * [0.7, 1, 1.25][LEVELS[this.rules.level].x]), pace: 0.95, lv: { ...levelAt(x + 0.4), rocket: 1.6, dodge: 0, range: 6 } }); this.boss = p.id; this.sendWave(); return; }
    G.addBot({ name: pick(PESTS), type: o.type, team: 2, raider: 1, hp: Math.round(TYPES[o.type].hp * 0.62), lv: levelAt(x) });
  }
  update(dt) {
    const G = this.G; if (!this.survival || this.over || !this.auth) { if (this.survival && this.phaseT > 0) this.phaseT -= dt; return; }
    if (this.phase === 'break') { if ((this.phaseT -= dt) <= 0) this.startWave(); return; }
    if (this.phase !== 'fight') return; const cap = (G.Q === 'low' || G.isTouch ? 4 : 5) + Math.max(0, this.humans().length - 1), up = this.bots().filter(p => p.alive).length;
    if (this.queue.length && up < cap && (this.spawnT -= dt) <= 0) { this.spawnT = 0.9; this.spawnRaider(this.queue.shift()); }
    if (this.left <= 0 && !this.queue.length) { this.phase = 'break'; this.phaseT = BREAK; if (this.out.size) { this.lives += this.out.size; this.out.clear(); } if (this.wave % 3 === 0) { this.lives++; G.hud.center('One extra life', 2); } for (const p of this.humans()) if (p.alive && G.simulates(p)) p.hp = Math.min(p.hpMax, p.hp + 40); this.shout(); this.sendWave(); }
  }
  checkLost() { const H = this.humans(); if (!this.over && H.length && H.every(p => this.out.has(p.id))) this.finish({ w: null, tm: 0, lost: 1, wave: this.wave }); }
  canFly(p) { return !this.over && !this.out.has(p.id); }

  // ---------- the end ----------
  finish(o) { const st = {}; for (const p of this.G.planes.values()) { const s = this.st(p.id); st[p.id] = [p.kills, p.deaths, s.best, s.smash, s.swat, s.crash]; } const m = { t: 'end', ...o, team: this.team, st }; this.G.broadcast(m); this.end(m); }
  end(m) {
    if (this.over) return; const G = this.G; this.over = true; this.won = m; this.endT = 0; this.shown = false; if (Array.isArray(m.team)) this.team = m.team; G.hud.papers = []; for (const [id, s] of Object.entries(m.st || {})) { const p = G.planes.get(id); if (p) { p.kills = s[0]; p.deaths = s[1]; } }
    const w = m.w && G.planes.get(m.w), mine = w === G.me || (m.tm && m.tm === G.me?.team); G.hud.medal(m.lost ? 'House lost' : mine ? 'You win!' : m.tm ? TEAMS[m.tm].name + ' wins' : (w?.name || 'Someone') + ' wins'); G.sound.ui1(mine ? 'victory' : m.lost ? 'defeat' : 'fanfare', 0.7); G.updateBoard();
    if (m.f?.[0] && m.f[1]) G.replay.final(m.f[0], m.f[1]);
  }
  // called every frame once the match is decided
  after(dt) { this.endT += dt; if (!this.shown && this.endT > 1.4 && !this.G.replay.busy) { this.shown = true; this.results(); } if (this.shown && this.G.mode === 'host') { const s = Math.ceil(25 - this.endT + (this.at || 0)); const b = $('btn-again'); b.textContent = `Play again (${Math.max(0, s)})`; if (s <= 0) this.begin(); } }
  results() {
    const G = this.G, m = this.won, me = G.me, P = id => G.planes.get(id), w = P(m.w), mine = w === me || (m.tm && m.tm === me?.team); this.at = this.endT; const T = (id, t) => { $(id).textContent = t; }, rows = [...G.planes.values()].filter(p => !p.raider).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    let head, sub; if (m.lost) { const best = G.store.get('best.' + this.rules.level, 0), n = Math.max(0, m.wave - 1); if (n > best) G.store.set('best.' + this.rules.level, n); head = n ? `You survived ${n} wave${n > 1 ? 's' : ''}` : 'Raiders take the house'; sub = n > best && n ? 'A new record. The teacups salute you' : best ? `Your record on ${LEVELS[this.rules.level].name} is ${best}` : 'The raiders are now eating the biscuits'; }
    else if (m.tm) { head = `${TEAMS[m.tm].name} rules the house`; sub = `${this.team[m.tm]} kills to ${this.team[3 - m.tm]}. ${TEAMS[3 - m.tm].name} blames the cat`; } else { const r = rows.find(p => p !== w); head = mine ? 'You rule the house' : `${w?.name || 'A mystery pilot'} rules the house`; sub = r ? (mine ? `${r.name} finishes second and is taking it badly` : `${r.name} ${r === me ? 'finish' : 'finishes'} second`.replace(me?.name || '\0', 'You')) : ''; }
    T('res-head', head); T('res-sub', sub); $('results').style.setProperty('--c', m.tm ? TEAMS[m.tm].color : w?.color || '#8a2a1c'); const body = $('res-body'); body.textContent = '';
    for (const p of rows) { const s = m.st?.[p.id] || [p.kills, p.deaths, 0, 0, 0, 0], tr = document.createElement('tr'); if (p === me) tr.className = 'me'; for (const v of [p.name + (p === me ? ' (you)' : ''), s[0], s[1], s[2], s[3]]) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); } tr.firstChild.style.setProperty('--c', p.color); body.appendChild(tr); }
    const box = $('res-awards'); box.textContent = ''; const top = i => rows.map(p => [p, (m.st?.[p.id] || [])[i] || 0]).sort((a, b) => b[1] - a[1])[0]; const A = []; let x = top(4); if (x?.[1]) A.push(['Marmalade’s favourite toy', x[0].name, `swatted ${x[1]}×`]); x = top(3); if (x?.[1] > 2) A.push(['Bull in the china shop', x[0].name, `${x[1]} things broken`]); x = top(2); if (x?.[1] > 2) A.push(['Hot streak', x[0].name, `${x[1]} in a row`]); x = top(5); if (x?.[1]) A.push(['Closest friend of the furniture', x[0].name, `crashed ${x[1]}×`]);
    for (const [t, n, d] of A.slice(0, 3)) { const e = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); e.append(t); b.textContent = n; s.textContent = d; e.append(b, s); box.appendChild(e); }
    const lead = G.mode !== 'client'; $('btn-again').classList.toggle('hidden', !lead); $('btn-change').classList.toggle('hidden', !lead); $('res-wait').classList.toggle('hidden', lead); $('btn-again').textContent = 'Play again'; document.exitPointerLock?.(); $('board').classList.add('hidden'); $('menu').classList.add('hidden'); document.body.classList.remove('menu-open'); document.body.classList.add('at-results'); $('results').classList.remove('hidden');
  }

  // ---------- the strip at the top of the screen ----------
  strip() {
    const G = this.G, me = G.me; if (!me) return null; if (this.survival) return { k: 'w', a: this.wave ? (this.phase === 'break' ? `Wave ${this.wave + 1} in ${Math.max(1, Math.ceil(this.phaseT))}` : `Wave ${this.wave}`) : `First wave in ${Math.max(1, Math.ceil(this.phaseT))}`, b: this.phase === 'fight' ? `${this.left} left` : '', lives: this.lives };
    if (this.alone && !this.over) return { k: 'f', n: 'Free flight', v: '', c: null, y: null, g: 0, crown: false };
    if (this.teams) return { k: 't', r: this.team[1], b: this.team[2], g: this.rules.goal, me: me.team }; const l = G.planes.get(this.leader); return { k: 'f', n: l ? (l === me ? 'You lead' : l.name) : 'First to ' + this.rules.goal, v: l ? l.kills : '', c: l?.color, y: l && l !== me ? me.kills : null, g: this.rules.goal, crown: !!l };
  }
}
