// Point clouds: octree level-of-detail ordering, a point budget, and the octree cells at each depth.
import { setup, THREE, makeNoise, rng } from './common.js';

export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(0, 15, 29), target: new THREE.Vector3(0, -0.5, 0), spin: 0.5, tilt: 0.5 });
  const { root, colors, reduced } = v;

  // Synthetic storm: spiral rain bands around a clear eye, shaped by fractal noise.
  const N = 400000;
  const B = { x: 10, y: 3.5, z: 10 }; // half extents
  const noise = makeNoise(3);
  const r = rng(9);
  const P = new Float32Array(N * 3);
  const val = new Float32Array(N);
  let n = 0;
  while (n < N) {
    const x = (r() * 2 - 1) * B.x, y = (r() * 2 - 1) * B.y, z = (r() * 2 - 1) * B.z;
    const alt = (y + B.y) / (2 * B.y);
    const rho = Math.hypot(x, z), th = Math.atan2(z, x);
    if (rho > B.x) continue;
    const eye = rho < 1.3 ? 0 : 1;
    const wall = Math.exp(-((rho - 2.1) ** 2) / 0.6);
    const bands = 0.5 + 0.5 * Math.cos(2 * (th - 2.2 * Math.log(rho + 0.6)));
    const top = 0.25 + 0.65 * wall + 0.25 * bands * Math.exp(-rho / 7);
    const height = alt < top ? 1 : Math.exp(-((alt - top) ** 2) / 0.004);
    const d = eye * height * (0.3 * wall + 0.7 * bands ** 3 * Math.exp(-rho / 14)) * (0.6 + 0.8 * noise.fbm(x * 0.3, y * 0.5, z * 0.3, 3));
    if (r() > d * 1.6) continue;
    P.set([x, y, z], n * 3);
    val[n] = Math.min(1, d * 1.4);
    n++;
  }

  // Octree LOD order (as in Potree): one point per occupied cell at depth 1, then depth 2, and so on.
  const MAXD = 8;
  const level = new Uint8Array(N).fill(MAXD + 1);
  const keyAt = (k, d) => {
    const s = 1 << d;
    const ix = Math.min(s - 1, ((P[k * 3] + B.x) / (2 * B.x)) * s | 0);
    const iy = Math.min(s - 1, ((P[k * 3 + 1] + B.y) / (2 * B.y)) * s | 0);
    const iz = Math.min(s - 1, ((P[k * 3 + 2] + B.z) / (2 * B.z)) * s | 0);
    return (ix * s + iy) * s + iz;
  };
  const levelCounts = [];
  for (let d = 1; d <= MAXD; d++) {
    const seen = new Set();
    for (let k = 0; k < N; k++) {
      const key = keyAt(k, d);
      if (level[k] <= MAXD) { seen.add(key); continue; }
      if (!seen.has(key)) { seen.add(key); level[k] = d; }
    }
  }
  const order = Array.from({ length: N }, (_, k) => k).sort((a, b) => level[a] - level[b]);
  for (let d = 1; d <= MAXD + 1; d++) levelCounts[d] = 0;
  for (let k = 0; k < N; k++) levelCounts[level[k]]++;
  const cum = []; // points needed to complete depth d
  let acc = 0;
  for (let d = 1; d <= MAXD + 1; d++) { acc += levelCounts[d]; cum[d] = acc; }

  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const lo = colors.fg.clone().lerp(colors.bg, 0.55), hi = colors.accent.clone();
  const c = new THREE.Color();
  order.forEach((k, o) => {
    pos[o * 3] = P[k * 3]; pos[o * 3 + 1] = P[k * 3 + 1]; pos[o * 3 + 2] = P[k * 3 + 2];
    c.copy(lo).lerp(hi, val[k]);
    col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cloud = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, sizeAttenuation: true }));
  root.add(cloud);

  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(B.x * 2, B.y * 2, B.z * 2)), new THREE.LineBasicMaterial({ color: colors.muted, transparent: true, opacity: 0.5 }));
  root.add(frame);

  // Octree cells for depths 1..5, built on demand.
  const cellCache = {};
  function cells(d) {
    if (cellCache[d]) return cellCache[d];
    const s = 1 << d, keys = new Set();
    for (let k = 0; k < N; k++) keys.add(keyAt(k, d));
    const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)).attributes.position.array;
    const out = new Float32Array(keys.size * box.length);
    let o = 0;
    const sx = (2 * B.x) / s, sy = (2 * B.y) / s, sz = (2 * B.z) / s;
    for (const key of keys) {
      const iz = key % s, iy = ((key / s) | 0) % s, ix = (key / (s * s)) | 0;
      const cx = -B.x + (ix + 0.5) * sx, cy = -B.y + (iy + 0.5) * sy, cz = -B.z + (iz + 0.5) * sz;
      for (let q = 0; q < box.length; q += 3) {
        out[o++] = cx + box[q] * sx; out[o++] = cy + box[q + 1] * sy; out[o++] = cz + box[q + 2] * sz;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(out, 3));
    return (cellCache[d] = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: colors.accent, transparent: true, opacity: 0.22 })));
  }

  let budget = 40000, showCells = false, current = null, anim = null;
  const fmt = (x) => x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? Math.round(x / 1e3) + 'k' : String(x);
  const depthFor = (b) => { let d = 0; for (let k = 1; k <= MAXD; k++) if (cum[k] <= b) d = k; return d; };

  function apply() {
    geo.setDrawRange(0, Math.round(budget));
    const d = depthFor(budget);
    if (current) root.remove(current);
    current = null;
    if (showCells && d >= 1) { current = cells(Math.min(4, d)); root.add(current); }
    v.hud.textContent = `points drawn ${fmt(Math.round(budget))} of ${fmt(N)}\noctree depth complete: ${d}${showCells && d > 4 ? ' (cells shown to depth 4)' : ''}`;
    v.invalidate();
  }

  const toLog = (b) => Math.log10(b), fromLog = (x) => 10 ** x;
  const slider = v.range('Point budget', { min: toLog(500), max: toLog(N), step: 0.01, value: toLog(budget) }, (x) => { anim = null; budget = fromLog(x); apply(); });
  v.button('Stream in', () => {
    if (reduced) { budget = N; slider.value = toLog(N); apply(); return; }
    anim = { t: 0 };
  });
  v.button('Octree cells', (b) => { showCells = b.getAttribute('aria-pressed') === 'true'; apply(); }, { toggle: true });

  v.onFrame((dt) => {
    if (!anim) return false;
    anim.t += dt / 3;
    const x = toLog(500) + (toLog(N) - toLog(500)) * Math.min(1, anim.t);
    budget = fromLog(x);
    slider.value = x;
    apply();
    if (anim.t >= 1) anim = null;
    return true;
  });
  apply();
}
