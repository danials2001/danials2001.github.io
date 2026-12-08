// Salsa: two dancers doing an on-1 basic, with a salsa rhythm section synthesized live (Web Audio).
// All patterns are generic salsa patterns written here; no recorded audio.
import { setup, THREE } from './common.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const seg = (b, a, c) => smooth((b - a) / (c - a));
const bump = (b, a, c) => (b > a && b < c ? Math.sin((Math.PI * (b - a)) / (c - a)) : 0);

// ---------- Music ----------
function makeBand() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = 0.55;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  master.connect(analyser);
  analyser.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  function tone(t, { type = 'sine', f, f2, gain, decay, attack = 0.003, filter }) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + 0.06);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    let node = o;
    if (filter) { const fl = ctx.createBiquadFilter(); Object.assign(fl, { type: filter.type }); fl.frequency.value = filter.f; o.connect(fl); node = fl; }
    node.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
  function hiss(t, gain, decay, f) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const fl = ctx.createBiquadFilter();
    fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    s.connect(fl); fl.connect(g); g.connect(master);
    s.start(t); s.stop(t + decay + 0.02);
  }

  const inst = {
    clave: (t) => { tone(t, { f: 2500, gain: 0.25, decay: 0.07 }); tone(t, { type: 'triangle', f: 1650, gain: 0.12, decay: 0.05 }); },
    bell: (t, acc) => {
      const g = acc ? 0.11 : 0.06;
      tone(t, { type: 'square', f: 587, gain: g, decay: 0.14, filter: { type: 'bandpass', f: 1800 } });
      tone(t, { type: 'square', f: 845, gain: g, decay: 0.12, filter: { type: 'bandpass', f: 2200 } });
    },
    open: (t, f = 210) => tone(t, { f: f * 1.15, f2: f, gain: 0.5, decay: 0.28 }),
    slap: (t) => { hiss(t, 0.3, 0.07, 1100); tone(t, { f: 360, f2: 300, gain: 0.2, decay: 0.08 }); },
    heel: (t) => tone(t, { f: 110, gain: 0.12, decay: 0.06 }),
    bass: (t, f, d) => tone(t, { type: 'triangle', f, gain: 0.45, decay: d, attack: 0.01, filter: { type: 'lowpass', f: 700 } }),
    piano: (t, fs) => fs.forEach((f) => { tone(t, { type: 'triangle', f, gain: 0.07, decay: 0.35 }); tone(t, { f: f * 2, gain: 0.02, decay: 0.2 }); }),
  };

  // I–IV–V–IV, one chord per bar.
  const chords = [
    { bass: 65.41, keys: [261.63, 329.63, 392.0] },   // C
    { bass: 87.31, keys: [261.63, 349.23, 440.0] },   // F
    { bass: 98.0, keys: [246.94, 293.66, 392.0] },    // G
    { bass: 87.31, keys: [261.63, 349.23, 440.0] },   // F
  ];
  const clave23 = new Set([2, 4, 8, 11, 14]); // 2-3 son clave, in eighths over two bars
  const montuno = [0, 2, 3, 5, 7];

  function play(step, t, eighth) {
    const e = step % 8, bar = Math.floor(step / 8);
    const chord = chords[bar % 4], next = chords[(bar + 1) % 4];
    if (clave23.has(step % 16)) inst.clave(t);
    if (e % 2 === 0) inst.bell(t, e === 0 || e === 4);
    if (e === 2) inst.slap(t);
    else if (e === 6) inst.open(t, 210);
    else if (e === 7) inst.open(t, 195);
    else inst.heel(t);
    if (e === 3) inst.bass(t, chord.bass, eighth * 3);
    if (e === 6) inst.bass(t, next.bass, eighth * 2.2);
    const m = montuno.indexOf(e);
    if (m >= 0) inst.piano(t, m % 2 ? [chord.keys[0] * 2] : chord.keys);
  }

  let bpm = 180, t0 = 0, step = 0, timer = 0, running = false;
  const eighth = () => 30 / bpm;
  const timeOf = (s) => t0 + s * eighth();
  function tick() {
    while (timeOf(step) < ctx.currentTime + 0.12) { play(step, Math.max(timeOf(step), ctx.currentTime), eighth()); step++; }
  }
  return {
    analyser,
    start(beatNow) {
      if (ctx.state === 'suspended') ctx.resume();
      t0 = ctx.currentTime + 0.05 - (beatNow * 60) / bpm;
      step = Math.ceil((ctx.currentTime + 0.05 - t0) / eighth());
      running = true;
      timer = setInterval(tick, 25);
      tick();
    },
    stop() { running = false; clearInterval(timer); },
    get running() { return running; },
    beat() { return ((ctx.currentTime - t0) * bpm) / 60; },
    setBpm(x) { const b = this.beat(); bpm = x; t0 = ctx.currentTime - (b * 60) / bpm; step = Math.ceil((ctx.currentTime - t0) / eighth()); },
  };
}

// ---------- Dancers ----------
export default function (fig) {
  const v = setup(fig, { camera: new THREE.Vector3(0, 1.7, 5.6), target: new THREE.Vector3(0, 0.95, 0), fov: 40, spin: 0.9, tilt: 0.05 });
  const { root, colors, reduced } = v;

  const skin = new THREE.MeshStandardMaterial({ color: colors.dark ? 0xc9a27e : 0xb88a64, roughness: 0.6 });
  const leadMat = new THREE.MeshStandardMaterial({ color: colors.fg.clone().lerp(colors.bg, 0.15), roughness: 0.6 });
  const followMat = new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.45, side: THREE.DoubleSide });

  const H = 0.95, L1 = 0.48, L2 = 0.48, S = 0.22;
  const cap = (r, l, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m);

  function dancer(cloth, first, skirt) {
    const g = new THREE.Group();
    const hips = new THREE.Group();
    g.add(hips);
    const pelvis = cap(0.12, 0.12, cloth); pelvis.rotation.z = Math.PI / 2; hips.add(pelvis);
    const torso = new THREE.Group(); hips.add(torso);
    const chest = cap(0.14, 0.36, cloth); chest.position.y = 0.32; torso.add(chest);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), skin); head.position.y = 0.72; torso.add(head);
    const neck = cap(0.04, 0.06, skin); neck.position.y = 0.6; torso.add(neck);
    const arms = {};
    for (const side of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(side * 0.2, 0.52, 0); torso.add(sh);
      const up = cap(0.045, 0.22, cloth); up.position.y = -0.14; sh.add(up);
      const el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
      const lo = cap(0.04, 0.2, skin); lo.position.y = -0.13; el.add(lo);
      arms[side] = { sh, el };
    }
    const legs = {};
    for (const side of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(side * 0.1, 0, 0); hips.add(hip);
      const th = cap(0.065, L1 - 0.1, skirt ? skin : cloth); th.position.y = -L1 / 2; hip.add(th);
      const kn = new THREE.Group(); kn.position.y = -L1; hip.add(kn);
      const sh = cap(0.055, L2 - 0.1, skirt ? skin : cloth); sh.position.y = -L2 / 2; kn.add(sh);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.2), leadMat); foot.position.set(0, -L2, 0.05); kn.add(foot);
      legs[side] = { hip, kn, foot };
    }
    let skirtMesh = null;
    if (skirt) {
      skirtMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 0.42, 24, 1, true), cloth);
      skirtMesh.position.y = -0.2;
      hips.add(skirtMesh);
    }
    return { g, hips, torso, arms, legs, first, skirtMesh, spin: 0 };
  }

  const lead = dancer(leadMat, -1, false);   // leader steps forward with the left foot on 1
  const follow = dancer(followMat, 1, true);  // follower steps back with the right foot on 1
  lead.g.position.z = -0.42;
  follow.g.position.z = 0.42;
  follow.g.rotation.y = Math.PI;
  root.add(lead.g, follow.g);

  // Floor, and a ring of bars that pulse with the music.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.6, 64), new THREE.MeshStandardMaterial({ color: colors.bg.clone().lerp(colors.fg, 0.08), roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);
  const BARS = 32;
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, 0.09), new THREE.MeshStandardMaterial({ color: colors.accent, roughness: 0.4 }), BARS);
  root.add(bars);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();

  function legIK(leg, dz, lift, hipY) {
    const vy = hipY - (0.05 + lift);
    const d = Math.min(Math.hypot(dz, vy), L1 + L2 - 0.002);
    const a = Math.atan2(dz, vy);
    const beta = Math.acos(clamp01((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const inner = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
    leg.hip.rotation.x = -(a + beta);
    leg.kn.rotation.x = Math.PI - inner;
    leg.foot.rotation.x = (a + beta) - (Math.PI - inner);
  }

  let move = 'basic', queued = null;
  function pose(d, b, isFollow, prevSpin) {
    // Foot and body positions for the 8-count, in the dancer's own frame (+z is forward).
    const dir = isFollow ? -1 : 1;
    const firstZ = dir * S * (seg(b, 0, 0.5) - seg(b, 2, 2.5));
    const secondZ = -dir * S * (seg(b, 4, 4.5) - seg(b, 6, 6.5));
    const bodyZ = dir * S * 0.6 * (seg(b, 0, 0.5) - seg(b, 1, 1.5)) - dir * S * 0.6 * (seg(b, 4, 4.5) - seg(b, 5, 5.5));
    const hipY = H - 0.035 * Math.abs(Math.sin(Math.PI * b));
    d.hips.position.set(0, hipY, bodyZ);
    const firstLift = 0.05 * (bump(b, 0, 0.5) + bump(b, 2, 2.5));
    const secondLift = 0.05 * (bump(b, 4, 4.5) + bump(b, 6, 6.5));
    legIK(d.legs[d.first], firstZ - bodyZ, firstLift, hipY);
    legIK(d.legs[-d.first], secondZ - bodyZ, secondLift, hipY);
    // Cuban motion: hips swing toward the weighted leg on every count; the chest stays quiet.
    const sway = Math.sin(Math.PI * (b + 0.5));
    d.hips.rotation.y = 0.16 * sway * d.first;
    d.hips.rotation.z = 0.06 * sway * d.first;
    d.torso.rotation.y = -0.75 * d.hips.rotation.y;
    d.torso.rotation.z = -0.8 * d.hips.rotation.z;

    // Turns on 5-6-7.
    const turning = (move === 'turn' && isFollow) || move === 'spin';
    const spin = turning ? Math.PI * 2 * smooth((b - 4) / 3) * (isFollow ? 1 : -1) : 0;
    d.hips.rotation.y += spin;
    d.spin = spin;
    // Arms: hands joined in front; the connecting arm goes up for the turn.
    const up = turning || (move === 'turn' && !isFollow) ? bump(b, 3.6, 7.4) : 0;
    const joined = d.arms[d.first];
    joined.sh.rotation.x = -0.75 - 1.9 * up;
    joined.el.rotation.x = -0.9 * (1 - up);
    const other = d.arms[-d.first];
    other.sh.rotation.x = -0.5 + 0.15 * sway;
    other.sh.rotation.z = -d.first * 0.25;
    other.el.rotation.x = -1.2;
    if (d.skirtMesh) {
      const flare = 1 + Math.min(0.45, Math.abs(spin - prevSpin) * 4);
      d.skirtMesh.scale.set(flare, 1 / Math.sqrt(flare), flare);
    }
  }

  // Controls: music, tempo, moves, and a live count.
  let band = null, beat = 0, bpm = 180;
  const playBtn = v.button('Play music', (b) => {
    const on = b.getAttribute('aria-pressed') === 'true';
    if (on) { band = band || makeBand(); band.setBpm(bpm); band.start(beat); b.textContent = 'Stop music'; }
    else { band && band.stop(); b.textContent = 'Play music'; }
  }, { toggle: true });
  const moves = {};
  for (const [key, label] of [['basic', 'Basic'], ['turn', 'Right turn'], ['spin', 'Both spin']]) {
    moves[key] = v.button(label, () => { queued = key; for (const k in moves) moves[k].setAttribute('aria-pressed', String(k === key)); });
  }
  moves.basic.setAttribute('aria-pressed', 'true');
  v.range('Tempo', { min: 150, max: 220, step: 1, value: bpm }, (x) => { bpm = x; band && band.running && band.setBpm(x); });

  const counts = document.createElement('div');
  counts.className = 'salsa-count';
  counts.setAttribute('aria-hidden', 'true');
  const labels = ['1', '2', '3', '·', '5', '6', '7', '·'].map((t) => { const s = document.createElement('span'); s.textContent = t; counts.appendChild(s); return s; });
  v.stage.appendChild(counts);

  const freq = new Uint8Array(32);
  let lastFollowSpin = 0, lastLeadSpin = 0, lastCount = -1;
  v.onFrame((dt) => {
    const playing = band && band.running;
    if (playing) beat = band.beat();
    else if (!reduced) beat += (dt * bpm) / 60;
    const b = ((beat % 8) + 8) % 8;
    // Change moves only at the top of the 8-count.
    if (queued && b < 0.25) { move = queued; queued = null; }
    pose(lead, b, false, lastLeadSpin);
    pose(follow, b, true, lastFollowSpin);
    lastLeadSpin = lead.spin; lastFollowSpin = follow.spin;

    const c = Math.floor(b);
    if (c !== lastCount) { labels.forEach((l, k) => l.classList.toggle('on', k === c)); lastCount = c; }

    if (playing) band.analyser.getByteFrequencyData(freq);
    for (let k = 0; k < BARS; k++) {
      const a = (k / BARS) * Math.PI * 2;
      const pulse = Math.exp(-(b % 1) * 5);
      const h = playing ? 0.05 + (freq[k % 24] / 255) * 0.7 : 0.05 + 0.18 * pulse * (0.6 + 0.4 * Math.sin(a * 3 + beat));
      ps.set(Math.cos(a) * 2.25, h / 2, Math.sin(a) * 2.25);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      sc.set(1, h, 1);
      bars.setMatrixAt(k, m4.compose(ps, q, sc));
    }
    bars.instanceMatrix.needsUpdate = true;
    v.hud.textContent = `${move === 'basic' ? 'Basic step, on 1' : move === 'turn' ? 'Right turn for the follower on 5-6-7' : 'Both spin on 5-6-7'} · ${bpm} BPM`;
    return playing || !reduced;
  });

  // Stop the music when the figure leaves the screen.
  new IntersectionObserver(([e]) => { if (!e.isIntersecting && band && band.running) playBtn.click(); }).observe(v.stage);
}
