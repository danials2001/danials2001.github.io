// Replay of a real dance, recovered from phone video with pose tracking, drawn as two low-poly figures.
// Data: assets/data/<name>.json, from tools/dance_lift.py. Joints are in centimetres, y up, z toward the camera.
import { setup, THREE } from './common.js';

const J = ['head', 'lsho', 'rsho', 'lelb', 'relb', 'lwri', 'rwri', 'lhip', 'rhip', 'lkne', 'rkne', 'lank', 'rank'];
const I = Object.fromEntries(J.map((n, i) => [n, i]));

export default async function (fig) {
  const src = fig.dataset.src;
  const data = await (await fetch(src)).json();
  const N = data.frames, NJ = J.length;

  const v = setup(fig, { camera: new THREE.Vector3(0, 1.3, 3.4), target: new THREE.Vector3(0, 0.95, 0), fov: 40, tilt: 0.05 });
  const { root, colors, reduced } = v;

  const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, ...extra });
  const ghost = (color) => flat(color, { transparent: true, opacity: 0.35, depthWrite: false });
  const skin = colors.dark ? 0xb08a6c : 0xa97d5d;
  const looks = {
    lead: { top: 0xc6d3e0, sleeve: 0xc6d3e0, fore: skin, legs: 0x2c3340, head: 0x3a2a22 },
    follow: { top: 0x60804c, sleeve: skin, fore: skin, legs: skin, head: 0x8a6a4a, skirt: 0x1f1f22 },
  };

  const up = new THREE.Vector3(0, 1, 0);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), dir = new THREE.Vector3();

  function figure(key) {
    const L = looks[key];
    const g = new THREE.Group();
    root.add(g);
    const mats = {};
    const mat = (c) => (mats[c] = mats[c] || { solid: flat(c), ghost: ghost(c) });
    const bones = [
      ['lsho', 'lelb', 0.05, L.sleeve], ['rsho', 'relb', 0.05, L.sleeve],
      ['lelb', 'lwri', 0.04, L.fore], ['relb', 'rwri', 0.04, L.fore],
      ['lhip', 'lkne', 0.075, L.legs, true], ['rhip', 'rkne', 0.075, L.legs, true],
      ['lkne', 'lank', 0.055, L.legs, true], ['rkne', 'rank', 0.055, L.legs, true],
    ].map(([a, b, r, c, leg]) => { const m = mat(c); const mesh = new THREE.Mesh(cyl, m.solid); g.add(mesh); return { a: I[a], b: I[b], r, m, mesh, leg }; });

    // Torso: a prism between the shoulders and hips, thickened along the body's facing direction.
    const torsoGeo = new THREE.BufferGeometry();
    torsoGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36 * 3), 3));
    const torso = new THREE.Mesh(torsoGeo, mat(L.top).solid);
    g.add(torso);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), mat(L.head).solid);
    const neck = new THREE.Mesh(cyl, mat(L.fore).solid);
    g.add(head, neck);
    const hands = [0, 1].map(() => { const h = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), mat(L.fore).solid); g.add(h); return h; });
    const feet = [0, 1].map(() => { const f = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.22), mat(0x2a2a2a).solid); g.add(f); return f; });
    let skirt = null;
    if (L.skirt) { skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.3, 0.42, 7, 1, true), flat(L.skirt, { side: THREE.DoubleSide })); g.add(skirt); }
    return { key, g, bones, torso, head, neck, hands, feet, skirt, mats };
  }
  const figs = [figure('lead'), figure('follow')];

  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 9), flat(colors.bg.clone().lerp(colors.fg, 0.08)));
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);

  const P = (arr, f, j, out) => { const o = (f * NJ + j) * 3; return out.set(arr[o] / 100, arr[o + 1] / 100, arr[o + 2] / 100); };
  const pts = Array.from({ length: NJ }, () => new THREE.Vector3());
  const pts2 = Array.from({ length: NJ }, () => new THREE.Vector3());

  function place(mesh, a, b, r) {
    dir.subVectors(b, a);
    const len = dir.length();
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(up, dir.normalize());
    mesh.scale.set(r, len, r);
  }

  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  function pose(F, t) {
    // Interpolate between frames for smooth slow motion.
    const f0 = Math.floor(t), f1 = Math.min(N - 1, f0 + 1), k = t - f0;
    const arr = data[F.key];
    for (let j = 0; j < NJ; j++) P(arr, f0, j, pts[j]).lerp(P(arr, f1, j, pts2[j]), k);
    const est = data.legsEstimated[F.key][f0] === 1;
    for (const b of F.bones) { place(b.mesh, pts[b.a], pts[b.b], b.r); b.mesh.material = b.leg && est ? b.m.ghost : b.m.solid; }

    const ls = pts[I.lsho], rs = pts[I.rsho], lh = pts[I.lhip], rh = pts[I.rhip];
    const midS = tmpA.addVectors(ls, rs).multiplyScalar(0.5);
    const midH = tmpB.addVectors(lh, rh).multiplyScalar(0.5);
    const spine = new THREE.Vector3().subVectors(midS, midH);
    const across = new THREE.Vector3().subVectors(ls, rs);
    const fwd = new THREE.Vector3().crossVectors(across, spine).normalize();
    const th = 0.1;
    const v8 = [ls, rs, rh, lh].flatMap((p) => [p.clone().addScaledVector(fwd, th), p.clone().addScaledVector(fwd, -th)]);
    // 0/1 lsho f/b, 2/3 rsho, 4/5 rhip, 6/7 lhip
    const tris = [...quad(0, 2, 4, 6), ...quad(3, 1, 7, 5), ...quad(1, 0, 6, 7), ...quad(2, 3, 5, 4), ...quad(1, 3, 2, 0), ...quad(6, 4, 5, 7)];
    const pa = F.torso.geometry.attributes.position;
    tris.forEach((vi, n) => pa.setXYZ(n, v8[vi].x, v8[vi].y, v8[vi].z));
    pa.needsUpdate = true;
    F.torso.geometry.computeVertexNormals();
    F.torso.geometry.computeBoundingSphere();

    F.head.position.copy(pts[I.head]);
    place(F.neck, midS, pts[I.head], 0.045);
    F.hands[0].position.copy(pts[I.lwri]);
    F.hands[1].position.copy(pts[I.rwri]);
    [[I.lank, I.lkne, 0], [I.rank, I.rkne, 1]].forEach(([a, kn, s]) => {
      const foot = F.feet[s];
      foot.position.copy(pts[a]).addScaledVector(fwd, 0.06);
      foot.position.y = Math.max(0.03, foot.position.y - 0.03);
      foot.rotation.set(0, Math.atan2(fwd.x, fwd.z), 0);
      foot.material = est ? F.mats[0x2a2a2a].ghost : F.mats[0x2a2a2a].solid;
    });
    if (F.skirt) {
      F.skirt.position.copy(midH).y -= 0.2;
      F.skirt.rotation.y = Math.atan2(fwd.x, fwd.z);
    }
  }

  // Controls.
  let t = 0, playing = !reduced, speed = 1;
  const playBtn = v.button(playing ? 'Pause' : 'Play', (b) => { playing = !playing; b.textContent = playing ? 'Pause' : 'Play'; });
  const speeds = {};
  for (const s of [0.25, 0.5, 1]) speeds[s] = v.button(`${s}×`, () => { speed = s; for (const k in speeds) speeds[k].setAttribute('aria-pressed', String(+k === s)); });
  speeds[1].setAttribute('aria-pressed', 'true');
  const scrub = v.range('Time', { min: 0, max: N - 1, step: 1, value: 0 }, (x) => { t = x; });
  scrub.setAttribute('aria-label', 'Time in the dance');
  playBtn.setAttribute('aria-pressed', 'false');

  const fmt = (f) => (f / data.fps).toFixed(1);
  v.onFrame((dt) => {
    if (playing) { t += dt * data.fps * speed; if (t >= N - 1) t = 0; scrub.value = Math.floor(t); }
    figs.forEach((F) => pose(F, t));
    const est = data.legsEstimated.lead[Math.floor(t)] || data.legsEstimated.follow[Math.floor(t)];
    v.hud.textContent = `${fmt(t)} s / ${fmt(N - 1)} s · ${speed}×${est ? '\nlegs out of frame: estimated (faded)' : ''}`;
    return true;
  });
}
