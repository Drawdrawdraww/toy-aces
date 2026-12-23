// The eight guns: what they do, how they kick, and how they are held and reloaded.
// Distances are in game units: 1 is about 20 of a soldier's metres. Hold and reload positions are in a soldier's metres, from the grip.
const D = Math.PI / 180, B = 0.056;
// dmg a hit (head: multiplied by hs), n pellets, rpm, spread in radians from the hip (sp) and aimed (as), fall: full damage up to the first distance, the last number is what is left past the second
// rec: v and h degrees of kick a shot, pat: which way it climbs, back/rot/roll: how the gun jumps, set: how fast it settles
export const GUNS = [
  { k: 'pistol', name: 'Pistol', dmg: 35, hs: 2.2, rpm: 430, mag: 15, rl: 1.45, re: 1.85, sp: 0.016, as: 0.0016, fall: [1.0, 2.4, 0.7], fov: 64, v: 34, run: 1.04, far: 2.6, ads: 0.15, rec: { v: 0.95, h: 0.30, back: 0.030, rot: 7.5, roll: 3.0, set: 9, shake: 0.22 } },
  { k: 'smg', name: 'Submachine gun', dmg: 25, hs: 1.6, rpm: 850, auto: 1, mag: 30, rl: 1.75, re: 2.25, sp: 0.020, as: 0.0045, fall: [0.7, 1.9, 0.62], fov: 62, v: 34, run: 1.02, far: 2.0, ads: 0.17, rec: { v: 0.34, h: 0.20, pat: [0, .2, .5, .3, -.3, -.8, -1, -.6, .2, .8, 1, .6, 0, -.5, -.9, -.4, .4, .8], back: 0.016, rot: 1.5, roll: 1.4, set: 8, shake: 0.13 } },
  { k: 'shotgun', name: 'Shotgun', dmg: 19, hs: 1.25, n: 10, rpm: 78, mag: 6, one: 0.50, sp: 0.027, as: 0.018, fall: [0.65, 1.9, 0.42], fov: 64, v: 32, run: 0.98, far: 0.9, pump: 1, ads: 0.20, rec: { v: 3.3, h: 0.9, back: 0.070, rot: 9.5, roll: 5.0, set: 6, shake: 0.62 } },
  { k: 'rifle', name: 'Assault rifle', dmg: 30, hs: 1.7, rpm: 680, auto: 1, mag: 30, rl: 2.0, re: 2.55, sp: 0.019, as: 0.0016, fall: [1.6, 3.4, 0.78], fov: 55, v: 42, run: 0.97, far: 3.2, ads: 0.20, rec: { v: 0.46, h: 0.19, pat: [0, .1, .3, .4, .2, -.1, -.5, -.9, -1, -.8, -.3, .3, .8, 1, 1, .6, 0, -.5, -.8, -.6, -.1, .5, .8, .5, 0], back: 0.022, rot: 1.9, roll: 1.6, set: 7, shake: 0.17 } },
  { k: 'sniper', name: 'Sniper rifle', dmg: 130, hs: 2, rpm: 46, mag: 5, rl: 2.6, re: 3.1, sp: 0.055, as: 0.0002, fall: [9, 10, 1], fov: 17, v: 60, run: 0.93, far: 5.5, pump: 1, scope: 1, ads: 0.27, rec: { v: 4.2, h: 0.8, back: 0.085, rot: 8, roll: 3.5, set: 4.5, shake: 0.70 } },
  { k: 'mg', name: 'Machine gun', dmg: 28, hs: 1.5, rpm: 720, auto: 1, mag: 60, rl: 4.1, re: 4.6, sp: 0.032, as: 0.0042, fall: [1.7, 3.4, 0.75], fov: 58, v: 42, run: 0.86, far: 3, ads: 0.29, rec: { v: 0.40, h: 0.28, pat: [.3, -.2, .5, .8, -.4, -1, .6, 1, -.3, -.8, .2, .9, -.6, -.2, .7], back: 0.026, rot: 1.5, roll: 2.2, set: 6, shake: 0.24 } },
  { k: 'launcher', name: 'Grenade launcher', dmg: 130, rpm: 84, mag: 6, one: 0.62, sp: 0.018, as: 0.006, fov: 62, v: 3.2, run: 0.90, boom: 0.25, arc: 1, far: 2.4, ads: 0.24, rec: { v: 2.6, h: 0.6, back: 0.060, rot: 8, roll: 3.5, set: 6, shake: 0.48 } },
  { k: 'bazooka', name: 'Bazooka', dmg: 190, rpm: 60, mag: 1, rl: 2.6, re: 2.6, sp: 0.014, as: 0.003, fov: 58, v: 4.6, run: 0.85, boom: 0.31, far: 3.6, ads: 0.30, rec: { v: 3.6, h: 1.2, back: 0.060, rot: 5, roll: 5, set: 5, shake: 0.85 } },
];
export const byKey = Object.fromEntries(GUNS.map(g => [g.k, g]));

// Where the gun sits on screen. hip: from the eye. adsZ: how far the sight is from the eye when aiming. R, L: wrists on the gun [x, y, z], turns in degrees [x, y, z] and finger pose.
const R0 = [[0.020, 0.0125, 0.0895], [-18, 5, -84], 'fire'];
export const HOLD = {
  pistol: { hip: [0.094, -0.158, -0.36], tilt: [1.0, 3.5, -2], adsZ: -0.33, R: [[0.0215, 0.0145, 0.0840], [-15, 4, -84], 'fire'], L: [[-0.0320, -0.0080, 0.0800], [-14, -22, 78], 'wrap'], er: [0.17, -0.34, 0.36], el: [-0.20, -0.34, 0.36] },
  smg: { hip: [0.110, -0.166, -0.27], tilt: [0.5, 3, -3], adsZ: -0.160, R: R0, L: [[-0.0245, -0.0230, -0.1530], [-6, -14, 84], 'post'], er: [0.22, -0.30, 0.34], el: [-0.20, -0.36, 0.22] },
  shotgun: { hip: [0.120, -0.166, -0.25], tilt: [0.5, 3, -4], adsZ: -0.27, R: [[0.0195, 0.0090, 0.0950], [-18, 5, -84], 'fire'], L: [[-0.0140, -0.0330, -0.3050], [18, -22, 158], 'fore'], er: [0.22, -0.30, 0.34], el: [-0.24, -0.36, 0.14] },
  rifle: { hip: [0.114, -0.172, -0.25], tilt: [0.5, 3, -3.5], adsZ: -0.150, R: R0, L: [[-0.0270, 0.0020, -0.2350], [10, -20, 128], 'fore'], er: [0.22, -0.30, 0.34], el: [-0.24, -0.36, 0.14] },
  sniper: { hip: [0.122, -0.172, -0.23], tilt: [0.5, 3, -4], adsZ: -0.24, R: R0, L: [[-0.0170, -0.0130, -0.2100], [14, -20, 146], 'fore'], er: [0.22, -0.30, 0.34], el: [-0.24, -0.36, 0.14] },
  mg: { hip: [0.124, -0.186, -0.22], tilt: [0.5, 3, -4], adsZ: -0.160, R: [[0.0215, 0.0060, 0.0920], [-14, 5, -84], 'fire'], L: [[-0.0210, -0.0060, -0.2700], [12, -20, 142], 'fore'], er: [0.22, -0.30, 0.34], el: [-0.24, -0.38, 0.14] },
  launcher: { hip: [0.122, -0.174, -0.25], tilt: [0.5, 3, -4], adsZ: -0.23, R: [[0.0215, -0.0010, 0.0890], [-13, 5, -84], 'fire'], L: [[-0.0255, -0.0040, -0.2010], [-6, -14, 84], 'post'], er: [0.22, -0.30, 0.34], el: [-0.20, -0.36, 0.22] },
  bazooka: { hip: [0.180, -0.150, -0.24], tilt: [0, 2, 0], adsZ: -0.30, R: [[0.0215, 0.0090, 0.0850], [-12, 5, -84], 'fire'], L: [[-0.0250, 0.0250, -0.1900], [-6, -14, 84], 'post'], er: [0.24, -0.30, 0.34], el: [-0.16, -0.36, 0.22] },
};

// ---- reloading ----
// gun: [time, move x y z, turn x y z]. left: [time, wrist, turn, pose] or [time] for its usual place. carry: a part the left hand holds between two times, and where it holds it.
// ev: [time, sound, loudness, what else]. bolt: [time, 0 shut to 1 open]
const away = [[-0.14, -0.40, 0.10], [-20, 10, 60], 'mag'];
const mag = (o) => {
  const { t, e, h, tilt, m } = o, [a, b, c, d] = m; // a hand on the magazine, b out, c back in, d seated
  const gun = [[0, 0, 0, 0, 0, 0, 0], [a, ...tilt], [b, tilt[0], tilt[1] - 0.006, tilt[2], tilt[3] + 3, tilt[4], tilt[5] + 3], [(b + c) / 2, tilt[0] - 0.004, tilt[1] + 0.004, tilt[2], tilt[3] - 1, tilt[4] + 2, tilt[5] - 2], [c, ...tilt], [d, tilt[0], tilt[1] + 0.012, tilt[2], tilt[3] - 2.5, tilt[4], tilt[5]], [d + 0.14, ...tilt]];
  const left = [[0], [a, ...h], [b, [h[0][0] - 0.012, h[0][1] - 0.13, h[0][2] + 0.012], h[1], h[2]], [b + 0.13, ...away], [c - 0.17, [h[0][0] - 0.030, h[0][1] - 0.17, h[0][2] + 0.030], [h[1][0] + 10, h[1][1], h[1][2] - 8], h[2]], [c, [h[0][0], h[0][1] - 0.040, h[0][2] + 0.004], h[1], h[2]], [d, ...h], [d + 0.06, ...h]];
  const T = { gun, left, carry: { part: 'mag', at: h, from: a + 0.02, to: d, swap: b + 0.13 }, ev: [[a, 'mag_grab', 0.5], [b - 0.05, 'mag_out', 0.9, 'jolt'], [c, 'mag_touch', 0.5], [d, 'mag_in', 1, 'slap'], [d, null, 0, 'full']] };
  const T2 = JSON.parse(JSON.stringify(T)), end = [t - 0.02, 0, 0, 0, 0, 0, 0]; T.gun.push(end); T.left.push([t - 0.12]); T2.empty = 1; const x = o.x; if (x) { T2.gun.push(...x.gun, [e - 0.02, 0, 0, 0, 0, 0, 0]); T2.left.push(...x.left, [e - 0.10]); T2.ev.push(...x.ev); T2.bolt = x.bolt; } return [T, T2];
};
const MH = { pistol: [[-0.0060, -0.1300, 0.0850], [58, -6, 172], 'mag'], smg: [[-0.0320, -0.1080, -0.0350], [-6, -18, 82], 'mag'], rifle: [[-0.0320, -0.1080, -0.0560], [-18, -18, 82], 'mag'], sniper: [[-0.0300, -0.0560, -0.0260], [0, -18, 88], 'mag'], mg: [[-0.0760, -0.0800, -0.0300], [0, -24, 78], 'mag'] };
const RL = {};
RL.pistol = mag({ t: 1.45, e: 1.85, h: MH.pistol, tilt: [-0.030, 0.088, -0.010, 20, 20, -24], m: [0.20, 0.36, 0.86, 1.02], x: { gun: [[1.20, -0.034, 0.066, -0.01, 8, 20, 14], [1.42, -0.034, 0.064, 0.014, 11, 20, 17], [1.50, -0.020, 0.056, -0.012, 4, 12, 8]], left: [[1.22, [-0.0820, 0.1060, 0.0560], [-10, -76, 6], 'pinch'], [1.40, [-0.0820, 0.1060, 0.0930], [-10, -76, 6], 'pinch'], [1.48, [-0.0900, 0.1180, 0.1100], [-10, -70, 6], 'open']], ev: [[1.38, 'slide_back', 0.8, 'jolt'], [1.47, 'slide_fwd', 1, 'slap']], bolt: [[0, 1], [1.24, 1], [1.40, 1.12], [1.47, 0]] } });
RL.smg = mag({ t: 1.75, e: 2.25, h: MH.smg, tilt: [-0.034, 0.082, 0.000, 14, 18, -30], m: [0.24, 0.42, 1.02, 1.20], x: { gun: [[1.46, -0.02, 0.020, 0.01, 6, 12, 10], [1.68, -0.02, 0.020, 0.03, 9, 12, 14], [1.78, -0.01, 0.018, -0.006, 2, 8, 6]], left: [[1.48, [-0.0560, 0.0980, -0.0640], [30, -30, 140], 'hook'], [1.66, [-0.0560, 0.0980, 0.0100], [30, -30, 140], 'hook'], [1.76, [-0.0800, 0.1100, 0.0200], [30, -30, 130], 'open']], ev: [[1.62, 'bolt_back', 0.8, 'jolt'], [1.74, 'bolt_fwd', 1, 'slap']], bolt: [[0, 1], [1.46, 0.35], [1.66, 1], [1.74, 0]] } });
RL.rifle = mag({ t: 2.0, e: 2.55, h: MH.rifle, tilt: [-0.036, 0.086, 0.000, 15, 18, -32], m: [0.27, 0.48, 1.16, 1.36], x: { gun: [[1.66, -0.028, 0.052, 0.0, 6, 14, -4], [1.80, -0.028, 0.054, 0.004, 8, 15, -2], [1.90, -0.018, 0.040, -0.008, 3, 9, 2]], left: [[1.66, [-0.0400, 0.0060, -0.0240], [-6, -24, 74], 'mag'], [1.79, [-0.0520, 0.0140, -0.0220], [-6, -24, 74], 'open'], [1.86, [-0.0360, 0.0140, -0.0220], [-6, -24, 74], 'open'], [1.96, [-0.0700, 0.0100, -0.0300], [-6, -24, 74], 'open']], ev: [[1.86, 'bolt_fwd', 1, 'slap']], bolt: [[0, 1], [1.86, 1], [1.90, 0]] } });
RL.sniper = mag({ t: 2.6, e: 3.1, h: MH.sniper, tilt: [-0.034, 0.078, 0.000, 14, 17, -28], m: [0.34, 0.60, 1.50, 1.74], x: { gun: [[2.1, 0, 0.01, 0.01, 4, 4, 6], [2.5, 0, 0.012, 0.02, 5, 4, 8]], left: [[2.1], [2.5]], ev: [[2.20, 'bolt_back', 0.9, 'jolt'], [2.50, 'bolt_fwd', 1, 'slap']], bolt: [[0, 0], [2.06, 0], [2.22, 1], [2.36, 1], [2.52, 0]] } });
RL.mg = mag({ t: 4.1, e: 4.6, h: MH.mg, tilt: [-0.044, 0.078, 0.000, 8, 17, -22], m: [0.95, 1.25, 2.20, 2.50], x: { gun: [[4.0, 0, 0.02, 0.01, 5, 6, 8], [4.2, 0, 0.02, 0.03, 7, 6, 10]], left: [[3.98], [4.2]], ev: [[4.02, 'bolt_back', 1, 'jolt'], [4.22, 'bolt_fwd', 1.1, 'slap']], bolt: [[0, 0], [3.9, 0], [4.04, 1], [4.16, 1], [4.24, 0]] } });
for (const T of RL.mg) { // the cover comes up first, the new belt is laid in, then the cover is slapped shut
  const top = [[-0.0930, 0.1050, 0.0900], [-12, -72, 4], 'mag']; T.left.splice(1, 0, [0.30, ...top], [0.52, [-0.0930, 0.2150, 0.0600], [20, -72, 0], 'mag'], [0.66, [-0.13, 0.11, 0.03], [0, -50, 50], 'open']); const i = T.left.findIndex(k => k[0] > 2.51); T.left.splice(i, 1, [2.62, ...MH.mg], [2.86, [-0.075, 0.055, -0.040], [10, -40, 100], 'pinch'], [3.04, [-0.050, 0.085, -0.045], [20, -30, 140], 'pinch'], [3.24, [-0.0930, 0.2250, 0.0600], [20, -72, 0], 'open'], [3.42, ...top], [3.52, ...top]);
  T.cover = [[0.32, 0], [0.54, 1], [3.24, 1], [3.42, 0]]; T.belt = [[0, 1], [0.7, 1], [0.72, 0], [2.95, 0], [2.96, 1]]; T.ev.push([0.40, 'mag_touch', 0.6], [0.52, 'cover_up', 0.9, 'jolt'], [3.02, 'belt', 0.8], [3.42, 'cover_down', 1.1, 'slap']);
}
{ const up = [-0.06, 0.02, 0.16, 26, -6, 10], F = [[-0.030, 0.070, -0.62], [14, -26, 150], 'fore'], T = { gun: [[0, 0, 0, 0, 0, 0, 0], [0.45, ...up], [1.35, ...up], [1.62, -0.06, 0.01, 0.13, 23, -6, 11], [1.80, ...up], [2.56, 0, 0, 0, 0, 0, 0]], left: [[0], [0.40, [-0.10, -0.42, 0.05], [0, 0, 120], 'fore'], [0.62, [-0.10, -0.42, 0.05], [0, 0, 120], 'fore'], [1.12, [F[0][0], F[0][1] - 0.02, F[0][2] - 0.30], F[1], F[2]], [1.34, [F[0][0], F[0][1], F[0][2] - 0.22], F[1], F[2]], [1.62, ...F], [1.78, ...F], [2.4]], carry: { part: 'rocket', at: F, from: 0, to: 1.62, swap: 0 }, ev: [[0.62, 'mag_grab', 0.6], [1.34, 'mag_touch', 0.7], [1.62, 'mag_in', 1.1, 'slap'], [1.62, null, 0, 'full']] }; RL.bazooka = [T, T]; }
// one shell at a time: into it, each shell, and out again
RL.shotgun = { in: 0.42, one: 0.50, out: 0.38, pump: 0.42, part: 'shell', tilt: [-0.050, 0.098, 0.030, 16, 24, 38], load: [0, B - 0.052, -0.086], turn: [0, 0, 0], hand: [[-0.044, -0.052, -0.030], [-8, -20, 92], 'pinch'], fetch: [[-0.100, -0.190, 0.000], [-20, 0, 70], 'pinch'], push: [0, 0.018, -0.045], snd: 'shell_in' };
RL.launcher = { in: 0.50, one: 0.62, out: 0.45, pump: 0, part: 'nade', tilt: [-0.060, 0.080, 0.060, 22, 34, -14], load: [-0.041, B + 0.012, 0.052], turn: [0, 0, 0], hand: [[-0.075, 0.075, 0.135], [2, -4, 120], 'pinch'], fetch: [[-0.14, -0.120, 0.12], [-10, 0, 80], 'pinch'], push: [0, 0, -0.050], snd: 'nade_in' };
export { RL };

export const ease = u => u * u * (3 - 2 * u);
// value of a track at time t. Each key is [time, ...numbers]
export function track(K, t, out) { let i = 0; while (i < K.length && K[i][0] <= t) i++; const a = K[Math.max(0, i - 1)], b = K[Math.min(K.length - 1, i)], u = a === b ? 0 : ease((t - a[0]) / (b[0] - a[0])); for (let k = 1; k < a.length; k++) out[k - 1] = a[k] + (b[k] - a[k]) * u; return out; }
export const RAD = D;
