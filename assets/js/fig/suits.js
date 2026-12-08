// NASA SUITS: tap the terrain to place waypoints; A* on a slope-weighted grid routes between them.
import { setup, THREE, makeNoise, rng } from './common.js';

export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(0, 26, 30), target: new THREE.Vector3(0, -2, 0), fov: 38, spin: 0.35 });
  const { root, colors } = v;

  const G = 97;          // grid nodes per side
  const SIZE = 40;       // scene units; 1 unit = 10 m
  const cell = SIZE / (G - 1);
  const noise = makeNoise(11);
  const r = rng(5);
  const craters = Array.from({ length: 14 }, () => ({ x: (r() - 0.5) * SIZE * 0.9, z: (r() - 0.5) * SIZE * 0.9, rad: 1.5 + r() * 4.5 }));

  const H = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const x = -SIZE / 2 + i * cell, z = -SIZE / 2 + j * cell;
    let h = (noise.fbm(x * 0.07 + 3, z * 0.07, 0.5, 5) - 0.5) * 9;
    for (const c of craters) {
      const d = Math.hypot(x - c.x, z - c.z) / c.rad;
      if (d < 1) h -= (1 - d * d) * c.rad * 0.45;
      else if (d < 1.5) h += Math.sin((d - 1) / 0.5 * Math.PI) * c.rad * 0.12;
    }
    H[j * G + i] = h;
  }

  const geo = new THREE.PlaneGeometry(SIZE, SIZE, G - 1, G - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setY(k, H[k]);
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors.dark ? 0x8a8a86 : 0xb9b7b0, roughness: 0.95, flatShading: true }));
  root.add(ground);

  const hAt = (i, j) => H[j * G + i];
  const world = (i, j, lift = 0.25) => new THREE.Vector3(-SIZE / 2 + i * cell, hAt(i, j) + lift, -SIZE / 2 + j * cell);

  // Lander at the start node.
  const start = [Math.floor(G * 0.22), Math.floor(G * 0.7)];
  const lander = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xd8c98a, roughness: 0.5, metalness: 0.2 }));
  body.position.y = 0.9;
  lander.add(body);
  for (let k = 0; k < 4; k++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1), new THREE.MeshStandardMaterial({ color: 0x777777 }));
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    leg.position.set(Math.cos(a) * 0.75, 0.4, Math.sin(a) * 0.75);
    leg.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
    lander.add(leg);
  }
  lander.position.copy(world(...start, 0));
  root.add(lander);

  // A* with octile moves. Cost grows with slope; slopes over 25° are impassable.
  const MAX = Math.tan((25 * Math.PI) / 180);
  function astar(a, b) {
    const n = G * G, s = a[1] * G + a[0], t = b[1] * G + b[0];
    const gS = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
    const heap = [];
    const push = (id, f) => { heap.push([f, id]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let k = 0; for (;;) { const l = 2 * k + 1, r2 = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const hx = (id) => { const dx = Math.abs((id % G) - b[0]), dz = Math.abs(((id / G) | 0) - b[1]); return cell * (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)); };
    gS[s] = 0; push(s, hx(s));
    while (heap.length) {
      const [, u] = pop();
      if (closed[u]) continue;
      if (u === t) break;
      closed[u] = 1;
      const ui = u % G, uj = (u / G) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const vi = ui + di, vj = uj + dj;
        if (vi < 0 || vj < 0 || vi >= G || vj >= G) continue;
        const w = vj * G + vi;
        if (closed[w]) continue;
        const run = cell * Math.hypot(di, dj);
        const slope = Math.abs(H[w] - H[u]) / run;
        if (slope > MAX) continue;
        const c = gS[u] + run * (1 + 6 * slope * slope);
        if (c < gS[w]) { gS[w] = c; from[w] = u; push(w, c + hx(w)); }
      }
    }
    if (from[t] < 0 && s !== t) return null;
    const out = [];
    for (let k = t; k !== -1; k = from[k]) out.push([k % G, (k / G) | 0]);
    return out.reverse();
  }

  const pinMat = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.4 });
  const lineMat = new THREE.LineBasicMaterial({ color: colors.accent });
  const legs = []; // {pin, line, nodes, meters, maxSlope}
  let blocked = false;

  function update() {
    const meters = legs.reduce((s, l) => s + l.meters, 0);
    const maxS = legs.reduce((s, l) => Math.max(s, l.maxSlope), 0);
    v.hud.textContent = legs.length
      ? `waypoints ${legs.length} · route ${Math.round(meters)} m · steepest leg ${maxS.toFixed(0)}°${blocked ? '\nlast tap unreachable: slope over 25°' : ''}`
      : 'tap the terrain to place a waypoint';
    v.invalidate();
  }

  v.onTap((ray) => {
    const hit = ray.intersectObject(ground)[0];
    if (!hit) return;
    const p = ground.worldToLocal(hit.point.clone());
    const node = [Math.round((p.x + SIZE / 2) / cell), Math.round((p.z + SIZE / 2) / cell)].map((q) => Math.max(0, Math.min(G - 1, q)));
    const prev = legs.length ? legs[legs.length - 1].node : start;
    const path = astar(prev, node);
    blocked = !path;
    if (path) {
      const pts = path.map(([i, j]) => world(i, j));
      let meters = 0, maxSlope = 0;
      for (let k = 1; k < pts.length; k++) {
        const flat = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
        meters += pts[k].distanceTo(pts[k - 1]) * 10;
        maxSlope = Math.max(maxSlope, (Math.atan2(Math.abs(pts[k].y - pts[k - 1].y), flat) * 180) / Math.PI);
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
      const pin = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6), pinMat);
      stick.position.y = 0.8;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), pinMat);
      head.position.y = 1.7;
      pin.add(stick, head);
      pin.position.copy(world(...node, 0));
      root.add(line, pin);
      legs.push({ node, line, pin, meters, maxSlope });
    }
    update();
  });

  v.button('Undo', () => { const l = legs.pop(); if (l) root.remove(l.line, l.pin); blocked = false; update(); });
  v.button('Clear', () => { legs.splice(0).forEach((l) => root.remove(l.line, l.pin)); blocked = false; update(); });
  update();
  v.onFrame(() => false);
}
