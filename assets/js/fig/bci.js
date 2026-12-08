// Brain–computer interface: an EEG trace drives a servo hand that grips and lifts a ball.
import { setup, THREE } from './common.js';

export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(2.2, 2.2, 8.5), target: new THREE.Vector3(1.6, -0.2, 0), spin: -0.5, tilt: 0.15 });
  const { root, colors, reduced } = v;
  v.hud.style.top = 'auto';
  v.hud.style.bottom = '0.6rem'; // keeps the label clear of the EEG trace on narrow screens

  const shell = new THREE.MeshStandardMaterial({ color: colors.fg.clone().lerp(colors.bg, 0.72), roughness: 0.55 });
  const joint = new THREE.MeshStandardMaterial({ color: colors.fg.clone().lerp(colors.bg, 0.45), roughness: 0.4 });
  const servo = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.4 });

  const arm = new THREE.Group();
  root.add(arm);
  root.position.x = -1.6;

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 3, 28), shell);
  forearm.rotation.z = Math.PI / 2;
  arm.add(forearm);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 24), joint);
  wrist.rotation.z = Math.PI / 2;
  wrist.position.x = 1.6;
  arm.add(wrist);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 1.05), shell);
  palm.position.x = 2.3;
  arm.add(palm);

  // Fingers: three hinged segments each. Rotating a hinge about z curls the finger downward.
  const fingers = [];
  function finger(x, z, lens, parent, yaw = 0) {
    const base = new THREE.Group();
    base.position.set(x, 0, z);
    base.rotation.y = yaw;
    parent.add(base);
    const hinges = [];
    let at = base;
    lens.forEach((L, i) => {
      const hinge = new THREE.Group();
      at.add(hinge);
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), i === 0 ? servo : joint);
      hinge.add(knuckle);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(L, 0.2, 0.2), shell);
      seg.position.x = L / 2;
      hinge.add(seg);
      const next = new THREE.Group();
      next.position.x = L;
      hinge.add(next);
      hinges.push(hinge);
      at = next;
    });
    fingers.push(hinges);
  }
  [-0.38, -0.13, 0.13, 0.38].forEach((z, i) => finger(2.85, z, [0.5, 0.36, 0.28].map((l) => l * (i === 0 || i === 3 ? 0.88 : 1)), arm));
  finger(2.0, 0.6, [0.42, 0.34], arm, -0.9); // thumb
  const curl = [1.05, 1.25, 0.95];

  // Ball on a pedestal under the fingers.
  const R = 0.42;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.3 }));
  const restY = -0.68;
  const ballX = 3.15;
  ball.position.set(ballX, restY, 0);
  root.add(ball);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 28), joint);
  pedestal.position.set(ballX, restY - R - 0.6, 0);
  root.add(pedestal);
  const floorY = restY - R - 1.2;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshStandardMaterial({ color: colors.bg.clone().lerp(colors.fg, 0.07), roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(2.4, floorY, 0);
  root.add(floor);

  // EEG trace above the arm: mu rhythm (8–12 Hz) that desynchronizes during motor imagery.
  const N = 240;
  const tracePos = new Float32Array(N * 3);
  const traceGeo = new THREE.BufferGeometry();
  traceGeo.setAttribute('position', new THREE.BufferAttribute(tracePos, 3));
  const trace = new THREE.Line(traceGeo, new THREE.LineBasicMaterial({ color: colors.fg }));
  trace.position.set(-1.5, 1.9, 0);
  root.add(trace);
  const samples = new Float32Array(N);
  let phase = 0, noise = 0;

  let target = 0, g = 0, lift = 0, held = false, vy = 0, ballY = restY;
  let imagery = 0;

  const gripBtn = v.button('Grip', (b) => { target = b.getAttribute('aria-pressed') === 'true' ? 1 : 0; }, { toggle: true });
  v.button('Reset ball', () => { held = false; ballY = restY; vy = 0; ball.position.x = ballX; target = 0; gripBtn.setAttribute('aria-pressed', 'false'); });

  function pushSample(dt) {
    phase += dt * 2 * Math.PI * 10;
    noise += (Math.random() - 0.5) * 0.5 - noise * 0.1;
    const amp = 0.32 * (1 - 0.75 * imagery);
    const s = amp * Math.sin(phase) + 0.08 * noise;
    samples.copyWithin(0, 1);
    samples[N - 1] = s;
  }
  for (let i = 0; i < N; i++) pushSample(1 / 120);

  v.onFrame((dt) => {
    let busy = false;
    imagery += ((target ? 1 : 0) - imagery) * Math.min(1, dt * 4);
    if (!reduced || target) {
      for (let k = 0; k < 2; k++) pushSample(dt / 2);
      busy = true;
    }
    for (let i = 0; i < N; i++) {
      tracePos[i * 3] = (i / (N - 1)) * 5.2;
      tracePos[i * 3 + 1] = samples[i];
    }
    traceGeo.attributes.position.needsUpdate = true;

    // Grip follows the decoded intent, a little after the EEG changes.
    const want = imagery > 0.6 ? 1 : imagery < 0.4 ? 0 : g > 0.5 ? 1 : 0;
    const prevG = g;
    g += (want - g) * Math.min(1, dt * 5);
    fingers.forEach((hinges, f) => hinges.forEach((h, i) => { h.rotation.z = -g * curl[i] * (f === 4 ? 0.8 : 1); }));
    if (g > 0.85 && want === 1 && Math.abs(ballY - (restY + lift)) < 0.05) held = true;
    if (want === 0 && held && g < 0.6) { held = false; vy = 0; }
    lift += ((held ? 1.1 : 0) - lift) * Math.min(1, dt * 3);
    arm.position.y = lift;
    if (held) ballY = restY + lift;
    else if (ballY > restY || vy !== 0) {
      vy -= 9.8 * dt;
      ballY += vy * dt;
      if (ballY <= restY) { ballY = restY; vy = Math.abs(vy) > 0.6 ? -vy * 0.45 : 0; }
    }
    ball.position.y = ballY;

    const state = imagery > 0.6 ? 'motor imagery → ERD detected → close' : imagery < 0.4 ? 'rest → mu rhythm present → open' : 'transition';
    v.hud.textContent = `EEG C3 · mu band 8–12 Hz\n${state}${held ? ' · holding' : ''}`;
    return busy || Math.abs(g - prevG) > 1e-4 || Math.abs(lift - (held ? 1.1 : 0)) > 1e-3 || vy !== 0;
  });
}
