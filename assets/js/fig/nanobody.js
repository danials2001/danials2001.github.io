// Nanobody–antigen interface: schematic chains, synthetic thermal motion, contacts ranked by survival.
import { setup, THREE, rng, gauss } from './common.js';

export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(0, 1.5, 11), target: new THREE.Vector3(0, 1.4, 0), spin: 0.6 });
  const { root, colors, reduced } = v;
  const S = 0.1; // scene units per ångström
  const r = rng(42);

  // Nanobody: a beta sandwich of nine strands (sheets 10 Å apart), CDR loops on top, CDR3 long.
  const nb = [];
  const strands = 9, len = 7, rise = 3.3;
  for (let s = 0; s < strands; s++) {
    const sheet = s < 4 ? 0 : 1;
    const col = sheet ? s - 4 : s;
    const x = (col - (sheet ? 2 : 1.5)) * 4.8, z = sheet ? 5 : -5;
    const up = s % 2 === 0;
    for (let k = 0; k < len; k++) nb.push(new THREE.Vector3(x + gauss(r) * 0.2, (up ? k : len - 1 - k) * rise, z));
    if (s === strands - 1) break;
    // Loop to the next strand: over the top after an up strand (CDRs), under the bottom otherwise.
    const nsheet = s + 1 < 4 ? 0 : 1, ncol = nsheet ? s + 1 - 4 : s + 1;
    const nx = (ncol - (nsheet ? 2 : 1.5)) * 4.8, nz = nsheet ? 5 : -5;
    const top = up;
    const cdr3 = s === 6;
    const steps = cdr3 ? 11 : 3, height = cdr3 ? 13 : 5;
    const y0 = top ? (len - 1) * rise : 0;
    for (let k = 1; k <= steps; k++) {
      const t = k / (steps + 1);
      nb.push(new THREE.Vector3(x + (nx - x) * t, y0 + (top ? 1 : -1) * Math.sin(Math.PI * t) * height, z + (nz - z) * t));
    }
  }
  const cdr = nb.map((p) => p.y > (len - 1) * rise + 1.5);

  // Antigen (RBD stand-in): a compact self-avoiding chain in an ellipsoid above the CDRs.
  const ag = [];
  const C = new THREE.Vector3(0, 44, 0), RAD = new THREE.Vector3(15, 11, 12);
  ag.push(C.clone().add(new THREE.Vector3(0, -8, 0)));
  for (let i = 1; i < 120; i++) {
    let best = null;
    for (let tries = 0; tries < 40 && !best; tries++) {
      const d = new THREE.Vector3(gauss(r), gauss(r), gauss(r)).normalize().multiplyScalar(3.8);
      const q = ag[i - 1].clone().add(d);
      const e = q.clone().sub(C).divide(RAD);
      if (e.length() > 1) continue;
      if (ag.some((p, j) => j < i - 1 && p.distanceTo(q) < 4.2)) continue;
      best = q;
    }
    // Stuck: step toward the centre so the chain stays compact.
    ag.push(best || ag[i - 1].clone().add(C.clone().sub(ag[i - 1]).normalize().multiplyScalar(3.8)));
  }
  // Lower the antigen until its closest residue is about 5 Å from the CDR tips.
  const tips = nb.filter((_, i) => cdr[i]);
  const gap = () => Math.min(...ag.map((p) => Math.min(...tips.map((t) => t.distanceTo(p)))));
  for (let k = 0; k < 60 && gap() > 5.5; k++) ag.forEach((p) => { p.y -= 0.5; });

  const center = new THREE.Vector3(0, 22, 0);
  const base = { nb: nb.map((p) => p.clone().sub(center)), ag: ag.map((p) => p.clone().sub(center)) };
  const cur = { nb: base.nb.map((p) => p.clone()), ag: base.ag.map((p) => p.clone()) };
  const ou = { nb: base.nb.map(() => new THREE.Vector3()), ag: base.ag.map(() => new THREE.Vector3()) };
  root.scale.setScalar(S);
  root.position.y = 1.4;

  const matNb = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.45 });
  const matAg = new THREE.MeshStandardMaterial({ color: colors.fg.clone().lerp(colors.bg, 0.6), roughness: 0.6 });
  const tubes = { nb: new THREE.Mesh(new THREE.BufferGeometry(), matNb), ag: new THREE.Mesh(new THREE.BufferGeometry(), matAg) };
  root.add(tubes.nb, tubes.ag);
  function rebuild(key) {
    const curve = new THREE.CatmullRomCurve3(cur[key], false, 'centripetal');
    tubes[key].geometry.dispose();
    tubes[key].geometry = new THREE.TubeGeometry(curve, cur[key].length * 3, 0.9, 6, false);
  }

  // Interface contacts: CDR–antigen residue pairs within 9 Å at frame 0.
  let contacts = [];
  base.nb.forEach((p, i) => { if (!cdr[i]) return; base.ag.forEach((q, j) => { const d = p.distanceTo(q); if (d < 9.5) contacts.push({ i, j, d0: d, hit: 0 }); }); });
  contacts.sort((a, b) => a.d0 - b.d0);
  // Keep 14 contacts spread across the distance range, so some hold and some break.
  const picks = new Set(Array.from({ length: 14 }, (_, k) => Math.round((k * (contacts.length - 1)) / 13)));
  contacts = contacts.filter((_, k) => picks.has(k));
  const cGeo = new THREE.BufferGeometry();
  const cPos = new Float32Array(contacts.length * 6), cCol = new Float32Array(contacts.length * 6);
  cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  cGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
  root.add(new THREE.LineSegments(cGeo, new THREE.LineBasicMaterial({ vertexColors: true })));

  let playing = false, frames = 0, cutoff = 8, clock = 0;
  const strong = colors.accent.clone(), weak = colors.muted.clone().lerp(colors.bg, 0.3), tmp = new THREE.Color();

  function step(dt) {
    clock += dt;
    // Ornstein–Uhlenbeck noise per residue (loops move more), plus a slow rocking of the antigen.
    const kick = (key, i, amp) => {
      const o = ou[key][i];
      o.multiplyScalar(1 - dt * 3).add(new THREE.Vector3(gauss(Math.random), gauss(Math.random), gauss(Math.random)).multiplyScalar(amp * Math.sqrt(dt) * 2.4));
    };
    const rock = new THREE.Euler(Math.sin(clock * 0.9) * 0.07, 0, Math.sin(clock * 0.6 + 1) * 0.1);
    const breathe = Math.sin(clock * 0.7) * 1.8;
    base.nb.forEach((p, i) => { kick('nb', i, cdr[i] ? 1.3 : 0.5); cur.nb[i].copy(p).add(ou.nb[i]); });
    base.ag.forEach((p, i) => { kick('ag', i, 0.6); cur.ag[i].copy(p).applyEuler(rock).add(ou.ag[i]); cur.ag[i].y += breathe; });
    frames++;
    contacts.forEach((c) => { if (cur.nb[c.i].distanceTo(cur.ag[c.j]) < cutoff) c.hit++; });
  }

  function draw() {
    contacts.forEach((c, k) => {
      const a = cur.nb[c.i], b = cur.ag[c.j];
      cPos.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
      const surv = frames ? c.hit / frames : a.distanceTo(b) < cutoff ? 1 : 0;
      tmp.copy(weak).lerp(strong, surv);
      cCol.set([tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b], k * 6);
    });
    cGeo.attributes.position.needsUpdate = true;
    cGeo.attributes.color.needsUpdate = true;
    const ranked = contacts.map((c) => ({ c, s: frames ? c.hit / frames : 0 })).sort((a, b) => b.s - a.s).slice(0, 5);
    v.hud.textContent = `frame ${frames} (synthetic) · contact cutoff ${cutoff} Å\n` +
      (frames ? ranked.map(({ c, s }) => `nb ${String(c.i + 1).padStart(3)} – ag ${String(c.j + 1).padStart(3)}  ${Math.round(s * 100)}% of frames`).join('\n') : `${contacts.length} interface contacts at frame 0 · press Play`);
    rebuild('nb');
    rebuild('ag');
  }

  const play = v.button('Play', (b) => { playing = b.getAttribute('aria-pressed') === 'true'; b.textContent = playing ? 'Pause' : 'Play'; }, { toggle: true });
  v.button('Reset', () => {
    playing = false; play.setAttribute('aria-pressed', 'false'); play.textContent = 'Play';
    frames = 0; clock = 0; contacts.forEach((c) => { c.hit = 0; });
    base.nb.forEach((p, i) => { cur.nb[i].copy(p); ou.nb[i].set(0, 0, 0); });
    base.ag.forEach((p, i) => { cur.ag[i].copy(p); ou.ag[i].set(0, 0, 0); });
    draw();
  });
  v.range('Cutoff (Å)', { min: 6, max: 10, step: 0.5, value: cutoff }, (x) => { cutoff = x; contacts.forEach((c) => { c.hit = 0; }); frames = 0; draw(); });

  draw();
  let acc = 0;
  v.onFrame((dt) => {
    if (!playing) return false;
    step(dt);
    acc += dt;
    if (acc > 1 / 30 || reduced) { acc = 0; draw(); }
    return true;
  });
}
