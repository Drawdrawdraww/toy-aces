// The house: a sunlit open-plan kitchen and living room, built from simple shapes.
import * as THREE from 'three';
import * as T from './textures.js?v=9';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const ROOM = { x0: -8, x1: 8, z0: -5.5, z1: 5.5, h: 4.6 }; // model units, before scaling
export const S = 1.6; // the whole house is scaled up by this much
const BAYS = [[-6.2, -3.4], [-1.4, 1.4], [3.4, 6.2]]; // window openings in the back wall
const WIN_Y0 = 0.8, WIN_Y1 = 3.15;

export function buildWorld(scene, quality) {
  const hi = quality === 'high', lo = quality === 'low';
  const group = new THREE.Group(); scene.add(group);
  const colliders = []; // THREE.Box3 list
  const animated = [];

  // ---------- materials ----------
  const wood = T.woodFloor(hi ? 1024 : 512);
  for (const t of [wood.map, wood.rough, wood.bump]) { t.repeat.set(5, 3.4); t.rotation = Math.PI / 2; t.center.set(0.5, 0.5); }
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: wood.map, roughnessMap: wood.rough, bumpMap: wood.bump, bumpScale: 1.2, roughness: 0.75, envMapIntensity: 0.9 }),
    plaster: new THREE.MeshStandardMaterial({ map: T.noisy('#efe5d6', { scale: 24, amount: 0.05, seed: 2 }), roughness: 0.92 }),
    green: new THREE.MeshStandardMaterial({ map: T.noisy('#62806b', { scale: 24, amount: 0.06, seed: 4 }), roughness: 0.9 }),
    ceiling: new THREE.MeshStandardMaterial({ color: '#f4eee4', roughness: 0.95 }),
    beam: new THREE.MeshStandardMaterial({ map: T.noisy('#6b4a2e', { scale: 6, amount: 0.18, seed: 8 }), roughness: 0.8 }),
    frame: new THREE.MeshStandardMaterial({ color: '#f3efe7', roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, roughness: 0.02, metalness: 0, envMapIntensity: 1.5, depthWrite: false }),
    cabinet: new THREE.MeshStandardMaterial({ color: '#56653f', roughness: 0.55 }),
    marble: new THREE.MeshStandardMaterial({ map: T.marble(hi ? 1024 : 512), roughness: 0.18, envMapIntensity: 1.1 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c9a04f', metalness: 1, roughness: 0.28 }),
    steel: new THREE.MeshStandardMaterial({ color: '#cfd2d4', metalness: 1, roughness: 0.32 }),
    darkwood: new THREE.MeshStandardMaterial({ map: T.noisy('#4a3020', { scale: 5, amount: 0.2, seed: 11 }), roughness: 0.55 }),
    walnut: new THREE.MeshStandardMaterial({ map: T.noisy('#7a4f2f', { scale: 4, amount: 0.18, seed: 13 }), roughness: 0.42 }),
    fabric: new THREE.MeshStandardMaterial({ map: T.noisy('#c98b3c', { scale: 3, amount: 0.12, weave: 0.08, seed: 21 }), roughness: 1 }),
    fabric2: new THREE.MeshStandardMaterial({ map: T.noisy('#d9d2c3', { scale: 3, amount: 0.1, weave: 0.08, seed: 22 }), roughness: 1 }),
    rug: new THREE.MeshStandardMaterial({ map: T.rug(hi ? 1024 : 512), roughness: 1 }),
    black: new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 0.6 }),
    soot: new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 1 }),
    brick: new THREE.MeshStandardMaterial({ map: T.tiles(512, 4, 10, '#a55a3e', '#6d5345').map, roughness: 0.95 }),
    ceramic: new THREE.MeshStandardMaterial({ color: '#f2ede4', roughness: 0.25 }),
    terracotta: new THREE.MeshStandardMaterial({ color: '#b86a43', roughness: 0.85 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#3e6b34', roughness: 0.7, side: THREE.DoubleSide }),
    soil: new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 1 }),
    books: new THREE.MeshStandardMaterial({ map: T.books(512), roughness: 0.8 }),
    painting: new THREE.MeshStandardMaterial({ map: T.painting(), roughness: 0.7 }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 2.2) }),
    ember: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.9, 0.15) }),
  };
  const st = T.tiles(512, 5, 14);
  M.tiles = new THREE.MeshStandardMaterial({ map: st.map, bumpMap: st.bump, bumpScale: 1, roughness: 0.2 });
  M.tiles.map.repeat.set(4, 1); M.tiles.bumpMap.repeat.set(4, 1);
  M.plaster.map.repeat.set(4, 2); M.green.map.repeat.set(2, 2);

  // ---------- helpers ----------
  function box(w, h, d, mat, x, y, z, { collide = true, cast = true, receive = true, parent = group, ry = 0, r = 0 } = {}) {
    const m = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast && !lo; m.receiveShadow = receive && !lo; parent.add(m);
    if (collide) { m.updateMatrixWorld(); colliders.push(new THREE.Box3().setFromObject(m)); }
    return m;
  }
  function cyl(rt, rb, h, mat, x, y, z, { seg = 24, collide = true, cast = true, parent = group } = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = cast && !lo; m.receiveShadow = !lo; parent.add(m);
    if (collide) { m.updateMatrixWorld(); colliders.push(new THREE.Box3().setFromObject(m)); }
    return m;
  }
  const { x0, x1, z0, z1, h: H } = ROOM;

  // ---------- shell ----------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = !lo; group.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 0.4, z1 - z0 + 0.4), M.ceiling);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; ceil.receiveShadow = !lo; group.add(ceil);
  const T_ = 0.25;
  box(T_, H, z1 - z0 + 0.5, M.plaster, x0 - T_ / 2, H / 2, 0, { collide: false });          // left (kitchen)
  box(T_, H, z1 - z0 + 0.5, M.green, x1 + T_ / 2, H / 2, 0, { collide: false });            // right (fireplace)
  box(x1 - x0 + 0.5, H, T_, M.plaster, 0, H / 2, z1 + T_ / 2, { collide: false });          // front
  // back wall with three window openings
  const bw = (a, b, y0, y1) => box(b - a, y1 - y0, T_, M.plaster, (a + b) / 2, (y0 + y1) / 2, z0 - T_ / 2, { collide: false });
  bw(x0 - 0.25, x1 + 0.25, 0, WIN_Y0); bw(x0 - 0.25, x1 + 0.25, WIN_Y1, H + 0.01);
  let px = x0 - 0.25;
  for (const [a, b] of BAYS) { bw(px, a, WIN_Y0, WIN_Y1); px = b; }
  bw(px, x1 + 0.25, WIN_Y0, WIN_Y1);
  // skirting boards
  for (const [w, d, x, z] of [[x1 - x0, 0.03, 0, z1 - 0.015], [x1 - x0, 0.03, 0, z0 + 0.015], [0.03, z1 - z0, x0 + 0.015, 0], [0.03, z1 - z0, x1 - 0.015, 0]])
    box(w, 0.12, d, M.frame, x, 0.06, z, { collide: false, cast: false });

  // window frames, sills and glass
  for (const [a, b] of BAYS) {
    const cx = (a + b) / 2, w = b - a, hh = WIN_Y1 - WIN_Y0, cy = (WIN_Y0 + WIN_Y1) / 2, fz = z0 - 0.06;
    const ft = 0.07;
    box(w, ft, 0.12, M.frame, cx, WIN_Y0 + ft / 2, fz, { collide: false }); box(w, ft, 0.12, M.frame, cx, WIN_Y1 - ft / 2, fz, { collide: false });
    for (let i = 0; i <= 4; i++) box(i % 4 ? 0.035 : ft, hh, 0.08, M.frame, a + w * i / 4, cy, fz, { collide: false });
    for (const f of [0.38, 0.72]) box(w, 0.035, 0.08, M.frame, cx, WIN_Y0 + hh * f, fz, { collide: false });
    box(w + 0.2, 0.05, 0.32, M.frame, cx, WIN_Y0 - 0.025, z0 + 0.1, { collide: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), M.glass); glass.position.set(cx, cy, fz); glass.renderOrder = 2; group.add(glass);
  }
  // planes cannot leave the room, so the walls and windows are the room bounds (see collide())

  // picture rail around the taller walls
  for (const [w, d, x, z] of [[x1 - x0, 0.04, 0, z1 - 0.02], [x1 - x0, 0.04, 0, z0 + 0.02], [0.04, z1 - z0, x0 + 0.02, 0], [0.04, z1 - z0, x1 - 0.02, 0]])
    box(w, 0.06, d, M.frame, x, 3.45, z, { collide: false, cast: false });
  // ceiling beams
  for (const bx of [-6, -3, 0, 3, 6]) box(0.22, 0.26, z1 - z0, M.beam, bx, H - 0.13, 0);

  // ---------- kitchen (left wall) ----------
  const cabX = x0 + 0.31;
  box(0.62, 0.86, 6.6, M.cabinet, cabX, 0.43, -2.05, { r: 0.015 });
  box(0.66, 0.04, 6.64, M.marble, cabX + 0.01, 0.88, -2.05, { collide: false, r: 0.012 });
  for (let z = -5.2; z <= 1.0; z += 0.6) { // doors and brass knobs
    box(0.025, 0.7, 0.55, M.cabinet, cabX + 0.32, 0.45, z + 0.3, { collide: false, cast: false, r: 0.008 });
    cyl(0.012, 0.012, 0.12, M.brass, cabX + 0.35, 0.72, z + 0.52, { collide: false, cast: false }).rotation.x = Math.PI / 2;
  }
  const splash = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.7), M.tiles);
  splash.rotation.y = Math.PI / 2; splash.position.set(x0 + 0.005, 1.25, -2.05); splash.receiveShadow = !lo; group.add(splash);
  // open shelves with jars and mugs
  for (const sy of [1.75, 2.25]) {
    box(0.28, 0.04, 2.6, M.walnut, x0 + 0.14, sy, -3.6);
    box(0.28, 0.04, 2.0, M.walnut, x0 + 0.14, sy, 0.0);
    for (let i = 0; i < 9; i++) {
      const z = (i < 5 ? -4.7 + i * 0.5 : -0.75 + (i - 5) * 0.5), tall = 0.12 + (i * 37 % 5) * 0.03;
      const mat = i % 3 === 0 ? M.ceramic : i % 3 === 1 ? M.terracotta : M.glass2 ?? (M.glass2 = new THREE.MeshStandardMaterial({ color: '#d7e4dc', roughness: 0.1, transparent: true, opacity: 0.55 }));
      cyl(0.055, 0.055, tall, mat, x0 + 0.14, sy + 0.02 + tall / 2, z, { collide: false });
    }
  }
  // stove and hood
  box(0.6, 0.02, 0.7, M.black, cabX, 0.91, -2.6, { collide: false });
  for (const [dz, dx] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]]) cyl(0.08, 0.08, 0.015, M.steel, cabX + dx, 0.925, -2.6 + dz, { collide: false, cast: false });
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 0.55, 4, 1), M.steel);
  hood.rotation.y = Math.PI / 4; hood.scale.set(1, 1, 0.8); hood.position.set(x0 + 0.38, 2.05, -2.6); hood.castShadow = !lo; group.add(hood);
  colliders.push(new THREE.Box3(new THREE.Vector3(x0, 1.75, -3.05), new THREE.Vector3(x0 + 0.78, 2.35, -2.15)));
  box(0.36, H - 2.3, 0.36, M.steel, x0 + 0.2, (H + 2.3) / 2, -2.6);
  // fridge
  box(0.75, 2.0, 0.85, M.steel, x0 + 0.38, 1.0, 2.25, { r: 0.04 });
  box(0.02, 0.6, 0.03, M.black, x0 + 0.76, 1.3, 1.9, { collide: false });
  // island with stools
  box(1.0, 0.9, 2.6, M.cabinet, -4.9, 0.45, 0, { r: 0.02 });
  box(1.12, 0.05, 2.75, M.marble, -4.9, 0.925, 0, { collide: false, r: 0.015 });
  const bowl = cyl(0.18, 0.1, 0.09, M.ceramic, -4.95, 0.995, 0.6, { collide: false });
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshStandardMaterial({ color: ['#e0a32b', '#c8341f', '#9bbd3c', '#e0a32b', '#c8341f'][i], roughness: 0.4 })); s.position.set(-4.95 + Math.cos(i * 1.3) * 0.08, 1.06, 0.6 + Math.sin(i * 1.3) * 0.08); s.castShadow = !lo; group.add(s); }
  for (const z of [-0.85, 0, 0.85]) {
    cyl(0.19, 0.19, 0.05, M.walnut, -4.05, 0.74, z);
    for (const a of [0, 1, 2, 3]) { const l = cyl(0.015, 0.015, 0.74, M.black, -4.05 + Math.cos(a * Math.PI / 2 + 0.78) * 0.13, 0.37, z + Math.sin(a * Math.PI / 2 + 0.78) * 0.13, { collide: false }); }
    colliders.push(new THREE.Box3(new THREE.Vector3(-4.25, 0, z - 0.2), new THREE.Vector3(-3.85, 0.77, z + 0.2)));
  }
  // pendant lamps over the island
  const pendants = [];
  for (const z of [-0.9, 0, 0.9]) {
    const cord = cyl(0.006, 0.006, H - 2.55, M.black, -4.9, (H + 2.55) / 2, z, { collide: false, cast: false });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.22, 32, 1, true), M.brass); shade.material = M.brass; shade.position.set(-4.9, 2.45, z); shade.castShadow = !lo;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.195, 0.215, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#fff4e0', side: THREE.BackSide, emissive: '#ffd9a0', emissiveIntensity: 0.6 }));
    inner.position.copy(shade.position); group.add(shade, inner);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), M.bulb); bulb.position.set(-4.9, 2.36, z); group.add(bulb);
    colliders.push(new THREE.Box3(new THREE.Vector3(-5.12, 2.3, z - 0.22), new THREE.Vector3(-4.68, H, z + 0.22)));
    if (!lo) { const pl = new THREE.PointLight('#ffcf8f', hi ? 0.9 : 0.6, 5, 2); pl.position.set(-4.9, 2.3, z); group.add(pl); pendants.push(pl); }
  }

  // ---------- dining ----------
  const tx = -0.8, tz = -2.4;
  box(2.1, 0.05, 1.0, M.walnut, tx, 0.75, tz, { collide: false, r: 0.015 });
  for (const [dx, dz] of [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]]) box(0.06, 0.73, 0.06, M.walnut, tx + dx, 0.365, tz + dz, { collide: false });
  // only the top and the legs block: there's room to fly underneath
  colliders.push(new THREE.Box3(new THREE.Vector3(tx - 1.05, 0.72, tz - 0.5), new THREE.Vector3(tx + 1.05, 0.78, tz + 0.5)));
  for (const [dx, dz] of [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]]) colliders.push(new THREE.Box3(new THREE.Vector3(tx + dx - 0.035, 0, tz + dz - 0.035), new THREE.Vector3(tx + dx + 0.035, 0.73, tz + dz + 0.035)));
  function chair(x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    box(0.44, 0.04, 0.42, M.darkwood, 0, 0.46, 0, { parent: g, collide: false });
    for (const [dx, dz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) box(0.035, 0.46, 0.035, M.darkwood, dx, 0.23, dz, { parent: g, collide: false });
    for (const dx of [-0.19, 0.19]) box(0.035, 0.5, 0.035, M.darkwood, dx, 0.73, 0.19, { parent: g, collide: false });
    for (const y of [0.7, 0.85, 0.96]) box(0.4, 0.04, 0.025, M.darkwood, 0, y, 0.19, { parent: g, collide: false });
    g.updateMatrixWorld(true); colliders.push(new THREE.Box3().setFromObject(g));
  }
  chair(tx - 0.5, tz - 0.8, 0); chair(tx + 0.5, tz - 0.8, 0); chair(tx - 0.5, tz + 0.8, Math.PI); chair(tx + 0.5, tz + 0.8, Math.PI);
  // vase with flowers on the table
  cyl(0.07, 0.05, 0.22, M.ceramic, tx, 0.885, tz, { collide: false });
  for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshStandardMaterial({ color: ['#f4f0e8', '#e8b34a', '#d9604a'][i % 3], roughness: 0.6 })); f.position.set(tx + Math.cos(i) * 0.07, 1.06 + (i % 3) * 0.04, tz + Math.sin(i) * 0.07); group.add(f); }

  // ---------- living room ----------
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.2), M.rug); rug.rotation.x = -Math.PI / 2; rug.position.set(4.6, 0.004, 1.0); rug.receiveShadow = !lo; group.add(rug);
  // sofa (back to the room, facing the fireplace)
  const sx = 2.55, sz = 1.0;
  box(0.95, 0.38, 2.6, M.fabric, sx, 0.23, sz, { r: 0.06 });     // base
  for (const [dx, dz] of [[-0.4, -1.2], [0.4, -1.2], [-0.4, 1.2], [0.4, 1.2]]) cyl(0.025, 0.018, 0.06, M.darkwood, sx + dx, 0.03, sz + dz, { collide: false });
  box(0.25, 0.86, 2.6, M.fabric, sx - 0.36, 0.47, sz, { r: 0.09 });  // back
  box(0.95, 0.6, 0.24, M.fabric, sx, 0.34, sz - 1.3, { r: 0.09 });   // arms
  box(0.95, 0.6, 0.24, M.fabric, sx, 0.34, sz + 1.3, { r: 0.09 });
  for (const dz of [-0.6, 0.6]) box(0.72, 0.16, 1.17, M.fabric, sx + 0.08, 0.49, sz + dz, { collide: false, r: 0.07 });
  for (const dz of [-0.6, 0.6]) box(0.2, 0.45, 1.15, M.fabric, sx - 0.18, 0.75, sz + dz, { collide: false, r: 0.09 });
  for (const dz of [-0.85, 0.75]) { const p = box(0.14, 0.38, 0.4, M.fabric2, sx - 0.02, 0.74, sz + dz, { collide: false, r: 0.06 }); p.rotation.z = -0.25; }
  // coffee table with books and a mug
  box(1.2, 0.05, 0.65, M.walnut, 4.6, 0.42, 1.0, { collide: false, r: 0.015 });
  for (const [dx, dz] of [[-0.55, -0.27], [0.55, -0.27], [-0.55, 0.27], [0.55, 0.27]]) box(0.05, 0.4, 0.05, M.walnut, 4.6 + dx, 0.2, 1.0 + dz, { collide: false });
  colliders.push(new THREE.Box3(new THREE.Vector3(3.98, 0.39, 0.66), new THREE.Vector3(5.22, 0.45, 1.34)));
  for (const [dx, dz] of [[-0.55, -0.27], [0.55, -0.27], [-0.55, 0.27], [0.55, 0.27]]) colliders.push(new THREE.Box3(new THREE.Vector3(4.6 + dx - 0.03, 0, 1.0 + dz - 0.03), new THREE.Vector3(4.6 + dx + 0.03, 0.4, 1.0 + dz + 0.03)));
  box(0.32, 0.05, 0.24, new THREE.MeshStandardMaterial({ color: '#2e4a63', roughness: 0.7 }), 4.4, 0.47, 0.95, { collide: false });
  box(0.28, 0.04, 0.2, new THREE.MeshStandardMaterial({ color: '#c9b38a', roughness: 0.7 }), 4.42, 0.515, 0.93, { collide: false });
  cyl(0.045, 0.04, 0.1, M.ceramic, 4.95, 0.5, 1.1, { collide: false });
  // fireplace on the right wall
  const fx = x1 - 0.35, fz = 0.9;
  box(0.7, H, 2.4, M.brick, fx, H / 2, fz);
  box(0.12, 1.0, 1.1, M.soot, fx - 0.33, 0.5, fz, { collide: false, cast: false });
  box(0.9, 0.08, 2.6, M.darkwood, fx - 0.1, 1.25, fz, { collide: false });
  colliders.push(new THREE.Box3(new THREE.Vector3(fx - 0.56, 1.2, fz - 1.3), new THREE.Vector3(x1, 1.3, fz + 1.3)));
  const logs = new THREE.Group(); logs.position.set(fx - 0.42, 0.08, fz); group.add(logs);
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), M.darkwood); l.rotation.set(0, 0, Math.PI / 2); l.rotation.y = Math.PI / 2 + (i - 1) * 0.35; l.position.y = i === 2 ? 0.1 : 0; l.position.z = (i - 1) * 0.08; logs.add(l); }
  const embers = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.7), M.ember); embers.position.set(fx - 0.42, 0.06, fz); group.add(embers);
  const fireLight = new THREE.PointLight('#ff7a2a', 1.6, 6, 2); fireLight.position.set(fx - 0.8, 0.45, fz); group.add(fireLight);
  // painting above the mantel
  box(0.05, 0.82, 1.1, M.darkwood, fx - 0.37, 2.15, fz, { collide: false });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.7), M.painting); pic.rotation.y = -Math.PI / 2; pic.position.set(fx - 0.40, 2.15, fz); group.add(pic);
  // candles on the mantel
  for (const dz of [-0.9, -0.75, 0.85]) cyl(0.03, 0.03, 0.18 + Math.abs(dz) * 0.1, M.ceramic, fx - 0.2, 1.38, fz + dz, { collide: false });
  // bookshelf on the front wall
  const bx0 = 2.2, bx1 = 6.6, bz = z1 - 0.2;
  box(bx1 - bx0, 2.3, 0.4, M.walnut, (bx0 + bx1) / 2, 1.15, bz, { cast: true, r: 0.02 });
  for (let i = 0; i < 4; i++) {
    const row = new THREE.Mesh(new THREE.PlaneGeometry(bx1 - bx0 - 0.1, 0.42), M.books);
    row.material = M.books; row.position.set((bx0 + bx1) / 2, 0.3 + i * 0.55, bz - 0.205); row.rotation.y = Math.PI; group.add(row);
  }
  M.books.map.repeat.set(3, 1);
  // armchair and floor lamp
  const ac = new THREE.Group(); ac.position.set(5.9, 0, 3.6); ac.rotation.y = Math.PI * 0.85; group.add(ac);
  box(0.85, 0.4, 0.8, M.fabric2, 0, 0.24, 0, { parent: ac, collide: false, r: 0.07 });
  box(0.85, 0.85, 0.22, M.fabric2, 0, 0.47, 0.32, { parent: ac, collide: false, r: 0.09 });
  for (const dx of [-0.38, 0.38]) box(0.14, 0.6, 0.8, M.fabric2, dx, 0.33, 0, { parent: ac, collide: false, r: 0.06 });
  ac.updateMatrixWorld(true); colliders.push(new THREE.Box3().setFromObject(ac));
  cyl(0.15, 0.18, 0.03, M.black, 7.0, 0.015, 3.9, { collide: false });
  cyl(0.015, 0.015, 1.6, M.brass, 7.0, 0.8, 3.9, { collide: false });
  const lshade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.3, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#f1e6d0', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffcf90', emissiveIntensity: 0.35 }));
  lshade.position.set(7.0, 1.7, 3.9); lshade.castShadow = !lo; group.add(lshade);
  colliders.push(new THREE.Box3(new THREE.Vector3(6.75, 0, 3.65), new THREE.Vector3(7.25, 1.86, 4.15)));
  if (!lo) { const ll = new THREE.PointLight('#ffc480', 0.7, 4, 2); ll.position.set(7.0, 1.65, 3.9); group.add(ll); }
  // toy block tower on the rug
  const bcol = ['#d64933', '#f2b134', '#2f7fc1', '#3c9a5f', '#f4efe6'];
  for (let i = 0; i < 6; i++) { const b = box(0.16, 0.16, 0.16, new THREE.MeshStandardMaterial({ color: bcol[i % 5], roughness: 0.5 }), 5.7 + (i % 2) * 0.02, 0.08 + i * 0.16, 2.0, { collide: false, r: 0.015 }); b.rotation.y = i * 0.4; }
  colliders.push(new THREE.Box3(new THREE.Vector3(5.58, 0, 1.88), new THREE.Vector3(5.84, 0.98, 2.12)));


  // ---------- curtains, door, pictures ----------
  const linen = new THREE.MeshStandardMaterial({ map: T.noisy('#efe4d0', { scale: 2, amount: 0.08, weave: 0.1, seed: 51 }), roughness: 1, side: THREE.DoubleSide });
  for (const [a, b] of BAYS) {
    const CT = WIN_Y1 + 0.35;
    cyl(0.015, 0.015, b - a + 1.2, M.brass, (a + b) / 2, CT, z0 + 0.16, { collide: false, seg: 10 }).rotation.z = Math.PI / 2;
    for (const [cx, w] of [[a - 0.22, 0.62], [b + 0.22, 0.62]]) {
      const g = new THREE.PlaneGeometry(w, CT - 0.15, 28, 6), pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) { const u = pa.getX(i), v = pa.getY(i); pa.setZ(i, Math.sin(u * 28) * 0.035 + Math.sin(u * 11 + 1) * 0.02 + (v < -1.2 ? Math.sin(u * 28) * 0.01 : 0)); }
      g.computeVertexNormals();
      const c = new THREE.Mesh(g, linen); c.position.set(cx, (CT - 0.15) / 2 + 0.12, z0 + 0.16); c.castShadow = !lo; c.receiveShadow = !lo; group.add(c);
    }
  }
  // door on the front wall
  box(1.0, 2.15, 0.05, M.walnut, -5.2, 1.075, z1 - 0.02, { collide: false, r: 0.01 });
  for (const yy of [0.55, 1.55]) box(0.7, 0.7, 0.02, M.darkwood, -5.2, yy, z1 - 0.05, { collide: false, cast: false, r: 0.01 });
  box(1.14, 0.06, 0.07, M.frame, -5.2, 2.18, z1 - 0.03, { collide: false });
  cyl(0.03, 0.03, 0.05, M.brass, -4.8, 1.05, z1 - 0.06, { collide: false }).rotation.x = Math.PI / 2;
  // sideboard with framed pictures above
  box(2.0, 0.75, 0.45, M.walnut, -1.4, 0.375, z1 - 0.23, { r: 0.02 });
  cyl(0.09, 0.12, 0.3, M.ceramic, -2.0, 0.9, z1 - 0.25, { collide: false });
  const art = [['#2f5d7c', '#e7c27d'], ['#a8483a', '#f2e6cc'], ['#4c6b45', '#f0d9a6']];
  art.forEach(([c1, c2], i) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320; const g = cv.getContext('2d');
    g.fillStyle = c2; g.fillRect(0, 0, 256, 320); g.fillStyle = c1; g.beginPath(); g.arc(128, 150 + i * 10, 70 + i * 10, 0, 7); g.fill(); g.fillRect(40, 240, 176, 30 - i * 6);
    const tx2 = new THREE.CanvasTexture(cv); tx2.colorSpace = THREE.SRGBColorSpace;
    const fx2 = -2.2 + i * 0.75, fy = 1.65 + (i === 1 ? 0.15 : 0);
    box(0.6, 0.74, 0.03, M.black, fx2, fy, z1 - 0.02, { collide: false, cast: false });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.64), new THREE.MeshStandardMaterial({ map: tx2, roughness: 0.6 })); pm.position.set(fx2, fy, z1 - 0.04); pm.rotation.y = Math.PI; group.add(pm);
  });
  // drum pendant over the dining table
  cyl(0.006, 0.006, H - 2.0, M.black, tx, (H + 2.0) / 2, tz, { collide: false, cast: false });
  const drum = cyl(0.38, 0.38, 0.28, new THREE.MeshStandardMaterial({ color: '#e9dcc4', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffcf90', emissiveIntensity: 0.25 }), tx, 1.95, tz, { collide: false });
  drum.geometry = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 32, 1, true);
  colliders.push(new THREE.Box3(new THREE.Vector3(tx - 0.4, 1.8, tz - 0.4), new THREE.Vector3(tx + 0.4, H, tz + 0.4)));
  if (!lo) { const dl = new THREE.PointLight('#ffcf8f', 0.8, 4, 2); dl.position.set(tx, 1.85, tz); group.add(dl); }

  // ---------- plants ----------
  function plant(x, z, s = 1, onY = 0) {
    cyl(0.18 * s, 0.13 * s, 0.32 * s, M.terracotta, x, onY + 0.16 * s, z);
    cyl(0.165 * s, 0.165 * s, 0.02, M.soil, x, onY + 0.31 * s, z, { collide: false, cast: false });
    const leaves = new THREE.Group(); leaves.position.set(x, onY + 0.3 * s, z); group.add(leaves);
    const lg = new THREE.SphereGeometry(1, 8, 6); lg.scale(0.12, 0.02, 0.25); lg.translate(0, 0, 0.22);
    for (let i = 0; i < 16; i++) { const l = new THREE.Mesh(lg, M.leaf); l.scale.setScalar(s * (0.8 + (i % 4) * 0.12)); l.rotation.set(-0.5 - (i % 3) * 0.3, i * 2.4, 0); l.position.y = (i % 5) * 0.08 * s; l.castShadow = !lo; leaves.add(l); }
    colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.3 * s, onY, z - 0.3 * s), new THREE.Vector3(x + 0.3 * s, onY + 0.75 * s, z + 0.3 * s)));
  }
  plant(7.2, -4.7, 2.0); plant(-1.6, 4.8, 1.6); plant(1.0, 4.9, 1.1);
  for (const [a, b] of BAYS) plant((a + b) / 2 + 0.6, z0 + 0.12, 0.55, WIN_Y0);

  // ---------- ceiling fan (a moving hazard) ----------
  const FAN_Y = 3.25;
  const fan = new THREE.Group(); fan.position.set(4.6, FAN_Y, 1.0); group.add(fan);
  cyl(0.02, 0.02, H - FAN_Y, M.brass, 4.6, (H + FAN_Y) / 2, 1.0, { collide: false });
  colliders.push(new THREE.Box3(new THREE.Vector3(4.55, FAN_Y, 0.95), new THREE.Vector3(4.65, H, 1.05)));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 24), M.brass); fan.add(hub);
  for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.012, 0.14), M.walnut); bl.position.x = 0.45; const arm = new THREE.Group(); arm.rotation.y = i * Math.PI / 2; arm.add(bl); bl.castShadow = !lo; fan.add(arm); }
  animated.push(dt => { fan.rotation.y -= dt * 4.5; });
  const fanHazard = { c: fan.position.clone(), r: 0.85, y0: FAN_Y - 0.07, y1: FAN_Y + 0.12 };

  // ---------- outside: garden and sky ----------
  const outside = new THREE.Group(); group.add(outside);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(140, 70), new THREE.MeshStandardMaterial({ map: T.grass(512), roughness: 1 }));
  lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, -0.3, z0 - 35.3); lawn.receiveShadow = !lo; outside.add(lawn);
  const patio = new THREE.Mesh(new THREE.PlaneGeometry(18, 3), new THREE.MeshStandardMaterial({ map: T.tiles(512, 6, 3, '#cbbfaa', '#8f8573').map, roughness: 0.9 }));
  patio.rotation.x = -Math.PI / 2; patio.position.set(0, -0.28, z0 - 1.8); patio.receiveShadow = !lo; outside.add(patio);
  const hedgeM = new THREE.MeshStandardMaterial({ map: T.noisy('#3b6230', { scale: 4, amount: 0.3, seed: 31 }), roughness: 1 });
  for (let i = -3; i <= 3; i++) { const hg = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 1.1), hedgeM); hg.position.set(i * 5.8, 0.3, z0 - 9); hg.castShadow = hg.receiveShadow = !lo; outside.add(hg); }
  const trunkM = new THREE.MeshStandardMaterial({ color: '#5a4434', roughness: 1 });
  const folM = [new THREE.MeshStandardMaterial({ color: '#4d7a36', roughness: 0.9, flatShading: true }), new THREE.MeshStandardMaterial({ color: '#6b8f3c', roughness: 0.9, flatShading: true }), new THREE.MeshStandardMaterial({ color: '#3c6131', roughness: 0.9, flatShading: true })];
  const tr = (s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296))(99);
  for (let i = 0; i < 16; i++) {
    const x = -30 + i * 4 + tr() * 3, z = z0 - 13 - tr() * 14, s = 1.2 + tr() * 1.4;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 3 * s, 8), trunkM); t.position.set(x, 1.2 * s, z); t.castShadow = !lo; outside.add(t);
    for (let k = 0; k < 5; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry((1.1 + tr() * 0.6) * s, 1), folM[k % 3]); f.position.set(x + (tr() - 0.5) * 1.6 * s, (3 + tr() * 1.4) * s, z + (tr() - 0.5) * 1.6 * s); f.castShadow = !lo; outside.add(f); }
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sunDir: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 sunDir;
      void main(){ float h = max(vD.y, -0.1);
        vec3 zen = vec3(0.32,0.55,0.95), hor = vec3(0.9,0.93,0.98);
        vec3 c = mix(hor, zen, pow(clamp(h,0.,1.),0.55));
        float s = max(dot(vD, sunDir), 0.);
        c += vec3(1.0,0.85,0.6)*pow(s,8.)*0.6 + vec3(1.,0.95,0.8)*smoothstep(0.9985,0.9995,s)*6.;
        gl_FragColor = vec4(c*1.6, 1.); }`
  }));
  sky.position.set(0, 0, 0); outside.add(sky);

  // ---------- light ----------
  const sunPos = new THREE.Vector3(-6, 9, -17);
  const sunDir = sunPos.clone().normalize(); // direction toward the sun
  sky.material.uniforms.sunDir.value.copy(sunDir);
  const sun = new THREE.DirectionalLight('#ffe1b5', hi ? 4.6 : 4.2);
  sun.position.copy(sunPos); sun.target.position.set(0, 0, 0); group.add(sun, sun.target);
  if (!lo) {
    sun.castShadow = true;
    const sm = hi ? 4096 : 2048; sun.shadow.mapSize.set(sm, sm);
    const sc = sun.shadow.camera; sc.left = -14; sc.right = 14; sc.top = 12; sc.bottom = -12; sc.near = 5; sc.far = 45;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
  }
  const hemi = new THREE.HemisphereLight('#e4ecff', '#d9bf9c', lo ? 1.6 : 0.95); group.add(hemi);
  // soft bounce light from the sunny floor patch
  const bounce = new THREE.PointLight('#ffd7a8', lo ? 0 : 3.5, 12, 1.2); bounce.position.set(-1, 1.4, -2.0); group.add(bounce);
  const bounce2 = new THREE.PointLight('#ffe2c0', lo ? 0 : 2.0, 12, 1.2); bounce2.position.set(4, 1.4, -2.0); group.add(bounce2);

  // ---------- sunbeams and dust ----------
  const beams = [];
  if (!lo) {
    const travel = sunDir.clone().negate(); // direction light travels
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { strength: { value: hi ? 0.07 : 0.05 } },
      vertexShader: `attribute float t; varying float vT; varying vec3 vN; varying vec3 vV;
        void main(){ vT=t; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying float vT; varying vec3 vN; varying vec3 vV; uniform float strength;
        void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(vec3(1.,0.86,0.62)*strength*f*(1.-0.75*vT),1.); }`
    });
    for (const [a, b] of BAYS) {
      const k = (WIN_Y0 - 0.0) / -travel.y; // distance until the floor from the sill
      const corners = [[a, WIN_Y0], [b, WIN_Y0], [b, WIN_Y1], [a, WIN_Y1]].map(([x, y]) => new THREE.Vector3(x, y, z0));
      const far = corners.map(c => c.clone().addScaledVector(travel, (c.y - 0.01) / -travel.y));
      const pos = [], tt = [];
      const quad = (p0, p1, p2, p3, t0, t1, t2, t3) => { for (const [p, t] of [[p0, t0], [p1, t1], [p2, t2], [p0, t0], [p2, t2], [p3, t3]]) { pos.push(p.x, p.y, p.z); tt.push(t); } };
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(corners[i], corners[j], far[j], far[i], 0, 0, 1, 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(tt, 1)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, beamMat); m.renderOrder = 3; group.add(m); beams.push({ corners, far });
      void k;
    }
    // dust motes floating in the beams
    const N = hi ? 1400 : 700, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const bm = beams[i % beams.length], s = Math.random(), u = Math.random(), t = Math.random() * 0.9;
      const near = new THREE.Vector3().lerpVectors(bm.corners[0], bm.corners[1], s).lerp(new THREE.Vector3().lerpVectors(bm.corners[3], bm.corners[2], s), u);
      const farP = new THREE.Vector3().lerpVectors(bm.far[0], bm.far[1], s).lerp(new THREE.Vector3().lerpVectors(bm.far[3], bm.far[2], s), u);
      const p = near.lerp(farP, t); pos.set([p.x, p.y, p.z], i * 3); seed[i] = Math.random() * 100;
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, tex: { value: T.softSprite() }, px: { value: window.devicePixelRatio } },
      vertexShader: `attribute float seed; uniform float time; uniform float px; varying float vA;
        void main(){ vec3 p=position+vec3(sin(time*0.13+seed)*0.25, sin(time*0.09+seed*1.7)*0.2, cos(time*0.11+seed*0.7)*0.25);
          vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=px*14./-mv.z; vA=0.5+0.5*sin(time*0.8+seed*3.);}`,
      fragmentShader: `uniform sampler2D tex; varying float vA; void main(){ gl_FragColor=texture2D(tex,gl_PointCoord)*vec4(1.,0.9,0.7,0.55*vA); }`
    });
    const dust = new THREE.Points(dg, dustMat); dust.frustumCulled = false; group.add(dust);
    animated.push((dt, t) => { dustMat.uniforms.time.value = t; });
  }

  // fire flicker
  animated.push((dt, t) => { const f = 1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23.7) * 0.08 + Math.sin(t * 5.3) * 0.1; fireLight.intensity = 1.6 * f; embers.material.color.setRGB(3.2 * f, 0.9 * f, 0.15); });

  // ---------- spawn points ----------
  const spawns = [
    [-6, 2.3, 3.8], [6, 2.4, -3.5], [-1, 2.5, 4.2], [0, 2.3, -4], [6.5, 2.4, 4.4], [-6.8, 2.5, -4.2], [2.5, 2.6, -1.2], [-2.5, 2.5, 1.5]
  ].map(a => new THREE.Vector3(...a));

  // ---------- scale the whole house up ----------
  group.scale.setScalar(S); group.updateMatrixWorld(true);
  for (const b of colliders) { b.min.multiplyScalar(S); b.max.multiplyScalar(S); }
  fanHazard.c.multiplyScalar(S); fanHazard.r *= S; fanHazard.y0 *= S; fanHazard.y1 *= S;
  for (const sp of spawns) sp.multiplyScalar(S);
  group.traverse(o => { if (o.isPointLight) { o.distance *= S; o.intensity *= S * S; } });
  if (sun.castShadow) { const sc = sun.shadow.camera; sc.left *= S; sc.right *= S; sc.top *= S; sc.bottom *= S; sc.near *= S; sc.far *= S; sc.updateProjectionMatrix(); sun.shadow.normalBias *= S; }
  const RX0 = x0 * S, RX1 = x1 * S, RZ0 = z0 * S, RZ1 = z1 * S, RH = H * S;

  // ---------- collision ----------
  const _p = new THREE.Vector3();
  function collide(p, r = 0.1) {
    if (p.x < RX0 + r || p.x > RX1 - r || p.z < RZ0 + r || p.z > RZ1 - r || p.y < r * 0.6 || p.y > RH - r) return 'wall';
    for (const b of colliders) if (p.x > b.min.x - r && p.x < b.max.x + r && p.y > b.min.y - r && p.y < b.max.y + r && p.z > b.min.z - r && p.z < b.max.z + r) return 'object';
    _p.set(p.x - fanHazard.c.x, 0, p.z - fanHazard.c.z);
    if (p.y > fanHazard.y0 && p.y < fanHazard.y1 && _p.length() < fanHazard.r) return 'fan';
    return null;
  }

  // like collide(), but also says which way to bounce
  function contact(p, r = 0.1) {
    const pens = [[p.x - (RX0 + r), 1, 0, 0], [(RX1 - r) - p.x, -1, 0, 0], [p.z - (RZ0 + r), 0, 0, 1], [(RZ1 - r) - p.z, 0, 0, -1], [p.y - r * 0.6, 0, 1, 0], [(RH - r) - p.y, 0, -1, 0]];
    let best = null;
    for (const [d, nx, ny, nz] of pens) if (d < 0 && (!best || d < best.d)) best = { d, n: new THREE.Vector3(nx, ny, nz), type: 'wall' };
    if (best) return best;
    for (const b of colliders) {
      if (p.x > b.min.x - r && p.x < b.max.x + r && p.y > b.min.y - r && p.y < b.max.y + r && p.z > b.min.z - r && p.z < b.max.z + r) {
        const c = [[p.x - (b.min.x - r), -1, 0, 0], [(b.max.x + r) - p.x, 1, 0, 0], [p.y - (b.min.y - r), 0, -1, 0], [(b.max.y + r) - p.y, 0, 1, 0], [p.z - (b.min.z - r), 0, 0, -1], [(b.max.z + r) - p.z, 0, 0, 1]];
        c.sort((a, b2) => a[0] - b2[0]); const [d, nx, ny, nz] = c[0];
        return { d, n: new THREE.Vector3(nx, ny, nz), type: 'object' };
      }
    }
    _p.set(p.x - fanHazard.c.x, 0, p.z - fanHazard.c.z);
    if (p.y > fanHazard.y0 && p.y < fanHazard.y1 && _p.length() < fanHazard.r) return { d: 0, n: new THREE.Vector3(0, -1, 0), type: 'fan' };
    return null;
  }

  function update(dt, t) { for (const f of animated) f(dt, t); }

  return { group, colliders, collide, contact, update, spawns, sun, sunDir, center: new THREE.Vector3(0, 1.6 * S, 0), room: { x0: RX0, x1: RX1, z0: RZ0, z1: RZ1, h: RH }, pendants };
}
