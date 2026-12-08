// Home page hero: one particle swarm that morphs through the four phases of the thread.
// Click a phrase in the headline (or the swarm) to change shape. Move the pointer through it to push particles.
import { setup, THREE, rng, gauss } from './common.js';

const N = 7000;

export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(0, 0.6, 8.5), target: new THREE.Vector3(0, 0, 0), fov: 42 });
  const { root, colors, reduced } = v;
  const r = rng(2026);
  const soft = colors.fg.clone().lerp(colors.bg, 0.45);
  const acc = colors.accent.clone();

  // Each shape returns positions and colours for N particles.
  function lorenz() {
    const pos = [], col = [];
    let x = 0.1, y = 0, z = 0;
    const s = 10, rho = 28, b = 8 / 3, dt = 0.005;
    for (let i = 0; i < 2000; i++) { const dx = s * (y - x), dy = x * (rho - z) - y, dz = x * y - b * z; x += dx * dt; y += dy * dt; z += dz * dt; }
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) { const dx = s * (y - x), dy = x * (rho - z) - y, dz = x * y - b * z; x += dx * dt; y += dy * dt; z += dz * dt; }
      pos.push(new THREE.Vector3(x * 0.1, (z - 25) * 0.1, y * 0.1));
      col.push(soft.clone().lerp(acc, Math.min(1, Math.abs(x) / 18)));
    }
    return { pos, col, label: 'Lorenz attractor · mathematics' };
  }
  function moon() {
    const craters = Array.from({ length: 22 }, () => ({ d: new THREE.Vector3(gauss(r), gauss(r), gauss(r)).normalize(), rad: 0.12 + r() * 0.3 }));
    const pos = [], col = [];
    for (let i = 0; i < N; i++) {
      const d = new THREE.Vector3(gauss(r), gauss(r), gauss(r)).normalize();
      let h = 0;
      for (const c of craters) { const a = d.angleTo(c.d) / c.rad; if (a < 1) h -= (1 - a * a) * 0.12; else if (a < 1.35) h += 0.04; }
      pos.push(d.clone().multiplyScalar(2.1 + h));
      col.push(soft.clone().lerp(colors.fg, Math.min(0.8, 0.25 + Math.max(0, -h * 5))));
    }
    // A route of waypoints across the surface, in the accent colour.
    for (let i = 0; i < 500; i++) {
      const t = i / 500, a = -0.9 + t * 1.8;
      const d = new THREE.Vector3(Math.cos(a) * Math.cos(0.4 * Math.sin(t * 9)), 0.4 * Math.sin(t * 9) + 0.3, Math.sin(a)).normalize();
      pos[i] = d.multiplyScalar(2.16);
      col[i] = acc.clone();
    }
    return { pos, col, label: 'Lunar surface and an EVA route · VR and HCI research' };
  }
  function network() {
    const nodes = [];
    for (let c = 0; c < 6; c++) {
      const center = new THREE.Vector3(gauss(r), gauss(r) * 0.7, gauss(r)).normalize().multiplyScalar(1.9);
      for (let k = 0; k < 7; k++) nodes.push({ p: center.clone().add(new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(0.45)), c });
    }
    const edges = [];
    nodes.forEach((a, i) => nodes.forEach((b, j) => { if (j > i && (a.c === b.c ? r() < 0.35 : r() < 0.025)) edges.push([a.p, b.p, a.c !== b.c]); }));
    const pos = [], col = [];
    for (let i = 0; i < N; i++) {
      if (i < N * 0.35) {
        const n = nodes[i % nodes.length];
        pos.push(n.p.clone().add(new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(0.06)));
        col.push(acc.clone());
      } else {
        const [a, b, cross] = edges[Math.floor(r() * edges.length)];
        pos.push(a.clone().lerp(b, r()));
        col.push(cross ? acc.clone().lerp(soft, 0.4) : soft.clone());
      }
    }
    return { pos, col, label: 'Service graph · software engineering at Google' };
  }
  function helix() {
    const pos = [], col = [];
    const turns = 2.2, H = 4.1, R = 1.05, rungs = 30;
    for (let i = 0; i < N; i++) {
      const u = r();
      if (u < 0.7) {
        const t = r(), a = t * turns * Math.PI * 2 + (u < 0.35 ? 0 : Math.PI);
        pos.push(new THREE.Vector3(Math.cos(a) * R, (t - 0.5) * H, Math.sin(a) * R).add(new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(0.05)));
        col.push(acc.clone());
      } else {
        const k = Math.floor(r() * rungs), t = (k + 0.5) / rungs, a = t * turns * Math.PI * 2, s = r() * 2 - 1;
        pos.push(new THREE.Vector3(Math.cos(a) * R * s, (t - 0.5) * H, Math.sin(a) * R * s));
        col.push(soft.clone().lerp(acc, k % 4 === 0 ? 0.6 : 0));
      }
    }
    return { pos, col, label: 'DNA double helix · AI and the life sciences' };
  }
  const shapes = [lorenz(), moon(), network(), helix()];

  // Round particles.
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const g = dot.getContext('2d');
  g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(N * 3), Cc = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
  root.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, alphaMap: new THREE.CanvasTexture(dot), transparent: true, alphaTest: 0.4 })));

  const delay = Float32Array.from({ length: N }, () => r());
  const swirl = Array.from({ length: N }, () => new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(0.9));
  const push = new Float32Array(N * 3);
  let from = shapes[0], to = shapes[0], t = 1, idx = 0, auto = !reduced, sinceMorph = 0;

  const steps = [...document.querySelectorAll('.thread-step')];
  function go(i) {
    // Start from where the particles are now, so a morph can interrupt a morph.
    from = { pos: Array.from({ length: N }, (_, k) => new THREE.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2])), col: Array.from({ length: N }, (_, k) => new THREE.Color(Cc[k * 3], Cc[k * 3 + 1], Cc[k * 3 + 2])) };
    idx = (i + shapes.length) % shapes.length;
    to = shapes[idx];
    t = reduced ? 1 : 0;
    sinceMorph = 0;
    steps.forEach((s, k) => s.setAttribute('aria-pressed', String(k === idx)));
    v.hud.textContent = to.label;
    v.invalidate();
  }
  steps.forEach((s, k) => s.addEventListener('click', () => { auto = false; go(k); }));

  // Tap the swarm: next shape, with a burst.
  v.onTap(() => {
    auto = false;
    for (let k = 0; k < N; k++) { push[k * 3] += P[k * 3] * 0.5; push[k * 3 + 1] += P[k * 3 + 1] * 0.5; push[k * 3 + 2] += P[k * 3 + 2] * 0.5; }
    go(idx + 1);
  });

  // Pointer through the swarm pushes particles away from the ray.
  const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3(), closest = new THREE.Vector3();
  let hover = null;
  v.renderer.domElement.addEventListener('pointermove', (e) => {
    const b = v.renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, v.camera);
    inv.copy(root.matrixWorld).invert();
    hover = ray.ray.clone().applyMatrix4(inv);
  });
  v.renderer.domElement.addEventListener('pointerleave', () => { hover = null; });

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  go(0);
  t = 1;

  v.onFrame((dt) => {
    if (t < 1) t = Math.min(1, t + dt / 1.8);
    sinceMorph += dt;
    if (auto && sinceMorph > 5.5) go(idx + 1);
    if (!reduced) root.rotation.y += dt * 0.12;
    const decay = Math.exp(-dt * 3);
    for (let k = 0; k < N; k++) {
      const tt = Math.max(0, Math.min(1, t * 1.5 - delay[k] * 0.5)), e = ease(tt), w = Math.sin(Math.PI * tt);
      const a = from.pos[k], b = to.pos[k], s = swirl[k];
      let x = a.x + (b.x - a.x) * e + s.x * w, y = a.y + (b.y - a.y) * e + s.y * w, z = a.z + (b.z - a.z) * e + s.z * w;
      if (hover) {
        tmp.set(x, y, z);
        hover.closestPointToPoint(tmp, closest);
        const d = tmp.distanceTo(closest);
        if (d < 0.9) { const f = (0.9 - d) * dt * 14 / (d + 0.05); push[k * 3] += (x - closest.x) * f; push[k * 3 + 1] += (y - closest.y) * f; push[k * 3 + 2] += (z - closest.z) * f; }
      }
      push[k * 3] *= decay; push[k * 3 + 1] *= decay; push[k * 3 + 2] *= decay;
      P[k * 3] = x + push[k * 3]; P[k * 3 + 1] = y + push[k * 3 + 1]; P[k * 3 + 2] = z + push[k * 3 + 2];
      const ca = from.col[k], cb = to.col[k];
      Cc[k * 3] = ca.r + (cb.r - ca.r) * e; Cc[k * 3 + 1] = ca.g + (cb.g - ca.g) * e; Cc[k * 3 + 2] = ca.b + (cb.b - ca.b) * e;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    return true;
  });
}
