// Procedural textures drawn on canvases, so the game needs no image files.
import * as THREE from 'three';

let maxAniso = 8;
export function setAniso(a) { maxAniso = a; }

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Smooth value noise, tileable over `period` cells.
function makeNoise(seed, period) {
  const r = rng(seed), g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (x, y) => g[((y % period + period) % period) * period + ((x % period + period) % period)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); a *= 0.5; f *= 2; } return s; }

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { repeat = [1, 1], srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = maxAniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const clamp = (v, a = 0, b = 255) => v < a ? a : v > b ? b : v;

// Oak floor planks running along the texture's V axis: returns { map, rough, bump }
export function woodFloor(size = 1024) {
  const c = canvas(size), cr = canvas(size), cb = canvas(size);
  const x = c.getContext('2d'), xr = cr.getContext('2d'), xb = cb.getContext('2d');
  const img = x.createImageData(size, size), ir = xr.createImageData(size, size), ib = xb.createImageData(size, size);
  const n = makeNoise(7, 64), n2 = makeNoise(19, 32), r = rng(3);
  const cols = 10, pw = size / cols, segs = 2;
  const colOff = [], tone = [], hue = [];
  for (let i = 0; i < cols; i++) colOff.push(r());
  for (let i = 0; i < cols * segs; i++) { tone.push(0.78 + r() * 0.34); hue.push((r() - 0.5) * 0.12); }
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const col = Math.floor(px / pw), vy = (py / size + colOff[col]) % 1, seg = Math.floor(vy * segs), id = col * segs + seg;
    const t = tone[id], lx = (px % pw) / pw, ly = (vy * segs) % 1;
    const warp = fbm(n, px / 30 + id * 13.1, py / 260, 3);
    const grain = Math.sin((lx * 7 + warp * 7) * Math.PI * 2) * 0.5 + 0.5;
    const knot = Math.max(0, 1 - Math.hypot((lx - 0.5) * 3, (ly - ((id * 0.37) % 1)) * 12)) * ((id % 5) === 0 ? 1 : 0);
    const fine = fbm(n2, px / 2.5, py / 50, 2);
    let k = t * (0.84 + grain * 0.12 + fine * 0.1) * (1 - knot * 0.35);
    const edge = Math.min(lx, 1 - lx) * pw, endEdge = Math.min(ly, 1 - ly) * size / segs;
    const gap = edge < 1.4 || endEdge < 1.4 ? 0.5 : 1;
    const i4 = (py * size + px) * 4, hh = hue[id];
    img.data[i4] = clamp(200 * k * gap * (1 + hh)); img.data[i4 + 1] = clamp(152 * k * gap); img.data[i4 + 2] = clamp(102 * k * gap * (1 - hh)); img.data[i4 + 3] = 255;
    const rv = clamp(120 + grain * 50 - fine * 30 + (gap < 1 ? 100 : 0)); ir.data[i4] = ir.data[i4 + 1] = ir.data[i4 + 2] = rv; ir.data[i4 + 3] = 255;
    const bv = clamp(gap < 1 ? 30 : 170 + grain * 40 + fine * 30); ib.data[i4] = ib.data[i4 + 1] = ib.data[i4 + 2] = bv; ib.data[i4 + 3] = 255;
  }
  x.putImageData(img, 0, 0); xr.putImageData(ir, 0, 0); xb.putImageData(ib, 0, 0);
  return { map: tex(c), rough: tex(cr, { srgb: false }), bump: tex(cb, { srgb: false }) };
}

// Generic noisy surface (plaster, fabric, leather...)
export function noisy(base, { size = 512, scale = 30, amount = 0.08, weave = 0, seed = 1 } = {}) {
  const c = canvas(size), x = c.getContext('2d'), img = x.createImageData(size, size);
  const col = new THREE.Color(base), n = makeNoise(seed, 64);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let k = 1 + (fbm(n, px / scale, py / scale, 4) - 0.5) * amount * 2;
    if (weave) k *= 1 + weave * ((Math.sin(px * 1.3) * Math.sin(py * 1.3)) * 0.5 + ((px + py) % 4 < 2 ? 0.25 : -0.25));
    const i4 = (py * size + px) * 4;
    img.data[i4] = clamp(col.r * 255 * k); img.data[i4 + 1] = clamp(col.g * 255 * k); img.data[i4 + 2] = clamp(col.b * 255 * k); img.data[i4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c);
}

export function marble(size = 1024) {
  const c = canvas(size), x = c.getContext('2d'), img = x.createImageData(size, size);
  const n = makeNoise(41, 64);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const f = fbm(n, px / 140, py / 140, 5);
    const v = Math.abs(Math.sin((px / size * 3 + py / size * 1.5 + f * 4) * Math.PI));
    const vein = Math.pow(1 - v, 18) * 0.55 + Math.pow(1 - v, 4) * 0.08;
    const k = 0.95 - vein + (f - 0.5) * 0.05;
    const i4 = (py * size + px) * 4;
    img.data[i4] = clamp(240 * k); img.data[i4 + 1] = clamp(238 * k); img.data[i4 + 2] = clamp(234 * k); img.data[i4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c);
}

export function tiles(size = 512, cols = 6, rows = 12, color = '#f1ece2', grout = '#b9b1a4') {
  const c = canvas(size), x = c.getContext('2d'), cb = canvas(size), xb = cb.getContext('2d');
  x.fillStyle = grout; x.fillRect(0, 0, size, size); xb.fillStyle = '#000'; xb.fillRect(0, 0, size, size);
  const w = size / cols, h = size / rows, r = rng(9);
  for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
    const ox = (j % 2) * w / 2, l = 0.94 + r() * 0.08;
    const cc = new THREE.Color(color).multiplyScalar(l);
    x.fillStyle = '#' + cc.getHexString(); x.fillRect(i * w + ox + 2, j * h + 2, w - 4, h - 4);
    const g = xb.createLinearGradient(0, j * h, 0, j * h + h); g.addColorStop(0, '#bbb'); g.addColorStop(0.15, '#fff'); g.addColorStop(0.85, '#fff'); g.addColorStop(1, '#999');
    xb.fillStyle = g; xb.fillRect(i * w + ox + 2, j * h + 2, w - 4, h - 4);
  }
  return { map: tex(c), bump: tex(cb, { srgb: false }) };
}

export function rug(size = 1024) {
  const c = canvas(size), x = c.getContext('2d');
  x.fillStyle = '#8c2f22'; x.fillRect(0, 0, size, size);
  x.strokeStyle = '#e8cf9a'; x.lineWidth = 18; x.strokeRect(50, 50, size - 100, size - 100);
  x.strokeStyle = '#1f3550'; x.lineWidth = 34; x.strokeRect(100, 100, size - 200, size - 200);
  x.strokeStyle = '#e8cf9a'; x.lineWidth = 6; x.strokeRect(130, 130, size - 260, size - 260);
  x.save(); x.translate(size / 2, size / 2);
  for (let k = 0; k < 4; k++) {
    x.rotate(Math.PI / 2);
    for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#e8cf9a' : '#1f3550'; x.beginPath(); const s = 260 - i * 40; x.moveTo(0, -s); x.lineTo(s * 0.5, 0); x.lineTo(0, s); x.lineTo(-s * 0.5, 0); x.closePath(); x.fill(); }
  }
  x.restore();
  for (let i = 0; i < 26; i++) { const t = 160 + i * (size - 320) / 25; for (const [a, b] of [[t, 116], [t, size - 116], [116, t], [size - 116, t]]) { x.fillStyle = '#c9a25e'; x.fillRect(a - 6, b - 6, 12, 12); } }
  const img = x.getImageData(0, 0, size, size), n = makeNoise(5, 128);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const k = 0.82 + fbm(n, px / 4, py / 4, 2) * 0.3 + ((px * 7 + py * 3) % 5) * 0.012, i4 = (py * size + px) * 4;
    img.data[i4] = clamp(img.data[i4] * k); img.data[i4 + 1] = clamp(img.data[i4 + 1] * k); img.data[i4 + 2] = clamp(img.data[i4 + 2] * k);
  }
  x.putImageData(img, 0, 0);
  return tex(c);
}

export function grass(size = 512) {
  const c = canvas(size), x = c.getContext('2d'), img = x.createImageData(size, size), n = makeNoise(77, 64), n2 = makeNoise(78, 64);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const f = fbm(n, px / 50, py / 50, 4), g = n2(px / 2, py / 2), i4 = (py * size + px) * 4;
    img.data[i4] = clamp(60 + f * 50 + g * 30); img.data[i4 + 1] = clamp(110 + f * 60 + g * 40); img.data[i4 + 2] = clamp(40 + f * 20); img.data[i4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c, { repeat: [20, 20] });
}

export function books(size = 512) {
  const c = canvas(size, size / 2), x = c.getContext('2d'), r = rng(12);
  const pal = ['#7b2d26', '#1f4e5f', '#d9a441', '#2f3e2b', '#e9dfc8', '#5b3a6e', '#b3532b', '#263046', '#8a9a5b', '#c7c2b6'];
  let px = 0;
  while (px < size) {
    const w = 10 + r() * 22, hgt = size / 2 * (0.72 + r() * 0.28), col = pal[Math.floor(r() * pal.length)];
    x.fillStyle = col; x.fillRect(px, size / 2 - hgt, w - 1, hgt);
    x.fillStyle = 'rgba(255,230,170,.6)'; x.fillRect(px + 2, size / 2 - hgt + 14, w - 5, 3); x.fillRect(px + 2, size / 2 - 22, w - 5, 2);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(px + w - 3, size / 2 - hgt, 2, hgt);
    px += w;
  }
  return tex(c);
}

// Round soft sprite (glow, smoke, dust)
export function softSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = canvas(size), x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function smokeSprite(size = 128) {
  const c = canvas(size), x = c.getContext('2d'), img = x.createImageData(size, size), n = makeNoise(31, 16);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const dx = px / size - 0.5, dy = py / size - 0.5, d = Math.sqrt(dx * dx + dy * dy) * 2;
    const a = clamp((1 - d) * (0.6 + fbm(n, px / 12, py / 12, 3) * 0.8) * 255, 0, 255), i4 = (py * size + px) * 4;
    img.data[i4] = img.data[i4 + 1] = img.data[i4 + 2] = 255; img.data[i4 + 3] = a * (d < 1 ? 1 : 0);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Painting for the wall: a simple abstract landscape.
export function painting(w = 512, h = 384) {
  const c = canvas(w, h), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f6c98b'); g.addColorStop(0.55, '#e88d5b'); g.addColorStop(1, '#5d3b4c');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(w * 0.68, h * 0.38, 46, 0, Math.PI * 2); x.fill();
  const hills = [['#9c5a52', 0.62], ['#6e3f4d', 0.72], ['#3e2a3c', 0.84]];
  for (const [col, y0] of hills) { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 20; i++) x.lineTo(i / 20 * w, h * y0 + Math.sin(i * 1.7 + y0 * 9) * 18); x.lineTo(w, h); x.fill(); }
  return tex(c);
}
