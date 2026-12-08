// Data leakage: random splits put near-duplicate molecules on both sides; scaffold splits do not.
import { setup, THREE, rng, gauss } from './common.js';

export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(0, 6, 26), target: new THREE.Vector3(0, 0, 0), spin: 0.3, tilt: 0.15 });
  const { root, colors, reduced } = v;

  // Toy chemical space: scaffolds are clusters; molecules in a scaffold are close analogues.
  const r = rng(21);
  const mols = []; // {p, s}
  const S = 34;
  for (let s = 0; s < S; s++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = 4 + r() * 6;
    const c = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th), u * 0.6, Math.sqrt(1 - u * u) * Math.sin(th)).multiplyScalar(rad);
    const m = 8 + Math.floor(r() * 22);
    for (let k = 0; k < m; k++) mols.push({ p: c.clone().add(new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(0.55)), s });
  }
  const M = mols.length;

  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.5 }), M);
  const mtx = new THREE.Matrix4();
  mols.forEach((m, i) => { mtx.setPosition(m.p); mesh.setMatrixAt(i, mtx); mesh.setColorAt(i, colors.muted); });
  root.add(mesh);

  const leaks = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: colors.accent }));
  root.add(leaks);

  const trainC = colors.fg.clone().lerp(colors.bg, 0.6);
  const testC = colors.accent.clone();
  let mode = 'random', tau = 0.6, seed = 1;
  let isTest = new Uint8Array(M);
  let from = [], to = [], t = 1;

  function split() {
    const rr = rng(100 + seed);
    isTest = new Uint8Array(M);
    if (mode === 'random') mols.forEach((_, i) => { isTest[i] = rr() < 0.2 ? 1 : 0; });
    else {
      const scaffolds = Array.from({ length: S }, (_, s) => s).sort(() => rr() - 0.5);
      let n = 0;
      const test = new Set();
      for (const s of scaffolds) { if (n >= 0.2 * M) break; test.add(s); n += mols.filter((m) => m.s === s).length; }
      mols.forEach((m, i) => { isTest[i] = test.has(m.s) ? 1 : 0; });
    }
  }

  function measure() {
    const seg = [];
    let leaked = 0, nTest = 0;
    for (let i = 0; i < M; i++) {
      if (!isTest[i]) continue;
      nTest++;
      let best = Infinity, bj = -1;
      for (let j = 0; j < M; j++) {
        if (isTest[j]) continue;
        const d = mols[i].p.distanceTo(mols[j].p);
        if (d < best) { best = d; bj = j; }
      }
      if (best < tau) { leaked++; seg.push(mols[i].p, mols[bj].p); }
    }
    leaks.geometry.dispose();
    leaks.geometry = new THREE.BufferGeometry().setFromPoints(seg);
    const pct = nTest ? Math.round((100 * leaked) / nTest) : 0;
    v.hud.textContent = `${mode} split · ${M} molecules · test ${Math.round((100 * nTest) / M)}%\ntest molecules with a near-duplicate in train: ${pct}%`;
  }

  function recolor() {
    from = mols.map((_, i) => { const c = new THREE.Color(); mesh.getColorAt(i, c); return c; });
    to = mols.map((_, i) => (isTest[i] ? testC : trainC));
    t = reduced ? 1 : 0;
    if (reduced) paint(1);
    measure();
    v.invalidate();
  }
  const tmp = new THREE.Color();
  function paint(k) {
    for (let i = 0; i < M; i++) mesh.setColorAt(i, tmp.copy(from[i]).lerp(to[i], k));
    mesh.instanceColor.needsUpdate = true;
  }

  const bRand = v.button('Random split', () => { mode = 'random'; bRand.setAttribute('aria-pressed', 'true'); bScaf.setAttribute('aria-pressed', 'false'); split(); recolor(); });
  const bScaf = v.button('Scaffold split', () => { mode = 'scaffold'; bScaf.setAttribute('aria-pressed', 'true'); bRand.setAttribute('aria-pressed', 'false'); split(); recolor(); });
  bRand.setAttribute('aria-pressed', 'true');
  bScaf.setAttribute('aria-pressed', 'false');
  v.button('Reshuffle', () => { seed++; split(); recolor(); });
  v.range('Near-duplicate threshold', { min: 0.2, max: 1.6, step: 0.05, value: tau }, (x) => { tau = x; measure(); });

  split();
  recolor();
  v.onFrame((dt) => {
    if (t >= 1) return false;
    t = Math.min(1, t + dt * 2.5);
    paint(t);
    return true;
  });
}
